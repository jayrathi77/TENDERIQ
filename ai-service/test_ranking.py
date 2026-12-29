from ranking import rank
from rag import Evidence, from_hits


def test_exact_clause_and_alias():
    hits = [{"id": "a", "excerpt": "EMD clause 4.1"},
            {"id": "b", "excerpt": "Earnest Money Deposit clause 4.12"}]
    assert rank("EMD clause 4.12", hits, 1) == hits[1:]
    assert rank("deadline", [], 3) == []


def test_private_by_default(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    def forbid(*args):
        raise AssertionError("external request")
    monkeypatch.setattr("rag.generate", forbid)
    data = from_hits(Evidence(question="EMD", hits=[{"id": "x", "excerpt": "EMD paid"}]))
    assert data["data"]["text"].startswith("Search-only")
