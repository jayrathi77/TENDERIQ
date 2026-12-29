import pymupdf
from documents import extract, process_pdf


def test_pdf():
    with pymupdf.open() as d:
        d.new_page()
        assert process_pdf(d.tobytes()).status_code == 422
        d.new_page().insert_text((80, 80), "Tender A")
        assert extract(d.tobytes()) == ["", "Tender A"]
    assert process_pdf(b"%PDF-broken").status_code == 422
