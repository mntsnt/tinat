<p align="center">
  <img src="./public/tinat-mark.png" alt="Tinat logo" width="96">
</p>

<h1 align="center"><a href="https://tinat.et/">Tinat Research Ecosystem</a></h1>

<p align="center">
  A research collaboration platform connecting researchers, participants, and field teams.
</p>

<p align="center">
  <a href="https://tinat.et/">Website</a> |
  <a href="mailto:contact.tinatet@gmail.com">Contact</a>
</p>

## About Tinat

Tinat Research Ecosystem brings study creation, participant engagement, field data collection, and research analysis together in one platform. Its purpose is to make research workflows easier to coordinate and more accessible to research communities in Ethiopia and across Africa.

This repository contains the Tinat web platform. Tinat supports researchers and institutions while giving participants and field teams dedicated tools to engage with research.

## What Tinat Provides

- **Study management:** Create and manage research studies, protocols, questionnaires, and consent workflows.
- **Participant engagement:** Discover studies, review consent information, and participate in research.
- **Tinat Forms:** Create private, link-based forms for collecting information outside the public study directory.
- **Tinat Ask:** Support public academic questions and researcher responses.
- **Field operations:** Coordinate data collectors, monitor collection progress, and support offline work.
- **Research analysis:** View study statistics and use the AI research assistant. Gemini is the default provider; Groq is available as a selectable option.
- **Literature discovery:** Find research papers and save references to project bibliographies.
- **Research outputs:** Visualize findings and export datasets for common research tools.
- **Governance:** Manage digital consent, ethics workflows, and participant withdrawal requests.

Tinat Credits are non-cash platform credits and have no monetary value. External cash-payment integrations are not currently enabled.

## Organization

