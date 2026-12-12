"""PDF / image upload and text extraction (POST /api/reports/extract and /api/reports/upload)."""
import pytest

from api_tests.helpers import (SAMPLE_LINES, error_code, make_encrypted_pdf, make_image, make_scanned_pdf,
                               make_text_pdf, upload)

UPLOAD = "/api/reports/upload"
EXTRACT = "/api/reports/extract"


@pytest.mark.case("T045")
def test_upload_text_pdf(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(), "panel.pdf")
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    assert rep["extraction_method"] == "pdf_text" and rep["source"] == "upload" and rep["file_type"] == "pdf"
    by_key = {x["test_key"]: x for x in rep["results"]}
    assert by_key["hemoglobin"]["value"] == 10.5 and by_key["hemoglobin"]["status"] == "low"
    assert by_key["hemoglobin"]["ref_source"] == "report"
    assert by_key["glucose"]["status"] == "normal"
    assert by_key["platelets"]["value"] == 250000 and by_key["platelets"]["status"] == "normal"
    assert by_key["cholesterol"]["status"] == "high"
    assert rep["summary"] == {"total": 4, "normal": 2, "low": 1, "high": 1, "unknown": 0, "needs_review": 2}
    # the report really was saved
    assert client.get(f"/api/reports/{rep['id']}", headers=headers).status_code == 200


def _assert_ocr_report(response):
    assert response.status_code == 201, response.get_json()
    rep = response.get_json()["report"]
    assert rep["extraction_method"] == "ocr"
    keys = {x["test_key"] for x in rep["results"]}
    found = {"hemoglobin", "glucose", "platelets", "cholesterol"} & keys
    assert len(found) >= 3, f"OCR recognised only {sorted(keys)}"


@pytest.mark.case("T046")
def test_upload_png_ocr(client, auth, ocr_ready):
    headers, _ = auth
    _assert_ocr_report(upload(client, headers, make_image(fmt="PNG"), "scan.png"))


@pytest.mark.case("T047")
def test_upload_jpg_ocr(client, auth, ocr_ready):
    headers, _ = auth
    r = upload(client, headers, make_image(fmt="JPEG"), "scan.jpg")
    _assert_ocr_report(r)
    assert r.get_json()["report"]["file_type"] == "jpg"


@pytest.mark.case("T048")
def test_upload_scanned_pdf_uses_ocr(client, auth, ocr_ready):
    headers, _ = auth
    _assert_ocr_report(upload(client, headers, make_scanned_pdf(), "scanned.pdf"))


@pytest.mark.case("T049")
def test_upload_title_and_sex(client, auth):
    headers, _ = auth
    lines = ["Haemoglobin 12.5 g/dL", "Glucose 90 mg/dL", "Total Cholesterol 150 mg/dL"]
    r = upload(client, headers, make_text_pdf(lines), "my-panel.pdf", title="My Panel", sex="male")
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    assert rep["title"] == "My Panel" and rep["sex"] == "male" and rep["file_name"] == "my-panel.pdf"
    hb = next(x for x in rep["results"] if x["test_key"] == "hemoglobin")
    assert hb["status"] == "low"          # 12.5 is below the default MALE range (13-17)
    default = upload(client, headers, make_text_pdf(lines), "plain.pdf").get_json()["report"]
    assert default["title"] == "plain" and default["sex"] is None


@pytest.mark.case("T050")
def test_extract_returns_items_and_saves_nothing(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(), "panel.pdf", path=EXTRACT)
    assert r.status_code == 200, r.get_json()
    body = r.get_json()
    assert body["extraction_method"] == "pdf_text" and body["pages"] == 1
    assert {i["name"] for i in body["items"]} >= {"Haemoglobin", "Platelet count"}
    for item in body["items"]:
        assert set(item) == {"name", "value", "unit", "ref_low", "ref_high"}
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 0


@pytest.mark.case("T051")
def test_extract_edit_then_save(client, auth):
    headers, _ = auth
    items = upload(client, headers, make_text_pdf(), "panel.pdf", path=EXTRACT).get_json()["items"]
    hb = next(i for i in items if i["name"] == "Haemoglobin")
    hb["value"] = 13.1                                            # user corrects a value
    r = client.post("/api/reports", json={"items": items, "source": "upload", "file_name": "panel.pdf"}, headers=headers)
    assert r.status_code == 201, r.get_json()
    rep = r.get_json()["report"]
    saved = next(x for x in rep["results"] if x["test_key"] == "hemoglobin")
    assert saved["value"] == 13.1 and saved["status"] == "normal" and rep["source"] == "upload"
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 1


