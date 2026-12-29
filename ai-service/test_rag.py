from rag import answer, Answer


def test_search(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    hits = [{"id": "A", "excerpt": "text"}]
    assert answer("?", hits)["ids"] == ["A"]
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr("rag.generate", lambda *args: Answer(answer="bad", citations=[2]))
    assert not answer("?", hits)["ids"]
