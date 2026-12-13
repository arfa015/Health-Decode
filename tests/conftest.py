import io
import os

import mongomock
import pytest

os.environ.setdefault("JWT_SECRET", "x" * 40)  # test-only secret

from app import create_app  # noqa: E402


@pytest.fixture()
def app():
    return create_app({"MONGO_CLIENT": mongomock.MongoClient(), "TESTING": True})


@pytest.fixture()
def client(app):
    return app.test_client()


def register_and_login(client, email="asha@example.com", password="Secret123", name="Asha Rao"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.get_json()
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.get_json()
    return r.get_json()


@pytest.fixture()
def auth(client):
    data = register_and_login(client)
    return {"Authorization": f"Bearer {data['token']}"}, data


# ---------- sample files (built on the fly so no binary files are needed) ----------
SAMPLE_LINES = [
    "Annual health panel",
    "Haemoglobin 10.5 g/dL 12.0 - 15.5",
    "Glucose (Fasting) 95 mg/dL 70 - 99",
    "Platelet Count 250,000 /uL 150000 - 450000",
    "Total Cholesterol 215 mg/dL < 200",
]


def make_text_pdf(lines=SAMPLE_LINES):
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page()
    y = 72
    for line in lines:
        page.insert_text((60, y), line, fontsize=12)
        y += 24
    data = doc.tobytes()
    doc.close()
    return data


def make_image(lines=SAMPLE_LINES, fmt="PNG"):
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("RGB", (1400, 80 + 60 * len(lines)), "white")
    d = ImageDraw.Draw(img)
    font = None
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",   # Linux
                 "/System/Library/Fonts/Supplemental/Arial.ttf",      # macOS
                 "C:/Windows/Fonts/arial.ttf"):                       # Windows
        try:
            font = ImageFont.truetype(path, 34)
            break
        except OSError:
            continue
    if font is None:
        font = ImageFont.load_default(size=34)
    for i, line in enumerate(lines):
        d.text((40, 40 + i * 60), line, fill="black", font=font)
    buf = io.BytesIO()
    img.save(buf, fmt)
    return buf.getvalue()


def make_scanned_pdf(lines=SAMPLE_LINES):
    """A PDF whose page is only a picture (no text layer) -> needs OCR."""
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page(width=842, height=400)
    page.insert_image(page.rect, stream=make_image(lines))
    data = doc.tobytes()
    doc.close()
    return data
