/**
 * SecureVault Cryptography Module
 * Uses the Web Crypto API (SubtleCrypto) for all cryptographic operations.
 *
 * ─── Security Model ──────────────────────────────────────────────────────────
 *
 * MASTER PASSWORD VERIFICATION (zero-knowledge, stored in DB)
 *   masterPassword + randomSalt(32 B)
 *     → PBKDF2-HMAC-SHA256 (100 000 iterations)
 *     → 256-bit derived bits  →  base64  →  stored as master_password_hash
 *
 *   The per-user salt is stored alongside the hash in master_password_salt.
 *   Without the salt the hash cannot be re-derived, so a stolen DB row cannot
 *   be attacked with a pre-built rainbow table. The 100 000 PBKDF2 iterations
 *   make brute-force GPU attacks ~100 000× slower than bare SHA-256.
 *
 * VAULT ENCRYPTION (never leaves the client)
 *   masterPassword
 *     → importMasterKey()  →  non-extractable PBKDF2 CryptoKey  (held in RAM)
 *
 *   For every vault item:
 *     PBKDF2 CryptoKey + randomSalt(16 B)
 *       → PBKDF2-HMAC-SHA256 (100 000 iterations)
 *       → AES-256-GCM CryptoKey
 *       → encrypt/decrypt with randomIV(12 B)
 *
 *   Wire format (base64-encoded):
 *     [ salt : 16 B ][ iv : 12 B ][ ciphertext : variable ]
 *
 * EXTRACTABILITY
 *   importMasterKey() sets extractable = false.  The raw password bytes are
 *   therefore never recoverable from the CryptoKey handle even by JS code
 *   running in the same origin — the key material lives only inside the
 *   browser's secure crypto subsystem.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── Internal helpers (unexported) ───────────────────────────────────────────

/**
 * Generate a random 16-byte salt suitable for per-item AES key derivation.
 * @returns {Uint8Array}
 */
function generateSalt() {
  return crypto.getRandomValues(new Uint8Array(16));
}

/**
 * Generate a random 12-byte IV for AES-GCM.
 * @returns {Uint8Array}
 */
function generateIV() {
  return crypto.getRandomValues(new Uint8Array(12));
}

/**
 * Encode an ArrayBuffer (or TypedArray buffer) to a base64 string.
 * @param {ArrayBuffer} buffer
 * @returns {string}
 */
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decode a base64 string back to an ArrayBuffer.
 * @param {string} base64
 * @returns {ArrayBuffer}
 */
function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Derive a non-extractable AES-256-GCM CryptoKey from a PBKDF2 CryptoKey and
 * a per-item salt.  Called on the hot path (encrypt / decrypt every vault item).
 *
 * @param {CryptoKey} pbkdf2Key - Non-extractable PBKDF2 key from importMasterKey()
 * @param {Uint8Array} salt     - Per-item random salt (16 bytes)
 * @returns {Promise<CryptoKey>}
 */
async function deriveAESKey(pbkdf2Key, salt) {
  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    pbkdf2Key,
    { name: "AES-GCM", length: 256 },
    false, // non-extractable AES key
    ["encrypt", "decrypt"],
  );
}

// ─── Public exports ───────────────────────────────────────────────────────────

/**
 * Import the raw master password bytes as a non-extractable PBKDF2 CryptoKey.
 *
 * The returned key is held in RAM for the lifetime of the unlocked session and
 * is passed to encryptData / decryptData.  Because extractable is false the raw
 * password bytes cannot be read back out of the key handle by any JS code.
 *
 * @param {string} masterPassword - The user's plaintext master password
 * @returns {Promise<CryptoKey>}  - Non-extractable PBKDF2 key
 */
export async function importMasterKey(masterPassword) {
  const encoder = new TextEncoder();
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(masterPassword),
    "PBKDF2",
    false, // extractable: false — key material is locked inside SubtleCrypto
    ["deriveKey", "deriveBits"],
  );
}

