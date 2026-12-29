from functools import cache
import base64
import pymupdf
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter()
import os
import re
MODEL = os.getenv("MINILM_PATH", "sentence-transformers/all-MiniLM-L6-v2")


@cache
def tokenizer():
    from transformers import AutoTokenizer
    return AutoTokenizer.from_pretrained(MODEL)


def chunks_for(text, page, tok):
    offsets = tok(text, add_special_tokens=False, return_offsets_mapping=True,
                  truncation=False, verbose=False)["offset_mapping"]
    size = max(32, min(254, int(os.getenv("CHUNK_TOKENS", "220"))))
    overlap = min(size // 2, max(0, int(os.getenv("CHUNK_OVERLAP", "50"))))
    start = 0
    while start < len(offsets):
        end = min(start + size, len(offsets))
        if end < len(offsets):
            for boundary in range(end, start + size * 2 // 3, -1):
                index = offsets[boundary][0]
                if re.search(r"[.;:]\s+$", text[max(0,index-3):index]) or re.match(r"(?:\d+\.)+\d*\s|[A-Z]{4,}\b", text[index:index+16]):
                    end = boundary
                    break
        content = text[offsets[start][0]:offsets[end-1][1]]
        while len(tok.encode(content, truncation=False)) > 256:
            end -= 1
            if end <= start:
                raise ValueError("Token budget exceeded")
            content = text[offsets[start][0]:offsets[end-1][1]]
        clause = re.match(r"(?:Clause\s+)?(\d+(?:\.\d+)*)(?:[.)]|\s)", content, re.I)
        yield {"page": page, "content": content,
               "tokenCount": len(tok.encode(content, truncation=False)),
               "clause": clause.group(1) if clause else None,
               "modelVersion": "all-MiniLM-L6-v2/384"}
        if end == len(offsets):
            break
        start = max(start+1, end-overlap)


def extract(raw):
    with pymupdf.open(stream=raw, filetype="pdf") as doc:
        if not doc.is_pdf or doc.needs_pass or len(doc) > 500:
            raise ValueError("Unsupported PDF")
        pages = []
        total = 0
        ocr_language = os.getenv("TENDER_OCR_LANGUAGE", "").strip()
        if ocr_language.casefold() == "english":
            ocr_language = "eng"
        ocr_remaining = max(0, min(500, int(os.getenv("TENDER_OCR_MAX_PAGES", "10"))))
        for page in doc:
            text = " ".join(page.get_text(sort=True).replace("\x00", "").split())
            # Bound raster memory and OCR work for large or heavily scanned PDFs.
            pixels = page.rect.width * page.rect.height * (150 / 72) ** 2
            if not text and ocr_language and ocr_remaining and pixels <= 12_000_000:
                ocr_remaining -= 1
                try:
                    layer = page.get_textpage_ocr(
                        language=ocr_language, dpi=150, full=True,
                        tessdata=os.getenv("TESSDATA_PREFIX") or None,
                    )
                    text = " ".join(
                        page.get_text(textpage=layer, sort=True).replace("\x00", "").split()
                    )
                except (RuntimeError, ValueError, pymupdf.mupdf.FzErrorBase):
                    # Leave the page flagged as unreadable if OCR is unavailable.
                    pass
            total += len(text)
            if total > 2000000:
                raise ValueError("Too much text")
            pages.append(text)
        return pages


def process_pdf(raw):
    try:
        pages = extract(raw)
    except Exception:
        return JSONResponse({"error": "Invalid, locked or oversized PDF (500 pages, 2M characters max)."}, 422)
    if not any(pages):
        return JSONResponse({"error": "OCR required. No readable text found."}, 422)
    chunks = [c for i, page in enumerate(pages, 1) if page
              for c in chunks_for(page, i, tokenizer())]
    return {"data": {"pages": pages, "chunks": chunks}}


@router.post("/process")
async def process(request: Request):
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(process_pdf, await request.body())


@router.post("/packet")
def packet(files: list[str]):
    """Create a review copy. Keep all source page ranges in selection order."""
    try:
        if not 2 <= len(files) <= 5 or sum(map(len, files)) > 21_000_000:
            raise ValueError()
        sizes = []
        with pymupdf.open() as merged:
            for encoded in files:
                with pymupdf.open(stream=base64.b64decode(encoded, validate=True), filetype="pdf") as doc:
                    if doc.needs_pass or not len(doc) or len(merged) + len(doc) > 500:
                        raise ValueError()
                    sizes.append(len(doc))
                    merged.insert_pdf(doc, links=False, annots=False, widgets=False)
            raw = merged.tobytes(no_new_id=True)
            if len(raw) > 15 * 1024 * 1024:
                raise ValueError()
            return {"data": {"sizes": sizes, "pdf": base64.b64encode(raw).decode("ascii")}}
    except (ValueError, RuntimeError, pymupdf.FileDataError):
        return JSONResponse({"error": "Use unlocked PDFs with up to 500 pages and 15 MB combined."}, 422)
