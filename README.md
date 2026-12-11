# Private EMI Manager

A private, single-owner EMI and loan record workspace using the supplied Forest Reserve, Champagne Gold and Warm Ivory brand identity. It does not connect to bank APIs and it does not transfer money. All bank and payment information is entered manually by the owner.

## Brand identity and logo assets

The supplied logo kit is installed in `public/brand/` and used in the sidebar, PIN screen, browser favicon, Apple touch icon and web-app manifest. The app uses the logo kit's icon mark and the selected Forest Reserve palette throughout the shared UI:

- Forest green: `#183F35` (navigation, primary actions and key financial surfaces).
- Champagne gold: `#D6AC45` (active states, highlights and primary accents).
- Warm ivory: `#F7F5EF` (application background).
- Graphite: `#2B2B2B` (primary text).

The mark is icon-only, matching the supplied asset kit. “Private EMI Manager” is used as an application descriptor, not as a logo wordmark.

## What is included

- Next.js App Router + React + TypeScript.
- Firebase Admin SDK / Cloud Firestore; the browser has no direct access to private collections.
- Six-digit owner PIN, scrypt hash verification, Firestore-backed progressive lockout, HttpOnly session cookie, idle timeout and maximum session lifetime.
- Three distinct workspaces: Dashboard overview, Loan profiles (search / filters / sorting), and an independent EMI Calculator.
- A shared decimal-based schedule engine for reducing-balance monthly interest, reducing-balance daily interest and flat-rate interest.
- Transactional payment recording with a hashed idempotency key, earliest-unpaid enforcement, future-installment locks and immutable paid snapshots.
- Append-only rate-change, balance-adjustment, reconciliation, settlement and audit events.
- Early settlement / close-loan flow and closed-loan archive.
- Loan schedule and payment-history PDF reports with 18 installment rows per A4 landscape page, repeated table headers, aligned numeric columns, in-app preview, a dedicated download action and a print/save action that opens the device PDF viewer.
- New-loan entry fields start blank; the annual interest rate alone defaults to 10%. Name, institution and reference placeholders use neutral professional wording.
- Responsive Dashboard, Loan profiles, EMI Calculator, loan detail workspace and schedule report, with structured mobile views and page-shaped skeleton loaders.
- Strict TypeScript configuration and a 25-test financial/domain unit-test source suite (see `docs/VERIFICATION.md` for execution status).

## Important implementation boundaries

This is a deployable starter application, not a bank-integrated product. It deliberately does not connect to a bank, verify bank statements, or initiate payments.

The current loan-creation flow supports monthly reducing balance, daily reducing balance and flat-rate interest. The `custom_schedule` method is reserved in the domain model, but the UI blocks creating one until a validated schedule-import workflow is added. Do not select a calculation method that differs from the bank's terms. Enter the bank-provided EMI amount or obtain the bank's actual schedule before relying on an estimate. The currently generated schedule uses the declared calculation method; it is not a bank statement.

Payment correction is not yet implemented as a dedicated append-only correction workflow; do not edit Firestore records manually. The original payment remains stored, but the app currently has no guided reversal/replacement interface.

The six-digit PIN is a personal convenience gate, not multi-factor authentication. A publicly reachable deployment should use a strong unique PIN, long random session secret, Vercel deployment protection or an IP/network access policy where suitable, and a private device. A longer secret phrase is stronger than a six-digit PIN. Do not store real bank account numbers or credentials in the notes field.

The first setup and production verification still require your Firebase project and environment values. Without them the app shows a configuration screen; it does not seed or display invented balances.

## Windows PowerShell note

If PowerShell blocks `npm.ps1`, run npm commands using `npm.cmd` (for example, `npm.cmd install`, `npm.cmd run hash-pin`, and `npm.cmd run dev`). This does not require changing the PowerShell execution policy.

## Requirements

- Node.js 22 or newer (required by the selected Firebase Admin SDK; Node 22 LTS or a current supported release is recommended).
- npm.
- A Firebase project with Cloud Firestore enabled.
- A Vercel account for hosting (optional; local use is supported).

## Local setup

1. Extract the project folder and open a terminal in that folder.
2. Install packages. In Windows PowerShell, use `npm.cmd` so PowerShell does not try to run the blocked `npm.ps1` script:

   ```powershell
   npm.cmd install
   ```

