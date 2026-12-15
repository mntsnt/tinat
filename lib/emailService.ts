import nodemailer from "nodemailer";
import { SITE_URL } from "./siteUrl";

const EMAIL_BRAND = "Tinat Research Ecosystem";
const DEFAULT_SUPPORT_EMAIL = "contact.tinatet@gmail.com";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailLayout(content: string): string {
  const logoUrl = escapeHtml(`${SITE_URL}/tinat-mark.png`);
  const supportEmail = escapeHtml(
    (process.env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL).trim(),
  );

  return `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
      </head>
      <body style="margin:0;background:#f5f7f6;color:#17211d;font-family:Arial,Helvetica,sans-serif;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7f6;">
          <tr>
            <td align="center" style="padding:24px 12px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e9e7;border-radius:10px;">
                <tr>
                  <td style="padding:20px 24px;border-bottom:1px solid #edf0ee;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="middle">
                          <img src="${logoUrl}" alt="Tinat logo" width="36" height="36" style="display:block;width:36px;height:36px;" />
                        </td>
                        <td valign="middle" style="padding-left:10px;">
                          <div style="font-size:15px;font-weight:700;line-height:20px;color:#15231d;">Tinat</div>
                          <div style="font-size:12px;line-height:17px;color:#65736c;">Research Ecosystem</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:24px;">
                    ${content}
                  </td>
                </tr>
                <tr>
                  <td style="padding:15px 24px;border-top:1px solid #edf0ee;">
                    <p style="margin:0;font-size:12px;line-height:18px;color:#65736c;">
                      ${EMAIL_BRAND} &middot;
                      <a href="mailto:${supportEmail}" style="color:#087f5b;text-decoration:none;">${supportEmail}</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>`;
}

function renderEmailText(content: string): string {
  const supportEmail = (process.env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL).trim();
  return `${content.trim()}\n\n${EMAIL_BRAND}\n${supportEmail}`;
}

function emailButton(href: string, label: string): string {
  return `<p style="margin:22px 0;">
    <a href="${href}" style="display:inline-block;padding:11px 20px;border-radius:6px;background:#07845f;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">${label}</a>
  </p>`;
}

interface SendVerificationEmailParams {
  to: string;
  name: string;
  code: string;
  verificationLink: string;
}

interface SendPasswordResetEmailParams {
  to: string;
  name: string;
  resetLink: string;
}

export interface SendProjectInvitationEmailParams {
  to: string;
  inviterName: string;
  projectTitle: string;
  role: string;
  inviteLink: string;
  customMessage?: string | null;
}

export interface SendCollectorInvitationEmailParams {
  to: string;
  collectorName?: string;
  inviterName: string;
  studyTitle: string;
  dashboardLink: string;
}

export interface SendPlatformNotificationEmailParams {
  to: string;
  name?: string;
  subject: string;
  heading: string;
  message: string;
  items?: Array<{
    title: string;
    description?: string | null;
    href?: string;
    actionLabel?: string;
  }>;
}

/**
 * Creates a configured Nodemailer transporter.
 */
function createSmtpTransporter(port: number, secure: boolean) {
  const host = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const user = (process.env.SMTP_USER || "contact.tinatet@gmail.com").trim();
  const pass = (process.env.SMTP_PASS || "").trim();

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    requireTLS: !secure,
    tls: {
      minVersion: "TLSv1.2",
    },
  });
}

/**
 * Core delivery pipeline with automatic primary port (465) to fallback port (587) retry.
 */
