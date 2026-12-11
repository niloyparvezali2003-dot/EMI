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
