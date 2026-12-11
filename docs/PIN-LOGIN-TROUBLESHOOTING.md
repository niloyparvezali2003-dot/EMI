# PIN login troubleshooting

If the six-digit PIN is repeatedly rejected after following the original setup guide, the likely cause is an unescaped `$` in `APP_PIN_HASH`. The scrypt format uses `$` separators, while Next.js expands `$VARIABLE` references in `.env*` files.

## Fix

1. Stop the development server with `Ctrl+C`.
2. Make sure you are using this updated project version.
3. From the project root, run `npm.cmd run hash-pin` in an interactive PowerShell terminal.
4. Enter the same six-digit PIN you want to use.
5. Copy the **entire** printed `APP_PIN_HASH=...` line into `.env.local`, replacing the old `APP_PIN_HASH` line.
6. Keep every backslash before each `$` exactly as printed. Do not remove the backslashes.
7. Save `.env.local` and restart with `npm.cmd run dev`.
8. Try the PIN again.

The generator now prints a Next.js-safe value like `APP_PIN_HASH=scrypt\$16384\$8\$1\$...`. Next.js resolves each `\$` to a literal `$` before the authentication code verifies the hash.

Do not paste your PIN, hash, Firebase service-account JSON, or `.env.local` contents into chat or public issue trackers.
