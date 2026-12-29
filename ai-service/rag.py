from functools import cache
import os
from uuid import UUID
import psycopg
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from documents import MODEL
from intelligence import generate
from ranking import rank

router = APIRouter()


class Batch(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=32)


class Evidence(BaseModel):
    question: str
    hits: list[dict]
    k: int = Field(default=4, ge=1, le=10)
    external: bool = False


@router.post("/vectors")
def vectors(batch: Batch):
    try:
        return {"data": embed(batch.texts)}
    except ValueError:
        return JSONResponse({"error": "Input exceeds token budget."}, 422)


@router.post("/answer")
def from_hits(body: Evidence):
    return {"data": answer(body.question, rank(body.question, body.hits, body.k), body.external)}


@cache
def model():
    from sentence_transformers import SentenceTransformer
    encoder = SentenceTransformer(MODEL, device="cpu")
    if encoder.get_sentence_embedding_dimension() != 384:
        raise ValueError("The current database requires 384 dimensions")
    return encoder


def embed(texts):
    encoder = model()
    if any(len(encoder.tokenizer.encode(t, truncation=False)) > encoder.max_seq_length for t in texts):
        raise ValueError("Input exceeds model token limit")
    unique = list(dict.fromkeys(texts))
    vectors = encoder.encode(unique, batch_size=24, normalize_embeddings=True).tolist()
    lookup = dict(zip(unique, vectors))
    return [lookup[t] for t in texts]


class Scope(BaseModel):
    owner: UUID
    tender: UUID


class Query(Scope):
    external: bool = False
    question: str = Field(min_length=1, max_length=800)
    k: int = Field(default=4, ge=1, le=10)


class Answer(BaseModel):
    answer: str
    citations: list[int]


def connect():
    return psycopg.connect(os.environ["AI_DATABASE_URL"], connect_timeout=6, prepare_threshold=None)


@router.post("/index")
def index(scope: Scope):
    with connect() as conn:
        rows = conn.execute('SELECT id, content FROM "DocumentChunk" WHERE "ownerId"=%s AND "tenderId"=%s AND embedding IS NULL ORDER BY position',
                            (scope.owner, scope.tender)).fetchall()
        for start in range(0, len(rows), 48):
            group = rows[start:start+48]
            vectors = embed([r[1] for r in group])
            with conn.cursor() as cur:
                cur.executemany('UPDATE "DocumentChunk" SET embedding=%s::vector, "updatedAt"=now() WHERE id=%s AND "ownerId"=%s AND "tenderId"=%s',
                                [(str(v), row[0], scope.owner, scope.tender) for row, v in zip(group, vectors)])
            conn.commit()
    return {"data": len(rows)}


def retrieve(q):
    vector = embed([q.question])[0]
    with connect() as conn:
        rows = conn.execute('SELECT id, page, content FROM "DocumentChunk" WHERE "ownerId"=%s AND "tenderId"=%s AND embedding IS NOT NULL ORDER BY embedding <=> %s::vector, position',
                            (q.owner, q.tender, str(vector))).fetchall()
    return [{"id": str(row[0]), "page": row[1], "excerpt": row[2]} for row in rows]


def answer(question, hits, external=True):
    if not hits:
        return {"text": "Insufficient evidence found.", "ids": []}
    fallback = {"text": "Search-only mode · Retrieved excerpts", "ids": [h["id"] for h in hits]}
    if not external or not os.getenv("GEMINI_API_KEY"):
        return fallback
    try:
        result = generate("Answer only from evidence. Cite supporting excerpt numbers in citations. "
                          "Do not supply page numbers or decisions. If insufficient, use empty citations.",
                          {"question": question, "evidence": dict(enumerate([h["excerpt"] for h in hits], 1))}, Answer)
        ids = list(dict.fromkeys(result.citations))
        if not ids or any(i < 1 or i > len(hits) for i in ids):
            return {"text": "Insufficient evidence found.", "ids": []}
        return {"text": result.answer, "ids": [hits[i-1]["id"] for i in ids]}
    except Exception:
        fallback["text"] = "Gemini unavailable · Search-only mode"
        return fallback


@router.post("/ask")
def ask(q: Query):
    try:
        return {"data": answer(q.question, rank(q.question, retrieve(q), q.k), q.external)}
    except ValueError:
        return JSONResponse({"error": "Shorten your question to fit the token limit."}, 422)
