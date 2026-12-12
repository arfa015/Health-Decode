"""OCR extraction module for scanned PDFs and image reports (HealthDecode Member 4)."""

import os
import shutil
from pathlib import Path
from typing import Any, Dict, List, Optional

import pymupdf
import pytesseract
from PIL import Image, ImageOps


COMMON_WINDOWS_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


def configure_tesseract(tesseract_cmd: Optional[str] = None) -> str:
    """Locate and configure the Tesseract executable path.

    Args:
        tesseract_cmd: Optional explicit path to tesseract.exe.

    Returns:
        The resolved path to the Tesseract executable.

    Raises:
        RuntimeError: If Tesseract is not installed or cannot be found.
    """
    candidates: List[str] = []
    if tesseract_cmd:
        candidates.append(tesseract_cmd)

    env_cmd = os.environ.get("TESSERACT_CMD")
    if env_cmd:
        candidates.append(env_cmd)

    which_cmd = shutil.which("tesseract")
    if which_cmd:
        candidates.append(which_cmd)

    local_appdata = os.environ.get("LOCALAPPDATA")
    if local_appdata:
        candidates.append(os.path.join(local_appdata, "Programs", "Tesseract-OCR", "tesseract.exe"))

    candidates.extend(COMMON_WINDOWS_TESSERACT_PATHS)

    for candidate in candidates:
        if candidate and Path(candidate).exists():
            pytesseract.pytesseract.tesseract_cmd = candidate
            return candidate

    raise RuntimeError(
        "Tesseract OCR executable was not found. "
        "Please install Tesseract OCR (e.g., on Windows at "
        "'C:\\Program Files\\Tesseract-OCR\\tesseract.exe') or set TESSERACT_CMD."
    )


def _preprocess_image(image: Image.Image) -> Image.Image:
    """Convert image to grayscale and improve contrast for cleaner OCR."""
    grayscale = ImageOps.grayscale(image)
    return ImageOps.autocontrast(grayscale)


def _ocr_pil_image(image: Image.Image, confidence_threshold: float = 60.0) -> Dict[str, Any]:
    """Run Tesseract OCR on a PIL Image and collect confidence metrics."""
    processed = _preprocess_image(image)
    text = pytesseract.image_to_string(processed).strip()

    low_confidence_words: List[Dict[str, Any]] = []
    confidences: List[float] = []

    try:
        data = pytesseract.image_to_data(processed, output_type=pytesseract.Output.DICT)
        words = data.get("text", [])
        confs = data.get("conf", [])

        for word, raw_conf in zip(words, confs):
            cleaned_word = str(word).strip()
            if not cleaned_word:
                continue
            try:
                conf_val = float(raw_conf)
            except (TypeError, ValueError):
                continue

            if conf_val < 0:
                continue

            confidences.append(conf_val)
            if conf_val < confidence_threshold:
                low_confidence_words.append({"word": cleaned_word, "confidence": conf_val})
    except Exception:
        # Confidence metadata is helpful but should not crash OCR if unavailable.
        pass

    avg_conf = round(sum(confidences) / len(confidences), 2) if confidences else None
    warnings: List[str] = []

    if not text:
        warnings.append("OCR produced empty text; the scan may be blank or unreadable.")
    elif avg_conf is not None and avg_conf < confidence_threshold:
        warnings.append(
            f"Low overall OCR confidence ({avg_conf}%). Manual verification is recommended."
        )
    elif low_confidence_words:
        warnings.append(
            f"{len(low_confidence_words)} word(s) had low OCR confidence (<{confidence_threshold}%)."
        )

    return {
        "text": text,
        "average_confidence": avg_conf,
        "low_confidence_words": low_confidence_words,
        "warnings": warnings,
    }


def extract_text_from_image(
    image_path: str, tesseract_cmd: Optional[str] = None
) -> Dict[str, Any]:
    """Extract text from a scanned report image using Pillow and Tesseract.

    Args:
        image_path: Path to an image file (e.g., PNG, JPG, TIFF).
        tesseract_cmd: Optional explicit path to tesseract executable.

    Returns:
        Dictionary containing extracted text, confidence info, and warnings.
    """
    path = Path(image_path)
    if not path.exists():
        raise FileNotFoundError(f"Image file not found: {image_path}")

    configure_tesseract(tesseract_cmd)

    with Image.open(path) as img:
        return _ocr_pil_image(img)


def extract_text_from_scanned_pdf(
    pdf_path: str, dpi: int = 300, tesseract_cmd: Optional[str] = None
) -> Dict[str, Any]:
    """Render each page of a scanned PDF to an image and run Tesseract OCR.

    Args:
        pdf_path: Path to the scanned PDF file.
        dpi: Resolution used when rendering PDF pages to images.
        tesseract_cmd: Optional explicit path to tesseract executable.

    Returns:
        Dictionary with combined text, average confidence, low-confidence words, and warnings.
    """
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    configure_tesseract(tesseract_cmd)

    page_texts: List[str] = []
    all_low_conf_words: List[Dict[str, Any]] = []
    page_confidences: List[float] = []
    warnings: List[str] = []

    zoom = dpi / 72.0
    matrix = pymupdf.Matrix(zoom, zoom)

    with pymupdf.open(path) as doc:
        for page_index, page in enumerate(doc, start=1):
            pix = page.get_pixmap(matrix=matrix)
            mode = "RGBA" if pix.alpha else "RGB"
            img = Image.frombytes(mode, [pix.width, pix.height], pix.samples)

            page_result = _ocr_pil_image(img)
            page_texts.append(page_result["text"])
            all_low_conf_words.extend(page_result["low_confidence_words"])

            if page_result["average_confidence"] is not None:
                page_confidences.append(page_result["average_confidence"])

            for warning in page_result["warnings"]:
                warnings.append(f"Page {page_index}: {warning}")

    avg_conf = (
        round(sum(page_confidences) / len(page_confidences), 2)
        if page_confidences
        else None
    )

    return {
        "text": "\n".join(t for t in page_texts if t).strip(),
        "average_confidence": avg_conf,
        "low_confidence_words": all_low_conf_words,
        "warnings": warnings,
    }
