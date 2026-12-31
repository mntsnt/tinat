import { createHash } from "crypto";

export const PLATFORM_DOCUMENT_VERSIONS = {
  TERMS: "2026-12-15.1",
  PRIVACY: "2026-12-15.1",
  SUMMARY: "2026-12-15.1",
} as const;

export interface DocumentSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const TERMS_OF_USE_SECTIONS: DocumentSection[] = [
  {
    id: "terms-acceptance",
    title: "1. Acceptance of Terms",
    paragraphs: [
      "Updated 15 December 2026. These Terms of Use apply when you visit tinat.et, create an account, sign in, publish or participate in a study, or use any Tinat feature. By using Tinat, you agree to these terms. If you do not agree, do not use the platform.",
      "These terms should be read together with the Tinat Privacy Notice and, when you participate in a study, that study's own consent notice and instructions.",
    ],
  },
  {
    id: "terms-purpose",
    title: "2. Platform Purpose & Scope",
    paragraphs: [
      "Tinat is an online health research and data collection platform for Ethiopia. Researchers and organizations can create studies, recruit participants, collect survey responses online or through field enumerators, collaborate on research projects, and organize or export coded research data. Participants can review available studies and submit responses.",
      "Tinat provides software and is not a medical provider, research ethics committee, or emergency service. Tinat does not provide medical advice, diagnosis, or treatment. Do not rely on Tinat or AI-generated content for medical decisions. Clinical drug trials and invasive medical-device experiments are not supported on the platform.",
    ],
  },
  {
    id: "terms-eligibility",
    title: "3. User Eligibility & Roles",
    paragraphs: [
      "You must be at least 18 years old to create an account or participate in a study on Tinat. Studies recruiting people under 18 are not supported.",
      "Users may act as Participants, Researchers, or other roles made available by Tinat. You must provide accurate account information, keep your login credentials secure, and promptly notify Tinat if you believe your account has been accessed without authorization. You are responsible for activity performed through your account.",
    ],
  },
  {
    id: "terms-research",
    title: "4. Researcher Responsibilities",
    paragraphs: [
      "Researchers are responsible for the studies they create and conduct. Before collecting data, obtain any required ethics approval, permissions, and informed consent; describe the study accurately; and collect and use information only for lawful, disclosed research purposes. Researchers must follow applicable laws, institutional requirements, and the study's approved protocol.",
      "Researchers must safeguard study data, restrict access to authorized team members, use exports responsibly, and set appropriate retention and deletion practices. Tinat provides tools to support research workflows but does not independently approve a study or guarantee that a researcher's study is lawful or ethically approved.",
      "Researchers may optionally link an ORCID iD or import citation details from a personal Zotero library. ORCID linking verifies the researcher's identifier and does not let Tinat edit the ORCID record. Zotero imports are initiated by the researcher and include selected citation metadata only; notes and attachments are not imported, and Tinat does not write to Zotero. Researchers must ensure imported references are appropriate to share with project collaborators.",
    ],
  },
  {
    id: "terms-participation",
    title: "5. Participant Responsibilities",
    paragraphs: [
      "Study participation is voluntary. Review the study description and consent notice before responding. You may stop participating, subject to the study-specific notice and any limitations on withdrawing information that has already been used or shared.",
      "Submit truthful responses and do not submit information about another person unless you are authorized to provide it and the study permits it. Do not use another person's identity or submit automated, duplicate, or misleading responses.",
    ],
  },
  {
    id: "terms-credits",
    title: "6. Tinat Credits (TC)",
    paragraphs: [
      "Tinat Credits (TC) are non-monetary platform tokens used exclusively to recognize and reward voluntary research participation and study funding. Tinat Credits have zero cash value, cannot be redeemed for fiat currency (including Telebirr, CBE, or bank transfers), cannot be transferred between users, and cannot be purchased with money.",
      "Credit balances and transactions are recorded to administer the platform and maintain an audit history. Credits are not cash, a bank deposit, e-money, or a financial instrument, and Tinat does not promise that credits can be exchanged for money or goods.",
    ],
  },
  {
    id: "terms-ai",
    title: "7. Google Services and AI Features",
    paragraphs: [
      "Tinat offers Google Sign-In and an optional Google Drive export. Google Sign-In is separate from Drive access. If a researcher connects Google Drive and explicitly exports a project dataset, Tinat creates a spreadsheet in that researcher's Google Drive. The researcher is responsible for ensuring the export and any subsequent sharing or retention comply with study consent, ethics approval, and institutional rules. Tinat also uses Google Gemini for text-based research assistance when external AI features are enabled. See the Privacy Notice for details about information sent to Google.",
      "AI-generated summaries and suggestions may be incomplete or inaccurate. Researchers are responsible for reviewing outputs and verifying them before relying on or publishing them. Tinat's Google integration does not provide image generation. You must not use Tinat or Google-powered features to create, facilitate, or distribute AI-generated non-consensual intimate imagery (NCII), or to violate the Google APIs Terms of Service.",
    ],
  },
  {
    id: "terms-conduct",
    title: "8. Prohibited Conduct",
    paragraphs: [
      "You must not: (a) submit fraudulent, automated, duplicate, or knowingly false study responses; (b) attempt to identify, contact, or profile participants outside the approved study protocol; (c) access accounts, data, or systems without authorization; (d) upload malware or use unauthorized tracking; (e) bypass security checks, rate limits, or identity verification; (f) collect or process another person's sensitive information without proper authorization and consent; (g) use Tinat or its AI features to create, facilitate, or distribute NCII; or (h) violate applicable law, research ethics requirements, or third-party rights.",
      "Tinat may investigate suspected violations and take action, including removing content, restricting features, suspending access, or terminating an account, consistent with applicable law.",
    ],
  },
  {
    id: "terms-content",
    title: "9. User Content and Public Information",
    paragraphs: [
      "You are responsible for the content you submit, publish, or upload and must have the rights and permissions needed to do so. Do not upload confidential, identifying, or sensitive information unless you are authorized to use it for the stated purpose and have provided any required notice and consent.",
      "Some studies, profiles, or other information may be visible to the public or other Tinat users when you publish or configure them that way. Check the visibility settings and study consent information before publishing or submitting content. Tinat handles personal information as described in the Privacy Notice.",
    ],
  },
  {
    id: "terms-service",
    title: "10. Service Changes, Suspension, and Termination",
    paragraphs: [
      "Tinat may change, suspend, or discontinue features to maintain or improve the service, comply with law, or protect users and the platform. We may restrict or terminate access when we reasonably believe an account has violated these terms, created a safety or security risk, or used Tinat unlawfully.",
      "You may stop using Tinat and request account erasure through the data-rights controls described in the Privacy Notice. Some records may be retained where required for legal, audit, or research-integrity purposes.",
    ],
  },
  {
    id: "terms-liability",
    title: "11. Disclaimers and Limitation of Liability",
    paragraphs: [
      "Tinat is provided on an \"as available\" basis. To the maximum extent permitted by applicable law, Tinat does not warrant uninterrupted service, error-free results, or the accuracy or suitability of user-submitted study content or AI-generated outputs.",
      "To the maximum extent permitted by applicable law, Tinat and its operators are not liable for indirect, incidental, special, or consequential damages resulting from use of the platform. Nothing in these terms limits liability where such a limitation is prohibited by law.",
    ],
  },
  {
    id: "terms-contact",
    title: "12. Updates and Contact",
    paragraphs: [
      "Tinat may update these terms as its services or requirements change. The latest version and effective date will be published on this page. If an update requires renewed acceptance, you will be asked to review it before continuing to use affected features.",
      "For questions about these terms, contact contact.tinatet@gmail.com.",
    ],
  },
];