3. Create `.env.local` by copying `.env.example`.
4. In Firebase Console, create/select a project, enable Cloud Firestore, and create a service account for server-side access. Copy its project ID, service-account email and private key into `.env.local`.
5. Generate a private six-digit PIN hash. The script prompts for the PIN with masked terminal input; it does not place the PIN in shell history. On Windows PowerShell, use `npm.cmd run hash-pin`.

   ```powershell
   npm.cmd run hash-pin
   ```

   For local development, copy the complete line under **Local .env.local value** into `.env.local`. **Keep the backslashes before each `$`** because Next.js expands `$VARIABLE` references in `.env*` files. For Vercel Dashboard → Settings → Environment Variables, set the name to `APP_PIN_HASH` and paste only the raw value shown under **Vercel** (starts with `scrypt$`; no `APP_PIN_HASH=` prefix and no backslashes).
6. Generate a long session secret:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Put the result in `SESSION_SECRET`.
7. Configure the optional session settings in `.env.local`:

   ```dotenv
   SESSION_IDLE_MINUTES=15
   SESSION_MAX_HOURS=8
   RECONCILIATION_TOLERANCE_MINOR=100
   ```

8. Deploy the Firestore rules and indexes:

   ```powershell
   npx.cmd firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID
   ```

   The deployed rules deny all browser reads and writes. The Next.js server uses the Admin SDK after verifying the owner session.
9. Start the development server in Windows PowerShell:

   ```powershell
   npm.cmd run dev
   ```

10. Open `http://localhost:3000` and unlock using the PIN you hashed.

## Reports, download and print

The schedule and loan-statement reports are generated on the server with PDFKit in the Node.js runtime. Each PDF uses a consistent A4 landscape layout, installment-wise rows, right-aligned financial columns, repeated table headings and page numbering. The report API serves an inline preview by default and an attachment when requested with `?download=1`. The in-app report preview has separate **Download PDF** and **Print / Save** actions; the latter opens the generated PDF in the device's native PDF viewer so the browser/device can provide its available print or save controls. The PDF stream is collected before drawing begins but is finalized with `doc.end()` only after every page, header, row and footer has been written. Do not end the PDFKit document inside the buffer collector: doing so closes the stream before page content is rendered and triggers `stream.push() after EOF`.

New loan creation leaves principal, dates, tenure, payment day, method and optional fields blank. The **Annual interest rate (%)** field is the only input with a prefilled value (10%). Institution and loan-name placeholders use neutral instructions rather than sample bank or personal names.

## Main pages

| Page | URL | Purpose |
|---|---|---|
| Dashboard | `/` | Combined financial overview, repayment totals and upcoming installments. |
| Loan profiles | `/loans` | Create, search, filter and open individual loan records. |
| EMI calculator | `/calculator` | Run an independent estimate and review its repayment schedule. It does not save a loan profile. |
| Loan workspace | `/loans/{loanId}` | Review one loan, record permitted EMI payments and manage its history. |
| Loan schedule | `/loans/{loanId}/schedule` | Review and export the selected loan's schedule report. |

## Environment variables

| Name | Purpose | Browser-visible? |
|---|---|---:|
| `FIREBASE_PROJECT_ID` | Firebase project identifier | No |
| `FIREBASE_CLIENT_EMAIL` | Admin service-account email | No |
| `FIREBASE_PRIVATE_KEY` | Admin service-account private key | No |
| `APP_PIN_HASH` | scrypt-formatted PIN hash | No |
| `SESSION_SECRET` | HMAC key for rate-limit identity digests | No |
| `SESSION_IDLE_MINUTES` | Idle timeout; default 15 | No |
| `SESSION_MAX_HOURS` | Absolute session lifetime; default 8 | No |
| `RECONCILIATION_TOLERANCE_MINOR` | Balance difference treated as matched; default 100 paisa | No |

Never add the `NEXT_PUBLIC_` prefix to any of these values. Never commit `.env.local`, service-account JSON, the PIN, or an unhashed PIN.

## Data model

- `loans/{loanId}` — loan terms and current aggregate summary.
- `loans/{loanId}/installments/{installmentId}` — generated installment rows and frozen payment snapshots.
- `loans/{loanId}/payments/{paymentId}` — append-only actual payment records. The ID is a SHA-256 digest of the client idempotency key.
- `loans/{loanId}/rateChanges/{changeId}` — complete rate change history and effective installment number.
- `loans/{loanId}/adjustments/{adjustmentId}` — reconciliation observations and explicit balance adjustments.
- `loans/{loanId}/settlements/{settlementId}` — owner-entered settlement details based on the amount provided by the bank; the app does not independently verify them.
- `appSessions/{tokenHash}` — server-side session expiry and last-activity metadata. The raw token exists only in the HttpOnly cookie.
- `pinAttempts/{ipDigest}` and `pinAttempts/global` — progressive per-IP and shared PIN lockout counters; IP identifiers use a one-way HMAC digest.
- `auditLogs/{eventId}` — major state-changing events.

The app stores BDT monetary values as integer paisa. Decimal arithmetic is used when calculating interest and EMI values; rounding is applied to two decimal places. Firestore Admin operations validate on the server and use transactions for payment, interest-rate change, adjustment, reconciliation and settlement state transitions.

