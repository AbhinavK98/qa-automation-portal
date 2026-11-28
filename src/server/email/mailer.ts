import nodemailer from "nodemailer";
import { cfg } from "../config.js";

function transport() {
  return nodemailer.createTransport({
    host: cfg.SMTP_HOST,
    port: cfg.SMTP_PORT,
    secure: cfg.SMTP_SECURE === "true",
  });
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

export async function sendMail(to: string, subject: string, html: string, text: string): Promise<void> {
  try {
    await transport().sendMail({ from: cfg.SMTP_FROM, to, subject, html, text });
  } catch {
    // Mailpit may be down in unit tests; swallow to keep workers alive.
  }
}