export const PRIVACY_NOTICE_SECTIONS: DocumentSection[] = [
  {
    id: "privacy-overview",
    title: "1. About This Notice and Who Is Responsible",
    paragraphs: [
      "Updated 15 December 2026. This notice explains how Tinat collects, uses, stores, and shares personal information when you visit tinat.et, create an account, use research or collaboration features, or take part in a study on the platform.",
      "For account, authentication, security, and platform-operation information, Tinat determines why and how the information is used. For information collected in a particular research study, the researcher or institution sponsoring that study determines the research purpose and is responsible for the study protocol and study-specific consent information; Tinat provides the platform and processes study data to support that study. Read the study's consent notice before participating.",
      "Tinat aims to handle personal information in accordance with applicable data-protection requirements, including Ethiopia's Personal Data Protection Proclamation No. 1321/2024. This notice supplements, and does not replace, the information provided by a study's researcher.",
    ],
  },
  {
    id: "privacy-collection",
    title: "2. Information We Collect",
    paragraphs: [
      "The information we collect depends on how you use Tinat. It may include:",
    ],
    bullets: [
      "Account and profile information: name, username, email address, password hash, user role, phone number, institution, field and year of study, biography, profile image URL, and account-verification status.",
      "Research and collaboration content: study titles, descriptions, objectives, questionnaires and questions, project details, files, comments, messages, and other content you choose to submit or upload.",
      "Study participation information: consent choices, questionnaire answers, respondent code, study and collection method, language, and submission time. Answers may contain health, demographic, or other sensitive information depending on the study and what you choose to provide.",
      "Service and security information: session and consent records, activity and audit logs, request timestamps, IP addresses or derived IP hashes, device fingerprints, and information used to detect abuse and protect accounts.",
      "Optional Google Drive export information: encrypted Google OAuth tokens and granted Drive scope, stored to create spreadsheets in a researcher's connected Google Drive.",
      "Optional researcher integration information: a verified ORCID iD and encrypted Zotero API key. Citation metadata explicitly selected from Zotero may be stored with the project where it is imported.",
      "Tinat Credits records: non-cash credit balances and transaction history used to administer platform rewards and maintain an audit trail.",
    ],
  },
  {
    id: "privacy-use",
    title: "3. How We Use Information",
    paragraphs: [
      "We use information to create and secure accounts; authenticate users; provide study, survey, project, and collaboration tools; record study consent and responses; administer non-cash Tinat Credits; send verification, account, and service messages; respond to support and data-rights requests; prevent fraud and abuse; maintain audit records; and meet legal or regulatory obligations.",
      "We use study information for the study purposes described by its researcher and consent notice. We do not sell personal information.",
    ],
  },
  {
    id: "privacy-google-sign-in",
    title: "4. Connected Services: Google, ORCID, and Zotero",
    paragraphs: [
      "Google Sign-In uses Google's OpenID Connect flow with the openid, email, and profile permissions. It does not grant access to Google Drive. Researchers may separately connect a Google account when they choose to export a linked project dataset. For that feature, Tinat requests the narrow Google Drive file scope (drive.file) and stores the access and refresh tokens encrypted on Tinat's server. Tinat does not receive your Google password and does not request access to Gmail, Calendar, or Google Contacts.",
      "The Drive connection is used to create a project folder and spreadsheet in the connected researcher's Google Drive. Tinat does not search or read existing Drive files as part of this export feature. When the researcher explicitly exports, Tinat sends study names, question text, submission timestamps, and answer values to Google Sheets. Direct participant account IDs and respondent codes are not included, but free-text answers may identify someone. Researchers must check study consent, ethics approval, and institutional rules before exporting.",
      "Google processes account authorization and any spreadsheet data under Google's own terms and privacy materials. Researchers control access, sharing, and retention of the resulting Google files. Disconnecting or revoking the Google grant prevents future Tinat exports; it does not delete spreadsheets already created in Drive.",
      "Researchers may link an ORCID account to verify their ORCID iD. Tinat requests only the `/authenticate` permission and stores the verified identifier; it does not retain the ORCID access token or update the ORCID record. Researchers may revoke Tinat's authorization from the trusted-organizations settings in their ORCID account.",
      "Researchers may connect Zotero and explicitly select citation records to add to a project. Tinat requests read-only access to the personal library, not notes, attachments, group libraries, or write access. Selected item titles, creators, dates, publication titles, DOI values, and URLs are stored with the project. The Zotero API key is encrypted on Tinat's server and revoked when the researcher disconnects Zotero. Existing project citations remain after disconnecting.",
    ],
  },
  {
    id: "privacy-research-data",
    title: "5. Research Responses and Confidentiality",
    paragraphs: [
      "Tinat separates a participant's account from study responses using a randomly generated respondent code. This is pseudonymization, not a guarantee of anonymity. Researchers working on a study can access the responses needed for that study, and details in an answer—including free text or unusual combinations of information—may identify you. Do not include information that identifies you unless the study requests it and its consent notice explains why.",
      "Study exports are designed to remove direct account identifiers and may apply safeguards such as respondent coding, age banding, geographic generalization, and suppression of small categories. Free-text answers can still contain identifying details; they are flagged for review and should be checked by the researcher before wider release. Review the study-specific consent notice for how its team will use and share its data.",
    ],
  },
  {
    id: "privacy-ai",
    title: "6. AI-Assisted Research Features",
    paragraphs: [
      "External AI features are available only when enabled by the service operator and used by an authenticated user. Depending on the feature and selected model, Tinat may send the user's prompt or conversation and study details or derived statistics to Google Gemini, Groq, or OpenRouter for text-based research assistance, such as summarizing findings or analyzing survey results.",
      "Study context sent for analysis can include study titles and objectives, question text, response totals and distributions, subgroup summaries, and a limited number of free-text excerpts. The analysis pipeline is designed to omit participant account identifiers; it applies pattern-based redaction to email addresses and phone numbers in excerpts, but this may not catch every identifier. Such content may still be sensitive or identifying. Use these features only with data you are authorized to share and in keeping with the study's consent and institutional requirements.",
      "Tinat's Gemini integration generates text; the platform does not provide Google-powered image generation. External AI providers process submitted information under their own terms and privacy practices. Do not submit participant-identifying information or confidential material to an external AI feature unless you have authorization to do so.",
      "AI-generated summaries and suggestions may be incomplete or inaccurate and should be reviewed by a qualified researcher before use.",
    ],
  },
  {
    id: "privacy-sharing",
    title: "7. When Information Is Shared",
    paragraphs: [
      "We share study responses with the researcher or institution responsible for the relevant study so they can conduct the study described in its consent notice. Responses are associated with respondent codes in research workflows, but answer content may itself identify a participant.",
      "If a researcher explicitly exports a project dataset to Google Sheets, the exported study names, question text, submission timestamps, and answer values are sent to that researcher's connected Google account. This is a copy outside Tinat; the researcher is responsible for checking participant notices and approvals and for managing access to the resulting spreadsheet.",
      "We may share the minimum information needed with service providers that support hosting, database operations, email delivery, Google sign-in, or external AI features when enabled. These providers process information to provide their services to Tinat. We may also disclose information when required by law, to protect users and the platform, or to investigate security or misuse concerns.",
      "Study details or profile information you choose to make public may be visible to visitors or other users. We do not sell personal information to advertisers or data brokers.",
    ],
  },
  {
    id: "privacy-fayda",
    title: "8. Fayda Identity Verification",
    paragraphs: [
      "Researchers may be asked to verify their identity using a signed Fayda QR payload. The verification endpoint processes the submitted payload to verify the credential and extract the Fayda Identification Number (FAN). Tinat stores a SHA-256 hash of the FAN, verification status, and verification date to prevent duplicate verification and confirm account status.",
      "The verification endpoint does not store the submitted QR payload, card photograph, or plain FAN. The stored hash is still a persistent identifier and is treated as personal information.",
    ],
  },
  {
    id: "privacy-cookies-security",
    title: "9. Cookies and Security",
    paragraphs: [
      "Tinat uses essential cookies to maintain your signed-in session and protect Google, ORCID, and Zotero authorization flows. The session cookie is configured to expire after seven days. Temporary OAuth state and redirect cookies expire after about ten minutes. Google Drive tokens and Zotero API credentials are stored encrypted on Tinat's server and are not sent to the browser.",
      "We use measures such as password hashing, access controls, and HTTPS in production to help protect information. No online service can guarantee absolute security, so please use a strong, unique password and contact us if you suspect account misuse.",
    ],
  },
  {
    id: "privacy-retention",
    title: "10. How Long We Keep Information",
    paragraphs: [
      "We retain account, study, and collaboration information for as long as needed to provide the service, administer the study, resolve disputes, maintain audit records, and meet applicable legal or research obligations. Study-specific retention may also be described in the researcher's consent notice.",
      "Configured retention windows are 90 days from response submission for IP-hash and device-fingerprint fields, 30 days after a verification code expires, and 60 days from creation for invitations marked expired or declined. The retention cleanup process removes these fields or records after the applicable cutoff; timing can depend on when that process runs. Some non-cash credit-ledger records and de-identified or pseudonymized research records may be retained after an account-erasure request where needed for legal, audit, or research-integrity purposes.",
    ],
  },
  {
    id: "privacy-rights",
    title: "11. Your Choices and Data Rights",
    paragraphs: [
      "You may request access to or a copy of your account information, correct profile details, withdraw optional consent, or request account erasure. In account settings, Tinat provides a JSON data export and controls for submitting data-rights requests. You may also contact us using the details below.",
      "Tinat aims to process erasure requests within 30 days. Some records may need to be retained as described above; where this applies, direct account identifiers are handled separately from records retained for a lawful purpose. You may stop participating in a study, subject to the study's consent notice and any limitations on withdrawing information already used or shared.",
    ],
  },
  {
    id: "privacy-contact",
    title: "12. Contact and Updates",
    paragraphs: [
      "For privacy questions or to exercise a data right, email contact.tinatet@gmail.com. Include enough information for us to identify your account and understand your request, but do not send passwords or identity documents by email.",
      "We may update this notice when Tinat's features or data practices change. The latest version and its effective date will be published on this page. If a change requires renewed consent, Tinat will ask you to review the updated notice.",
    ],
  },
];

