"""Builds the PASS / FAIL / SKIPPED report (HTML, CSV, Markdown, JSON) after the test run."""
import csv
import html
import json
import re
from datetime import datetime
from pathlib import Path

from .catalog import CASES

_JWT_RX = re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]*")
_URI_RX = re.compile(r"mongodb(?:\+srv)?://[^\s'\"]+")
_SECRET_RX = re.compile(r"(secret|password|token)(['\"]?\s*[:=]\s*['\"]?)([^\s'\",}]{6,})", re.I)


def scrub(text, limit=700):
    """Remove anything that looks like a token, Mongo URI or secret from text shown in the report."""
    text = _JWT_RX.sub("<jwt-hidden>", str(text))
    text = _URI_RX.sub("<mongodb-uri-hidden>", text)
    text = _SECRET_RX.sub(lambda m: m.group(1) + m.group(2) + "<hidden>", text)
    text = " ".join(text.split())
    return text if len(text) <= limit else text[:limit] + " ..."


_RANK = {"FAIL": 3, "SKIPPED": 2, "PASS": 1}


def merge(results, case_id, status, actual, error, node, seconds):
    old = results.get(case_id)
    if old and _RANK[old["status"]] >= _RANK[status]:
        return
    results[case_id] = {"status": status, "actual": actual, "error": error, "test": node,
                        "seconds": round(seconds, 2)}


def build_rows(results):
    rows = []
    for cid, c in CASES.items():
        r = results.get(cid)
        rows.append({**c,
                     "actual": r["actual"] if r else "",
                     "status": r["status"] if r else "NOT RUN",
                     "error": r["error"] if r else "",
                     "test": r["test"] if r else "",
                     "seconds": r["seconds"] if r else ""})
    return rows


def write_reports(results, mode, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    rows = build_rows(results)
    counts = {k: sum(1 for r in rows if r["status"] == k) for k in ("PASS", "FAIL", "SKIPPED", "NOT RUN")}
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    meta = {"generated": stamp, "database_mode": mode, "counts": counts, "total": len(rows)}

    (out / "test_results.json").write_text(json.dumps({"meta": meta, "rows": rows}, indent=2), encoding="utf-8")

    cols = ["id", "endpoint", "case", "expected", "actual", "status", "error"]
    heads = ["ID", "API endpoint", "Test case", "Expected result", "Actual result", "PASS/FAIL", "Error details"]
    with open(out / "test_report.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(heads)
        for r in rows:
            w.writerow([r[c] for c in cols])

    md = [f"# HealthDecode API test report", "",
          f"Generated: {stamp}  ", f"Database: {mode}  ",
          f"Result: **{counts['PASS']} passed, {counts['FAIL']} failed, {counts['SKIPPED']} skipped, "
          f"{counts['NOT RUN']} not run** (of {len(rows)})", "",
          "| ID | API endpoint | Test case | Expected result | Actual result | Status | Error details |",
          "|---|---|---|---|---|---|---|"]
    esc = lambda s: str(s).replace("|", "\\|")
    for r in rows:
        md.append("| " + " | ".join(esc(r[c]) for c in cols) + " |")
    (out / "test_report.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    colour = {"PASS": "#d9f2e0", "FAIL": "#f8d7da", "SKIPPED": "#fff3cd", "NOT RUN": "#e9ecef"}
    body = []
    for r in rows:
        body.append(
            f"<tr style='background:{colour[r['status']]}'>" +
            "".join(f"<td>{html.escape(str(r[c]))}</td>" for c in cols[:5]) +
            f"<td><b>{r['status']}</b></td><td>{html.escape(str(r['error']))}</td></tr>")
    page = f"""<!doctype html><html><head><meta charset="utf-8"><title>HealthDecode API test report</title>
<style>body{{font-family:Segoe UI,Arial,sans-serif;margin:24px;color:#1b2b2b}}
table{{border-collapse:collapse;width:100%;font-size:13px}}th,td{{border:1px solid #c9d3d3;padding:6px 8px;vertical-align:top}}
th{{background:#0f766e;color:#fff;text-align:left;position:sticky;top:0}}.box{{display:inline-block;padding:8px 16px;margin:0 8px 12px 0;border-radius:6px;font-weight:600}}</style></head><body>
<h1>HealthDecode API test report</h1>
<p>Generated: {stamp} &middot; Database: {html.escape(mode)}</p>
<div class="box" style="background:#d9f2e0">PASS: {counts['PASS']}</div><div class="box" style="background:#f8d7da">FAIL: {counts['FAIL']}</div>
<div class="box" style="background:#fff3cd">SKIPPED: {counts['SKIPPED']}</div><div class="box" style="background:#e9ecef">NOT RUN: {counts['NOT RUN']}</div>
<table><tr><th>ID</th>{''.join(f'<th>{h}</th>' for h in heads[1:])}</tr>{''.join(body)}</table></body></html>"""
    (out / "test_report.html").write_text(page, encoding="utf-8")
    return counts
