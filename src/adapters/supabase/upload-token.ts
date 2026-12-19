import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

const CIPHER = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_PURPOSE = "applicator upload permission";

/** A new upload token: 256 random bits, safe in a header and a shell command. */
export function createUploadToken(): string {
  return randomBytes(32).toString("hex");
}

/** What an upload token is looked up by; the token cannot be found from it. */
export function hashUploadToken(uploadToken: string): string {
  return createHash("sha256").update(uploadToken).digest("hex");
}

function deriveKey(uploadToken: string): Uint8Array {
  return new Uint8Array(hkdfSync("sha256", uploadToken, "", KEY_PURPOSE, KEY_BYTES));
}

/** Encrypts `text` so that only the holder of the upload token can read it. */
export function sealText(text: string, uploadToken: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, deriveKey(uploadToken), iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

/** The text sealText() encrypted. Throws for another upload token or a changed seal. */
export function openText(sealed: string, uploadToken: string): string {
  const bytes = Buffer.from(sealed, "base64");
  const encryptedStart = IV_BYTES + AUTH_TAG_BYTES;
  const decipher = createDecipheriv(CIPHER, deriveKey(uploadToken), bytes.subarray(0, IV_BYTES), {
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(bytes.subarray(IV_BYTES, encryptedStart));
  return (
    decipher.update(bytes.subarray(encryptedStart), undefined, "utf8") + decipher.final("utf8")
  );
}
