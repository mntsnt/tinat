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

   Keep AI keys server-side. Do not prefix them with `NEXT_PUBLIC_`, commit them, or share them in issues or pull requests. `SCHOLARXIV_API_KEY` is optional and enables project literature search.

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

## External AI and Data

Setting `AI_EXTERNAL_ENABLED=false` disables external AI processing. Otherwise, configuring an AI provider key enables it by default. When AI is used, prompts and relevant research context may be sent to the selected provider. Do not include participant identifiers in prompts, and use AI features in accordance with study consent and institutional requirements.

## Email Notifications

Platform email notifications use the existing branded SMTP service. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `SUPPORT_EMAIL` in the deployment environment. Without SMTP credentials, delivery is simulated and notifications are not sent.

The application emails `iammintesnot@gmail.com` about new registrations, public study publications, moderation reports, and participant or field-collector payout requests and status changes. Researchers receive one-time progress emails when a study reaches 25%, 50%, 75%, and 100% of its response target.

Verified participants receive a daily digest only when their latest platform consent record opts into relevant-study emails. The GitHub Actions workflow runs at 06:00 UTC. Configure the repository Actions secrets `TINAT_APP_URL` (the production base URL) and `CRON_SECRET`, and set the same `CRON_SECRET` in the application environment. The workflow can also be started manually from the Actions tab.

## Contributing

Tinat welcomes thoughtful contributions. Open an issue to discuss a significant change before submitting a pull request. Pull requests should explain the problem being solved, summarize the implementation, and include relevant validation results.

## Contact

For questions about Tinat, visit [tinat.et](https://tinat.et/) or email [contact.tinatet@gmail.com](mailto:contact.tinatet@gmail.com).
