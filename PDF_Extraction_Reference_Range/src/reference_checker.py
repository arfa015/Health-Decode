"""Reference range comparison module for HealthDecode (Member 4).

Compares validated numeric test values against reference ranges printed on the report.
Never invents reference ranges or units.
"""

import re
from typing import Any, Dict, List, Optional


STATUS_BELOW = "BELOW RANGE"
STATUS_WITHIN = "WITHIN RANGE"
STATUS_ABOVE = "ABOVE RANGE"
STATUS_UNKNOWN = "UNKNOWN"


def check_reference_range(
    numeric_value: Optional[float],
    reference_range: Optional[str],
    is_valid_value: bool = True,
) -> tuple[str, List[str]]:
    """Compare a numeric test value against a printed reference range.

    Supports:
        - Closed ranges: '13.0 - 17.0', '70 to 99', '0.7–1.3'
        - Inequalities: '< 200', '<= 200', '> 40', '>= 40'

    Returns:
        (status, warnings)
    """
    warnings: List[str] = []

    if not is_valid_value or numeric_value is None:
        return STATUS_UNKNOWN, warnings

    if not reference_range or not str(reference_range).strip():
        return STATUS_UNKNOWN, warnings

    ref_text = str(reference_range).strip()

    # 1. Closed range: "low - high" or "low to high"
    range_match = re.fullmatch(
        r"(\d+(?:\.\d+)?)\s*(?:-|to|–|—)\s*(\d+(?:\.\d+)?)",
        ref_text,
        re.IGNORECASE,
    )
    if range_match:
        low = float(range_match.group(1))
        high = float(range_match.group(2))
        if low > high:
            warnings.append(
                f"Reference range '{ref_text}' has lower bound greater than upper bound."
            )
            return STATUS_UNKNOWN, warnings

        if numeric_value < low:
            return STATUS_BELOW, warnings
        if numeric_value > high:
            return STATUS_ABOVE, warnings
        return STATUS_WITHIN, warnings

    # 2. Inequality: "< 200", "<= 200", "> 40", ">= 40"
    ineq_match = re.fullmatch(r"(<=|>=|<|>)\s*(\d+(?:\.\d+)?)", ref_text)
    if ineq_match:
        op = ineq_match.group(1)
        bound = float(ineq_match.group(2))

        if op == "<":
            return (STATUS_WITHIN if numeric_value < bound else STATUS_ABOVE), warnings
        if op == "<=":
            return (STATUS_WITHIN if numeric_value <= bound else STATUS_ABOVE), warnings
        if op == ">":
            return (STATUS_WITHIN if numeric_value > bound else STATUS_BELOW), warnings
        if op == ">=":
            return (STATUS_WITHIN if numeric_value >= bound else STATUS_BELOW), warnings

    warnings.append(f"Reference range '{ref_text}' could not be parsed automatically.")
    return STATUS_UNKNOWN, warnings


def evaluate_test_status(record: Dict[str, Any]) -> Dict[str, Any]:
    """Evaluate a validated test record against its reference range and report flag."""
    status, range_warnings = check_reference_range(
        numeric_value=record.get("numeric_value"),
        reference_range=record.get("reference_range"),
        is_valid_value=bool(record.get("is_valid_value")),
    )

    warnings = list(record.get("validation_warnings", []))
    warnings.extend(range_warnings)
    needs_verification = bool(record.get("needs_manual_verification")) or bool(range_warnings)

    report_flag = (record.get("report_flag") or "").upper()
    if report_flag in {"H", "HIGH"} and status == STATUS_BELOW:
        warnings.append("Report flag indicates HIGH, which conflicts with the calculated status.")
        needs_verification = True
    elif report_flag in {"L", "LOW"} and status == STATUS_ABOVE:
        warnings.append("Report flag indicates LOW, which conflicts with the calculated status.")
        needs_verification = True

    updated = dict(record)
    updated["status"] = status
    updated["validation_warnings"] = warnings
    updated["needs_manual_verification"] = needs_verification
    return updated