export const DATA_USE_SUMMARY_SECTIONS: DocumentSection[] = [
  {
    id: "summary-data-use",
    title: "How Your Data is Used on Tinat",
    paragraphs: [
      "Here is a short, plain-language summary of how Tinat handles your personal and research data:",
    ],
    bullets: [
      "Confidential & Coded: Your research answers are tied to a randomly generated Respondent Code, not your name, email, or phone number.",
      "Identity Isolation: Researchers receive only coded responses. Researchers do not see your personal identity, contact details, or National ID.",
      "Tinat Credits Have No Cash Value: Credits (TC) are non-monetary platform tokens. They cannot be exchanged for cash, Telebirr, or bank transfers.",
      "Google Drive Exports: A researcher can explicitly copy a linked study dataset to their connected Google Drive. The copy may contain sensitive answers; researchers must follow study consent and control the spreadsheet's sharing.",
      "Researcher Integrations: Researchers may link an ORCID iD or import selected Zotero citation details into a project. Participant answers are not sent to ORCID or Zotero through these features.",
      "Voluntary & Controllable: Participating in research is voluntary. You can stop answering questions or withdraw at any time.",
    ],
  },
];

export function sectionToPlainText(section: DocumentSection): string {
  let text = `${section.title}\n`;
  for (const p of section.paragraphs) {
    text += `${p}\n\n`;
  }
  if (section.bullets && section.bullets.length > 0) {
    for (const b of section.bullets) {
      text += `• ${b}\n`;
    }
    text += "\n";
  }
  return text.trim();
}