- **Name:** Tinat Research Ecosystem
- **Focus:** Research collaboration, participant engagement, and responsible field data collection
- **Website:** [tinat.et](https://tinat.et/)
- **Contact:** [contact.tinatet@gmail.com](mailto:contact.tinatet@gmail.com)

Tinat is built around respectful participation, responsible data handling, and practical tools for research teams. See the [vendor register](./docs/privacy/vendors.md) and [privacy notice template](./docs/privacy/templates/privacy-notice-template.md) for information about external services and data processing.

## Technology

- **Web application:** Next.js 16 App Router, React, TypeScript, and Tailwind CSS
- **API:** Next.js Route Handlers
- **Data:** PostgreSQL and Prisma ORM
- **AI:** Google Gemini by default, with Groq as a selectable provider
- **Authentication:** JWT sessions, Fayda identity verification, and Google OAuth

### Optional Google Drive dataset export

The project export flow uses the existing Google OAuth web client, but keeps its callback separate from Google sign-in. Enable the **Google Drive API** and **Google Sheets API** in the existing Cloud project. The integration requests only `https://www.googleapis.com/auth/drive.file`; `https://googleapis.com` is not a valid OAuth scope.

Add these authorized redirect URIs under **Google Auth Platform > Clients**:

- Production: `https://tinat.et/api/integrations/google/callback`
- Local development: `http://localhost:3000/api/integrations/google/callback`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the existing web OAuth client values, `GOOGLE_INTEGRATION_REDIRECT_URI` to the exact URI for the environment, and `GOOGLE_TOKEN_ENCRYPTION_KEY` to a base64-encoded 32-byte key. Generate a key with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` and keep it server-side; do not commit it or use a `NEXT_PUBLIC_` prefix. Apply the migration with the deployment's normal Prisma migration process before deploying the feature.

Exported spreadsheets contain linked study names, question text, submission timestamps, and answer values. Exports omit account IDs and respondent codes, but free-text answers may identify participants. Researchers must follow study consent, ethics approval, and institutional rules before exporting.

### Stata dataset export

The project Datasets section can export a Stata 14+ version 118 `.dta` file or a ZIP containing the dataset, a starter `analysis.do`, and a variable-name map. The study workspace's Export data section provides a study-specific ZIP with the same Stata artifacts, using the existing study de-identification rules. Export generation runs on the server using the `@irbisadm/statfmt` and `archiver` npm dependencies; it requires neither a Stata server license nor cloud OAuth. The optional direct-load command is available for project exports only and uses a project-scoped, 15-minute signed token. Keep `AUTH_SECRET` private and configured on the server. Free-text responses may still identify participants and should be reviewed before sharing.

### R and RStudio dataset export

The project Datasets section and each study's Export data section can export an `.rds` dataset and a Quarto report template with publication-ready starter figures. Study exports are study-specific and use the existing study de-identification rules. The server uses Python 3 with `rdata` for RDS files and `pyreadstat` for SPSS files; install both through `python -m pip install -r requirements-r-export.txt`. AletCloud builds use the repository Dockerfile, which installs Python and these dependencies in the production image. Other Node runtimes must provide the same Python environment. Set `R_EXPORT_PYTHON` only when the Python executable is not available as `python` (Windows) or `python3` (Linux/macOS). Rendering the report requires R, Quarto, and the R packages listed in the template; PDF output may additionally require a LaTeX installation. Neither an R license nor cloud OAuth is required on Tinat. Free-text responses may still identify participants and should be reviewed before sharing.

### Study missing-data cleaning and SPSS export

The study Analysis workspace reports missing answer cells (including individual grid rows) and lets researchers exclude responses missing required items from the active analysis cohort. Exclusions are non-destructive: original participant submissions remain unchanged. The SPSS `.sav` export uses the current filtered cohort and any derived composite scores created in that analysis session. It applies the study's de-identification rules and uses `pyreadstat` from `requirements-r-export.txt` to write the native file.

### Telebirr payments

New researcher study funding and collector-budget deposits use Telebirr transaction references verified by Verify.et. Participant withdrawal requests accept Telebirr numbers only; collector payouts are recorded against each collector's registered Telebirr phone number. Existing historical bank withdrawal records remain available to administrators for processing.

Configure `TELEBIRR_RECIPIENT_NAME` and `TELEBIRR_RECIPIENT_NUMBER` as private server environment variables, alongside `VERIFY_ET_API_KEY` and `VERIFY_ET_WEBHOOK_SECRET`. Configure Verify.et's webhook to call `https://tinat.et/api/webhooks/verify-et` in production. Do not commit the recipient values or expose them through `NEXT_PUBLIC_` variables. The recipient details are returned only to an authenticated owner of the relevant study. Apply the Telebirr payment migration with the deployment's normal Prisma migration process before deploying.

Cash payments remain disabled by default. Enable `CASH_PAYMENTS_ENABLED` only after the required legal approval is complete and `LEGAL_APPROVAL_REF` is set; production startup rejects enabling real-money flows without that approval reference. Chapa is no longer used to initialize new study-funding checkouts.

### Optional ORCID and Zotero connections

ORCID linking uses the ORCID authorization-code flow with only the `/authenticate` scope. Tinat stores the verified ORCID iD, not the ORCID access token. Register exact callbacks with the relevant ORCID client:

- Production: `https://tinat.et/api/integrations/orcid/callback`
- Local development: `http://localhost:3000/api/integrations/orcid/callback`

Set `ORCID_ENVIRONMENT` to `sandbox` or `production` to match the client credentials, then configure `ORCID_CLIENT_ID`, `ORCID_CLIENT_SECRET`, and `ORCID_REDIRECT_URI`. Production must use the canonical `tinat.et` callback shown above; temporary deployment hostnames are rejected. Test with sandbox credentials before switching to production.

Zotero uses OAuth 1.0a, not OAuth 2. Register the application at [Zotero OAuth apps](https://www.zotero.org/oauth/apps) with these exact callbacks:

- Production: `https://tinat.et/api/integrations/zotero/callback`
- Local development: `http://localhost:3000/api/integrations/zotero/callback`

Configure `ZOTERO_CLIENT_KEY`, `ZOTERO_CLIENT_SECRET`, and `ZOTERO_REDIRECT_URI`. Production must use the canonical `tinat.et` callback shown above; temporary deployment hostnames are rejected. The connection requests read-only access to the user's personal library; it does not request notes, group-library access, or write access. Researchers explicitly select citations to import into a project. Tinat imports citation fields only, excluding notes and attachments.

Set `INTEGRATION_TOKEN_ENCRYPTION_KEY` to a server-only base64-encoded 32-byte key. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`; never use a `NEXT_PUBLIC_` prefix or commit the secret. Apply the ORCID/Zotero Prisma migration with the deployment's normal migration process before enabling these routes. Disconnecting Zotero revokes its API key; disconnecting ORCID removes the local Tinat link, and users can revoke the ORCID grant from their ORCID trusted-organizations settings.

## Run Tinat Locally

### Requirements

- Node.js and npm
- PostgreSQL

### Setup

1. Clone the repository and enter the application directory:

   ```bash
   git clone https://github.com/mntsnt/tinat.git
   cd tinat/app
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a local environment file from [`.env.example`](./.env.example):

   ```bash
   cp .env.example .env
   ```

4. Configure `DATABASE_URL` and `AUTH_SECRET`. For Gemini, set one or more of `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, and `GEMINI_API_KEY_3`; the legacy `GEMINI_API_KEY` is also supported. Gemini rotates among the configured numbered keys per server process. To enable Groq, set one or more of `GROQ_API_KEY_1`, `GROQ_API_KEY_2`, and `GROQ_API_KEY_3`.

   Keep API keys server-side. Do not prefix them with `NEXT_PUBLIC_`, commit them, or share them in issues or pull requests. `SCHOLARXIV_API_KEY` enables ScholarXiv search; `PUBMED_API_KEY` is optional and raises the PubMed E-utilities request limit.

5. For a local database, sync the Prisma schema:

   ```bash
   npx prisma db push
   ```

   Use the deployment and migration process appropriate to your environment for an existing or production database.

6. Start the application:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

### Local synthetic researcher, participant, and study fixture

The optional `seed:local-test` command creates clearly labeled synthetic researcher and participant accounts, an active test study, and 60 generated responses. Both accounts are email-verified, Fayda-verified, and marked as having accepted current platform agreements only to exercise authenticated local UI flows; the fixture is not a real person or research dataset. The command never reads `.env` or `.env.local` and requires an explicit `LOCAL_TEST_DATABASE_URL` pointing to PostgreSQL on `localhost`, `127.0.0.1`, or `::1`, with the database named `tinat_test`, plus `APP_ENV=local-test` and `RUN_LOCAL_TEST_SEED=YES`.

In PowerShell, point schema setup and seeding at the dedicated local database:

```powershell
$env:LOCAL_TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/tinat_test"
$env:APP_ENV = "local-test"
$env:RUN_LOCAL_TEST_SEED = "YES"
$env:DATABASE_URL = $env:LOCAL_TEST_DATABASE_URL
npx prisma db push
npm run seed:local-test
```

The seed command generates separate fresh passwords for both accounts and prints them once. It resets both passwords when rerun. Do not use a production or staging connection string for this fixture.

## External AI and Data

Setting `AI_EXTERNAL_ENABLED=false` disables external AI processing. Otherwise, configuring an AI provider key enables it by default. When AI is used, prompts and relevant research context may be sent to the selected provider. Do not include participant identifiers in prompts, and use AI features in accordance with study consent and institutional requirements.

## Email Notifications

Platform email notifications use the existing branded SMTP service. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `SUPPORT_EMAIL` in the deployment environment. Without SMTP credentials, delivery is simulated and notifications are not sent.

The application emails `iammintesnot@gmail.com` about new registrations, public study publications, moderation reports, and participant or field-collector payout requests and status changes. Researchers receive one-time progress emails when a study reaches 25%, 50%, 75%, and 100% of its response target.

Verified participants receive a weekly digest only when their latest platform consent record opts into relevant-study emails. The GitHub Actions workflow runs every Monday at 06:00 UTC and includes newly published studies since the previous successful digest. Configure the repository Actions secrets `TINAT_APP_URL` (the production base URL) and `CRON_SECRET`, and set the same `CRON_SECRET` in the application environment. These must be repository-level Actions secrets unless the workflow job explicitly uses an environment. SMTP credentials belong in the application hosting environment, not GitHub; without them delivery is simulated and the digest is marked failed. The workflow can also be started manually from the Actions tab.

The CI workflow runs on pushes and pull requests targeting `main`, and can also be started manually. It uses a disposable PostgreSQL service and runs lint, tests, inventory and page-weight checks, and a production build; it does not use production credentials.

## Contributing

Tinat welcomes thoughtful contributions. Open an issue to discuss a significant change before submitting a pull request. Pull requests should explain the problem being solved, summarize the implementation, and include relevant validation results.

## Contact

For questions about Tinat, visit [tinat.et](https://tinat.et/) or email [contact.tinatet@gmail.com](mailto:contact.tinatet@gmail.com).
