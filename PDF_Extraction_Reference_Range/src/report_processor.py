"""Main integration module for HealthDecode Member 4.

Provides process_medical_report(pdf_path), which coordinates:
1. PDF text extraction (PyMuPDF) or OCR fallback (Tesseract + Pillow)
2. Medical test data extraction
3. Data validation
4. Reference range checking
5. Simple educational explanations
6. Clean, structured JSON-compatible output
"""

import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

# Support both `from src.report_processor import ...` and direct script execution.
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.data_extractor import extract_medical_data
from src.data_validator import validate_extracted_data
from src.explanation_engine import ExplanationEngine
from src.ocr_extractor import extract_text_from_image, extract_text_from_scanned_pdf
from src.pdf_extractor import extract_text_from_pdf
from src.reference_checker import (
    STATUS_ABOVE,
    STATUS_BELOW,
    STATUS_UNKNOWN,
    STATUS_WITHIN,
    evaluate_test_status,
)


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"}
MIN_TEXT_LENGTH_FOR_PDF = 20


def process_medical_report(
    pdf_path: str,
    glossary_path: Optional[str] = None,
    tesseract_cmd: Optional[str] = None,
) -> Dict[str, Any]:
    """Process a medical laboratory report (PDF or image) and return structured JSON data.

    Args:
        pdf_path: Path to the uploaded PDF (text-based or scanned) or image report.
        glossary_path: Optional custom path to medical_glossary.json.
        tesseract_cmd: Optional explicit path to tesseract.exe for OCR.

    Returns:
        JSON-serializable dictionary containing extracted tests, statuses,
        educational explanations, summary counts, and verification warnings.
    """
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"Report file not found: {pdf_path}")

    engine = ExplanationEngine(glossary_path=glossary_path)
    report_warnings: List[str] = []
    low_conf_words: List[Dict[str, Any]] = []
    ocr_confidence: Optional[float] = None
    extraction_method = "pymupdf_text"
    raw_text = ""

    suffix = path.suffix.lower()

    if suffix in IMAGE_EXTENSIONS:
        extraction_method = "tesseract_ocr_image"
        try:
            ocr_result = extract_text_from_image(str(path), tesseract_cmd=tesseract_cmd)
            raw_text = ocr_result["text"]
            ocr_confidence = ocr_result["average_confidence"]
            low_conf_words = ocr_result["low_confidence_words"]
            report_warnings.extend(ocr_result["warnings"])
        except RuntimeError as exc:
            return _error_response(
                source_file=str(path),
                extraction_method=extraction_method,
                warning=str(exc),
                disclaimer=engine.disclaimer,
            )
    elif suffix == ".pdf":
        raw_text = extract_text_from_pdf(str(path))
        if len(raw_text.strip()) < MIN_TEXT_LENGTH_FOR_PDF:
            extraction_method = "tesseract_ocr_scanned_pdf"
            report_warnings.append(
                "Little or no embedded PDF text found; falling back to Tesseract OCR."
            )
            try:
                ocr_result = extract_text_from_scanned_pdf(
                    str(path), tesseract_cmd=tesseract_cmd
                )
                raw_text = ocr_result["text"]
                ocr_confidence = ocr_result["average_confidence"]
                low_conf_words = ocr_result["low_confidence_words"]
                report_warnings.extend(ocr_result["warnings"])
            except RuntimeError as exc:
                return _error_response(
                    source_file=str(path),
                    extraction_method=extraction_method,
                    warning=str(exc),
                    disclaimer=engine.disclaimer,
                )
    else:
        raise ValueError(
            f"Unsupported file type '{suffix}'. Please provide a .pdf or image file."
        )

    extracted_records = extract_medical_data(raw_text)
    if not extracted_records:
        report_warnings.append(
            "No laboratory test rows could be extracted from the report."
        )

    validated_records = validate_extracted_data(
        extracted_records, low_confidence_words=low_conf_words
    )

    final_tests: List[Dict[str, Any]] = []
    counts = {
        "total_tests": 0,
        "within_range": 0,
        "below_range": 0,
        "above_range": 0,
        "unknown": 0,
        "manual_verification_required": 0,
    }

    for record in validated_records:
        evaluated = evaluate_test_status(record)
        status = evaluated["status"]
        explanation = engine.explain_test(evaluated["test_name"], status=status)

        test_item = {
            "test_name": evaluated["test_name"],
            "value": evaluated.get("raw_value"),
            "numeric_value": evaluated.get("numeric_value"),
            "unit": evaluated.get("unit"),
            "reference_range": evaluated.get("reference_range"),
            "report_flag": evaluated.get("report_flag"),
            "status": status,
            "explanation": explanation,
            "needs_manual_verification": evaluated["needs_manual_verification"],
            "verification_warnings": evaluated["validation_warnings"],
        }
        final_tests.append(test_item)

        counts["total_tests"] += 1
        if status == STATUS_WITHIN:
            counts["within_range"] += 1
        elif status == STATUS_BELOW:
            counts["below_range"] += 1
        elif status == STATUS_ABOVE:
            counts["above_range"] += 1
        elif status == STATUS_UNKNOWN:
            counts["unknown"] += 1

        if evaluated["needs_manual_verification"]:
            counts["manual_verification_required"] += 1

    return {
        "success": True,
        "source_file": str(path),
        "extraction_method": extraction_method,
        "ocr_confidence": ocr_confidence,
        "summary": counts,
        "tests": final_tests,
        "warnings": report_warnings,
        "disclaimer": engine.disclaimer,
    }


def _error_response(
    source_file: str,
    extraction_method: str,
    warning: str,
    disclaimer: str,
) -> Dict[str, Any]:
    """Return a structured JSON-compatible response when OCR or extraction cannot proceed."""
    return {
        "success": False,
        "source_file": source_file,
        "extraction_method": extraction_method,
        "ocr_confidence": None,
        "summary": {
            "total_tests": 0,
            "within_range": 0,
            "below_range": 0,
            "above_range": 0,
            "unknown": 0,
            "manual_verification_required": 0,
        },
        "tests": [],
        "warnings": [warning],
        "disclaimer": disclaimer,
    }


if __name__ == "__main__":
    sample_path = "sample_reports/sample_lab_report.pdf"
    result = process_medical_report(sample_path)
    print(json.dumps(result, indent=2))
