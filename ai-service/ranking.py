"""Fuse cosine-ordered candidates with BM25 and exact clause matches."""
import logging
import math
import os
import re
from collections import Counter
from functools import cache

STOP = set("a an and the is what how of for to are in this when which does required".split())


def terms(text):
    text = re.sub(r"\bearnest\s+money\s+deposit\b", "emd", text.casefold())
    return [w for w in re.findall(r"\d+(?:\.\d+)*|[^\W\d_]+", text) if w not in STOP]


@cache
def reranker(path):
    from sentence_transformers import CrossEncoder
    return CrossEncoder(path, device="cpu", local_files_only=True)


def rank(question, hits, k):
    if not hits:
        return []
    query = terms(question)
    docs = [terms(hit["excerpt"]) for hit in hits]
    n = len(docs)
    avg = max(1, sum(map(len, docs)) / n)
    df = Counter(w for doc in docs for w in set(doc))
    phrase = " " + " ".join(query) + " "
    numbers = {w for w in query if w[0].isdigit()}
    lexical, exact = [], []
    for doc in docs:
        counts = Counter(doc)
        norm = 1.2 * (0.25 + 0.75 * len(doc) / avg)
        lexical.append(sum(math.log(1 + (n - df[w] + .5) / (df[w] + .5))
                           * counts[w] * 2.2 / (counts[w] + norm) for w in set(query)))
        exact.append(len(numbers.intersection(counts)) +
                     int(bool(query) and phrase in " " + " ".join(doc) + " "))
    scores = [1 / (20 + i) for i in range(n)]
    for values in (lexical, exact):
        for pos, i in enumerate(sorted(range(n), key=values.__getitem__, reverse=True)):
            if values[i] > 0:
                scores[i] += 1 / (20 + pos)
    pool = sorted(range(n), key=scores.__getitem__, reverse=True)[:max(k, 20)]
    path = os.getenv("RERANKER_PATH")
    if path:
        try:
            logits = reranker(path).predict([(question, hits[i]["excerpt"]) for i in pool])
            pool = [i for _, i in sorted(zip(logits, pool), reverse=True)]
        except (OSError, RuntimeError, ValueError, ImportError):
            logging.warning("Local reranker unavailable, retaining fused order")
    return [hits[i] for i in pool[:k]]
