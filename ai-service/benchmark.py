import json
import sys
from pathlib import Path
from documents import process_pdf
from rag import embed
from ranking import rank

root = Path("../samples")
for line in sys.stdin:
    request = json.loads(line)
    if "pdf" in request:
        pages = process_pdf((root / (request["pdf"] + ".pdf")).read_bytes())["data"]
        chunks = pages["chunks"]
        vectors = embed([c["content"] for c in chunks])
        print(json.dumps([{**c, "vector": v} for c, v in zip(chunks, vectors)]), flush=True)
    elif "hits" in request:
        print(json.dumps(rank(request["question"], request["hits"], request["k"])), flush=True)
    else:
        print(json.dumps(embed([request["question"]])[0]), flush=True)
