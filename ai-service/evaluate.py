"""Run inside the AI container against a disposable PostgreSQL database with migrations applied."""
import json
from contextlib import nullcontext
import rag
import os
import statistics
import time
from uuid import uuid4
from pathlib import Path
import psycopg
from documents import process_pdf
from rag import Query, index, retrieve

root = Path(os.getenv("SAMPLE_DIR", "../samples"))
questions = json.loads((root / "evaluation.json").read_text())
owner = uuid4()
k = int(os.getenv("TOP_K", "3"))
ranks, latencies = [], []
with psycopg.connect(os.environ["EVAL_DATABASE_URL"], autocommit=True) as db:
    if os.getenv("EMBEDDED_DEMO"):
        rag.connect = lambda: nullcontext(db)
    db.execute('INSERT INTO "User"(id,email) VALUES(%s,%s)', (owner, str(owner)+"@example.invalid"))
    try:
        for name in sorted({q["tender"] for q in questions}):
            t, d = uuid4(), uuid4()
            data = process_pdf((root / (name+".pdf")).read_bytes())["data"]
            db.execute('INSERT INTO "Tender"(id,"ownerId",title) VALUES(%s,%s,%s)', (t, owner, name))
            db.execute('INSERT INTO "Document"(id,"ownerId","tenderId","fileHash","storageKey") VALUES(%s,%s,%s,%s,%s)', (d,owner,t,name,str(d)))
            for i, c in enumerate(data["chunks"]):
                db.execute('INSERT INTO "DocumentChunk"(id,"ownerId","tenderId","documentId",position,page,content) VALUES(%s,%s,%s,%s,%s,%s,%s)', (uuid4(),owner,t,d,i,c["page"],c["content"]))
            for q in [q for q in questions if q["tender"] == name]:
                assert q["quote"] in data["pages"][q["page"]-1]
                query = Query(owner=owner,tender=t,question=q["question"],k=k)
                index(query)
                start = time.perf_counter()
                hits = retrieve(query)
                latencies.append((time.perf_counter()-start)*1000)
                ranks.append(next((i for i,h in enumerate(hits,1) if h["page"]==q["page"]),0))
    finally:
        db.execute('DELETE FROM "User" WHERE id=%s', (owner,))
rate = sum(bool(r) for r in ranks)/len(ranks)
print(dict(K=k, questions=len(ranks), recall=rate, hit_rate=rate,
           MRR=statistics.mean(1/r if r else 0 for r in ranks), mean_ms=statistics.mean(latencies)))