/**
 * Generate a cryptographically random 32-byte salt for use with
 * hashMasterPasswordForVerification().
 *
 * Store the returned value alongside the hash in master_password_salt.
 * A fresh salt MUST be generated for every new master password.
 *
 * @returns {string} Base64-encoded 32-byte random salt
 */
export function generateVerificationSalt() {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  return arrayBufferToBase64(salt.buffer);
}

/**
 * Derive a verification hash from the master password using PBKDF2-HMAC-SHA256.
 *
 * This is the slow, salted replacement for the previous bare SHA-256 hash.
 * It is called only during master-password set and unlock verification — never
 * on the hot path — so the 100 000-iteration cost is acceptable.
 *
 * Internally this function imports its own temporary key material and uses
 * deriveBits (not deriveKey) so that the output is a raw bit-string suitable
 * for direct equality comparison rather than a CryptoKey object.
 *
 * @param {string} masterPassword - The user's plaintext master password
 * @param {string} saltBase64     - Base64-encoded salt from generateVerificationSalt()
 * @returns {Promise<string>}     - Base64-encoded 256-bit derived value
 */
export async function hashMasterPasswordForVerification(
  masterPassword,
  saltBase64,
) {
  const encoder = new TextEncoder();
  const saltBuffer = base64ToArrayBuffer(saltBase64);

  // Import a temporary, internal-only key — NOT the session CryptoKey.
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
 * Encrypt a plaintext string using AES-256-GCM with PBKDF2 key derivation.
 *
 * A fresh 16-byte salt and 12-byte IV are generated for every call, so
 * encrypting the same plaintext twice produces different ciphertexts.
 *
 * Output wire format (all concatenated, then base64-encoded):
 *   [ salt : 16 bytes ][ iv : 12 bytes ][ ciphertext : variable ]
 *
 * @param {string}    plaintext - The data to encrypt
 * @param {CryptoKey} masterKey - Non-extractable PBKDF2 key from importMasterKey()
 * @returns {Promise<string>}   - Base64-encoded ciphertext blob
 */
export async function encryptData(plaintext, masterKey) {
  try {
    const salt = generateSalt(); // 16 bytes, per-item
    const iv = generateIV(); // 12 bytes, per-item

    const aesKey = await deriveAESKey(masterKey, salt);

    const encoder = new TextEncoder();
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      encoder.encode(plaintext),
    );

    // Pack: salt[16] | iv[12] | ciphertext
    const combined = new Uint8Array(
      salt.length + iv.length + encrypted.byteLength,
    );
    combined.set(salt, 0);
    combined.set(new Uint8Array(iv), salt.length);
    combined.set(new Uint8Array(encrypted), salt.length + iv.length);

    return arrayBufferToBase64(combined.buffer);
  } catch {
    throw new Error("Failed to encrypt data");
  }
}

/**
 * Decrypt a ciphertext blob produced by encryptData().
 *
 * Extracts the per-item salt and IV from the wire format, re-derives the
 * AES-256-GCM key, and returns the plaintext.  A wrong masterKey will cause
 * AES-GCM authentication tag verification to fail and throw.
 *
 * @param {string}    encryptedData - Base64-encoded blob from encryptData()
 * @param {CryptoKey} masterKey     - Non-extractable PBKDF2 key from importMasterKey()
 * @returns {Promise<string>}       - Decrypted plaintext
 */
export async function decryptData(encryptedData, masterKey) {
  try {
    const combined = new Uint8Array(base64ToArrayBuffer(encryptedData));

    // Unpack: salt[0..16) | iv[16..28) | ciphertext[28..)
    const salt = combined.slice(0, 16);
    const iv = combined.slice(16, 28);
    const ciphertext = combined.slice(28);

    const aesKey = await deriveAESKey(masterKey, salt);

    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      ciphertext,
    );

    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch {
    throw new Error("Failed to decrypt data. Check your master password.");
  }
}
