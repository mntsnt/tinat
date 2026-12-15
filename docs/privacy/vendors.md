# Third-Party Sub-Processors & Vendor Register
**Platform:** Tinat Health Research Ecosystem  
**Governance Standard:** Ethiopian Personal Data Protection Proclamation 1321/2024  
**Last Updated:** December 2026

**Status:** Active Compliance Register  

---

## 1. Overview & Vendor Management Principles

Under Proclamation 1321/2024 Articles 19 and 20, Tinat maintains a public inventory of third-party sub-processors, external APIs, and technical service providers. Participant data may be transmitted to a third party only for a documented purpose, with an appropriate legal basis and technical controls. Researchers remain responsible for study-specific notice, consent, ethics approval, and institutional requirements before using optional exports.

---

## 2. Third-Party Service Providers Register

| Vendor / Service | Category | Data Transmitted | Security Controls | Country / Hosting Region | Transfer Mechanism | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Email Service (SMTP / SendGrid / Resend)** | Transactional Email | Recipient email address, recipient name, verification token links, system alert text. | TLS 1.3 in transit, API key restricted to transactional templates, zero answer payload. | `<!-- TODO: HUMAN TASK: Confirm hosting country (e.g. EU / US / Local) -->` | Standard Contractual Clauses (SCCs) / In-jurisdiction SMTP | ACTIVE (Operational) |
| **Fayda National ID Program (NIDP / eSignet)** | Identity Verification | Salted SHA-256 hash of Fayda FAN / FIN, verification timestamp, verification status. *No raw biometric data or photos stored.* | TLS 1.3, asymmetric PKI signature verification, hashed identifiers only. | Ethiopia (Federal Democratic Republic of Ethiopia) | Sovereign Domestic Infrastructure | ACTIVE (National Identity Flow) |
| **Google Cloud (Gemini API)** | External Artificial Intelligence | User-provided prompts and de-identified study summaries when Gemini is selected. Do not include direct participant identifiers. | HTTPS API; server-side keys; key rotation. Guarded by `AI_EXTERNAL_ENABLED`. | `<!-- TODO: HUMAN TASK: Confirm Google Cloud datacenter location (e.g. Belgium / US) -->` | User-selected provider; confirm DPA and international transfer basis before production use | **OPTIONAL; available when configured and external AI is enabled** |
| **Google Workspace (Drive API / Sheets API)** | Research Data Export | On a researcher's explicit export action: linked study names, question text, submission timestamps, and answer values. Direct account IDs and respondent codes are omitted; free text may still identify people. | Per-user OAuth; `drive.file` scope; encrypted access and refresh tokens; server-side API calls; export is user initiated. | Google Workspace account holder's configured region | Researcher must confirm study notice, legal basis, ethics approval, and any applicable transfer requirements; exported copies are managed in the user's Google Drive | **OPTIONAL; researcher initiated** |
| **ORCID** | Researcher Identity | Researcher's verified ORCID iD returned after explicit authorization. Tinat does not retain the ORCID access token. | Server-side authorization-code exchange; `/authenticate` scope only; signed state; HTTPS in production. | ORCID Registry infrastructure | Researcher-initiated identity linking; see ORCID terms and privacy materials | **OPTIONAL; researcher initiated** |
| **Zotero Web API** | Reference Management | Citation fields explicitly selected for import: item title/type, creators, publication date/title, DOI, and URL. Notes and attachments are excluded. | Per-user OAuth 1.0a; personal-library read access only; no write or group access; encrypted API key at rest; server-side API calls. | Zotero API infrastructure | Researcher-initiated import into a project; see Zotero terms and privacy materials | **OPTIONAL; researcher initiated** |
| **Groq (Llama 3.3 70B)** | External Artificial Intelligence | User-provided prompts and de-identified study summaries when Groq is selected. Do not include direct participant identifiers. | HTTPS API; server-side keys; key rotation and failover. Guarded by `AI_EXTERNAL_ENABLED`. | `<!-- TODO: HUMAN TASK: Confirm Groq processing region -->` | User-selected provider; confirm DPA and international transfer basis before production use | **OPTIONAL; available when configured and external AI is enabled** |
| **OpenRouter / AI Inference Providers** | External Artificial Intelligence | Cohort aggregate analysis prompts *(Disabled by default)*. **Zero participant identifiers.** | TLS 1.3, ephemeral processing, zero training retention agreements. | `<!-- TODO: HUMAN TASK: Confirm OpenRouter inference cluster locations -->` | Explicit Admin Toggle + De-identified Cohorts Only | **DISABLED BY DEFAULT** (`AI_EXTERNAL_ENABLED=false`) |
| **Object Storage (Local / AWS S3 / Cloudflare R2)** | File & Asset Storage | Study banner graphics, user profile avatars, research protocol attachments. | Encrypted at rest (AES-256), presigned expiring URLs, private bucket ACLs. | `<!-- TODO: HUMAN TASK: Finalize bucket region (In-country hosting required for clinical trials) -->` | Encrypted Storage Container | ACTIVE |
| **Database Host (PostgreSQL)** | Primary Data Store | All encrypted application tables, double-entry ledger, de-identified research answers. | PostgreSQL over TLS (SSL mode require), append-only trigger guards, restrictive database roles (`tinat_app_role`). | `<!-- TODO: HUMAN TASK: Verify dedicated local/cloud server location -->` | Primary Server Infrastructure | ACTIVE |
| **External Cash Payment and Withdrawal Services** | Financial Services *(Quarantined)* | None during standard operation. Legacy transaction reference records only. | Quarantined behind `CASH_PAYMENTS_ENABLED=false` and `WITHDRAWALS_ENABLED=false`. | Not applicable | Quarantined Feature Flags | **DISABLED** |
| **Verify.et** | Bank / Mobile-Money Transaction Verification | Researcher-submitted bank or wallet, transaction reference, and verification result for collector-budget payments. No study answers are sent. | Server-side API key, signed timestamped webhook, duplicate event and reference checks, exact ETB amount and registered settlement-account match. | Ethiopia | HTTPS API and signed webhook | **DISABLED UNTIL CASH PAYMENTS ARE ENABLED** |

---

## 3. External AI Boundary Enforcement Policy

To protect research data when external AI providers are used:
1. **Server-Side Gate:** `AI_EXTERNAL_ENABLED=false` disables external AI. Without an explicit `false`, configuring an AI provider key enables external AI by default; review this setting before production use.
2. **Server-Side Rejection:** All AI route handlers (`/api/ai/chat`, `/api/ai/analyze`, `executeAIChat`, `executeAIAnalysis`) reject incoming requests with HTTP `403 Forbidden` (`AI_EXTERNAL_DISABLED`) when the flag is disabled.
3. **Prompt Data:** Study-analysis context is derived from computed statistics, but user-provided prompts and other feature context are not guaranteed to be free of personal data. Do not include participant names, emails, phone numbers, or other direct identifiers in prompts.

---

## 4. Human Tasks & Legal Review Placeholders

- `<!-- TODO: HUMAN TASK: Appoint legal counsel to review international data transfer adequacy under Proclamation 1321/2024 Art. 36 -->`
- `<!-- TODO: HUMAN TASK: Execute formal Data Processing Addenda (DPAs) with transactional email provider and cloud hosting provider -->`
- `<!-- TODO: HUMAN TASK: National ID Program (NIDP) Relying-Party Agreement execution and production credential sign-off -->`
