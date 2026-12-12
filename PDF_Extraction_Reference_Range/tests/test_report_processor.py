"""Comprehensive tests for HealthDecode Member 4 module."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.data_extractor import extract_medical_data
from src.data_validator import validate_extracted_data
from src.explanation_engine import ExplanationEngine
from src.reference_checker import (
    STATUS_ABOVE,
    STATUS_BELOW,
    STATUS_UNKNOWN,
    STATUS_WITHIN,
    check_reference_range,
    evaluate_test_status,
)
from src.report_processor import process_medical_report


class TestReportProcessor(unittest.TestCase):
    def test_sample_lab_report_end_to_end(self) -> None:
        result = process_medical_report(
            str(PROJECT_ROOT / "sample_reports" / "sample_lab_report.pdf")
        )

        # Must be cleanly JSON-serializable.
        serialized = json.dumps(result)
        self.assertIsInstance(serialized, str)

        self.assertTrue(result["success"])
        self.assertEqual(result["extraction_method"], "pymupdf_text")
        self.assertEqual(result["summary"]["total_tests"], 7)
        self.assertEqual(result["summary"]["within_range"], 4)
        self.assertEqual(result["summary"]["below_range"], 1)
        self.assertEqual(result["summary"]["above_range"], 2)
        self.assertEqual(result["summary"]["unknown"], 0)

        by_name = {item["test_name"]: item for item in result["tests"]}
        self.assertEqual(by_name["Hemoglobin"]["status"], STATUS_BELOW)
        self.assertEqual(by_name["Hemoglobin"]["unit"], "g/dL")
        self.assertEqual(by_name["Total Cholesterol"]["status"], STATUS_WITHIN)
        self.assertEqual(by_name["TSH"]["status"], STATUS_ABOVE)
        self.assertIn("pituitary gland", by_name["TSH"]["explanation"])

    def test_edge_cases_report_missing_invalid_uncertain(self) -> None:
        result = process_medical_report(
            str(PROJECT_ROOT / "sample_reports" / "sample_edge_cases_report.pdf")
        )
        self.assertTrue(result["success"])

        by_name = {item["test_name"]: item for item in result["tests"]}

        # Inequality > 40 and < 100 with flags
        self.assertEqual(by_name["HDL Cholesterol"]["status"], STATUS_BELOW)
        self.assertEqual(by_name["HDL Cholesterol"]["report_flag"], "L")
        self.assertEqual(by_name["LDL Cholesterol"]["status"], STATUS_ABOVE)
        self.assertEqual(by_name["LDL Cholesterol"]["report_flag"], "H")

        # Missing reference range -> UNKNOWN + manual verification
        self.assertEqual(by_name["Vitamin D"]["status"], STATUS_UNKNOWN)
        self.assertTrue(by_name["Vitamin D"]["needs_manual_verification"])

        # Uncertain value "12.?" -> UNKNOWN + manual verification, raw value preserved
        self.assertEqual(by_name["Hemoglobin"]["value"], "12.?")
        self.assertEqual(by_name["Hemoglobin"]["status"], STATUS_UNKNOWN)
        self.assertTrue(by_name["Hemoglobin"]["needs_manual_verification"])

        # Missing value "N/A" -> UNKNOWN + manual verification
        self.assertEqual(by_name["Serum Creatinine"]["value"], "N/A")
        self.assertEqual(by_name["Serum Creatinine"]["status"], STATUS_UNKNOWN)
        self.assertTrue(by_name["Serum Creatinine"]["needs_manual_verification"])

        # Missing unit -> still checks range, but flags manual verification
        self.assertEqual(by_name["Sodium"]["status"], STATUS_WITHIN)
        self.assertTrue(by_name["Sodium"]["needs_manual_verification"])

    def test_scanned_pdf_ocr_fallback_and_low_confidence(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            blank_pdf = Path(tmpdir) / "scanned.pdf"
            doc = pymupdf.open()
            doc.new_page()  # No embedded text -> triggers OCR fallback
            doc.save(blank_pdf)
            doc.close()

            mock_ocr = {
                "text": "Hemoglobin 11.8 g/dL 13.0 - 17.0\nTSH 2.5 mIU/L 0.4 - 4.0",
                "average_confidence": 72.0,
                "low_confidence_words": [{"word": "11.8", "confidence": 45.0}],
                "warnings": ["Page 1: 1 word(s) had low OCR confidence (<60.0%)."],
            }

            with patch(
                "src.report_processor.extract_text_from_scanned_pdf",
                return_value=mock_ocr,
            ):
                result = process_medical_report(str(blank_pdf))

            self.assertTrue(result["success"])
            self.assertEqual(result["extraction_method"], "tesseract_ocr_scanned_pdf")
            self.assertEqual(result["ocr_confidence"], 72.0)
            self.assertEqual(result["summary"]["total_tests"], 2)

            by_name = {item["test_name"]: item for item in result["tests"]}
            self.assertTrue(by_name["Hemoglobin"]["needs_manual_verification"])
            self.assertFalse(by_name["TSH"]["needs_manual_verification"])

    def test_scanned_pdf_when_tesseract_missing_returns_error_json(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            blank_pdf = Path(tmpdir) / "scanned.pdf"
            doc = pymupdf.open()
            doc.new_page()
            doc.save(blank_pdf)
            doc.close()

            with patch(
                "src.report_processor.extract_text_from_scanned_pdf",
                side_effect=RuntimeError("Tesseract OCR executable was not found."),
            ):
                result = process_medical_report(str(blank_pdf))

            self.assertFalse(result["success"])
            self.assertEqual(result["extraction_method"], "tesseract_ocr_scanned_pdf")
            self.assertTrue(any("Tesseract" in w for w in result["warnings"]))

    def test_image_report_ocr(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            img_path = Path(tmpdir) / "report.png"
            img_path.write_bytes(b"fake-png-bytes")

            mock_ocr = {
                "text": "Fasting Blood Glucose | 92 | mg/dL | 70 - 99",
                "average_confidence": 91.0,
                "low_confidence_words": [],
                "warnings": [],
            }
            with patch("src.report_processor.extract_text_from_image", return_value=mock_ocr):
                result = process_medical_report(str(img_path))

            self.assertTrue(result["success"])
            self.assertEqual(result["extraction_method"], "tesseract_ocr_image")
            self.assertEqual(result["tests"][0]["status"], STATUS_WITHIN)

    def test_missing_or_unsupported_file(self) -> None:
        with self.assertRaises(FileNotFoundError):
            process_medical_report("sample_reports/does_not_exist.pdf")

        with tempfile.TemporaryDirectory() as tmpdir:
            bad_file = Path(tmpdir) / "notes.txt"
            bad_file.write_text("hello", encoding="utf-8")
            with self.assertRaises(ValueError):
                process_medical_report(str(bad_file))


class TestUnitComponents(unittest.TestCase):
    def test_data_extractor_layouts(self) -> None:
        raw = (
            "Hemoglobin: 14.2 g/dL (Ref: 13.0 - 17.0)\n"
            "TSH | 5.1 | mIU/L | 0.4 - 4.0 | HIGH\n"
            "Platelet Count 250000 cells/uL 150000 - 450000\n"
        )
        records = extract_medical_data(raw)
        self.assertEqual(len(records), 3)
        self.assertEqual(records[0]["test_name"], "Hemoglobin")
        self.assertEqual(records[1]["report_flag"], "HIGH")
        self.assertEqual(records[2]["raw_value"], "250000")

    def test_validator_rejects_negative_and_uncertain(self) -> None:
        validated = validate_extracted_data(
            [
                {
                    "test_name": "Calcium",
                    "raw_value": "-2.5",
                    "unit": "mg/dL",
                    "reference_range": "8.5 - 10.5",
                },
                {
                    "test_name": "Potassium",
                    "raw_value": "~4.1",
                    "unit": "mEq/L",
                    "reference_range": "3.5 - 5.1",
                },
            ]
        )
        self.assertFalse(validated[0]["is_valid_value"])
        self.assertTrue(validated[0]["needs_manual_verification"])
        self.assertFalse(validated[1]["is_valid_value"])
        self.assertTrue(validated[1]["needs_manual_verification"])

    def test_reference_checker_inequalities_and_conflicts(self) -> None:
        status, _ = check_reference_range(200.0, "<= 200", is_valid_value=True)
        self.assertEqual(status, STATUS_WITHIN)

        status, _ = check_reference_range(40.0, ">= 40", is_valid_value=True)
        self.assertEqual(status, STATUS_WITHIN)

        status, warnings = check_reference_range(10.0, "100 - 50", is_valid_value=True)
        self.assertEqual(status, STATUS_UNKNOWN)
        self.assertTrue(len(warnings) > 0)

        evaluated = evaluate_test_status(
            {
                "test_name": "Hemoglobin",
                "numeric_value": 15.0,
                "reference_range": "13.0 - 17.0",
                "is_valid_value": True,
                "report_flag": "LOW",
                "validation_warnings": [],
                "needs_manual_verification": False,
            }
        )
        self.assertEqual(evaluated["status"], STATUS_WITHIN)

    def test_explanation_engine_aliases_and_fallback(self) -> None:
        engine = ExplanationEngine()
        hb_exp = engine.explain_test("Hb", STATUS_BELOW)
        self.assertIn("red blood cells", hb_exp.lower())

        unknown_exp = engine.explain_test("Custom Biomarker X", STATUS_UNKNOWN)
        self.assertIn("healthcare professional", unknown_exp.lower())


if __name__ == "__main__":
    unittest.main()
