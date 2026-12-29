# TenderIQ

TenderIQ helps teams review tender PDFs against a company profile. Upload up to five PDFs (15 MB combined), check the requirements against the original pages, and download an eligibility report. The workflow starts with PDFs you supply. Government portal integration is outside the project scope.

[Objectives](#objectives) · [Windows setup](#run-locally-on-windows) · [Interview demo](#interview-demo) · [Architecture](#architecture) · [Testing](#development) · [Guides](#guides)

## Objectives

A bid reviewer needs to find the relevant clauses, check which companies meet them and identify what still needs verification. TenderIQ keeps the source pages, company evidence and assessment together so the reviewer can explain a recommendation.

1. Reduce manual reading by making tender clauses searchable, including text recovered from scanned pages.
2. Convert turnover, experience, fee and deadline clauses into structured requirements a reviewer can correct.
3. Apply the same confirmed criteria to different bidders and make failed or unresolved checks visible.
4. Help teams prioritize tenders, track deadlines and share a PDF assessment. The reviewer makes the final bid decision.

## Features

| Module | What you can do |
| --- | --- |
| Tender management | Upload PDFs, track processing, retry failed uploads, search, filter and bookmark tenders. |
| Document processing | Preview pages, search extracted text and flag unreadable pages for review. Optional OCR handles image-only pages. |
| Tender analysis | Enter or edit requirements manually. With Gemini configured, extract a scope summary, earnest money deposit (EMD), fees, deadlines and turnover requirements. |
| Eligibility matching | Compare requirements with a company's turnover, experience and certifications. Review missing information and export a PDF report. |
| Document chat (RAG) | Ask questions, inspect relevant excerpts with page citations and revisit previous questions. With explicit opt-in, Gemini can generate answers from retrieved passages. |
| Analytics dashboard | Compare tenders side by side, review saved tenders and track deadlines on a calendar. In-app reminders cover the next seven days and highlight deadlines within 24 hours. |

## Run locally on Windows

Use PowerShell, Node.js 24 with npm, and Python 3.12 with the Windows Python launcher. Run these commands from the repository root.

### 1. Install dependencies and build the API

```powershell
.\scripts\setup.ps1
npm ci
npm ci --prefix backend
npm ci --prefix frontend
py -3.12 -m venv ai-service\.venv
.\ai-service\.venv\Scripts\python.exe -m pip install -r ai-service\requirements.txt
Push-Location backend
npx prisma generate
npm run build
Pop-Location
```

The setup script creates `.env` if needed and fills missing database passwords and the JWT secret. Keep this file private. Rebuild the API after backend changes with `npm run build --prefix backend`.

### 2. Start the workspace

```powershell
npm run workspace
```

Open [TenderIQ](http://127.0.0.1:5184) and register an account. The launcher starts the frontend, Express API, FastAPI service and embedded PGlite database. Press **Ctrl+C** to stop them.

The workspace stores database records in `storage/local-pg` and PDFs in `storage/local-pdfs`. Back up both directories together while the app is stopped. Running `node scripts/demo.mjs` directly starts a separate demo with a temporary database.

### 3. Try a sample tender

1. Create a company profile with annual turnover, experience and certifications.
2. Upload [Cedar.pdf](samples/Cedar.pdf) and wait for processing to finish.
3. Review the source pages and enter the requirements manually or use **Extract with Gemini**.
4. Run the eligibility check and review any missing information.
5. Ask “What is the submission deadline?” and follow the citation to the original page.
6. Download the eligibility report. Upload [Orchid.pdf](samples/Orchid.pdf) to try side-by-side comparison.

Verify amounts, dates and exemptions against the original tender before making a bid decision.

## Interview demo

Allow about seven minutes. Use fictional data. Before presenting, start the workspace, open a sample and ask one question to allow time for the model to load and index the text.

### Prepare two company profiles

In **Companies**, add both profiles. Enter turnover as digits in rupees. Use financial year 2025-26 and select GST registration for both.

| Fictional company | Industry | Annual turnover (INR) | Experience |
| --- | --- | ---: | ---: |
| ABC Technologies | Software | 20000000 | 4 years |
| Lotus Systems | Software | 5000000 | 1 year |

For an evidence demonstration, attach a fictional turnover certificate, GST certificate or work completion letter under **Supporting documents**. Each supporting PDF can be up to 5 MB. Verify the evidence and matched page yourself. An attachment alone does not establish compliance.

### Demonstrate one tender with multiple bidders

1. Upload [School Management System](samples/portfolio/case-1.pdf) under **My tenders**. Open the review copy and locate the turnover and experience clauses.
2. Use manual entry or Gemini extraction. Verify the source, page, units and whether each condition is mandatory. Confirm the two numeric requirements as reviewed and unconditional if supported by the text.
3. Under **Compliance**, choose ABC and click **Analyze eligibility**. Show the matrix and explain the two checks below.
4. Expand **Compare multiple companies**. Tick at least two profiles and click **Compare selected**, or click **Compare all**. The panel appears when at least two companies exist. Each profile is evaluated in sequence using the same saved requirements. A failed request is identified separately from a failed criterion.
5. Select a company name in the results to inspect its individual matrix. Download its PDF report. After changing a profile or requirement, run the comparison again.
6. In the assistant, ask “What is the earnest money deposit?” Open page 2 and verify ₹50,000. Ask about a condition absent from the document and explain why an unrelated excerpt cannot establish a requirement.

| Reviewed school requirement | ABC Technologies | Lotus Systems |
| --- | --- | --- |
| Minimum turnover ₹75 lakh | ₹2 crore passes | ₹50 lakh fails |
| Minimum experience 2 years | 4 years passes | 1 year fails |

These predictions cover two checks only. Missing evidence, conditional clauses, incomplete pages, expired deadlines or contract risks can affect the overall recommendation. Coverage measures passed checks, not the probability of winning.

### More scenarios to test

Use ABC for the following cases. See the [sample answer key](samples/portfolio/README.md) for amounts.

| Sample | What to demonstrate |
| --- | --- |
| [Road construction](samples/portfolio/case-2.pdf) | ABC falls below ₹5 crore turnover and five years of experience. |
| [Hospital software](samples/portfolio/case-3.pdf) | ABC meets ₹1.5 crore turnover and three years of experience. |
| [IT infrastructure](samples/portfolio/case-4.pdf) | Review the exemption manually before drawing a conclusion. |
| [Solar installation](samples/portfolio/case-5.pdf) | Experience passes. Turnover is unknown. |
| [Solar scan](samples/portfolio/solar-scan.pdf) | Check OCR against the image. This sample contains only the first page. |
| [School amendment](samples/portfolio/school-amendment.pdf) | Upload with the school tender and verify the change from June 11 to June 21. |

## Architecture

```mermaid
flowchart TD
    UI[React and TypeScript] --> API[Express API]
    API --> DB[(Prisma and PostgreSQL or local PGlite)]
    API --> Files[PDF storage]
    API --> AI[Python FastAPI]
    AI --> Text[PyMuPDF and optional Tesseract OCR]
    AI --> Search[MiniLM and BM25 retrieval]
    AI --> Gemini[Optional Gemini generation]
    API --> Rules[Eligibility rules and PDF reports]
```

Express handles account access, company records, tender review and assessments. The browser receives workspace updates through server-sent events. These updates reflect activity inside TenderIQ. New government tenders must be uploaded manually.

### How retrieval-augmented generation works

1. PyMuPDF reads each page. Configured OCR can recover text from image-only pages within the processing budget.
2. The service groups text into passages, targeting 220 tokens with 50 tokens of overlap. It prefers headings and clause boundaries.
3. On the first question, missing MiniLM embeddings are indexed as 384-dimensional vectors. Cosine similarity finds related meanings. BM25 and phrase or numeric matching help find exact terms such as EMD and amounts.
4. Reciprocal rank fusion combines the rankings. An optional local cross-encoder reranks up to 20 candidates.
5. Local search returns excerpts with page references. With consent and a configured key, Gemini can generate an answer from the retrieved passages. The application checks citation IDs against those passages. Read the cited page to verify that it supports the claim.

### How eligibility differs from chat

The eligibility engine compares structured requirements with profile values and supporting evidence. A chat response cannot change the rules. For each company the interface submits its ID to `POST /api/tenders/:id/evaluate` and reads the summary from `GET /api/tenders/:id/assessment/:company`. This reuses the single-company check without another Gemini request. See the [API reference](#guide-api-documentation) and [database guide](#guide-database).

## Limits and troubleshooting

| Symptom | What to check |
| --- | --- |
| Tender upload rejected | Use unlocked PDFs. A submission accepts up to five files, 15 MB and 500 pages combined. Text extraction also enforces a 2 million character limit. |
| Scan has blank pages | Check the OCR language data and `TENDER_OCR_MAX_PAGES` (default 10). Very large images can be skipped. Review every flagged page. |
| Search is slow on first use | Allow time for MiniLM download and initial indexing. For an offline demo prepare the local model in advance. |
| Gemini is unavailable | Verify configuration and restart. Manual requirements and local retrieval remain available with the local model installed. |
| Comparison unavailable | Save two profiles and at least one requirement. Wait for processing to finish. |
| Results need review | Check financial year, rupee amounts, conditional exemptions, missing proof and deadline changes against source pages. |

## AI and OCR configuration

Restart the workspace after changing `.env`.

- **Semantic search** uses MiniLM. The launcher detects a local model in `.models/minilm/`. Otherwise the service uses `sentence-transformers/all-MiniLM-L6-v2`, which may require internet access on first use.
- **Gemini** requires `GEMINI_API_KEY` for automatic extraction and generated answers. Set `GEMINI_MODEL` to override the default model. Only enable it for documents you can share with the provider. Manual entry and cited search work without a key.
- **OCR** uses PyMuPDF and Tesseract language data. The launcher detects `.models/tessdata/eng.traineddata`. Set `TENDER_OCR_LANGUAGE=eng` and point `TESSDATA_PREFIX` to the directory containing `eng.traineddata`. OCR processes up to ten image-only pages per PDF. Review remaining scans manually.

## Development

| Directory | Contents |
| --- | --- |
| `frontend/` | React, TypeScript and Vite interface |
| `backend/` | Express API, Prisma schema, authentication, eligibility rules and PDF reports |
| `ai-service/` | FastAPI, PyMuPDF, OCR, MiniLM embeddings and retrieval |
| `scripts/` | Local launcher, database setup and test runners |
| `tests/` | Database, authentication and browser workflow checks |

Run checks from the project root after setup.

```powershell
npm run lint
npm test --prefix backend
npm run build --prefix frontend
Push-Location ai-service
.\.venv\Scripts\python.exe -m pytest
Pop-Location
```

Run `node tests/company-comparison.mjs` from the project root with Microsoft Edge installed to test selected and all-company requests against a simulated API. See [Testing](#guide-testing) for database and full browser workflows.

## Project status

The local workflow is implemented. Live Gemini responses, OCR on real scans and production deployment still need verification. Before hosting, verify PostgreSQL with pgvector, durable PDF storage and backup restoration.

## Review a document set

Open [/welcome](http://127.0.0.1:5184/welcome) while signed out. Try the [fictional sample pack](samples/portfolio/README.md). Select case-1.pdf and school-amendment.pdf together. The review copy numbers pages consecutively. Use the source map to verify each original page. Keep signed originals separately. Check the revised deadline manually before saving it.

The contract review uses phrase rules and links findings to pages. A high flag or fewer than 48 hours remaining can change a positive recommendation to review. Coverage equals passed checks divided by applicable checks, rounded down to a whole percentage. Unresolved items count in the denominator.

## Roadmap

Potential extensions include authorized government portal feeds, automated amendment alerts, email or WhatsApp notifications, multilingual review and personalized tender discovery. The current application does not submit bids. See [implementation status](#guide-implementation-status) for remaining production checks.

## Guides

[Setup](#guide-setup) · [Architecture](#guide-architecture) · [Retrieval](#guide-ai-pipeline) · [Database](#guide-database) · [API](#guide-api-documentation) · [Tests](#guide-testing) · [Deployment](#guide-deployment) · [Local configuration](#guide-manual-setup) · [Checklist](#guide-implementation-status)



<a id='guide-setup'></a>

### Windows development

Follow [installation](#run-locally-on-windows) from the repository root. Use npm.cmd if PowerShell blocks npm.ps1. The setup script preserves populated secrets. Prisma generation requires stopping any process that locks its engine DLL.

Run `npm.cmd run workspace`. This starts the database on 55444, Express on 4014, FastAPI on 8014 and Vite on 5184. Verify with `Invoke-RestMethod http://127.0.0.1:4014/api/health`. Stop with Ctrl+C. If a port is busy, close the previous workspace first. Use [configuration](#guide-manual-setup) for optional models.

The browser and API share an origin through the Vite proxy. Start the services together so they receive the same embedded database and storage settings.


<a id='guide-architecture'></a>

### Service boundaries

```mermaid
flowchart LR
 Browser[React and Vite] -->|cookie and /api| API[Express]
 API -->|Prisma| DB[(PGlite or PostgreSQL with vector)]
 API --> Files[PDF storage]
 API -->|private HTTP| AI[FastAPI]
 AI --> Local[PyMuPDF and MiniLM]
 AI -->|server database mode| DB
 AI -->|extraction or opted-in chat| Gemini
 API -->|server-sent events| Browser
```

Express establishes the owner from the authenticated session. The background worker claims uploads and writes pages and chunks transactionally. In embedded mode Express also performs vector SQL to avoid competing PGlite connections. In PostgreSQL mode the AI service indexes and reads rows with an owner and tender filter. Keep the AI port private.

Each multi-file upload creates one review PDF with a page map. Its pages are searchable together. It cannot authenticate digital signatures or decide which amendment legally applies.


<a id='guide-ai-pipeline'></a>

### Document intelligence

```mermaid
flowchart TD
 PDF --> Pages[Page text and selective OCR]
 Pages --> Chunks[Token windows]
 Chunks --> MiniLM --> Vectors[(384-dimensional vectors)]
 Vectors --> Dense[Cosine order]
 Chunks --> Lexical[BM25 and phrase or numeric matches]
 Dense --> Fusion
 Lexical --> Fusion
 Fusion --> Rank[Optional local cross-encoder]
 Rank --> Excerpts
 Excerpts -->|opt in| Gemini
 Gemini --> Check[Check returned excerpt IDs]
 Check --> Citations
 Excerpts --> Citations
```

Text is whitespace-normalized. Empty pages can use OCR at 150 dpi within the configured budget and 12 million pixel limit. Chunk boundaries prefer punctuation, headings and numbered clauses. The default target is 220 tokens with 50 overlap. The hard limit includes special tokens. Existing chunks are retained when settings change.

The first question indexes missing vectors. The lexical stage normalizes EMD and Earnest Money Deposit, then ranks the scoped document set using BM25. Reciprocal rank fusion adds 1/(20 + zero-based rank) for each matching list. The optional local cross-encoder scores up to 20 candidates before returning 1–10 results. Full-set ranking trades scalability for recall.

Extraction checks each quoted substring against the indicated normalized page. Chat verifies citation indices and returns stored excerpts. Valid indices do not guarantee logical support. A provider failure leaves local search available. Inspect source pages before relying on an answer.


<a id='guide-database'></a>

### Data and migrations

- A User owns Sessions, Companies, Tenders and Bookmarks.
- Company links to Certification, ProjectHistory and CompanyEvidence.
- Tender links to Document, then DocumentChunk and TenderRequirement. EligibilityResult joins a requirement to a company.
- ChatSession contains ChatMessage records. Citation links an answer to its supporting DocumentChunk. FileCleanup tracks pending file removal.

The additive packet migration introduces nullable source ranges, token count, leading clause and model label. Older rows can have null metadata. No existing PDF is reprocessed automatically.

Local startup applies pending SQL under backend/prisma/migrations in name order with a transaction and migration record per file. Stop the app before backing up storage/local-pg and storage/local-pdfs together. Test restores on a separate copy. Do not reset the live database. PostgreSQL uses Prisma migrate deploy in the backend container.


<a id='guide-api-documentation'></a>

### Core HTTP API

Use the Vite origin with prefix `/api`. Account routes use the session cookies issued at sign-in. JSON responses normally contain ok, data and error. For PDF and report downloads expect binary content. Never pass a user ID as an authorization mechanism.

| Method | Path | Purpose |
|---|---|---|
| GET | /health | Service checks |
| POST | /auth/register, /auth/login | Email and password |
| POST | /auth/refresh, /auth/logout | Rotate or end session |
| GET, POST | /companies | List or create company profiles |
| GET | /overview | Dashboard aggregates |
| GET, POST | /tenders | List or upload using repeated multipart pdf fields |
| GET, DELETE | /tenders/:id | Read status and pages or delete |
| GET | /tenders/:id/pdf | Review PDF |
| POST | /tenders/:id/retry, /tenders/:id/bookmark | Retry failure or toggle saved state |
| GET, POST | /tenders/:id/facts | Read or replace evidence rows |
| POST | /tenders/:id/extract | Send text for Gemini extraction. Replaces requirements on success |
| POST | /tenders/:id/evaluate | Body contains companyId |
| GET | /tenders/:id/assessment/:company | Recommendation and coverage |
| GET | /tenders/:id/risks | Page-level screening flags |
| GET, POST | /tenders/:id/chat | History or question with k, optional session and external flag |
| GET | /tenders/:id/report/:company | Download PDF |

Example chat body: `{"question":"What is the EMD?","k":5,"external":false}`. A 401 requires authentication. A 409 may mean processing is incomplete or the file already exists. For a 422 inspect the displayed processing message.


<a id='guide-testing'></a>

### Verification

Run after [setup](#guide-setup). Stop any other copy of the test runner. The Edge workflow uses temporary accounts and storage, and writes screenshots under test-results.

```powershell
npm.cmd run lint
npm.cmd run build --prefix backend
npm.cmd run build --prefix frontend
npm.cmd test --prefix backend
npm.cmd test
node scripts/test.mjs
Push-Location ai-service
.\.venv\Scripts\python.exe -m pytest -q
Pop-Location
node scripts/demo.mjs --evaluate
node scripts/demo.mjs --test
```

The evaluation uses samples/evaluation.json. Each question labels one page. Recall@5 counts a hit if any of five returned chunks comes from that page. Precision@5 credits a maximum of one hit divided by five, including empty slots. Reciprocal rank credits earlier first hits. Timings exclude indexing. These metrics do not measure generated answer accuracy. Set TOP_K to change the cutoff. Use the [portfolio cases](samples/portfolio/README.md) for manual review.


<a id='guide-deployment'></a>

### Deployment rehearsal

The Compose stack is a local rehearsal. Use Docker Desktop with Linux containers. Create fresh staging secrets for POSTGRES_PASSWORD, AI_PASSWORD and JWT_SECRET. Use URL-safe random values for database passwords. Keep .env outside version control.

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://127.0.0.1:4000/api/health
docker compose down
```

Open http://127.0.0.1:5173. Check migrations, pgvector grants, PDF persistence after restart and backup restoration. The optional queue profile starts Redis only. Processing still uses the database worker. Keep one API replica. Avoid removing volumes. Before public use replace the Vite server with static hosting and a TLS proxy, disable demo seeding, audit access controls, add upload scanning, validate secrets and test recovery. No public deployment was performed.


<a id='guide-manual-setup'></a>

### Optional settings

The existing checkout can run local search without a provider account. Never paste credentials into chat. Keep secrets only in the root .env or a deployment secret store.

- **Gemini**. Use [Google AI Studio](https://aistudio.google.com/apikey) if you need an API key. Set GEMINI_API_KEY and GEMINI_MODEL in .env. Restart with `npm.cmd run workspace`. Use a fictional PDF and click Extract with Gemini. Check every source. A 403 can indicate permission restrictions, 429 indicates a quota or rate limit. The health endpoint does not verify provider access.
- **English OCR**. The local launcher detects .models/tessdata/eng.traineddata from [Tesseract](https://github.com/tesseract-ocr/tessdata_fast). Set TENDER_OCR_LANGUAGE=eng and TENDER_OCR_MAX_PAGES=10. For alternate data set TESSDATA_PREFIX to the containing folder. Upload solar-scan.pdf and check for two years of experience.
- **Retrieval**. CHUNK_TOKENS and CHUNK_OVERLAP affect new uploads. RERANKER_PATH can name a local cross-encoder folder. Use off to disable local reranking. The launcher detects .models/reranker and .models/minilm. For fresh installs use the following PowerShell commands.

```powershell
.\ai-service\.venv\Scripts\python.exe -c "from huggingface_hub import snapshot_download as get; [get(name,local_dir='.models/'+folder,allow_patterns=['*.json','*.txt','model.safetensors']) for name,folder in [('sentence-transformers/all-MiniLM-L6-v2','minilm'),('cross-encoder/ms-marco-MiniLM-L-6-v2','reranker')]]"
New-Item -ItemType Directory -Force .models/tessdata
Invoke-WebRequest https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata -OutFile .models/tessdata/eng.traineddata
```


<a id='guide-interview'></a>

### TenderIQ interview preparation

#### Resume bullets

- Built an upload-based tender review platform with React, TypeScript, Express, Prisma and FastAPI, connecting company profiles to evidence-backed eligibility reports.
- Combined normalized MiniLM vectors, pgvector, BM25 and clause matching with cross-encoder reranking. Improved MRR from 0.825 to 0.883 on 20 fictional questions.
- Implemented selective Tesseract OCR, token-budgeted document processing and page mapping across tender and amendment PDFs.
- Tested account isolation, database restarts and bid review using Vitest, pytest and Playwright across four viewport widths.

#### Short explanation

TenderIQ helps a contractor answer three questions. What does the tender require? Which requirements can the company meet? Where is the evidence? Users review source pages, confirm structured criteria and export the results. A reviewer retains responsibility for exemptions and bid decisions.

React calls Express, which owns authentication, storage and eligibility rules. FastAPI handles extraction, OCR, vectors and optional generation. Local development uses PGlite with the vector extension. See [architecture](#guide-architecture) and [retrieval flow](#guide-ai-pipeline).

#### Ten questions and answers

1. **Why combine keyword and vector search?** Vectors capture related meanings. Exact matching helps retrieve numbers and clause references.
2. **How does rank fusion work?** Each ranked list contributes a reciprocal score. A passage near the top of several lists gets a larger total.
3. **Why rerank?** A cross-encoder reads the question and passage together. On this small benchmark it improved ranking at the cost of more CPU time.
4. **How do you prevent token truncation?** Split on tokenizer offsets, prefer clause boundaries and verify the encoded length before embedding.
5. **How are citations checked?** Extraction quotes must occur on the indicated page. Chat indices must refer to retrieved chunks. Human review still determines whether they support a claim.
6. **Why deterministic eligibility?** Numeric thresholds and confirmed flags should produce repeatable decisions. Unverified or conditional evidence goes to manual review.
7. **How are users isolated?** The server scopes queries to the session owner and uses compound database relationships to restrict cross-account associations.
8. **How do revisions work?** The review copy stores source page ranges. The user resolves conflicts by checking the amendment against the original.
9. **What happens without Gemini?** Local search returns passages and pages. Users can enter and verify requirements manually.
10. **What would you improve before scaling?** Move full-set lexical ranking to a persistent index, introduce worker leases, exercise restore procedures and evaluate answers on a larger approved dataset.


<a id='guide-objectives'></a>

### TenderIQ evaluation guide

Start the persistent workspace with `npm run workspace` and open http://localhost:5184. Use the same hostname when returning to your account.

#### Review a tender

1. In Companies, enter financial year, turnover, experience, completed projects, registrations and certifications. Under Supporting documents attach a readable PDF up to 5 MB. Use its requirement name. Check ownership, authenticity and expiry yourself. A name match only confirms the text appears in the file. Updating the company or its files clears previous eligibility results.
2. In My Tenders, choose automatic extraction before uploading a tender up to 15 MB if you are authorized to send its text to Gemini. Leave the tender open through processing. Alternatively, start extraction from the review screen. Repeat extraction replaces existing requirement edits.
3. Check the cited page and exact source for each requirement. Verify units, scope, dates, financial periods, mandatory status and exceptions. Mark a clause reviewed only after checking it. Confirm submission timestamps with an explicit timezone. Check any unreadable pages in the original.
4. Choose a company and analyze eligibility. Filter to failed and unresolved checks. The score is the percentage of recorded applicable criteria satisfied, rounded down. Unresolved criteria count in the denominator. A single failed mandatory check overrides the percentage. Unreadable pages or an unconfirmed deadline can hold a bid even at 100%.
5. Ask a question and follow its citations. Gemini receives the question and retrieved excerpts when configured. Check important answers in the source PDF.
6. Bookmark candidates. On the dashboard choose the same company, select two to four tenders, compare amounts, technical terms, checks and dates, and download the PDF report. Ranking uses status first and score second. It does not evaluate margins or predict a contract award.
7. Enable browser reminders on the dashboard. Keep it open or import the downloaded calendar file into a calendar with notifications enabled. Replace imported events if submission dates change.

#### Measuring impact

Run `node scripts/demo.mjs --evaluate` for the local evidence retrieval benchmark. The December 27, 2026 run on the two fictional sample PDFs found the expected page in the first three results for 20 of 20 questions. Mean reciprocal rank was 0.825. Mean retrieval time was 23.34 ms, excluding model startup, PDF processing and Gemini generation.

For operational evaluation, use a representative set of approved tenders. Randomize review order and use independent reviewers for manual and assisted reviews. Record active review minutes, elapsed minutes, corrections, missed mandatory clauses, final decisions, hourly labor cost and incremental service charges. Include upload and verification effort. Resolve differences against a separately checked reference before reporting savings.

- Minutes saved per tender = manual minutes minus assisted minutes.
- Net savings per tender = minutes saved times hourly labor cost divided by 60, minus incremental service charges.
- Report both time and accuracy, separated by scanned and text PDFs. Record sample size and median savings. Include negative savings and failed extractions.


<a id='guide-discovery-and-reminders'></a>

### Tender discovery and deadline reminders

The workspace dashboard displays reminders for saved workspace tenders with a confirmed submission deadline within the next seven days. It highlights deadlines within 24 hours. Reminders appear inside TenderIQ as deadlines approach.

Tender discovery reads an authorized HTTPS JSON feed configured with `TENDER_FEED_URL` in the backend environment (or in the Compose `.env` file). For a local demo, set the variable in the shell before launching `node scripts/demo.mjs`. If the procurement provider uses another format, configure the URL of an authorized adapter that returns an array with these fields:

```json
[
  {
    "reference": "EXAMPLE-001",
    "title": "Example tender title",
    "issuer": "Example procurement authority",
    "deadline": "2027-09-15T17:00:00+05:30",
    "url": "https://example.org/tenders/EXAMPLE-001"
  }
]
```

TenderIQ refreshes the feed every 15 minutes while the discovery view is open. The view filters out closed notices, supports text search, and links to the procurement source. Download any approved PDF from the provider and upload it to the workspace for analysis.

Set `GEMINI_API_KEY` privately in the AI service environment to enable generated answers with source citations. Semantic retrieval with cited excerpts is available without a key.

#### Scanned PDFs

The AI container includes Tesseract and English OCR data. With `TENDER_OCR_LANGUAGE=eng`, the extractor applies OCR to up to ten image-only pages per PDF while preserving page numbers. Large or unreadable scans stay marked for manual review. Locally, install Tesseract and set `TENDER_OCR_LANGUAGE=eng` plus `TESSDATA_PREFIX` to the directory containing `eng.traineddata` before starting the demo.

#### Go-live checklist

- Configure an authorized procurement JSON feed or adapter and verify the source links.
- Provide the Gemini key privately. Test generated answers against the cited pages in approved real tenders.
- Run the Compose stack with persistent PostgreSQL and file volumes, then confirm records and PDFs survive a restart. Run a backup and restore drill before public use.
- Configure your hosting services and HTTPS. Verify authentication and account isolation in the deployed stack.
- Connect your chosen repository if you want to publish the source from this local checkout.

For a fresh Docker setup, run `powershell -ExecutionPolicy Bypass -File scripts/setup.ps1` from the project root. The setup script fills any empty database and session secrets in `.env`. Add the authorized feed URL and Gemini key privately, then run `docker compose up --build`.


<a id='guide-implementation-status'></a>

### TenderIQ implementation checklist

Verified locally on Windows, 28 December 2026. Production release remains open.

#### Completed and exercised

- [x] Existing authentication, account isolation, company profile, evidence, bookmarks, eligibility review, comparison, calendar and report download exercised.
- [x] Multi-PDF review copy with source ranges, amendment navigation and additive migration.
- [x] Token budgets, clause boundary preference, OCR configuration and English language alias. Scanned solar sample passed.
- [x] MiniLM warmup and health, normalized vectors, pgvector, BM25, numeric and phrase fusion, local cross-encoder.
- [x] Gemini SDK request against loopback stub, explicit chat consent, local retrieval fallback.
- [x] Rule-based risk review with source excerpts, report section and deadline or high-severity hold.
- [x] Welcome route, responsive workspace, adjustable split view, page navigation, PDF source map.
- [x] Five fictional tenders, amendment, scan, expected checks, setup and operation guides.
- [x] Frontend and backend builds, lint, 16 backend tests, 15 Python tests, temporary migration and restart, API isolation, one end-to-end Edge workflow at 320, 390, 768 and 1366 pixels. Screenshots in test-results.
- [x] 20 labeled questions, Recall@5 1.00, fixed-denominator Precision@5 0.20, MRR 0.825 before and 0.8833 after reranking. Mean retrieval 24.64 and 54.40 ms. Single run per configuration.

#### Open work

- [ ] Live Gemini quality, cost, citation support and reliability. The first SDK mock missed the HTTP transport and Google rejected a dummy key with fictional text. Final SDK test uses a local HTTP server.
- [ ] Full raw-layout preservation, table and repeated header extraction, mixed-image OCR, coordinates, finer job progress, configurable embedding versions and reindexing.
- [ ] Original attachment storage per packet, adding revisions to existing tenders, document filters and conflict resolution.
- [ ] Broader field and company coverage, historical correction log, guided onboarding, persistent risk review and checklist actions, exemption logic beyond manual review.
- [ ] Advanced conversation context, streaming, exact workspace tabs and navigation redesign, remaining screens and accessibility audit.
- [ ] Large-corpus load tests, answer-level evaluation, production PostgreSQL grants, backup restore, Redis worker integration, security audit and deployment. Docker CLI absent on this machine.
- [ ] Verify hosted CI. Keep government portal scraping and bid submission out of scope.



