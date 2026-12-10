import "dotenv/config";
import nodemailer from "nodemailer";
import { EmailSettingsModel } from "../models/completion.models.js";

/**
 * Central mail service. Every system e-mail (welcome, temporary password,
 * password reset, notifications) MUST go through this module so that they are
 * all sent from the organisation's official mailbox.
 */

export function loginUrl(): string {
  return (
    process.env.LOGIN_URL?.trim() ||
    process.env.FRONTEND_ORIGIN?.trim() ||
    "http://localhost:5173"
  );
}

function appName(): string {
  return process.env.APP_NAME?.trim() || "Mac Mini Fabric Control";
}

type ResolvedSmtp = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  timeoutMs: number;
};

async function resolveSmtp(): Promise<ResolvedSmtp> {
  const db: any = await EmailSettingsModel.findOne({
    settingsId: "PRIMARY",
  }).lean();

  if (db && db.enabled === false) {
    throw new Error("E-mail sending is disabled in Email Configuration.");
  }

  const env = process.env;
  const user = (db?.smtpUsername || env.SMTP_USERNAME || "").trim();
  const pass = String(db?.encryptedPassword || env.SMTP_PASSWORD || "").replace(
    /\s+/g,
    "",
  );
  const fromAddress = (
    db?.senderEmail ||
    env.SMTP_FROM_EMAIL ||
    user
  ).trim();

  if (!user || !pass || !fromAddress) {
    throw new Error(
      "Official e-mail account is not configured (SMTP username, password and sender address are required).",
    );
  }

  const port = Number(db?.smtpPort || env.SMTP_PORT || 587);
  const mode = String(
    db?.encryptionMode ||
      (env.SMTP_USE_SSL?.toLowerCase() === "true"
        ? "SSL"
        : env.SMTP_USE_TLS?.toLowerCase() === "false"
          ? "NONE"
          : "STARTTLS"),
  ).toUpperCase();
  const secure = mode === "SSL" || port === 465;

  return {
    host: db?.smtpHost || env.SMTP_HOST || "smtp.office365.com",
    port,
    secure,
    requireTLS: !secure && mode === "STARTTLS",
    user,
    pass,
    fromName: db?.senderName || env.SMTP_FROM_NAME || appName(),
    fromAddress,
    replyTo:
      db?.replyToEmail || env.SMTP_REPLY_TO_EMAIL || fromAddress,
    timeoutMs:
      Number(db?.connectionTimeoutSeconds || env.SMTP_TIMEOUT_SECONDS || 30) *
      1000,
  };
}

export type MailResult = { sent: boolean; error?: string; messageId?: string };

export async function sendSystemEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<MailResult> {
  try {
    const c = await resolveSmtp();
    const transporter = nodemailer.createTransport({
      host: c.host,
      port: c.port,
      secure: c.secure,
      requireTLS: c.requireTLS,
      auth: { user: c.user, pass: c.pass },
      connectionTimeout: c.timeoutMs,
      greetingTimeout: c.timeoutMs,
      socketTimeout: c.timeoutMs,
    });
    const info = await transporter.sendMail({
      from: { name: c.fromName, address: c.fromAddress },
      to: input.to,
      replyTo: c.replyTo,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    if (info.rejected?.length) {
      return { sent: false, error: `Recipient rejected: ${info.rejected.join(", ")}` };
    }
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "E-mail failed.";
    console.error("[email] send failed:", message);
    return { sent: false, error: message };
  }
}

const esc = (v: string) =>
  v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type AccountEmailKind = "ADMIN_WELCOME" | "USER_WELCOME" | "PASSWORD_RESET";

export async function sendAccountEmail(input: {
  kind: AccountEmailKind;
  to: string;
  fullName: string;
  temporaryPassword: string;
}): Promise<MailResult> {
  const app = appName();
  const url = loginUrl();
  const role = input.kind === "ADMIN_WELCOME" ? "Admin" : "User";

  const heading =
    input.kind === "PASSWORD_RESET"
      ? `Your ${app} password has been reset`
      : `Welcome to ${app}`;

  const intro =
    input.kind === "PASSWORD_RESET"
      ? "Your password was reset by an administrator. Use the temporary password below to sign in."
      : `Your ${role} account has been created. Use the credentials below to sign in.`;

  const subject =
    input.kind === "PASSWORD_RESET"
      ? `${app} - Your temporary password`
      : `Welcome to ${app} - Your ${role} account details`;

  const text = [
    `Hello ${input.fullName},`,
    "",
    intro,
    "",
    `Username / Email ID: ${input.to}`,
    `Temporary Password: ${input.temporaryPassword}`,
    `Login URL: ${url}`,
    "",
    "Important: You will be asked to change this temporary password the first",
    "time you sign in. Please choose a new password that only you know and do",
    "not share it with anyone.",
    "",
    `- ${app} Team`,
  ].join("\n");

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#0f172a">
<h2 style="margin:0 0 12px">${esc(heading)}</h2>
<p>Hello ${esc(input.fullName)},</p>
<p>${esc(intro)}</p>
<table style="border-collapse:collapse;width:100%;margin:16px 0">
<tr><td style="padding:8px;border:1px solid #cbd5e1;background:#f1f5f9"><b>Username / Email ID</b></td><td style="padding:8px;border:1px solid #cbd5e1">${esc(input.to)}</td></tr>
<tr><td style="padding:8px;border:1px solid #cbd5e1;background:#f1f5f9"><b>Temporary Password</b></td><td style="padding:8px;border:1px solid #cbd5e1"><code style="font-size:15px">${esc(input.temporaryPassword)}</code></td></tr>
<tr><td style="padding:8px;border:1px solid #cbd5e1;background:#f1f5f9"><b>Login URL</b></td><td style="padding:8px;border:1px solid #cbd5e1"><a href="${esc(url)}">${esc(url)}</a></td></tr>
</table>
<p><b>Important:</b> You will be asked to change this temporary password the first time you sign in. Please choose a new password that only you know and do not share it with anyone.</p>
<p style="color:#64748b">- ${esc(app)} Team</p>
</div>`;

  return sendSystemEmail({ to: input.to, subject, text, html });
}

/** Fields merged into an API response after attempting to e-mail a password. */
export function deliveryFields(mail: MailResult, temporaryPassword: string) {
  return {
    temporaryPasswordEmailSent: mail.sent,
    emailSent: mail.sent,
    // Only expose the password to the creating admin if e-mail delivery failed.
    ...(mail.sent
      ? {}
      : {
          temporaryPassword,
          temporary_password: temporaryPassword,
          warning: `Account saved, but the e-mail could not be sent (${mail.error}). Share the temporary password securely.`,
          emailError: mail.error,
        }),
  };
}
