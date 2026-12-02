# TenderIQ — Project Memory & Development Tracker

> **Purpose:** Living development tracker for the TenderIQ project. This document records the current repository structure, implementation areas, known issues, verification status and outstanding work.
>
> **Repository:** https://github.com/AnanyaB27/TenderIQ  
> **Branch:** `main`  
> **Last reviewed:** 2 December 2026
>
> **Important:** This document is a development summary, not a substitute for source-code inspection. The current repository implementation takes precedence whenever a discrepancy exists.

---

## 1. Project Overview

TenderIQ is an AI-powered procurement intelligence platform designed to assist MSMEs with government tender discovery, document processing, eligibility evaluation, evidence review and bid preparation.

The application is organised into three major components:

1. Frontend — React, TypeScript and Vite.
2. Backend — NestJS and TypeScript.
3. AI Engine — Python and FastAPI.

The main data layer uses PostgreSQL with pgvector for vector storage and semantic retrieval.

Google Gemini is the configured generative AI provider.

The project is developed as an academic final-year/mini-project and is intended to demonstrate the integration of web technologies, backend APIs, document processing, AI-assisted analysis and database-backed retrieval.

---

## 2. Current Repository Structure

```text
TenderIQ/
├── .github/
├── ai-engine/
├── backend/
├── docker/
├── docs/
├── frontend/
├── .editorconfig
├── .gitignore
├── CONTEXT.md
├── LICENSE
├── PROJECT_MEMORY.md
├── README.md
├── TenderIQ Report.pdf
├── TenderIQ Research Paper.docx
├── TenderIQ_Final_Review.pptx
├── docker-compose.yml
├── docker-compose.prod.yml
├── frontend_tree.txt
└── package-lock.json
```

The three main application components are maintained separately.

---

## 3. Technology Stack

| Component                 | Technology              |
| ------------------------- | ----------------------- |
| Frontend                  | React, TypeScript, Vite |
| UI styling                | Tailwind CSS            |
| Backend                   | NestJS, TypeScript      |
| ORM                       | TypeORM                 |
| AI Engine                 | Python, FastAPI         |
| Database                  | PostgreSQL              |
| Vector storage            | pgvector                |
| Generative AI             | Google Gemini           |
| Supporting infrastructure | Redis, MinIO            |
| Containerisation          | Docker, Docker Compose  |
| Version control           | Git, GitHub             |

Do not reintroduce outdated technology descriptions such as Next.js, Claude API or Voyage AI unless the actual implementation is deliberately changed.

---

## 4. Implementation Areas

The following table describes the major implementation areas represented in the repository. It does not imply that every workflow has passed end-to-end testing.

| Module                  | Responsibility                                       | Status                                         |
| ----------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| Frontend                | User interface and application workflows             | Implemented                                    |
| Authentication          | User authentication and protected application access | Implemented; integration verification required |
| Organisation management | Organisation and membership-related operations       | Implemented                                    |
| Tender management       | Tender discovery and tender-related APIs             | Implemented                                    |
| Document management     | Tender document upload and related processing        | Implemented                                    |
| PDF processing          | Text extraction and document preparation             | Implemented                                    |
| Chunking                | Organising extracted text into document chunks       | Implemented                                    |
| Embeddings              | Embedding generation and storage integration         | Implemented                                    |
| Semantic retrieval      | Retrieval using vector-related infrastructure        | Implemented                                    |
| Tender matching         | Requirement and organisation matching logic          | Implemented                                    |
| Evaluation              | Structured tender eligibility and evaluation logic   | Implemented                                    |
| Evidence handling       | Evidence-related information for evaluation          | Implemented                                    |
| Bid drafting            | AI-assisted draft generation                         | Implemented                                    |
| Database                | PostgreSQL and TypeORM integration                   | Implemented                                    |
| Vector database support | PostgreSQL and pgvector integration                  | Implemented                                    |
| Docker                  | Local and production-shaped configuration            | Present; environment validation required       |
| Automated testing       | Unit, integration and end-to-end verification        | Further verification required                  |

**Status definitions:**