async function deliverEmail(mailOptions: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ success: boolean; simulated: boolean }> {
  const primaryPort = Number(process.env.SMTP_PORT) || 465;
  const user = (process.env.SMTP_USER || "contact.tinatet@gmail.com").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  const sender = process.env.SMTP_FROM?.trim() || user;
  const supportEmail = (process.env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL).trim();

  if (!user || !pass) {
    console.warn(`[Email Service] SMTP credentials not configured. Email to ${mailOptions.to} simulated.`);
    return { success: false, simulated: true };
  }

  const senderObject = {
    name: EMAIL_BRAND,
    address: sender,
  };

  const fullOptions = {
    ...mailOptions,
    text: renderEmailText(mailOptions.text),
    html: renderEmailLayout(mailOptions.html),
    from: senderObject,
    replyTo: supportEmail,
  };

  // Attempt 1: Try primary port (465 SSL)
  try {
    const isPrimarySecure = primaryPort === 465;
    const transporter = createSmtpTransporter(primaryPort, isPrimarySecure);
    const info = await transporter.sendMail(fullOptions);
    console.log(`[Email Service] Email "${mailOptions.subject}" delivered to ${mailOptions.to} via port ${primaryPort} (${info.messageId})`);
    return { success: true, simulated: false };
  } catch (primaryError) {
    console.warn(`[Email Service] Primary port ${primaryPort} delivery failed for ${mailOptions.to}:`, primaryError);

    // Attempt 2: Fallback to alternative port (587 STARTTLS)
    const fallbackPort = primaryPort === 465 ? 587 : 465;
    try {
      console.log(`[Email Service] Retrying delivery via fallback port ${fallbackPort}...`);
      const fallbackTransporter = createSmtpTransporter(fallbackPort, fallbackPort === 465);
      const fallbackInfo = await fallbackTransporter.sendMail(fullOptions);
      console.log(`[Email Service] Email "${mailOptions.subject}" delivered to ${mailOptions.to} via fallback port ${fallbackPort} (${fallbackInfo.messageId})`);
      return { success: true, simulated: false };
    } catch (fallbackError) {
      console.error(`[Email Service] Both primary and fallback delivery failed for ${mailOptions.to}:`, fallbackError);
      throw new Error(`Failed to deliver email to ${mailOptions.to}: ${fallbackError instanceof Error ? fallbackError.message : "SMTP transport error"}`);
    }
  }
}

export async function sendPlatformNotificationEmail({
  to,
  name,
  subject,
  heading,
  message,
  items = [],
}: SendPlatformNotificationEmailParams): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const safeName = name?.trim() ? escapeHtml(name.trim()) : "";
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const safeItems = items.map((item) => ({
    title: escapeHtml(item.title),
    description: item.description ? escapeHtml(item.description) : "",
    href: item.href ? escapeHtml(item.href) : "",
    actionLabel: escapeHtml(item.actionLabel || "View details"),
  }));
  const greeting = safeName ? `<p style="margin:0 0 14px;font-size:14px;line-height:21px;color:#46534c;">Hello ${safeName},</p>` : "";
  const itemsHtml = safeItems.map((item) => `
    <div style="padding:14px 0;border-top:1px solid #edf0ee;">
      <p style="margin:0 0 5px;font-size:14px;line-height:20px;font-weight:700;color:#15231d;">${item.title}</p>
      ${item.description ? `<p style="margin:0;font-size:13px;line-height:19px;color:#65736c;">${item.description}</p>` : ""}
      ${item.href ? `<p style="margin:10px 0 0;"><a href="${item.href}" style="color:#087f5b;font-size:13px;font-weight:700;text-decoration:none;">${item.actionLabel}</a></p>` : ""}
    </div>
  `).join("");
  const textItems = items.map((item) =>
    `\n\n${item.title}${item.description ? `\n${item.description}` : ""}${item.href ? `\n${item.actionLabel || "View details"}: ${item.href}` : ""}`,
  ).join("");

  return deliverEmail({
    to: recipientEmail,
    subject,
    text: `${name?.trim() ? `Hello ${name.trim()},\n\n` : ""}${heading}\n\n${message}${textItems}`,
    html: `
      <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">${safeHeading}</h1>
      ${greeting}
      <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">${safeMessage}</p>
      ${itemsHtml}
    `,
  });
}

/**
 * 1. User Email Verification Email
 */
