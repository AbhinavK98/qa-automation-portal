# Security Policy & Boundaries

This document defines the non-negotiable security guardrails for the **QA Automation Portal**. Never weaken, bypass, or remove these controls.

## 1. Secrets & Credentials
* **Never commit secrets** to Git. Keep all credentials in environment variables or gitignored local files:
  * `.env`
  * `.firebase-service-account.json`
  * `*.pem` (GitHub App private keys)
* In production (e.g. Render), inject secrets exclusively through the host's encrypted Environment Variables UI.
* Never expose service account keys, `FIREBASE_PRIVATE_KEY`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, or `SESSION_SECRET` to client bundles or API responses.

## 2. Authentication & Session Handling
* Client session tokens must be stored in `sessionStorage` only—never `localStorage`—to limit persistent XSS exposure.
* Firebase ID tokens are verified server-side (`RS256` signature against Google's public x509 certificates, checking `aud`, `iss`, and `exp`) in `src/server/firebase/google-auth.ts`.
* In `ACCESS_CONTROL_MODE=enforce`, unrecognized subjects are rejected with `403`.

## 3. Multi-Tenant RBAC & Project Scoping
* Every project-scoped read or write endpoint must await `getProjectById(user, projectId)` before performing any database or GitHub API action.
* Non-`superadmin` admins cannot promote users to `superadmin` or modify existing `superadmin` accounts (`403 Forbidden`).

## 4. SSRF Protection
* All outbound GitHub requests must go through `guardedFetch` / `assertAllowedUrl` in `src/server/github/ssrf.ts`.
* Only `api.github.com` and `*.actions.githubusercontent.com` over `http:`/`https:` are permitted.
* Redirects are handled manually (`redirect: "manual"`) with `assertAllowedUrl` re-checked on every hop and `authorization` headers stripped on cross-host redirects.

## 5. Allure Report Sandboxing & Downloads
* Serve in-portal Allure reports inside `<iframe sandbox="allow-scripts allow-downloads allow-popups allow-forms">`—strictly **omit** `allow-same-origin`.
* Emit `REPORT_CSP` and `X-Content-Type-Options: nosniff` on every report asset, and reject any `..` or absolute path traversal in `safeJoin` (`src/server/reports/zip.ts`).
* Artifact downloads use single-use, 60-second opaque tickets (`src/server/reports/tickets.ts`).

## 6. Webhooks & Error Responses
* Verify `POST /api/webhooks/github` payloads using HMAC-SHA256 (`x-hub-signature-256`) with `timingSafeEqual`.
* Sanitize all error responses through `toPublicError` (`src/server/http/errors.ts`) so internal stack traces never leak to clients.
