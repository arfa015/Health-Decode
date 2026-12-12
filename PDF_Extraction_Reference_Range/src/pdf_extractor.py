"""Simple PDF text extraction module for HealthDecode (Member 4)."""

from pathlib import Path
import pymupdf


def extract_text_from_pdf(pdf_path: str) -> str:
    """Extract and return all text from a PDF file.

    Args:
        pdf_path: Path to the PDF file.

    Returns:
        A single string containing the text from every page.
    """
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    pages_text = []

    with pymupdf.open(path) as doc:
        for page in doc:
            pages_text.append(page.get_text("text"))

    return "\n".join(pages_text).strip()


if __name__ == "__main__":
    sample_pdf = "sample_reports/sample_lab_report.pdf"
    extracted = extract_text_from_pdf(sample_pdf)
    print("=== Extracted PDF Text ===")
    print(extracted)