export async function sendVerificationEmail({
  to,
  name,
  code,
  verificationLink,
}: SendVerificationEmailParams): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const recipientName = name.trim() || "Researcher";
  const safeRecipientName = escapeHtml(recipientName);
  const safeCode = escapeHtml(code);
  const safeVerificationLink = escapeHtml(verificationLink);

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">Verify your email</h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:21px;color:#46534c;">
      Welcome, ${safeRecipientName}. Verify your address to activate your Tinat account.
    </p>
    <div style="padding:16px;border:1px solid #e5e9e7;border-radius:8px;background:#f8faf9;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;color:#65736c;">Your verification code</p>
      <p style="margin:0;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:7px;color:#087f5b;">${safeCode}</p>
      <p style="margin:8px 0 0;font-size:12px;color:#65736c;">Valid for 24 hours.</p>
    </div>
    <p style="margin:18px 0 0;font-size:14px;line-height:21px;color:#46534c;">Or verify your account using this link:</p>
    ${emailButton(safeVerificationLink, "Verify email")}
    <p style="margin:0;font-size:12px;line-height:18px;color:#65736c;">If you did not create this account, you can ignore this email.</p>
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: "Verify your Tinat account",
    text: `Welcome to Tinat, ${recipientName}!\n\nYour 6-digit verification code is: ${code}\n\nOr click here to verify automatically:\n${verificationLink}\n\nThis code expires in 24 hours.`,
    html,
  });
}

/**
 * 2. Research Project Collaborator Invitation Email
 */
export async function sendProjectInvitationEmail({
  to,
  inviterName,
  projectTitle,
  role,
  inviteLink,
  customMessage,
}: SendProjectInvitationEmailParams): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const readableRole = role.replace(/_/g, " ");
  const safeInviterName = escapeHtml(inviterName);
  const safeProjectTitle = escapeHtml(projectTitle);
  const safeRole = escapeHtml(readableRole);
  const safeInviteLink = escapeHtml(inviteLink);
  const safeCustomMessage = customMessage ? escapeHtml(customMessage) : null;

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">Project invitation</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">
      <strong>${safeInviterName}</strong> invited you to collaborate on <strong>${safeProjectTitle}</strong>.
    </p>
    <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#46534c;">
      Role: <strong>${safeRole}</strong>
    </p>
    ${safeCustomMessage ? `
      <div style="margin:0 0 16px;padding:12px 14px;border-left:3px solid #07845f;background:#f8faf9;font-size:13px;line-height:20px;color:#46534c;">
        ${safeCustomMessage}
      </div>
    ` : ""}
    ${emailButton(safeInviteLink, "Accept invitation")}
    <p style="margin:0;font-size:12px;line-height:18px;color:#65736c;">
      This link expires in 14 days. If you do not have a Tinat account, you will be asked to create one.
    </p>
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: `${inviterName} invited you to join "${projectTitle}" on Tinat`,
    text: `${inviterName} has invited you to collaborate on "${projectTitle}" as ${readableRole}.\n\nClick the link below to accept the invitation and join the workspace:\n${inviteLink}\n\nThis invitation link expires in 14 days.`,
    html,
  });
}

/**
 * 3. Study Data Collector Invitation Email
 */
export async function sendCollectorInvitationEmail({
  to,
  collectorName,
  inviterName,
  studyTitle,
  dashboardLink,
}: SendCollectorInvitationEmailParams): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const name = collectorName || "Data Collector";
  const safeName = escapeHtml(name);
  const safeInviterName = escapeHtml(inviterName);
  const safeStudyTitle = escapeHtml(studyTitle);
  const safeDashboardLink = escapeHtml(dashboardLink);

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">Data collection assignment</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">
      Hello ${safeName}, ${safeInviterName} assigned you to collect data for this study.
    </p>
    <p style="margin:0 0 18px;font-size:13px;line-height:20px;color:#46534c;">
      Study: <strong>${safeStudyTitle}</strong>
    </p>
    ${emailButton(safeDashboardLink, "Open collector dashboard")}
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: `New Data Collection Assignment: "${studyTitle}"`,
    text: `Hello ${name},\n\n${inviterName} has assigned you as a Field Data Collector for "${studyTitle}".\n\nAccess your Field Collector Dashboard here:\n${dashboardLink}`,
    html,
  });
}

/**
 * 4. Collector Application Submitted Email (sent to Researcher)
 */
