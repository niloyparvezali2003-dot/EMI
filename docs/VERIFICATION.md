# Verification status

**Checked in this build environment (11 December 2026):**

The package manifest targets the current Next.js 16.5 line and Firebase Admin 14.6.0. Firebase Admin 14.6.0 requires Node.js 22 or newer, reflected in `engines` and the setup guide.

- Parsed all 40 TypeScript/TSX source files with the TypeScript transpiler after the dashboard / loan-profiles / calculator split: no syntax diagnostics. This is a syntax parse, not a semantic typecheck.
- Parsed `app/globals.css` with PostCSS successfully, including the new dashboard, loan-profile and calculator layouts.
- Parsed `package.json`, `tsconfig.json`, `firebase.json` and `firestore.indexes.json` as valid JSON.
- Checked `scripts/hash-pin.mjs` with `node --check`.
- Reviewed the payment, rate-change, adjustment, reconciliation, settlement and loan-creation write paths; financial state changes and their audit entries are written atomically in Firestore transactions/batches.

**Not verified here:**

- `npm install`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` were not completed. The npm registry could not be reached from this environment (DNS/network failure), and the dependencies are not available in the local package cache. The 25 tests are included as source but have not been executed in this environment.
- No Firebase project credentials or emulator were supplied, so Firestore transactions, rules, indexes, PIN lockout, session-cookie behavior, concurrent payment requests and PDF endpoints have not been integration-tested.
- No browser runtime was available after dependency installation, so desktop/tablet/mobile visual inspection remains to be completed locally. The new `/`, `/loans` and `/calculator` routes have not been browser-tested in this environment.

**Known functional gaps:**

- Manual/custom bank schedule import is not implemented. The UI rejects this method rather than generating a potentially misleading schedule.
- A dedicated append-only payment correction/reversal-and-replacement workflow is not implemented. Do not edit payment records or financial collections manually.
- The interface uses a centralized custom CSS token/component layer and Lucide icons; it does not yet use actual shadcn/ui components.
- There is no bank API integration, bank-statement verification or payment execution. Settlement figures and reconciliation values are entered by the owner.

Treat this repository as a substantial starter implementation that still requires dependency installation, local tests, Firebase Emulator/staging verification and a complete browser review before real financial records are entered.


## Runtime fix — loan detail page

Added the missing `Activity` import from `lucide-react` in `components/loan-detail-page.tsx`. This fixes the runtime `ReferenceError: Activity is not defined` thrown when opening a loan detail page.


## Navigation and EMI calculator update

- `/` now contains the financial dashboard overview and upcoming installment summary only.
- `/loans` is a separate loan-profile list with search, filters, sorting and the existing create-loan flow.
- `/calculator` is a standalone EMI estimator. It calls the authenticated loan-preview API, uses the same schedule engine as loan creation and displays installment-level principal, interest, EMI and ending balance. It does not create a loan record.
- The loan-preview endpoint can return detailed schedule rows when the calculator requests them; the standard create-loan preview keeps its smaller summary response.

These changes passed TypeScript / TSX syntax parsing and CSS parsing. Dependency-backed typechecking, linting, tests, production build and browser testing remain unverified until packages are installed locally.


## Loan creation review, table alignment and PDF reporting update

- Rebuilt the loan-terms confirmation view with a dedicated loan identity header, a forest-green monthly-EMI panel, maturity date, separated repayment metrics, principal/interest split and compact loan-term details.
- Removed example person and bank names from new-loan placeholders. New-loan numeric/date inputs and optional inputs are blank; the annual interest rate alone defaults to 10%. Required calculation method and optional day-count basis selectors start with a neutral prompt.
- Aligned the numeric table headers to the right edge of their respective values in the loan portfolio and repayment schedule tables.
- Switched PDFKit to its documented named `PDFDocument` export and kept report generation in the Node.js route runtime. The report route now supports inline preview and a true attachment response (`?download=1`), sends content length and cache headers, and includes development-only error detail in API responses.
- Reworked schedule and statement PDFs as A4 landscape, installment-wise tables with consistent columns, numeric alignment, repeated table headers, summary panels and page numbering. Reports use 18 installment rows per page, below the 60-row page limit.
- Added browser-safe PDF response checking, a download helper that appends the download link to the document, and a Print / Save action that opens a separate PDF viewer tab (or falls back to the current tab when pop-ups are blocked).
- Added PDF signature smoke tests to `tests/pdf.test.ts`; the `npm test` script now runs both the financial/domain suite and the PDF smoke tests.

**Not yet integration-verified here:** dependencies are not installed in this environment and no Firebase credentials are available. Run `npm.cmd install`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` and `npm.cmd run build` locally. Then test both report types against the Firebase project and confirm download/print behavior in desktop Chrome/Edge and a mobile browser.


