# TenderIQ — Project Context

> **Purpose:** This document provides a concise, up-to-date overview of the TenderIQ repository for developers, reviewers and external AI coding assistants.
>
> **Repository:** https://github.com/AnanyaB27/TenderIQ  
> **Last reviewed:** 2 December 2026  
> **Source of truth:** The current source code, configuration files and migrations take precedence over this summary. Do not assume a feature is fully operational merely because it is described here.

---

## 1. Project Overview

**TenderIQ — AI-Powered Procurement Intelligence for MSMEs**

TenderIQ is an AI-assisted procurement intelligence platform designed to help Micro, Small and Medium Enterprises (MSMEs) understand and evaluate government tender opportunities.

Government tender documents often contain lengthy eligibility conditions, financial requirements, technical specifications and supporting-document instructions. Manually reviewing these documents can be time-consuming and difficult for businesses without dedicated procurement teams.

TenderIQ aims to bring tender discovery, document processing, organisation profiling, eligibility evaluation, evidence review and bid-preparation assistance into one platform.

The system is intended to support informed procurement decisions. Its evaluation findings and AI-generated content must be reviewed against the original tender documents before being used for actual bidding.

## 2. Main Objectives

1. Simplify the discovery and review of relevant tender opportunities.
2. Reduce manual effort involved in understanding tender documents.
3. Organise MSME business information for tender evaluation.
4. Compare tender requirements against available organisation information.
5. Provide structured evaluation findings and supporting evidence.
6. Assist users in preparing bid-response drafts.
7. Keep human review and verification part of the procurement workflow.

## 3. Technology Stack

| Layer               | Technology              | Responsibility                                                     |
| ------------------- | ----------------------- | ------------------------------------------------------------------ |
| Frontend            | React, TypeScript, Vite | User interface and application workflows                           |
| Styling             | Tailwind CSS            | UI styling                                                         |
| Backend             | NestJS, TypeScript      | REST APIs and application business logic                           |
| ORM                 | TypeORM                 | Relational database access                                         |
| AI Engine           | Python, FastAPI         | AI and document-intelligence services                              |
| Database            | PostgreSQL              | Structured application and document data                           |
| Vector Search       | pgvector                | Embedding storage and similarity retrieval                         |
| Generative AI       | Google Gemini           | Configured AI-assisted generation and analysis                     |
| Supporting Services | Redis, MinIO            | Caching, background processing and object storage where configured |
| Infrastructure      | Docker, Docker Compose  | Local service orchestration                                        |
| Version Control     | Git, GitHub             | Source control and collaboration                                   |

**Important:** This is the technology stack represented by the current project documentation and repository. Individual services and integrations must still be tested in their configured environment.

The project does not use Next.js, Claude or Voyage AI as its current documented technology stack.

## 4. System Architecture

TenderIQ is organised into three main application components.

### 4.1 Frontend — React + TypeScript + Vite

The frontend provides the user-facing application.

Its responsibilities include:

- User authentication interfaces.
- Tender discovery and browsing.
- Organisation profile management.
- Tender document upload.
- Evaluation result presentation.
- Evidence and risk information display.
- Bid-drafting workflows.

### 4.2 Backend — NestJS + TypeScript

The backend provides the main application API and business logic.

Its responsibilities include:

- Authentication and user-related operations.
- Organisation and membership management.
- Tender and document-related operations.
- Application data persistence.
- API orchestration.
- Communication with the AI Engine.
- Supporting application workflows.

TypeORM is used for relational database access.

### 4.3 AI Engine — Python + FastAPI

The AI Engine provides document-intelligence and AI-related processing.

Its repository modules cover:

- Document parsing and extraction.
- Text processing and chunking.
- Embedding generation.
- Tender and requirement matching.
- Evaluation-related processing.
- Semantic retrieval and RAG.
- AI-assisted drafting.

Google Gemini is used for configured generative AI operations.

### 4.4 Data and Supporting Infrastructure

- PostgreSQL stores structured application and processing data.
- pgvector supports vector storage and semantic retrieval.
- Redis provides supporting caching or background-processing infrastructure where configured.
- MinIO provides object-storage functionality where configured.
- Docker Compose defines the local multi-service environment.

## 5. Main Application Workflow

The intended TenderIQ workflow is:

1. A user discovers or selects a tender.
2. The user uploads or processes the relevant tender document.
3. The document-processing pipeline extracts available PDF text.
4. Extracted text is divided into page-aware chunks.
5. Document content and metadata are stored for downstream processing.
6. Relevant tender information is retrieved using the configured retrieval infrastructure.
7. Tender requirements are considered alongside the organisation's available business profile.
8. Evaluation and matching logic generate structured findings.
9. The user reviews eligibility information, supporting evidence and risk indicators.
10. The user can generate a bid-response draft using available tender context.
11. The generated output is reviewed and verified by the user before any submission.

The actual availability of each step depends on the relevant service configuration and integration status.

## 6. AI and Evaluation Approach

TenderIQ combines AI-assisted processing with structured evaluation logic.

### AI-assisted processing

Google Gemini is used by configured services for tasks such as:

- Analysing extracted tender content.
- Generating structured summaries or responses.
- Supporting bid-drafting workflows.
- Other configured generative AI operations.

### Deterministic evaluation

Where implemented, rule-based evaluation logic is used to compare extracted tender requirements with available organisation information.