## Financial rules

- The first unpaid installment is the only installment that can be paid. Its due date must not be in the future.
- Paid and cancelled installment rows are not included when future schedules are rebuilt.
- A completed EMI stores its actual paid amount, principal split, interest split, payment date and closing balance. Those fields are not recalculated later.
- Repeated payment submission with the same idempotency key is rejected. A second payment to a completed installment is rejected.
- A partial payment remains attached to the current installment, with interest allocated first; the remaining principal is reduced only by the actual principal portion.
- Rate changes apply from the first unpaid installment and record the old/new rates and policy.
- Balance reconciliation stores the bank-reported value and difference without changing the app's outstanding balance.
- A separate balance adjustment stores its delta, effective date and reason and recalculates only unpaid rows.
- Early settlement requires the owner to enter the bank-provided settlement figure and confirm it; the app cannot verify that figure. It closes the loan and cancels remaining unpaid installments without fabricating bank charges.

## Tests and quality checks

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The included automated tests cover core calculation and data-integrity rules. They are source code only until dependencies are installed and the test command is run locally. Firestore transactions, security rules, PIN lockout behavior, deployed session cookies and full Vercel behavior must also be tested against a dedicated Firebase Emulator / staging project before production. The emulator integration checks are not represented as completed merely because the pure unit tests pass.

## Vercel deployment

### If your Vercel project is connected to GitHub

1. Replace the repository files with this project's files, preserving the project root (the folder containing `package.json`). Do not only download this ZIP; Vercel builds the commit pushed to GitHub, not a file sitting on your computer.
2. Commit and push the updated files to the branch configured in Vercel (for example, `main`). In the next deployment log, confirm that the commit hash is newer than the previous deployment.
3. In Vercel → **Settings → General → Node.js Version**, select **22.x**. The project also pins Node 22 in `package.json`, `.nvmrc` and `.node-version`.
4. In Vercel → **Settings → Environment Variables**, add `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `APP_PIN_HASH` and `SESSION_SECRET` to Production (and Preview if needed). Enter `APP_PIN_HASH` as the raw `scrypt$...` value without the backslashes used in local `.env.local`. Keep all credentials server-only; do not use the `NEXT_PUBLIC_` prefix.
5. Redeploy the latest commit. If the log still shows the old commit hash, Vercel is not building the updated Git commit.

### Deploy with the Vercel CLI (without Git)

You can also deploy directly from the project folder; a Git repository is not required for the CLI upload flow.

1. Install the CLI:

   ```bash
   npm.cmd install --global vercel
   ```

2. Sign in and link this local folder:

   ```bash
   vercel login
   vercel
   ```

3. In the Vercel project dashboard, open **Settings → Environment Variables** and add every private variable listed above to Preview and Production (and Development if you use `vercel dev`). Keep the Firebase Admin private key server-only.
4. Redeploy after adding variables:

   ```bash
   vercel --prod
   ```

5. In Firebase Console, confirm the Admin service account has least-privilege access to the intended Firestore database. Deploy the deny-all browser rules and indexes to that same project.
6. Open the deployed URL, confirm the PIN gate appears, unlock, create a small test loan, record a test payment, compare its values with a manually calculated bank example, preview both PDFs, and then remove the test data using your own documented correction/archive policy.

## Security checklist before public access

- [ ] Replace the sample PIN with a private, non-reused PIN; consider a longer passphrase for internet exposure.
- [ ] Generate a unique 48-byte or longer random `SESSION_SECRET`.
- [ ] Store Firebase Admin credentials only as Vercel server environment variables.
- [ ] Verify Firestore rules are deployed and deny all client access.
- [ ] Use a separate Firebase project for tests and production.
- [ ] Restrict access at the Vercel / network layer where possible.
- [ ] Verify session inactivity and absolute expiry with the deployed domain.
- [ ] Verify lockout behavior from the deployed domain.
- [ ] Test duplicate payment requests and concurrent submissions in Firebase Emulator / staging.
- [ ] Export and securely back up financial records regularly; test a restore before depending on it.
- [ ] Do not enter online banking passwords, PINs, OTPs or full card details into this application.

## Project structure

```text
app/
  api/                 # PIN, loan, payment, adjustment and report endpoints
  calculator/          # Independent EMI calculator page
  loans/               # Loan profiles list and individual loan workspaces
components/            # Dashboard, loan profiles, calculator and detail UI
lib/                   # Server auth, Firestore, validation, financial engine, PDF
scripts/               # PIN hash generator
 tests/                # Financial and domain unit tests
firestore.rules        # Deny-all client access
firestore.indexes.json
.env.example
```
