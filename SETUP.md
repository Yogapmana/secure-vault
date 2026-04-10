# 🔐 SecureVault Setup Guide

## ✅ What's Already Implemented

### Critical Security Fixes (DONE)
- ✅ **Master Password Protection**: Vault Unlock screen appears after login
- ✅ **PBKDF2 Key Derivation**: Uses Web Crypto API with 100,000 iterations
- ✅ **AES-256-GCM Encryption**: Industry-standard encryption algorithm
- ✅ **Zero-Knowledge Architecture**: Master password NEVER stored on server
- ✅ **Vault Lock/Logout**: Proper encryption key cleanup on logout

### V1 Features (DONE)
- ✅ **Full CRUD Operations**: Create, Read, Update, Delete passwords
- ✅ **Enhanced Password Fields**: Title, Username, Password, URL, Category, Notes
- ✅ **Clipboard Copy**: One-click copy for username/password with feedback
- ✅ **Password Generator**: Configurable length (8-32), character types, strength indicator
- ✅ **Search & Filter**: Real-time search across all fields
- ✅ **Category System**: Pre-defined categories (Social Media, Work, Finance, etc.)
- ✅ **Cloud Sync**: Real-time Supabase subscriptions for auto-sync
- ✅ **Tailwind CSS**: Properly configured and working

---

## 🚧 What You Need to Setup

### 1. Configure Environment Variables

**File needed:** `.env.local` in project root

```bash
cd /home/raspberry/Documents/SecureVault/secure-vault
cp .env.example .env.local
```

Then edit `.env.local` and add your Supabase credentials:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**How to get these:**
1. Go to https://supabase.com/dashboard
2. Open your project (or create a new one)
3. Go to **Project Settings** → **API**
4. Copy the **Project URL** and **anon public** key

---

### 2. Setup Database Schema

**File to run:** `supabase-schema.sql`

**Steps:**
1. Go to https://supabase.com/dashboard
2. Open your project
3. Go to **SQL Editor** (left sidebar)
4. Click **New Query**
5. Copy the contents of `supabase-schema.sql`
6. Paste and click **Run**
7. You should see: "Success. No rows returned"

**What this creates:**
- `passwords` table with all required fields (title, username, url, encrypted_password, category, notes)
- `categories` table for custom categories
- Row Level Security (RLS) policies to ensure users can only access their own data
- Indexes for performance
- Auto-updating `updated_at` timestamp

---

### 3. Enable Email Authentication in Supabase

**Steps:**
1. Go to **Authentication** → **Providers** in Supabase dashboard
2. Enable **Email** provider
3. Enable **Confirm email** (recommended for security)
4. Configure email templates (optional, for custom branding)

**Optional: Enable 2FA (V2 Feature)**
- Go to **Authentication** → **Settings**
- Enable **TOTP** for Google Authenticator support

---

### 4. Install Dependencies & Run

```bash
cd /home/raspberry/Documents/SecureVault/secure-vault

# Install dependencies (if not already done)
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`

---

## 🎯 How to Use the App

### First Time User Flow:
1. **Register** with email/password
2. **Verify email** (if enabled in Supabase)
3. **Login** with credentials
4. **Enter Master Password** - This is CRITICAL:
   - Choose a STRONG password you'll remember
   - This password is NEVER stored on the server
   - If you forget it, you LOSE ALL your saved passwords
5. **Start adding passwords** to your vault

### Daily Usage:
1. Login with email/password
2. Enter Master Password to unlock vault
3. Add/view/copy/edit/delete passwords
4. Click **Lock** to secure vault (without logging out)
5. Click **Logout** to end session

---

## 📋 Features Checklist

### ✅ V1 (MVP) - COMPLETE
- [x] User Authentication (email/password)
- [x] Master Password (never stored on server)
- [x] Client-side encryption with PBKDF2 + AES-256-GCM
- [x] Full CRUD for passwords
- [x] Password fields: Title, Username, URL, Password, Category, Notes
- [x] Password Generator with configurable options
- [x] Clipboard copy buttons
- [x] Category/Folder system
- [x] Search functionality
- [x] Cloud Sync (realtime Supabase subscriptions)
- [x] Lock/Logout with key purge

