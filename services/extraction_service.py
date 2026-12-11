"""Getting text out of an uploaded file.

  PDF with real text  -> read the text directly (PyMuPDF), rebuilding table rows
  scanned PDF / image -> OCR with Tesseract (pytesseract)

Files are processed in memory and never written to disk.
"""
import io

from PIL import Image, ImageOps, UnidentifiedImageError

try:
    import pymupdf
except ImportError:  # older PyMuPDF versions
    import fitz as pymupdf

import pytesseract

from utils.responses import ApiError

Image.MAX_IMAGE_PIXELS = 60_000_000  # protects against "decompression bomb" images

ALLOWED_EXTENSIONS = {"pdf": "pdf", "jpg": "image", "jpeg": "image", "png": "image"}


def detect_file_type(data: bytes):
    """Look at the first bytes of the file (its 'magic number'), not just the file name."""
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    return None


def validate_upload(filename: str, data: bytes) -> str:
    """Returns 'pdf' or 'image'. Raises ApiError for anything else."""
    if not filename or "." not in filename:
        raise ApiError(400, "invalid_file", "The file must have a name ending in .pdf, .jpg, .jpeg or .png.")
    ext = filename.rsplit(".", 1)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ApiError(415, "unsupported_file_type", "Only PDF, JPG and PNG files are allowed.")
    if not data:
        raise ApiError(400, "empty_file", "The uploaded file is empty.")
    real = detect_file_type(data)
    if real is None or ALLOWED_EXTENSIONS.get(real) != ALLOWED_EXTENSIONS[ext]:
        raise ApiError(415, "file_content_mismatch",
                       "The file content does not match its extension. Upload a genuine PDF, JPG or PNG.")
    return ALLOWED_EXTENSIONS[ext]


# ---------------------------------------------------------------- OCR
def _configure_tesseract(cmd):
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    try:
        pytesseract.get_tesseract_version()
    except Exception:
        raise ApiError(503, "ocr_unavailable",
                       "Text recognition (OCR) is not available on the server. Install Tesseract and set TESSERACT_CMD.")


def _prepare_image(img: Image.Image) -> Image.Image:
    img = ImageOps.exif_transpose(img)          # fix phone-photo rotation
    img = img.convert("L")                      # grayscale
    if img.width < 1400:                        # small images read poorly: enlarge
        scale = 1400 / img.width
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)
    return ImageOps.autocontrast(img)


def _ocr(img: Image.Image) -> str:
    try:
        # psm 6 = "assume a block of text", which keeps table rows on one line
        return pytesseract.image_to_string(_prepare_image(img), config="--psm 6", timeout=40)
    except pytesseract.TesseractNotFoundError:
        raise ApiError(503, "ocr_unavailable",
                       "Text recognition (OCR) is not available on the server. Install Tesseract and set TESSERACT_CMD.")
    except RuntimeError:
        raise ApiError(422, "ocr_timeout", "The image took too long to read. Try a clearer or smaller image.")
    except pytesseract.TesseractError:
        raise ApiError(422, "ocr_failed", "The image could not be read.")


# ---------------------------------------------------------------- PDF
def _page_rows(page) -> str:
    """Rebuild table rows: words that share the same height belong to one line."""
    words = page.get_text("words")  # (x0, y0, x1, y1, text, block, line, word)
    words.sort(key=lambda w: ((w[1] + w[3]) / 2, w[0]))
    lines, current, current_y = [], [], None
    for w in words:
        y = (w[1] + w[3]) / 2
        height = max(w[3] - w[1], 1)
        if current_y is None or abs(y - current_y) <= height * 0.5:
            current.append(w)
            current_y = y if current_y is None else (current_y + y) / 2
        else:
            lines.append(current)
            current, current_y = [w], y
    if current:
        lines.append(current)
    return "\n".join(" ".join(w[4] for w in sorted(line, key=lambda w: w[0])) for line in lines)


def _extract_pdf(data: bytes, max_pages: int):
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise ApiError(422, "pdf_unreadable", "This PDF is damaged or could not be opened.")
    try:
        if doc.needs_pass:
            raise ApiError(422, "pdf_encrypted", "This PDF is password-protected. Remove the password and upload it again.")
        if doc.page_count == 0:
            raise ApiError(422, "pdf_unreadable", "This PDF has no pages.")
        if doc.page_count > max_pages:
            raise ApiError(422, "pdf_too_long", f"This PDF has more than {max_pages} pages. Upload only the results pages.")

        texts, ocr_pages = [], 0
        for page in doc:
            text = _page_rows(page)
            if len(text.strip()) < 40:  # almost no text: probably a scan -> OCR the page picture
                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                text = _ocr(img)
                ocr_pages += 1
            texts.append(text)
        method = "pdf_text" if ocr_pages == 0 else ("ocr" if ocr_pages == doc.page_count else "pdf_text+ocr")
        return "\n".join(texts), method, doc.page_count
    finally:
        doc.close()


# ---------------------------------------------------------------- public API
def extract_text(data: bytes, kind: str, config: dict):
    """Returns (text, method, pages). Raises ApiError with a friendly message on failure."""
    if kind == "pdf":
        # OCR is only needed for scans; check lazily so text PDFs work without Tesseract.
        text, method, pages = _extract_pdf_with_ocr_check(data, config)
    else:
        _configure_tesseract(config.get("TESSERACT_CMD"))
        try:
            img = Image.open(io.BytesIO(data))
            img.load()
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError):
            raise ApiError(422, "image_unreadable", "This image is damaged or too large to read.")
        text, method, pages = _ocr(img), "ocr", 1
    if len(text.strip()) < 10:
        raise ApiError(422, "no_text_found", "No readable text was found. Try a clearer file or use manual entry.")
    return text, method, pages


def _extract_pdf_with_ocr_check(data, config):
    if config.get("TESSERACT_CMD"):
        pytesseract.pytesseract.tesseract_cmd = config["TESSERACT_CMD"]
    return _extract_pdf(data, config["MAX_PDF_PAGES"])