## UI, table and PDF reliability follow-up

- Restored the Dhaka-local date helper used by loan-list status filtering while keeping new-loan date fields blank until the owner enters them.
- Kept the PDFKit default import because PDFKit documents it as backward compatible and the current DefinitelyTyped declaration models the package as a CommonJS export. The report implementation uses Node.js streams and awaits their completed output before returning bytes.
- The PDF API now supports inline preview and an attachment disposition; client-side response validation checks status, MIME type and non-empty output before opening or downloading it. Development errors now include the underlying PDF generation message for diagnosis.
- The schedule page now has one clear PDF action. Its preview offers separate Download PDF and Print / Save controls; printing uses the browser's built-in PDF viewer so all paginated rows are included, regardless of the currently selected on-screen table page.
- Defined explicit desktop table column widths and matching numeric alignment, while restoring card-style mobile tables at narrow breakpoints.
- Added responsive PDF action wrapping and improved PDF preview cleanup when the loan statement modal is closed.

The route has not been exercised against Firebase in this environment. After copying the update, test the two reports locally; if a PDF still fails, the development response now exposes the generation error so it can be diagnosed directly.


The current UI/PDF follow-up passes syntax parsing across 40 TypeScript/TSX files, JSON parsing for the app manifests, and PostCSS parsing for `app/globals.css`. This still does not substitute for a dependency-backed typecheck or browser test.


## PDF stream lifecycle fix

The PDF report failure `stream.push() after EOF` was traced to `collectPdfBuffer()` calling `doc.end()` as soon as the output listeners were attached. Both report generators then attempted to draw page headers and rows after the PDFKit readable stream had already been ended. The collector now only attaches `data`, `end` and `error` listeners. `createSchedulePdf()` and `createLoanHistoryPdf()` call `doc.end()` exactly once after all pages have been rendered, then await the collected buffer.

The existing PDF smoke tests in `tests/pdf.test.ts` exercise both schedule and loan-history generation and assert a valid `%PDF-` signature with non-empty output. They should be run locally with `npm.cmd test` after dependencies are installed. This environment has no project `node_modules` and could not execute the PDFKit-backed tests here; source syntax and the stream-finalization call sites were checked.


## Print-friendly PDF table header update

- Replaced the filled Forest PDF table-header band with Forest text on white paper.
- Header row now has only a top and bottom horizontal rule; no left/right border or vertical separators are drawn.
- The shared renderer applies the same treatment to statement and repayment-schedule PDFs.
- Automated PDF/browser rendering remains to be run in the user's local environment because dependencies are not installed in this build environment.


## PIN login fix checks

- TypeScript/TSX syntax transpilation completed for all 43 source files.
- The PIN hash parser was exercised with raw Vercel, escaped assignment, quoted assignment and malformed values; all four checks passed.
- `scripts/hash-pin.mjs` passed `node --check`.
- A full dependency install and `next build` could not be completed in this environment because `npm install` timed out while accessing the package registry. A successful production build is not claimed.