This separation is important:

- AI can assist with interpreting unstructured information.
- Structured rules can evaluate explicit conditions.
- Evaluation findings should remain explainable and reviewable.
- Missing or uncertain information should not be treated as confirmed eligibility.

### Retrieval-Augmented Generation (RAG)

The project includes a retrieval-oriented architecture involving:

- Document chunking.
- Embedding generation.
- Vector storage using PostgreSQL and pgvector.
- Semantic retrieval of relevant document content.
- Use of retrieved context in downstream AI operations.

RAG is intended to provide relevant tender context to AI-assisted workflows rather than relying exclusively on a model's general knowledge.

The effectiveness of retrieval and grounding should be evaluated using actual tender documents and test cases.

## 7. Evidence and Human Review

TenderIQ is intended to make evaluation findings easier to inspect.

Relevant evidence may include:

- Extracted tender text.
- Document page information.
- Matching requirements.
- Organisation information considered during evaluation.
- Risk indicators and evaluation explanations.

The system should not present unsupported AI-generated claims as verified facts.

Human verification remains necessary, particularly for:

- Legal and contractual conditions.
- Financial eligibility.
- Technical qualifications.
- Certifications and supporting documents.
- Final bid-response content.

## 8. Repository Structure

```text
TenderIQ/
├── .github/                 # GitHub workflows and repository configuration
├── ai-engine/               # Python FastAPI AI engine
├── backend/                 # NestJS backend API
├── docker/                  # Docker-related configuration
├── docs/                    # Technical and project documentation
├── frontend/                # React + TypeScript + Vite frontend
├── .editorconfig
├── .gitignore
├── CONTEXT.md               # Project context for developers and AI tools
├── PROJECT_MEMORY.md        # Development status and known issues
├── README.md                # Main project documentation
├── docker-compose.yml       # Local development orchestration
└── docker-compose.prod.yml  # Production-shaped configuration
```

Refer to the actual repository tree for the complete folder and file structure.

## 9. Development and Configuration

The project contains separate frontend, backend and AI-engine services.

Relevant configuration files include:

- `frontend/package.json`
- `backend/package.json`
- `ai-engine/requirements.txt`
- `backend/.env.example`
- `ai-engine/.env.example`
- `docker-compose.yml`
- `docker-compose.prod.yml`

Use the example environment files as templates for local configuration.

Never commit:

- Real API keys.
- Database passwords.
- JWT secrets.
- OAuth credentials.
- Private tokens.
- Other sensitive environment values.

Before running the application, verify that the configured ports, service URLs, database settings and required environment variables match the local environment.

The root Docker Compose configuration is intended to orchestrate the application's supporting services and application components.

## 10. Current Implementation and Verification Status

TenderIQ contains substantial implementation across the frontend, backend and AI-engine directories.

The repository includes:

- A React-based frontend.
- A NestJS application backend.
- Organisation and tender-related backend functionality.
- Authentication and role-related guard implementations.
- A Python FastAPI AI engine.
- Document-processing and extraction modules.
- Matching, retrieval and drafting-related modules.
- PostgreSQL and pgvector integration code.
- Docker configuration and project documentation.

However, the existence of source code does not automatically establish successful end-to-end execution.

The following must be assessed separately:

| Verification level  | Meaning                                                       |
| ------------------- | ------------------------------------------------------------- |
| Implemented         | Relevant source code exists                                   |
| Build verified      | The relevant service builds successfully                      |
| Locally tested      | The feature has been exercised in a local environment         |
| Integration tested  | Connected services work together                              |
| End-to-end verified | The complete user workflow has been successfully demonstrated |

Do not describe an unverified feature as fully tested or production-ready.

## 11. Known Limitations and Scope Boundaries

- OCR for scanned or image-only PDFs should not be considered a verified end-to-end capability without an actual successful test.
- Document extraction quality depends on PDF structure and text availability.
- Evaluation results depend on the accuracy and completeness of extracted tender information and organisation profiles.
- AI-generated summaries and drafts can contain errors and require human verification.
- A validated predictive model for tender-win probability should not be claimed unless supported by an implemented and evaluated model.
- Production deployment and environment-specific configuration require separate validation.
- Retrieval quality and evaluation accuracy require representative test documents and measurable benchmarks.

## 12. Future Enhancements

Potential future improvements include:

- More robust scanned-document OCR.
- Additional tender-source integrations.
- Improved evidence traceability.
- Larger evaluation datasets and retrieval benchmarks.
- More comprehensive bid-draft validation.
- Expanded automated testing.
- Improved monitoring, performance and deployment processes.
- Additional usability improvements.

These are potential enhancements, not claims about current implementation.

## 13. Guidance for AI Coding Assistants

When assisting with this repository:

1. Treat the actual source code as the final authority.
2. Inspect the relevant files before proposing modifications.
3. Do not assume access to the developer's local filesystem.
4. Request file contents when necessary.
5. Preserve the existing architecture and working implementation.
6. Avoid unnecessary rewrites and dependencies.
7. Never invent endpoints, functions, schemas or test results.
8. Do not expose or request actual credentials.
9. Distinguish implemented functionality from verified functionality.
10. Provide complete revised files when asked to modify a file.
11. Explain the impact of changes and provide commands to verify them.
12. Keep documentation aligned with the actual implementation.

---

**TenderIQ — Making procurement intelligence more accessible to MSMEs.**