- Implemented: Relevant implementation exists in the repository.
- Build verified: A successful build has been observed.
- Locally tested: Feature has been exercised in a local environment.
- Integration tested: Connected services have been tested together.
- End-to-end verified: The complete user workflow has been demonstrated successfully.

Never upgrade a status without actual verification evidence.

---

## 5. Architecture Summary

### Frontend

The frontend is a React and TypeScript application built using Vite.

It provides interfaces for:

- Authentication.
- Tender discovery.
- Organisation information.
- Tender document workflows.
- Evaluation results.
- Evidence review.
- Bid drafting.

### Backend

The backend is built using NestJS and TypeScript.

It is responsible for:

- Application APIs.
- Authentication and access-control logic.
- Organisation management.
- Tender and document-related operations.
- Database persistence.
- Communication with the AI Engine.

TypeORM is used for database access.

### AI Engine

The AI Engine uses Python and FastAPI.

Its responsibilities include:

- Document processing.
- Extraction and text preparation.
- Embedding generation.
- Requirement matching.
- Evaluation-related operations.
- Semantic retrieval.
- AI-assisted drafting.

Google Gemini is used for configured generative AI operations.

### Database and supporting services

- PostgreSQL stores structured application data.
- pgvector supports vector storage and semantic retrieval.
- Redis provides supporting infrastructure where configured.
- MinIO provides object storage where configured.

---

## 6. AI Processing and Evaluation

TenderIQ uses a combination of AI-assisted processing and structured evaluation logic.

### AI-assisted processing

Gemini supports configured tasks such as:

- Tender content analysis.
- Structured summarisation.
- AI-assisted drafting.
- Other configured language-generation operations.

### Rule-based evaluation

The project also contains matching and evaluation logic intended to compare tender conditions with available organisation information.

The purpose of combining these approaches is to make evaluation more structured and reviewable.

AI-generated information should not be treated as verified evidence by itself.

### Semantic retrieval and RAG

The AI Engine contains components for:

- Text chunking.
- Embedding generation.
- Vector storage.
- Similarity-based retrieval.
- Supplying relevant document context to downstream operations.

The retrieval pipeline should be evaluated against actual tender documents to assess relevance and reliability.

---

## 7. Current Known Issues and Verification Priorities

The following items should be treated as outstanding review points until resolved and verified.

| Issue                                                         | Area                | Priority | Status                       |
| ------------------------------------------------------------- | ------------------- | -------- | ---------------------------- |
| Summary endpoint uses `GEMINI_API_KEY` and `gemini-1.5-flash` | AI Engine           | High     | Needs correction and testing |
| Gemini configuration consistency across services              | AI Engine           | High     | Needs review                 |
| Docker Compose environment-file handling                      | Infrastructure      | Medium   | Needs validation             |
| OCR execution inside the AI Engine Docker image               | Document processing | Medium   | Needs verification           |
| Hardcoded frontend API URLs, if any remain                    | Frontend            | Medium   | Needs review                 |
| Full database migration on a fresh database                   | Database            | High     | Needs verification           |
| Complete frontend-to-backend-to-AI workflow                   | Integration         | High     | Needs verification           |
| Organisation-level data isolation                             | Security            | High     | Needs integration testing    |
| Automated test coverage across services                       | Quality             | Medium   | Needs review                 |
| Documentation alignment                                       | Documentation       | Medium   | In progress                  |

### Additional notes

#### Gemini summary endpoint

The current `ai-engine/app/api/v1/summary_router.py` reads `GEMINI_API_KEY` and initialises `gemini-1.5-flash`.

This needs to be checked against the current Gemini API model availability, installed SDK and the environment-variable conventions used by the rest of the AI Engine.

Do not assume the summary endpoint works merely because other Gemini services work.

#### Access control

The current repository includes JWT and role-related guard implementations.

The `RolesGuard` checks route-level role requirements against the active organisation membership populated on the request. The required execution order and integration with the authentication and membership guards should still be verified through actual protected-route tests.

#### Docker and OCR

Docker configuration should be validated using the actual local environment.

OCR dependencies must be tested inside the container, not only on the developer's machine.

---

