# Deployment fixes in this package

This package addresses the TypeScript errors from the Vercel build log:

- Centralized Firestore installment snapshot normalization in `lib/firestore-mappers.ts` and used it in the adjustments, payments and rate-change API routes.
- Explicitly typed mapped installment arrays so strict TypeScript retains installment fields such as `status`, `dueDate`, `paidDate` and `installmentNumber`.
- Selected Node's `scrypt` options overload explicitly in `lib/auth.ts`.
- Imported the `CalendarDays` Lucide icon under `CalendarDaysIcon` and used the same identifier in JSX.
- Explicitly typed the 19-row PDF pagination fixture without relying on inferred object spread.
- Pinned the Node runtime to `22.x`.

## Important deployment step

Vercel builds the Git commit configured in the Vercel project. Uploading or downloading this ZIP alone does not update the connected GitHub repository. Replace the repository contents with this package, commit and push, then verify that the Vercel log shows the new commit hash before judging the build result.

The full dependency install and production build could not be run in this environment because the npm registry request timed out. The source files were syntax-parsed and the package/archive structure was checked, but a successful `next build` is not claimed.


## PIN login and lock-screen updates

- Added `lib/pin-hash.ts` to normalize valid hash formats, including raw Vercel values, escaped `.env.local` separators, quoted values and a copied `APP_PIN_HASH=` assignment line. The parser still validates the full scrypt structure and fixed digest/salt lengths before verification.
- A malformed `APP_PIN_HASH` is now reported as a setup issue (503/configuration screen) rather than being counted as an incorrect PIN (401). A well-formed hash that does not match the submitted PIN continues to be rejected with 401.
- Updated `scripts/hash-pin.mjs` to print separate, clearly labelled values for Vercel and local `.env.local` use.
- Added unit cases for raw, escaped, quoted and malformed hash values.
- Updated the lock screen so the app icon and product heading form a centered, responsive brand header above the PIN card.

A remaining 401 after deploying this update means the hash is structurally valid but was generated for a different PIN. Generate a new hash with `npm.cmd run hash-pin`, set the raw Vercel value as `APP_PIN_HASH`, and redeploy. Never share the PIN or hash.
