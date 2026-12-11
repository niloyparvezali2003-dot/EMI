import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

async function readPin() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal so the PIN is not stored in your shell command history.");
  }

  process.stderr.write("Enter a private six-digit PIN: ");
  const input = process.stdin;
  input.setEncoding("utf8");
  input.setRawMode(true);
  input.resume();

  return await new Promise((resolve, reject) => {
    let pin = "";
    const finish = (error) => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stderr.write("\n");
      if (error) reject(error);
      else resolve(pin);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") return finish(new Error("PIN generation cancelled."));
        if (char === "\r" || char === "\n") {
          if (pin.length !== 6) {
            process.stderr.write("\nEnter exactly six digits: ");
            continue;
          }
          return finish();
        }
        if (char === "\u007f" || char === "\b") {
          if (pin.length) {
            pin = pin.slice(0, -1);
            process.stderr.write("\b \b");
          }
          continue;
        }
        if (/^[0-9]$/.test(char) && pin.length < 6) {
          pin += char;
          process.stderr.write("•");
        }
      }
    };
    input.on("data", onData);
  });
}

try {
  const pin = await readPin();
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(pin, salt, 64, { N: 16_384, r: 8, p: 1 });
  // Next.js expands $VAR references in .env files. Escape every literal $ so
  // the scrypt separators survive loading into process.env unchanged.
  const hashValue = `scrypt$16384$8$1$${salt}$${Buffer.from(hash).toString("hex")}`;
  const envSafeHash = hashValue.replaceAll("$", "\\$");
  console.log(`APP_PIN_HASH=${envSafeHash}`);
  console.log("Copy the complete line into .env.local. Keep the backslashes before each $.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "PIN hash generation failed.");
  process.exitCode = 1;
}
