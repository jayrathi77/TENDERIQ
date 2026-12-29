import json
from unittest.mock import Mock

import httpx
import pytest

import intelligence as ai


@pytest.fixture
def provider(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    post = Mock()
    factory = Mock()
    factory.return_value.__enter__ = Mock()
    factory.return_value.__exit__ = Mock(return_value=False)
    factory.return_value.__enter__.return_value.models.generate_content = post
    monkeypatch.setattr(ai.genai, "Client", factory)
    monkeypatch.setattr(ai.time, "sleep", Mock())
    return post


def reply(page=3, source="GST registration is compulsory."):
    row = dict(kind="gst", page=page, source=source, value="yes",
               unit=None, mandatory=True, conditional=False)
    part = {"text": json.dumps({"rows": [row]})}
    return Mock(text=part["text"])


pages = ai.Pages(pages=["Header", "", "GST registration is compulsory."])


def test_retry_preserves_page_numbers(provider):
    provider.side_effect = [httpx.ReadTimeout("timeout"), reply()]
    result = ai.extract(pages)
    assert result["data"][0].page == 3
    assert provider.call_count == 2
    payload = provider.call_args.kwargs["contents"]
    assert json.loads(payload) == {
        "1": "Header", "2": "", "3": pages.pages[2]}


@pytest.mark.parametrize("page,quote", [(2, "GST"), (4, "GST"), (3, "Invented clause")])
def test_reject_unverified_evidence(provider, page, quote):
    provider.return_value = reply(page, quote)
    assert ai.extract(pages).status_code == 422


def test_no_external_call_without_key(provider, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY")
    assert ai.extract(pages).status_code == 422
    provider.assert_not_called()


def test_long_pdf_preserves_global_pages(provider):
    provider.side_effect = [reply(1, "Header"), reply()]
    result = ai.extract(ai.Pages(pages=["Header" + " " * 349994, "", pages.pages[2]]))
    assert [r.page for r in result["data"]] == [1, 3]
    assert provider.call_count == 2
