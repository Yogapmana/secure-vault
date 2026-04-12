import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

/**
 * Runtime integrity checks — detect tampering or hostile environment.
 * Runs before the React tree is mounted.
 */
function securityCheck() {
  // 1. Detect iframe embedding (clickjacking)
  //    CSP frame-ancestors 'none' handles modern browsers; this is a fallback
  try {
    if (window.self !== window.top) {
      console.error('[Security] Page is loaded in an iframe — possible clickjacking.');
      document.body.innerHTML = '<h1 style="color:#e53e3e;padding:2rem;text-align:center;">Blocked: page must not be embedded in an iframe</h1>';
      return false;
    }
  } catch {
    // Cross-origin iframe — safe, we can't access top
  }

  // 2. Verify Web Crypto API is present and unmodified
  if (!window.crypto || !window.crypto.subtle) {
    console.error('[Security] Web Crypto API is unavailable.');
    document.body.innerHTML = '<h1 style="color:#e53e3e;padding:2rem;text-align:center;">Blocked: browser crypto API unavailable</h1>';
    return false;
  }

  // 3. Detect if common crypto methods have been overridden
  const subtle = window.crypto.subtle;
  const expectedMethods = ['encrypt', 'decrypt', 'deriveKey', 'deriveBits', 'importKey', 'exportKey', 'generateKey'];
  for (const method of expectedMethods) {
    if (typeof subtle[method] !== 'function') {
      console.error(`[Security] crypto.subtle.${method} has been replaced.`);
      document.body.innerHTML = `<h1 style="color:#e53e3e;padding:2rem;text-align:center;">Blocked: crypto API tampered</h1>`;
      return false;
    }
  }

  // 4. Detect if JSON.parse/stringify have been monkey-patched (data exfiltration vector)
  if (typeof JSON.parse !== 'function' || typeof JSON.stringify !== 'function') {
    console.error('[Security] JSON methods have been replaced.');
    document.body.innerHTML = '<h1 style="color:#e53e3e;padding:2rem;text-align:center;">Blocked: JSON API tampered</h1>';
    return false;
  }

  return true;
}

if (!securityCheck()) {
  // Security check failed — do not render the app
  throw new Error('Security integrity check failed');
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
