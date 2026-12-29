from pathlib import Path
import pytest
from documents import extract


def test_scanned_page(monkeypatch):
    root = Path(__file__).resolve().parents[1]
    data = root / ".models/tessdata"
    if not (data / "eng.traineddata").is_file():
        pytest.skip("Requires English OCR data")
    raw = (root / "samples/portfolio/solar-scan.pdf").read_bytes()
    monkeypatch.setenv("TESSDATA_PREFIX", str(data))
    monkeypatch.setenv("TENDER_OCR_LANGUAGE", "english")
    monkeypatch.setenv("TENDER_OCR_MAX_PAGES", "0")
    assert extract(raw) == [""]
    monkeypatch.setenv("TENDER_OCR_MAX_PAGES", "1")
    assert "Solar Installation" in extract(raw)[0]
