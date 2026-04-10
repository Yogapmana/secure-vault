/**
 * SecureVault Cryptography Module
 * Uses Web Crypto API with PBKDF2 key derivation and AES-GCM encryption
 * 
 * Security Flow:
 * 1. Master Password + Salt → PBKDF2 → Encryption Key (256-bit)
 * 2. Encryption Key + Data → AES-256-GCM → Ciphertext
 * 3. Output format: base64(salt:iv:ciphertext)
 */

// Generate a random salt
function generateSalt() {
  return crypto.getRandomValues(new Uint8Array(16));
}

// Generate a random IV for AES-GCM
function generateIV() {
  return crypto.getRandomValues(new Uint8Array(12));
}

// Convert ArrayBuffer to Base64 string
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Convert Base64 string to ArrayBuffer
function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// Derive encryption key from master password using PBKDF2
async function deriveKey(masterPassword, salt) {
  const encoder = new TextEncoder();
  
  // Import the master password as a raw key
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(masterPassword),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  // Derive a 256-bit AES key using PBKDF2 with 100,000 iterations
  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt data using AES-256-GCM with PBKDF2 key derivation
 * @param {string} plaintext - The data to encrypt
 * @param {string} masterPassword - The master password
 * @returns {string} - Base64 encoded string containing salt:iv:ciphertext
 */
export async function encryptData(plaintext, masterPassword) {
  try {
    const salt = generateSalt();
    const iv = generateIV();
    const key = await deriveKey(masterPassword, salt);
    
    const encoder = new TextEncoder();
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoder.encode(plaintext)
    );

    // Combine salt:iv:ciphertext and encode as base64
    const combined = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
    combined.set(salt, 0);
    combined.set(new Uint8Array(iv), salt.length);
    combined.set(new Uint8Array(encrypted), salt.length + iv.length);

    return arrayBufferToBase64(combined.buffer);
  } catch (error) {
    console.error('Encryption failed:', error);
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt data using AES-256-GCM with PBKDF2 key derivation
 * @param {string} encryptedData - Base64 encoded string containing salt:iv:ciphertext
 * @param {string} masterPassword - The master password
 * @returns {string} - The decrypted plaintext
 */
export async function decryptData(encryptedData, masterPassword) {
  try {
    const combined = new Uint8Array(base64ToArrayBuffer(encryptedData));
    
    // Extract salt, iv, and ciphertext
    const salt = combined.slice(0, 16);
    const iv = combined.slice(16, 28);
    const ciphertext = combined.slice(28);

    // Derive the same key using the extracted salt
    const key = await deriveKey(masterPassword, salt);

    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );

    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch (error) {
    console.error('Decryption failed:', error);
    throw new Error('Failed to decrypt data. Check your master password.');
  }
}
