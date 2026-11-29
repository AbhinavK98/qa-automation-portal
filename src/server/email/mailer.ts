import nodemailer from "nodemailer";
import { cfg, isProd } from "../config.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function transport() {
  return nodemailer.createTransport({
    host: cfg.SMTP_HOST,
    port: cfg.SMTP_PORT,
    secure: cfg.SMTP_SECURE === "true",
    auth:
      cfg.SMTP_USER && cfg.SMTP_PASS
        ? { user: cfg.SMTP_USER, pass: cfg.SMTP_PASS }
        : undefined,
  });
}

export function renderAccessRequestEmail(input: {
  requestId: string;
  name: string;
  email: string;
  requestType: "PROJECT" | "ADMIN";
  targetProject?: string;
  forSelf: boolean;
  beneficiaryName?: string;
  beneficiaryEmail?: string;
  reason?: string;
}): { subject: string; html: string; text: string } {
  const adminUrl = `${cfg.PUBLIC_BASE_URL.replace(/\/$/, "")}/admin/access-requests`;
  const subject = `[QA Portal] New ${input.requestType} access request from ${input.name}`;
  const targetUserLine =
    !input.forSelf && input.beneficiaryEmail
      ? `${input.beneficiaryName || input.beneficiaryEmail} (${input.beneficiaryEmail})`
      : `${input.name} (${input.email})`;

  const html = `<!doctype html>
<html><body style="font-family:IBM Plex Sans,Segoe UI,sans-serif;background:#f8fafc;color:#0f172a;padding:24px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
    <tr><td style="padding:20px 24px;border-bottom:1px solid #e2e8f0">
      <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#2563eb;font-weight:700">QA Automation Portal</div>
      <h1 style="margin:6px 0 0;font-size:18px;color:#0f172a">New Access Request</h1>
    </td></tr>
    <tr><td style="padding:20px 24px;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px"><strong>${escapeHtml(input.name)}</strong> (<a href="mailto:${escapeHtml(input.email)}">${escapeHtml(input.email)}</a>) submitted an access request.</p>
      <table width="100%" cellpadding="6" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px">
        <tr><td style="color:#64748b;width:130px">Request ID</td><td><code>${escapeHtml(input.requestId)}</code></td></tr>
        <tr><td style="color:#64748b">Request Type</td><td><strong>${escapeHtml(input.requestType)}</strong></td></tr>
        <tr><td style="color:#64748b">Access For</td><td>${escapeHtml(targetUserLine)}</td></tr>
        ${input.targetProject ? `<tr><td style="color:#64748b">Project</td><td><code>${escapeHtml(input.targetProject)}</code></td></tr>` : ""}
        ${input.reason ? `<tr><td style="color:#64748b">Reason</td><td>${escapeHtml(input.reason)}</td></tr>` : ""}
      </table>
      <p style="margin:18px 0 0">
        <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:13px">Review in Admin Portal</a>
      </p>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    `New ${input.requestType} access request (${input.requestId})`,
    `Requester: ${input.name} <${input.email}>`,
    `Access For: ${targetUserLine}`,
    input.targetProject ? `Project: ${input.targetProject}` : "",
    input.reason ? `Reason: ${input.reason}` : "",
    `Review: ${adminUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export function renderAccessApprovedEmail(input: {
  name: string;
  role: string;
  targetProject?: string;
}): { subject: string; html: string; text: string } {
  const portalUrl = cfg.PUBLIC_BASE_URL.replace(/\/$/, "");
  const subject = `[QA Portal] Your portal access has been approved`;
  const html = `<!doctype html>
<html><body style="font-family:IBM Plex Sans,Segoe UI,sans-serif;background:#f8fafc;color:#0f172a;padding:24px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
    <tr><td style="padding:20px 24px;border-bottom:1px solid #e2e8f0">
      <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#2563eb;font-weight:700">QA Automation Portal</div>
      <h1 style="margin:6px 0 0;font-size:18px;color:#0f172a">Access Approved</h1>
    </td></tr>
    <tr><td style="padding:20px 24px;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px">Hi ${escapeHtml(input.name)},</p>
      <p style="margin:0 0 12px">Your access request has been approved with role <strong>${escapeHtml(input.role)}</strong>${input.targetProject ? ` for project <code>${escapeHtml(input.targetProject)}</code>` : ""}.</p>
      <p style="margin:16px 0 0">
        <a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:13px">Open QA Portal</a>
      </p>
    </td></tr>
  </table>
</body></html>`;
  const text = `Hi ${input.name}, your QA Automation Portal access has been approved (role: ${input.role}). Open ${portalUrl}`;
  return { subject, html, text };
}

export function renderRunEmail(input: {
  projectName: string;
  label: string;
  status: string;
  runUrl: string;
  duration: string;
}): { subject: string; html: string; text: string } {
  const ok = input.status === "success" || input.status === "completed";
  const color = ok ? "#0f766e" : "#b91c1c";
  const subject = `[QA Portal] ${input.projectName}: ${input.label} ${input.status}`;
  const html = `<!doctype html>
<html><body style="font-family:IBM Plex Sans,Segoe UI,sans-serif;background:#0b1016;color:#e2e8f0;padding:24px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:auto;background:#121922;border:1px solid #243044;border-radius:12px">
    <tr><td style="padding:20px 24px;border-bottom:1px solid #243044">
      <div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#94a3b8">QA Automation Portal</div>
      <h1 style="margin:8px 0 0;font-size:20px">${input.projectName}</h1>
    </td></tr>
    <tr><td style="padding:20px 24px">
      <p style="margin:0 0 12px">${input.label}</p>
      <span style="display:inline-block;background:${color};color:white;padding:4px 10px;border-radius:999px;font-size:12px">${input.status}</span>
      <p style="margin:16px 0;color:#94a3b8">Duration ${input.duration}</p>
      <a href="${input.runUrl}" style="color:#f0b429">Open run details</a>
    </td></tr>
  </table>
</body></html>`;
  const text = `${subject}\n${input.runUrl}\nDuration ${input.duration}`;
  return { subject, html, text };
}

export async function sendMail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (!to.trim()) {
    console.warn("[mailer] Skipping email: recipient address is empty");
    return false;
  }
  if (isProd && (cfg.SMTP_HOST === "127.0.0.1" || cfg.SMTP_HOST === "localhost")) {
    console.warn(`[mailer] SMTP not configured in production (SMTP_HOST=${cfg.SMTP_HOST}); skipping email to ${to}`);
    return false;
  }
  try {
    await transport().sendMail({ from: cfg.SMTP_FROM, to, subject, html, text });
    return true;
  } catch (err) {
    console.warn(`[mailer] Failed to send email to ${to}:`, err instanceof Error ? err.message : String(err));
    return false;
  }
}
