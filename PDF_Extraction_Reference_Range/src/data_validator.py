"""Data validation module for HealthDecode (Member 4).

Validates extracted laboratory test values, units, and reference ranges,
and flags missing, invalid, or uncertain entries for manual verification.
"""

import re
from typing import Any, Dict, List, Optional, Set


MISSING_TOKENS = {"", "n/a", "na", "null", "none", "missing", "pending", "-", "--"}
UNCERTAIN_MARKERS = ("?", "~", "approx", "est", "unclear")


def _parse_numeric_value(raw_value: Optional[str]) -> tuple[Optional[float], List[str], bool]:
    """Validate and parse raw_value into a float when reliable.

    Returns:
        (numeric_value, warnings, needs_manual_verification)
    """
    warnings: List[str] = []

    if raw_value is None:
        warnings.append("Test value is missing.")
        return None, warnings, True

    cleaned = str(raw_value).strip()
    lowered = cleaned.lower()

    if lowered in MISSING_TOKENS:
        warnings.append(f"Test value is missing or unavailable ('{cleaned}').")
        return None, warnings, True

    if any(marker in lowered for marker in UNCERTAIN_MARKERS):
        warnings.append(
            f"Test value '{cleaned}' contains uncertainty markers and requires manual verification."
        )
        return None, warnings, True

    # Remove thousands separators (e.g., "240,000" -> "240000").
    normalized = cleaned.replace(",", "")

    if not re.fullmatch(r"[-+]?\d+(?:\.\d+)?", normalized):
        warnings.append(
            f"Test value '{cleaned}' is not a valid number and requires manual verification."
        )
        return None, warnings, True

    value = float(normalized)
    if value < 0:
        warnings.append(
            f"Test value '{cleaned}' is negative, which is unusual and requires manual verification."
        )
        return value, warnings, True

    return value, warnings, False


def validate_test_record(
    record: Dict[str, Any],
    low_confidence_words: Optional[Set[str]] = None,
) -> Dict[str, Any]:
    """Validate a single extracted test record while preserving original fields.

    Args:
        record: Dictionary from extract_medical_data().
        low_confidence_words: Optional set of lowercase words flagged by OCR.

    Returns:
        A new dictionary with original fields plus validation metadata.
    """
    warnings: List[str] = []
    needs_verification = False

    test_name = (record.get("test_name") or "").strip()
    raw_value = record.get("raw_value")
    unit = record.get("unit")
    reference_range = record.get("reference_range")

    if not test_name:
        warnings.append("Test name is missing.")
        needs_verification = True

    numeric_value, val_warnings, val_needs_verify = _parse_numeric_value(raw_value)
    warnings.extend(val_warnings)
    if val_needs_verify:
        needs_verification = True

    if not unit or not str(unit).strip():
        warnings.append("Unit is missing from the report; verify against original document.")
        needs_verification = True

    if not reference_range or not str(reference_range).strip():
        warnings.append(
            "Reference range is missing from the report; status cannot be determined."
        )
        needs_verification = True

    if low_confidence_words:
        tokens_to_check = [
            str(test_name).lower(),
            str(raw_value or "").lower(),
            str(unit or "").lower(),
        ]
        for token in tokens_to_check:
            for part in token.split():
                if part in low_confidence_words:
                    warnings.append(
                        f"OCR reported low confidence for '{part}'; manual verification recommended."
                    )
                    needs_verification = True

    validated = dict(record)
    validated["numeric_value"] = numeric_value
    validated["is_valid_value"] = numeric_value is not None and not val_needs_verify
    validated["needs_manual_verification"] = needs_verification
    validated["validation_warnings"] = warnings
    return validated


def validate_extracted_data(
    records: List[Dict[str, Any]],
    low_confidence_words: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """Validate a list of extracted laboratory test records."""
    low_conf_set: Set[str] = set()
    if low_confidence_words:
        for item in low_confidence_words:
            word = str(item.get("word", "")).strip().lower()
            if word:
                low_conf_set.add(word)

    return [validate_test_record(record, low_conf_set) for record in records]