export function getTermsOfUsePlainText(): string {
  return TERMS_OF_USE_SECTIONS.map(sectionToPlainText).join("\n\n");
}

export function getPrivacyNoticePlainText(): string {
  return PRIVACY_NOTICE_SECTIONS.map(sectionToPlainText).join("\n\n");
}

export function getDataUseSummaryPlainText(): string {
  return DATA_USE_SUMMARY_SECTIONS.map(sectionToPlainText).join("\n\n");
}

export function getCombinedDocumentText(): string {
  return [
    `=== TERMS OF USE (v${PLATFORM_DOCUMENT_VERSIONS.TERMS}) ===\n`,
    getTermsOfUsePlainText(),
    `\n\n=== PRIVACY NOTICE (v${PLATFORM_DOCUMENT_VERSIONS.PRIVACY}) ===\n`,
    getPrivacyNoticePlainText(),
    `\n\n=== HOW YOUR DATA IS USED ON TINAT (v${PLATFORM_DOCUMENT_VERSIONS.SUMMARY}) ===\n`,
    getDataUseSummaryPlainText(),
  ].join("\n");
}

export function computeDocumentHash(text: string): string {
  return createHash("sha256").update(text.trim(), "utf8").digest("hex");
}

export function getPlatformDocumentPayload() {
  const combinedText = getCombinedDocumentText();
  const documentHash = computeDocumentHash(combinedText);

  return {
    termsVersion: PLATFORM_DOCUMENT_VERSIONS.TERMS,
    privacyVersion: PLATFORM_DOCUMENT_VERSIONS.PRIVACY,
    summaryVersion: PLATFORM_DOCUMENT_VERSIONS.SUMMARY,
    documentHash,
    combinedText,
    terms: TERMS_OF_USE_SECTIONS,
    privacy: PRIVACY_NOTICE_SECTIONS,
    summary: DATA_USE_SUMMARY_SECTIONS,
  };
}
