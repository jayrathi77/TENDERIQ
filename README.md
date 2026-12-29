# TenderIQ

**Find out what a tender requires, which companies meet those requirements and where to check the evidence.**

A tender is an invitation to bid for a contract. TenderIQ helps a team read the tender PDFs, compare them with company records and download a report before deciding whether to bid.

[Problem](#problem-statement) · [Solution](#proposed-solution) · [Try an example](#try-an-example) · [See the screens](#screenshots) · [Run locally](#run-locally-on-windows) · [Explore the code](#how-the-app-works) · [API](#api-reference)

## Problem statement

Before a company spends time preparing a bid, it needs to know whether it meets the buyer's requirements. Those requirements can be spread across a long PDF and several amendments. A reviewer might find the minimum turnover on one page, an exemption on another and a revised deadline in a separate file.

When a team checks several companies by hand, it repeats the same work for each one. A missed clause can lead to a wasted bid. Missing paperwork can also make a qualified company look ineligible.

## Proposed solution

TenderIQ brings the tender, company records and supporting evidence into one review. The team checks the requirements once and can then compare multiple companies against the same criteria.

| What the reviewer needs to do | How TenderIQ helps |
| --- | --- |
| Find a requirement | Search the uploaded PDFs or ask the assistant a question. Open the cited page to check the wording. |
| Check what changed | Review the original tender and its amendments together, then confirm the latest terms and deadline. |
| Compare bidders fairly | Apply the same reviewed rules for turnover, experience and other conditions to each selected company. |
| Decide what to do next | See which checks passed, which failed and which need more evidence. Download a report for the team to review before deciding whether to bid. |

## How to review a tender

```mermaid
flowchart TD
    A[Upload the tender PDF] --> B[Check each requirement against its page]
    C[Add company details and evidence] --> D[Choose one or more companies]
    B --> E[Run the eligibility check]
    D --> E
    E --> F[See passed checks, gaps and missing evidence]
    F --> G[Open the source pages and download the report]
```

| Your question | Where to look | What you can do |
| --- | --- | --- |
| What does the buyer require? | Requirements | Check amounts, dates and clauses. Correct any mistakes. |
| Can we meet the conditions? | Compliance | Check one company or compare selected companies or all profiles. |
| Where is that written? | Assistant | Ask a question and open the cited PDF page. |
| What needs attention? | Risks | Review flagged clauses such as penalties and termination terms. |
| Which tender should we review first? | Dashboard | Compare tenders, bookmark opportunities and check deadlines. |

## Try an example

Use the fictional [school software tender](samples/portfolio/case-1.pdf). Suppose two companies want to bid. The buyer asks for at least ₹75 lakh in annual turnover and two years of experience.

| Requirement | ABC Technologies | Lotus Systems |
| --- | --- | --- |
| Annual turnover of ₹75 lakh | ₹2 crore · Pass | ₹50 lakh · Fail |
| At least 2 years of experience | 4 years · Pass | 1 year · Fail |

**ABC meets both conditions.** The team still needs to check the remaining clauses, supporting documents and deadline before bidding.

1. Under **Companies**, add both profiles for 2025–26. Enter turnover in rupees as `20000000` and `5000000`.
2. Upload the school tender under **My tenders**. Enter the two requirements manually or use **Extract with Gemini**. Check each value, unit and mandatory condition against the PDF.
3. Open **Compliance → Compare multiple companies → Compare all**. Select a company name to inspect its checks and download its report.
4. Ask the assistant “How much is the earnest money deposit (EMD)?” Open page 2 to verify the ₹50,000 deposit.

**Coverage** is the share of applicable checks that passed. For example, three passed checks and one unresolved check give 75% coverage. This figure does not predict the chance of winning.

| More sample files | What to try |
| --- | --- |
| [School amendment](samples/portfolio/school-amendment.pdf) | Upload it together with the school tender. Check the deadline change from June 11 to June 21. |
| [Solar scan](samples/portfolio/solar-scan.pdf) | Compare the text read from the scan with the original image. |
| [Cedar](samples/Cedar.pdf) and [Orchid](samples/Orchid.pdf) | Upload these separately to compare two tenders side by side. |
| [Full sample pack](samples/portfolio/README.md) | Test missing information, exemptions and failed checks. |

## Screenshots

| Welcome page | Dashboard with a new account |
| --- | --- |
| [![Welcome page with the steps to start a review](docs/screenshots/welcome.png)](docs/screenshots/welcome.png) | [![Dashboard showing the tender library, bookmarks and calendar](docs/screenshots/dashboard.png)](docs/screenshots/dashboard.png) |

## How the assistant finds answers

TenderIQ uses **retrieval-augmented generation (RAG)**. It searches the uploaded pages first. If you enable Gemini, it can write an answer using those passages. Without a Gemini key you can still search locally and read the matching excerpts.

```mermaid
flowchart TD
    Q[Your question] --> K[Find exact words and numbers]
    Q --> S[Find passages with similar meaning]
    K --> R[Combine and rank the matches]
    S --> R
    R --> P[Show excerpts and page numbers]
    R --> G[Optional Gemini answer with citations]
```

For example, “bid security” may lead to a clause called “earnest money deposit.” Open the cited page to check the wording and amount. A citation tells you where to look. You decide whether the passage supports the answer.

**Eligibility checks use rules.** The app compares reviewed requirements with saved company information. Missing evidence or a possible exemption may need a human decision.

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


## Configuration and limits

Keep secrets in your local `.env` file. Restart the workspace after changes.

| Setting | What to know |
| --- | --- |
| Tender upload | Up to 5 unlocked PDFs, 500 pages and 15 MB combined. Text extraction has a 2 million character limit. |
| Company evidence | Up to 5 MB per supporting PDF. |
| Scanned pages | Optical character recognition (OCR) reads text from images. The default budget is 10 image-only pages. Check unreadable pages manually. |
| OCR setup | Put English language data at `.models/tessdata/eng.traineddata` or set `TESSDATA_PREFIX`. Use `TENDER_OCR_LANGUAGE=eng` and adjust `TENDER_OCR_MAX_PAGES` as needed. |
| Local search | The first search may download MiniLM. For offline use, prepare the model in `.models/minilm/` first. |
| Optional Gemini | Set `GEMINI_API_KEY` for automatic extraction and generated answers. Only send documents you have permission to share. |
| Tender discovery | Set `TENDER_FEED_URL` to an authorized HTTPS feed. Without a feed, upload tenders manually. |

## How the app works

```mermaid
flowchart LR
    U[Web browser] --> A[Express API]
    A --> D[(Company and tender records)]
    A --> F[PDF storage]
    A --> P[Python document service]
    P --> L[Local text and search models]
    P -. Optional .-> G[Gemini]
```

| Part | Technology | Main job |
| --- | --- | --- |
| [Website](frontend/src) | React, TypeScript, Vite | Display documents, forms and results. |
| [Server](backend/src) | Node.js, Express | Manage accounts, apply eligibility rules and create reports. |
| [Database](backend/prisma) | Prisma, PGlite locally, PostgreSQL with pgvector in Docker | Store profiles, requirements and searchable text representations. |
| [Document reader](ai-service/documents.py) | Python, FastAPI, PyMuPDF, Tesseract | Read PDF text and scanned pages. |
| [Search](ai-service/rag.py) | MiniLM, BM25, reciprocal rank fusion | Combine matches by meaning with exact word and number matches. |

## API reference

<details>
<summary>Show the main routes for developers</summary>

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



</details>

## Tests

Run these commands from the project root after setup.

| Check | PowerShell command |
| --- | --- |
| Code quality | `npm run lint` |
| Website build | `npm run build --prefix frontend` |
| Server rules | `npm test --prefix backend` |
| Database | `npm test` |
| Company comparison with a simulated API | `node tests/company-comparison.mjs` |
| Full demo in Microsoft Edge | `node scripts/demo.mjs --test` |

For the Python tests, run the following commands.

```powershell
Push-Location ai-service
.\.venv\Scripts\python.exe -m pytest -q
Pop-Location
```

## Deployment and future work

The Windows setup runs locally. Publishing the source on GitHub does not host the application. The [Docker Compose file](docker-compose.yml) is for local deployment testing.

| Stage | Work remaining |
| --- | --- |
| Before public hosting | Serve the production frontend over HTTPS, disable demo seeding, protect secrets and verify account access. |
| Before storing real bids | Test file scanning, database permissions, backups and recovery. Verify external AI handling with approved documents. |
| Possible additions | Email alerts, multilingual review and automatic notices when tender terms change. |

## Author

[jayrathi77](https://github.com/jayrathi77)
