import base64
import pymupdf
from documents import packet, extract


def test_packet():
    files = []
    for name in ("Original", "Revision"):
        with pymupdf.open() as doc:
            doc.new_page().insert_text((60,60), name)
            files.append(base64.b64encode(doc.tobytes()).decode())
    data = packet(files)["data"]
    assert data["sizes"] == [1, 1]
    assert extract(base64.b64decode(data["pdf"])) == ["Original", "Revision"]
    assert packet(["invalid", "invalid"]).status_code == 422