### 🔜 V2 (Next Phase)
- [ ] Two-Factor Authentication (2FA) with TOTP
- [ ] Custom user-defined categories
- [ ] Password history/versions
- [ ] Import/Export passwords (CSV)

### 🔮 V3 (Polish)
- [ ] Dark/Light mode toggle
- [ ] Advanced search with filters
- [ ] Security audit (weak passwords, reused passwords)
- [ ] Password breach detection (Have I Been Pwned API)
- [ ] Browser extension
- [ ] Mobile app (React Native)

---

## 🔒 Security Architecture

### How It Works:
```
User enters Master Password
        ↓
PBKDF2 Key Derivation (100,000 iterations + random salt)
        ↓
256-bit AES Encryption Key
        ↓
Data encrypted in browser (client-side)
        ↓
Only ciphertext sent to Supabase
```

### What's Stored Where:
- **Browser (in memory only):** Master Password, Encryption Key
- **Supabase Database:** Encrypted passwords (ciphertext only), user ID, metadata
- **NEVER stored:** Master Password, decrypted passwords, encryption keys

### What Happens on Logout:
1. Master password cleared from state
2. Vault locked (requires re-entry)
3. Supabase session terminated
4. All sensitive data purged from browser memory

---

## 🐛 Troubleshooting

### "VITE_SUPABASE_URL is not defined"
- You forgot to create `.env.local` file
- Follow Step 1 above

### "Failed to decrypt data. Check your master password."
- You entered the wrong master password
- Data encrypted with different master password
- **There is NO recovery** - this is by design (zero-knowledge)

### Tailwind classes not working
- Restart the dev server: `npm run dev`
- Check that `@tailwindcss/vite` is in `devDependencies`

### Database errors in console
- You haven't run the SQL schema in Supabase
- Follow Step 2 above

### Can't login/register
- Check Supabase credentials in `.env.local`
- Verify Email provider is enabled in Supabase dashboard
- Check browser console for specific error messages

---

## 📦 Project Structure

```
secure-vault/
├── src/
│   ├── components/
│   │   └── PasswordGenerator.jsx       ✅ Password generator tool
│   ├── pages/
│   │   ├── Auth.jsx                    ✅ Login/Register page
│   │   ├── Dashboard.jsx               ✅ Main vault with all features
│   │   └── VaultUnlock.jsx             ✅ Master password screen
│   ├── lib/
│   │   ├── crypto.js                   ✅ PBKDF2 + AES-256-GCM encryption
│   │   └── supabaseClient.js           ✅ Supabase client setup
│   ├── App.jsx                         ✅ Root component with auth flow
│   ├── main.jsx                        ✅ Entry point
│   └── index.css                       ✅ Tailwind CSS import
├── .env.example                        ✅ Environment variables template
├── supabase-schema.sql                 ✅ Database schema
└── SETUP.md                            ✅ This file
```

---

## 🎨 Customization

### Change Theme Colors:
Edit `src/index.css` - Tailwind makes it easy to customize:
```css
@import "tailwindcss";

/* Add custom theme variables */
:root {
  --color-primary: #aa3bff;
}
```

### Add New Categories:
Edit the `<select>` in `Dashboard.jsx` form:
```jsx
<option value="Your Category">Your Category</option>
```

### Adjust Encryption Strength:
Edit `crypto.js` - change PBKDF2 iterations (default: 100,000):
```js
iterations: 100000, // Increase for more security, decrease for speed
```

---

## 🤝 Contributing

If you want to add more features:
1. Create a new branch
2. Make your changes
3. Test thoroughly
4. Submit a pull request

### Suggested Enhancements:
- Password breach detection (Have I Been Pwned API)
- Biometric unlock (WebAuthn)
- Password sharing (asymmetric encryption)
- Vault backup/export
- Mobile-responsive improvements
- Keyboard shortcuts

---

## 📞 Support

If you encounter issues:
1. Check browser console for errors
2. Verify all setup steps are completed
3. Check Supabase dashboard for backend errors
4. Review this guide's troubleshooting section

---

**Remember:** The Master Password is the SINGLE POINT OF FAILURE. There is NO password recovery. This is intentional for maximum security. 🔒