## 8. Documentation Inventory

| Document                       | Purpose                              | Maintenance                                       |
| ------------------------------ | ------------------------------------ | ------------------------------------------------- |
| `README.md`                    | Public project overview and setup    | Keep aligned with current features                |
| `CONTEXT.md`                   | Concise project context for AI tools | Update when architecture changes                  |
| `PROJECT_MEMORY.md`            | Development tracker and known issues | Update after significant changes                  |
| `docs/`                        | Detailed technical documentation     | Reconcile with implementation                     |
| `TenderIQ Report.pdf`          | Academic project report              | Keep consistent with final implementation         |
| `TenderIQ Research Paper.docx` | Research paper                       | Keep consistent with methodology and results      |
| `TenderIQ_Final_Review.pptx`   | Project presentation                 | Keep consistent with the demonstrated application |

The source code is the final authority for actual implementation details.

---

## 9. Recommended Final Verification Workflow

Before declaring TenderIQ complete, verify the following.

### Application setup

- [ ] Frontend dependencies install successfully.
- [ ] Backend dependencies install successfully.
- [ ] AI Engine dependencies install successfully.
- [ ] Environment variables are configured correctly.
- [ ] Database starts and migrations execute.

### Backend and security

- [ ] Authentication works.
- [ ] JWT-protected routes work.
- [ ] Organisation membership checks work.
- [ ] Role restrictions work.
- [ ] Organisation data isolation is tested.

### Tender processing

- [ ] Tender discovery works.
- [ ] Tender document upload works.
- [ ] Text-based PDF extraction works.
- [ ] Scanned PDF OCR is tested where supported.
- [ ] Document chunking works.
- [ ] Embedding generation works.
- [ ] Vector storage and retrieval work.

### AI and evaluation

- [ ] Gemini configuration is valid.
- [ ] Tender summaries work.
- [ ] Matching and evaluation return structured results.
- [ ] Evidence references are relevant.
- [ ] Bid drafting works with retrieved context.
- [ ] Missing information is handled safely.

### Integration and deployment

- [ ] Frontend communicates with backend.
- [ ] Backend communicates with AI Engine.
- [ ] Database operations persist correctly.
- [ ] Docker images build.
- [ ] Docker Compose starts the intended services.
- [ ] Errors are handled without exposing secrets.

### Academic readiness

- [ ] README accurately describes the project.
- [ ] Architecture explanation matches implementation.
- [ ] Screenshots show the actual application.
- [ ] Team contributions are accurate.
- [ ] Limitations are documented.
- [ ] Demonstration workflow is prepared.

Unchecked items must not be presented as successfully verified.

---

## 10. Development Rules

1. The current repository is the source of truth.
2. Inspect existing implementations before modifying them.
3. Preserve working functionality.
4. Avoid unnecessary rewrites.
5. Do not introduce unrelated dependencies.
6. Do not hardcode credentials or API keys.
7. Never claim a test passed without actual output.
8. Distinguish implementation from testing and verification.
9. Keep `README.md`, `CONTEXT.md` and this tracker consistent.
10. Update this tracker when meaningful development work or verification is completed.
11. Keep known limitations visible rather than hiding them.
12. Prioritise reliability and correctness over adding unnecessary features.

---

## 11. Project Status Summary

TenderIQ has a modular full-stack architecture with a React frontend, NestJS backend and Python FastAPI AI Engine.

The repository contains implementation across tender management, document processing, organisation information, AI-assisted matching, evaluation, semantic retrieval and bid drafting.

The current development focus is on:

1. Maintaining consistency across AI configuration.
2. Verifying service integration.
3. Validating deployment configuration.
4. Testing security and data isolation.
5. Improving documentation.
6. Demonstrating the existing application reliably.

The project should be considered complete for a given feature only when its implementation and relevant verification evidence are available.

**Current phase:** Final stabilisation, documentation alignment and academic demonstration preparation.

**Next priority:** Resolve the known high-priority configuration issues and verify the main tender-to-evaluation-to-drafting workflow.

---

**TenderIQ — AI-Powered Procurement Intelligence for MSMEs.**