@pytest.mark.case("T052")
def test_upload_without_file(client, auth):
    headers, _ = auth
    for path in (UPLOAD, EXTRACT):
        r = client.post(path, data={}, headers=headers, content_type="multipart/form-data")
        assert r.status_code == 400 and error_code(r) == "file_required", path


@pytest.mark.case("T053")
def test_upload_wrong_extension(client, auth):
    headers, _ = auth
    for name in ("notes.txt", "report.docx", "archive.zip", "noextension"):
        r = upload(client, headers, b"just some text", name)
        assert r.status_code in (400, 415), name
        assert error_code(r) in ("unsupported_file_type", "invalid_file"), name
    assert error_code(upload(client, headers, b"hello", "notes.txt")) == "unsupported_file_type"


@pytest.mark.case("T054")
def test_upload_content_extension_mismatch(client, auth):
    headers, _ = auth
    cases = [(b"MZ\x90\x00 pretend executable", "virus.pdf"),
             (make_image(), "photo.pdf"),
             (make_text_pdf(), "scan.png"),
             (b"plain text pretending", "fake.jpg")]
    for data, name in cases:
        r = upload(client, headers, data, name)
        assert r.status_code == 415 and error_code(r) == "file_content_mismatch", name


@pytest.mark.case("T055")
def test_upload_empty_file(client, auth):
    headers, _ = auth
    r = upload(client, headers, b"", "empty.pdf")
    assert r.status_code == 400 and error_code(r) == "empty_file"


@pytest.mark.case("T056")
def test_upload_corrupt_pdf(client, auth):
    headers, _ = auth
    r = upload(client, headers, b"%PDF-1.4 broken broken", "broken.pdf")
    assert r.status_code == 422 and error_code(r) == "pdf_unreadable"


@pytest.mark.case("T057")
def test_upload_encrypted_pdf(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_encrypted_pdf(), "locked.pdf")
    assert r.status_code == 422 and error_code(r) == "pdf_encrypted"


@pytest.mark.case("T058")
def test_upload_pdf_too_many_pages(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(pages=11), "long.pdf")
    assert r.status_code == 422 and error_code(r) == "pdf_too_long"
    ok = upload(client, headers, make_text_pdf(pages=10), "ten.pdf")
    assert ok.status_code == 201, ok.get_json()          # boundary: exactly 10 pages is allowed


@pytest.mark.case("T059")
def test_upload_over_10mb(client, auth):
    headers, _ = auth
    big = b"%PDF-" + b"0" * (11 * 1024 * 1024)
    r = upload(client, headers, big, "big.pdf")
    assert r.status_code == 413 and error_code(r) == "file_too_large"


@pytest.mark.case("T060")
def test_upload_pdf_without_known_tests(client, auth):
    headers, _ = auth
    pdf = make_text_pdf(["Hello world this is a letter", "Nothing medical in here at all"])
    for path in (UPLOAD, EXTRACT):
        r = upload(client, headers, pdf, "letter.pdf", path=path)
        assert r.status_code == 422 and error_code(r) == "no_tests_found", path
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 0


@pytest.mark.case("T061")
def test_upload_image_when_tesseract_missing(client, auth, monkeypatch):
    import pytesseract
    headers, _ = auth

    def missing():
        raise pytesseract.TesseractNotFoundError()

    monkeypatch.setattr(pytesseract, "get_tesseract_version", missing)
    r = upload(client, headers, make_image(), "scan.png")
    assert r.status_code == 503 and error_code(r) == "ocr_unavailable"


@pytest.mark.case("T062")
def test_upload_requires_token(client):
    for path in (UPLOAD, EXTRACT):
        r = upload(client, {}, make_text_pdf(), "panel.pdf", path=path)
        assert r.status_code == 401 and error_code(r) == "token_missing", path


@pytest.mark.case("T063")
def test_upload_invalid_sex(client, auth):
    headers, _ = auth
    r = upload(client, headers, make_text_pdf(), "panel.pdf", sex="other")
    assert r.status_code == 400 and error_code(r) == "validation_error"
