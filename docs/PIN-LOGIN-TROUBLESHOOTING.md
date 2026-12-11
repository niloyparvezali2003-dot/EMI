# PIN login troubleshooting

## What a 401 means

`POST /api/auth/unlock` returns HTTP 401 only when the submitted six-digit PIN does not match the configured scrypt hash. A 401 is an authentication rejection, not a Vercel build failure.

This version accepts the hash in the following formats:

- Raw hash: `scrypt$16384$8$1$...$...`
- A copied `APP_PIN_HASH=...` line
- A copied `.env.local` value where the separators are escaped as `\$`
- A value wrapped in single or double quotes

If the six-digit PIN truly does not match the hash, the PIN must be reset by generating a new hash. Do not weaken or remove the PIN check.

## Set APP_PIN_HASH on Vercel

1. From the project root, run `npm.cmd run hash-pin` in an interactive PowerShell terminal.
2. Enter the six-digit PIN you want to use. The command does not print or store the PIN.
3. The script prints a separate Vercel value. Copy only the value after `Value:`. It starts with `scrypt$`.
4. In Vercel, open **Project → Settings → Environment Variables**.
5. Set the variable name to `APP_PIN_HASH` and paste the raw `scrypt$...` value. Do not include `APP_PIN_HASH=` and do not add backslashes before `$`.
6. Save the variable for the Production environment (and Preview too, only if you use preview deployments).
7. Redeploy the latest commit so the deployment reads the updated environment variable.

The parser also accepts escaped dollar signs and a complete copied assignment line, but the raw Vercel value is preferred.

## Set APP_PIN_HASH locally

For `.env.local`, copy the complete `APP_PIN_HASH=...` line printed under **Local .env.local value**. Keep the backslashes before `$`. Restart the Next.js development server after changing environment variables.

## Still seeing 401?

If Vercel now shows the login form and submitting the PIN still returns 401, the hash is syntactically valid but does not correspond to the PIN being entered. Generate a fresh hash using the intended PIN and update the Production `APP_PIN_HASH` value. Never paste the PIN, hash, Firebase service-account JSON, or `.env.local` contents into chat or public issue trackers.
