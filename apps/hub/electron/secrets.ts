/**
 * Encrypt connector credentials at rest with Electron safeStorage (Keychain on
 * macOS, DPAPI on Windows, libsecret on Linux). Falls back to plaintext only
 * when the OS secret store is unavailable so the app still boots in CI/dev.
 */

import { safeStorage } from "electron";

const ENC_PREFIX = "enc:v1:";

export function encryptCredentials(credentials: Record<string, unknown>): string {
  const plain = JSON.stringify(credentials ?? {});
  if (!safeStorage.isEncryptionAvailable()) {
    return plain;
  }
  const buffer = safeStorage.encryptString(plain);
  return ENC_PREFIX + buffer.toString("base64");
}

export function decryptCredentials(raw: string): Record<string, unknown> {
  if (!raw) return {};
  if (raw.startsWith(ENC_PREFIX)) {
    const b64 = raw.slice(ENC_PREFIX.length);
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        "Encrypted credentials are present but the OS secret store is unavailable.",
      );
    }
    try {
      const decrypted = safeStorage.decryptString(Buffer.from(b64, "base64"));
      return JSON.parse(decrypted) as Record<string, unknown>;
    } catch (err) {
      throw new Error(
        `Failed to decrypt credentials: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  // Legacy plaintext rows (pre-encryption migration).
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function isEncryptedCredentials(raw: string): boolean {
  return raw.startsWith(ENC_PREFIX);
}

export function credentialsEncryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable();
  } catch {
    return false;
  }
}