export async function sendCollectorApplicationSubmittedEmail({
  to,
  researcherName,
  applicantName,
  applicantEmail,
  studyTitle,
  notes,
  reviewLink,
}: {
  to: string;
  researcherName: string;
  applicantName: string;
  applicantEmail: string;
  studyTitle: string;
  notes?: string | null;
  reviewLink: string;
}): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const safeResearcherName = escapeHtml(researcherName);
  const safeApplicantName = escapeHtml(applicantName);
  const safeApplicantEmail = escapeHtml(applicantEmail);
  const safeStudyTitle = escapeHtml(studyTitle);
  const safeNotes = notes ? escapeHtml(notes) : null;
  const safeReviewLink = escapeHtml(reviewLink);

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">New collector application</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">
      Hello ${safeResearcherName}, <strong>${safeApplicantName}</strong> applied to collect data for <strong>${safeStudyTitle}</strong>.
    </p>
    <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#46534c;">
      Applicant email: ${safeApplicantEmail}
    </p>
    ${safeNotes ? `
      <div style="margin:0 0 16px;padding:12px 14px;border-left:3px solid #d5e5dd;background:#f8faf9;font-size:13px;line-height:20px;color:#46534c;">
        ${safeNotes}
      </div>
    ` : ""}
    ${emailButton(safeReviewLink, "Review application")}
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: `[Collector Application] ${applicantName} applied for "${studyTitle}"`,
    text: `Hello ${researcherName},\n\n${applicantName} (${applicantEmail}) has applied to become a field data collector for your study "${studyTitle}".\n\nReview the application here:\n${reviewLink}`,
    html,
  });
}

/**
 * 5. Collector Application Decision Email (sent to Applicant)
 */
export async function sendCollectorApplicationStatusEmail({
  to,
  applicantName,
  studyTitle,
  status,
  dashboardLink,
}: {
  to: string;
  applicantName: string;
  studyTitle: string;
  status: 'APPROVED' | 'DECLINED';
  dashboardLink: string;
}): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const isApproved = status === 'APPROVED';
  const safeApplicantName = escapeHtml(applicantName);
  const safeStudyTitle = escapeHtml(studyTitle);
  const safeDashboardLink = escapeHtml(dashboardLink);

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">
      ${isApproved ? "Application approved" : "Application update"}
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">Hello ${safeApplicantName},</p>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">
      ${isApproved
        ? "Your application was approved. You can now collect data for this study."
        : "Thank you for applying. The research team could not approve your application at this time."}
    </p>
    <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#46534c;">
      Study: <strong>${safeStudyTitle}</strong>
    </p>
    ${isApproved ? emailButton(safeDashboardLink, "Open collector dashboard") : ""}
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: isApproved 
      ? `Approved: You are now a Data Collector for "${studyTitle}"`
      : `Update on your application for "${studyTitle}"`,
    text: isApproved
      ? `Hello ${applicantName},\n\nCongratulations! Your application to collect data for "${studyTitle}" has been approved.\n\nAccess your collector dashboard here:\n${dashboardLink}`
      : `Hello ${applicantName},\n\nThank you for applying to collect data for "${studyTitle}". The researcher was unable to approve your application at this time.`,
    html,
  });
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetLink,
}: SendPasswordResetEmailParams): Promise<{ success: boolean; simulated: boolean }> {
  const recipientEmail = to.trim().toLowerCase();
  const recipientName = name.trim() || "Tinat user";
  const safeRecipientName = escapeHtml(recipientName);
  const safeResetLink = escapeHtml(resetLink);

  const html = `
    <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#15231d;">Reset your password</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#46534c;">
      Hello ${safeRecipientName}, use this link to choose a new password. It expires in 30 minutes and can only be used once.
    </p>
    ${emailButton(safeResetLink, "Reset password")}
    <p style="margin:0;font-size:12px;line-height:18px;color:#65736c;">
      If you did not request this, you can ignore this email. Your password will not change.
    </p>
  `;

  return deliverEmail({
    to: recipientEmail,
    subject: "Reset your Tinat password",
    text: `Hello ${recipientName},\n\nUse this link to reset your Tinat password. It expires in 30 minutes and can only be used once:\n${resetLink}\n\nIf you did not request this, you can ignore this email.`,
    html,
  });
}
