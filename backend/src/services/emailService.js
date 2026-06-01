/**
 * Email delivery via Gmail SMTP (Nodemailer).
 *
 * Setup (Google Account):
 *   1. Enable 2-Step Verification
 *   2. Create an App Password: https://myaccount.google.com/apppasswords
 *   3. Add to .env:
 *        GMAIL_USER=you@gmail.com
 *        GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
 *        APP_PUBLIC_URL=http://localhost:8080
 *
 * If Gmail is not configured, invitation links are only logged to the console
 * (existing dev behaviour).
 */
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter = null;

/** True when GMAIL_USER + GMAIL_APP_PASSWORD are set. */
export function isEmailConfigured() {
  return env.email.enabled;
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.email.smtp.host,
      port: env.email.smtp.port,
      secure: env.email.smtp.secure,
      auth: {
        user: env.email.smtp.user,
        pass: env.email.smtp.pass,
      },
    });
  }
  return transporter;
}

/**
 * Verify SMTP credentials at boot (non-fatal if it fails).
 */
export async function verifyEmailConnection() {
  if (!isEmailConfigured()) {
    console.log("[email] Gmail not configured — set GMAIL_USER + GMAIL_APP_PASSWORD in .env to send invites by email");
    return false;
  }
  try {
    const t = getTransporter();
    await t.verify();
    console.log(`[email] ✓ Gmail SMTP ready (sending as ${env.email.from})`);
    return true;
  } catch (err) {
    console.error("[email] ✗ Gmail SMTP verification failed:", err.message);
    console.error("[email]   Check GMAIL_USER, GMAIL_APP_PASSWORD, and that 2FA + App Password are enabled");
    return false;
  }
}

/**
 * Send workspace invitation email with accept link.
 * @returns {{ sent: boolean, messageId?: string, error?: string }}
 */
export async function sendInvitationEmail({
  to,
  recipientName,
  acceptUrl,
  tenantName,
  inviterName,
  workspaceNames = [],
  expiresAt,
}) {
  if (!isEmailConfigured()) {
    console.log(`[email] (skipped) would send to ${to} — ${acceptUrl}`);
    return { sent: false, error: "Email not configured" };
  }

  const displayName = recipientName || to.split("@")[0];
  const org = tenantName || "your organization";
  const workspacesLine =
    workspaceNames.length > 0
      ? `Workspace(s): ${workspaceNames.join(", ")}`
      : "You will get access to the organization workspace.";

  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "7 days";

  const subject = `You're invited to join ${org} on SDW`;

  const text = [
    `Hi ${displayName},`,
    ``,
    `${inviterName} invited you to join ${org} on Smart Digital Workspace (SDW).`,
    workspacesLine,
    ``,
    `Accept your invitation and create your account:`,
    acceptUrl,
    ``,
    `This link expires on ${expiryText}.`,
    ``,
    `If you did not expect this email, you can ignore it.`,
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111;max-width:520px;margin:0 auto;padding:24px">
  <p>Hi ${escapeHtml(displayName)},</p>
  <p><strong>${escapeHtml(inviterName)}</strong> invited you to join <strong>${escapeHtml(org)}</strong> on Smart Digital Workspace.</p>
  <p style="color:#555;font-size:14px">${escapeHtml(workspacesLine)}</p>
  <p style="margin:28px 0">
    <a href="${escapeHtml(acceptUrl)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600">
      Accept invitation
    </a>
  </p>
  <p style="font-size:13px;color:#666">Or copy this link into your browser:<br>
    <a href="${escapeHtml(acceptUrl)}" style="color:#2563eb;word-break:break-all">${escapeHtml(acceptUrl)}</a>
  </p>
  <p style="font-size:12px;color:#888;margin-top:32px">This link expires on ${escapeHtml(expiryText)}. If you did not expect this email, you can ignore it.</p>
</body>
</html>`;

  try {
    const info = await getTransporter().sendMail({
      from: env.email.from,
      to,
      subject,
      text,
      html,
    });
    console.log(`[email] ✓ Invitation sent to ${to} (messageId: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[email] ✗ Failed to send to ${to}:`, err.message);
    return { sent: false, error: err.message };
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
