# 🔐 SecureVault - Zero-Knowledge Password Manager

A secure, client-side encrypted password manager with zero-knowledge architecture. Your data is encrypted **before** it leaves your browser, ensuring complete privacy.

## ✨ Features

### 🔒 Security First
- **Client-Side Encryption**: All data encrypted in your browser using AES-256-GCM
- **PBKDF2 Key Derivation**: 100,000 iterations for strong master password protection
- **Zero-Knowledge**: Server never sees your master password or decrypted data
- **Automatic Key Cleanup**: Encryption keys purged on logout/lock

### 🎯 Core Features
- ✅ Full CRUD operations for passwords
- ✅ Password generator with configurable options (length, character types)
- ✅ One-click clipboard copy for credentials
- ✅ Search and filter across all passwords
- ✅ Custom category management (create, edit, delete)
- ✅ Real-time cloud sync across devices
- ✅ Lock/unlock vault without logging out
- ✅ Import/Export passwords (CSV format)
- ✅ Password history & version tracking
- ✅ Two-Factor Authentication (2FA) with TOTP

### 📝 Password Fields
Each password entry includes:
- **Title**: Account/service name
- **Username**: Login username or email
- **Password**: Encrypted password
- **URL**: Website URL (clickable link)
- **Category**: Organize into folders
- **Notes**: Additional information

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm
- A Supabase account (free tier available)

### Setup Instructions

1. **Clone and Install**
```bash
cd secure-vault
npm install
```

2. **Configure Environment Variables**
```bash
cp .env.example .env.local
```
Edit `.env.local` and add your Supabase credentials (see [SETUP.md](SETUP.md))

3. **Setup Database**
Run the SQL schema in your Supabase SQL Editor (see `supabase-schema.sql`)

4. **Start Development Server**
```bash
npm run dev
```
Visit `http://localhost:5173`

📖 **For detailed setup instructions, see [SETUP.md](SETUP.md)**

## 🏗️ Architecture

### How Zero-Knowledge Works

```
┌─────────────────────────────────────────────────────────┐
│                      YOUR BROWSER                       │
│                                                         │
│  Master Password → PBKDF2 → Encryption Key             │
│                        ↓                                │
│  Your Data + Key → AES-256-GCM → Ciphertext            │
│                        ↓                                │
└────────────────────────┬────────────────────────────────┘
                         │ Only ciphertext leaves browser
                         ↓
┌─────────────────────────────────────────────────────────┐
│                    SUPABASE SERVER                      │
│                                                         │
│  Stores: encrypted_password (ciphertext only)           │
│  NEVER stores: master password, encryption keys,        │
│                or decrypted data                        │
└─────────────────────────────────────────────────────────┘
```

### Tech Stack
- **Frontend**: React 19 + Vite 8
- **Styling**: Tailwind CSS 4
- **Icons**: Lucide React
- **Backend**: Supabase (Auth + PostgreSQL)
- **Encryption**: Web Crypto API (PBKDF2 + AES-256-GCM)

## 📁 Project Structure

```
secure-vault/
├── src/
│   ├── components/
│   │   ├── PasswordGenerator.jsx    # Password generator tool
│   │   ├── CategoriesManager.jsx    # Custom category management
│   │   ├── ImportExport.jsx         # CSV import/export
│   │   ├── PasswordHistory.jsx      # Password version history
│   │   └── TwoFactorAuth.jsx        # 2FA with TOTP
│   ├── pages/
│   │   ├── Auth.jsx                 # Login/Register
│   │   ├── Dashboard.jsx            # Main vault interface
│   │   └── VaultUnlock.jsx          # Master password screen
│   ├── lib/
│   │   ├── crypto.js                # Encryption/decryption
│   │   └── supabaseClient.js        # Supabase setup
│   ├── App.jsx                      # Root component
│   └── main.jsx                     # Entry point
├── .env.example                     # Environment template
├── supabase-schema.sql              # Database schema
├── SETUP.md                         # Detailed setup guide
└── README.md                        # This file
```

## 🔐 Security Details

### Encryption Process
1. User enters Master Password (never stored)
2. PBKDF2 derives 256-bit key (100,000 iterations + random salt)
3. AES-256-GCM encrypts data in browser
4. Only ciphertext sent to Supabase

### What's Stored Where
| Location | What's Stored |
|----------|---------------|
| **Browser (memory only)** | Master Password, Encryption Key |
| **Supabase Database** | Ciphertext, user ID, metadata (title, URL, etc.) |
| **NEVER Stored** | Master Password, decrypted data, encryption keys |

### Security Guarantees
- ✅ Master password never leaves your device
- ✅ Data encrypted at rest and in transit
- ✅ Row Level Security (RLS) prevents unauthorized access
- ✅ Automatic cleanup of encryption keys on logout

## 🎯 User Flow

1. **Register/Login** → Create account with email/password
2. **Unlock Vault** → Enter Master Password to decrypt
3. **Manage Passwords** → Add, edit, delete, copy credentials
4. **Generate Passwords** → Use built-in generator for strong passwords
5. **Lock/Logout** → Secure your vault when done

## 🚧 Roadmap

### V1 (MVP) ✅ COMPLETE
- [x] User authentication
- [x] Master password protection
- [x] Client-side encryption (PBKDF2 + AES-256-GCM)
- [x] Full CRUD for passwords
- [x] Password generator
- [x] Clipboard copy
- [x] Category system
- [x] Search functionality
- [x] Real-time cloud sync

### V2 ✅ COMPLETE
- [x] Two-Factor Authentication (2FA) with TOTP
- [x] Custom user-defined categories
- [x] Import/Export passwords (CSV)
- [x] Password history/versions

### V3 (Future)
- [ ] Password breach detection (Have I Been Pwned API)
- [ ] Biometric unlock (WebAuthn)
- [ ] Dark/Light mode toggle
- [ ] Security audit dashboard
- [ ] Mobile app (React Native)

## 🛡️ Security Best Practices

### For Users
- ✅ Use a strong, unique Master Password
- ✅ Enable 2FA on your Supabase project
- ✅ Never share your Master Password
- ✅ Regular backup of important passwords
- ⚠️ **WARNING**: If you forget your Master Password, recovery is IMPOSSIBLE

### For Developers
- ✅ Review encryption implementation in `src/lib/crypto.js`
- ✅ Audit RLS policies in `supabase-schema.sql`
- ✅ Never log or store master password
- ✅ Use HTTPS in production
- ✅ Enable Supabase email confirmations

## 🤝 Contributing

Contributions welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow existing code style
- Add comments for complex logic
- Test encryption/decryption thoroughly
- Never commit `.env` files

## 📄 License

This project is open source and available under the MIT License.

## ⚠️ Disclaimer

This is a password manager project for educational and personal use. While it implements strong security practices:
- It has not been professionally audited
- Use at your own risk for production
- Consider additional security measures for sensitive data

## 📞 Support

- 📖 **Setup Guide**: See [SETUP.md](SETUP.md)
- 🐛 **Issues**: Open a GitHub issue
- 💡 **Features**: Suggest features via GitHub issues

---

**Remember**: Your Master Password is the key to your vault. Choose wisely and never forget it! 🔑
