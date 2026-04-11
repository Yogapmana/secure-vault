/**
 * SecureVault Cryptography Module - Zero Knowledge Architecture
 * Uses the Web Crypto API (SubtleCrypto) for all cryptographic operations.
 *
 * ─── Security Model ──────────────────────────────────────────────────────────
 *
 * 1. MASTER PASSWORD VERIFICATION (zero-knowledge, stored in DB)
 *   masterPassword + randomSalt(32 B)
 *     → PBKDF2-HMAC-SHA256 (100 000 iterations)
 *     → 256-bit derived bits → base64 → stored as master_password_hash
 *
 * 2. MASTER KEY (MK) - Used ONLY to encrypt/decrypt the Vault Key
 *   masterPassword + Email
 *     → PBKDF2-HMAC-SHA256 (100 000 iterations)
 *     → 256-bit AES-GCM Key
 *
 * 3. VAULT KEY (VK) - A 256-bit AES-GCM symmetric key generated randomly at registration.
 *   The VK is encrypted using the MK and stored in DB (encrypted_vault_key).
 *   When unlocking, we derive MK, decrypt VK, and keep VK in memory (non-extractable).
 *
 * 4. VAULT ENCRYPTION (never leaves the client)
 *   For every vault item (JSON stringified containing Title, URI, Username, Password, Notes):
 *     VK + randomIV(12 B)
 *       → AES-256-GCM
 *       → ciphertext
 *   Wire format: [ iv : 12 B ][ ciphertext : variable ] (encoded to base64)
 *   This eliminates the per-item PBKDF2 overhead.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── Internal helpers (unexported) ───────────────────────────────────────────

function generateIV() {
  return crypto.getRandomValues(new Uint8Array(12));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// ─── Public exports ───────────────────────────────────────────────────────────

/**
 * Generate a cryptographically random 32-byte salt for use with
 * hashMasterPasswordForVerification().
 */
export function generateVerificationSalt() {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  return arrayBufferToBase64(salt.buffer);
}

/**
 * Derive a verification hash from the master password using PBKDF2-HMAC-SHA256.
 */
export async function hashMasterPasswordForVerification(
  masterPassword,
  saltBase64,
) {
  const encoder = new TextEncoder();
  const saltBuffer = base64ToArrayBuffer(saltBase64);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(masterPassword),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBuffer,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256, // bits
  );

  return arrayBufferToBase64(derivedBits);
}

/**
 * Derive the Master Key (MK) using PBKDF2.
 * This key is ONLY used to encrypt/decrypt the Vault Key.
 * We use the user's email as the salt for MK derivation (Bitwarden style).
 */
export async function deriveMasterKey(masterPassword, email) {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(masterPassword),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode(email.toLowerCase().trim()),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Generate a new random AES-GCM Vault Key (VK).
 * Called once during user registration.
 */
export async function generateVaultKey() {
  return await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true, // Extractable so we can encrypt it for storage
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt the Vault Key with the Master Key for storage in the DB.
 */
export async function encryptVaultKey(vaultKey, masterKey) {
  const exportedVK = await crypto.subtle.exportKey("raw", vaultKey);
  const iv = generateIV();
  const encryptedVK = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    masterKey,
    exportedVK
  );

  const combined = new Uint8Array(iv.length + encryptedVK.byteLength);
  combined.set(new Uint8Array(iv), 0);
  combined.set(new Uint8Array(encryptedVK), iv.length);
  
  return arrayBufferToBase64(combined.buffer);
}

/**
 * Decrypt the encrypted Vault Key from DB using the Master Key.
 * Returns a non-extractable AES-GCM CryptoKey.
 */
export async function decryptVaultKey(encryptedVKBase64, masterKey) {
  try {
    const combined = new Uint8Array(base64ToArrayBuffer(encryptedVKBase64));
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const decryptedVKBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      masterKey,
      ciphertext
    );

    return await crypto.subtle.importKey(
      "raw",
      decryptedVKBuffer,
      { name: "AES-GCM", length: 256 },
      false, // Non-extractable for security in RAM
      ["encrypt", "decrypt"]
    );
  } catch (error) {
    throw new Error("Failed to decrypt Vault Key. Check your master password. " + error.message);
  }
}

/**
 * Encrypt any data object (JSON) using the Vault Key.
 * Used for all vault items to provide Zero-Knowledge.
 */
export async function encryptItem(dataObject, vaultKey) {
  try {
    const plaintext = JSON.stringify(dataObject);
    const iv = generateIV();
    const encoder = new TextEncoder();
    
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      vaultKey,
      encoder.encode(plaintext)
    );

    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(new Uint8Array(iv), 0);
    combined.set(new Uint8Array(encrypted), iv.length);

    return arrayBufferToBase64(combined.buffer);
  } catch (error) {
    throw new Error("Failed to encrypt item data: " + error.message);
  }
}

/**
 * Decrypt a cipher string back to a data object using the Vault Key.
 */
export async function decryptItem(encryptedBase64, vaultKey) {
  if (!encryptedBase64) return {};
  
  try {
    const combined = new Uint8Array(base64ToArrayBuffer(encryptedBase64));
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      vaultKey,
      ciphertext
    );

    const decoder = new TextDecoder();
    const plaintext = decoder.decode(decrypted);
    return JSON.parse(plaintext);
  } catch (error) {
    throw new Error("Failed to decrypt item data. Key mismatch or corrupted data. " + error.message);
  }
}

// Deprecated functions for compatibility during refactoring
export async function importMasterKey() {
  throw new Error("Deprecated: Use deriveMasterKey instead");
}
export async function encryptData() {
  throw new Error("Deprecated: Use encryptItem instead");
}
export async function decryptData() {
  throw new Error("Deprecated: Use decryptItem instead");
}
