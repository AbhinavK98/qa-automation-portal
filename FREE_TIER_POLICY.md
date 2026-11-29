# Free-Tier-Only & Zero-Payment Policy

This project must run **100% on free-tier and open-source resources ($0/month)**. Do not enable paid plans, add billing/payment information, or introduce services that require a credit card.

## 1. Approved $0 Stack
| Layer | Service / Tool | Free Tier / Cost |
| :--- | :--- | :--- |
| **Authentication** | Google Firebase Auth (Spark Plan) | **$0** (Email/Password + Google Sign-In, no billing required) |
| **Database** | Cloud Firestore (Spark Plan) | **$0** (1 GiB storage, 50K reads/day, 20K writes/day, 20K deletes/day) |
| **Artifact / Screenshot Storage** | Local Disk (`./data/storage`) or In-Memory | **$0** (Leave `FIREBASE_STORAGE_BUCKET` empty so Blaze plan is not required) |
| **App Hosting** | Render Free Web Service | **$0** (750 hrs/month, no credit card required; auto-sleeps after 15m idle) |
| **Static Preview (Optional)** | Firebase Hosting (Spark Plan) | **$0** (Static SPA hosting) |
| **CI / Playwright Execution** | GitHub Actions (Public Repo) | **$0** (Unlimited minutes for public repositories) |
| **Local Email Testing** | Mailpit / local SMTP | **$0** |

## 2. Prohibited Paid Services & Upgrades
* **Do NOT upgrade Firebase to the Blaze (pay-as-you-go) plan.**
  * Do **not** enable Cloud Functions, Cloud Run, or Firebase Storage buckets that require Blaze.
* **Do NOT add AWS SDKs or paid cloud services** (no DynamoDB cloud, S3 cloud, SES, etc.).
* **Do NOT add paid third-party npm packages** or commercial UI/animation libraries. Keep frontend motion 100% native CSS + `requestAnimationFrame`.
* **Do NOT enter payment/credit card details** on any hosting, database, or CI provider for this project.

## 3. Quota Guardrails (Stay Within Spark Free Limits)
* Keep Firestore queries indexed and scoped (`PK`/`SK` or `GSI1`/`GSI2`) rather than scanning full collections.
* Keep `USE_MEMORY_DB=true` for automated tests and offline development so CI/test runs consume zero Firestore quota.
