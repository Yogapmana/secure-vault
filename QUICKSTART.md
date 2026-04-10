# 🚀 Quick Start Guide

## Setup in 3 Steps

### Step 1: Configure Supabase Credentials

Create `.env.local` file:
```bash
touch .env.local
```

Add your credentials:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**Get credentials from:**
1. https://supabase.com/dashboard
2. Open your project
3. Settings → API
4. Copy Project URL and anon public key

---

### Step 2: Setup Database

1. Open Supabase Dashboard
2. Go to **SQL Editor**
3. Click **New Query**
4. Copy & paste contents from `supabase-schema.sql`
5. Click **Run**

---

### Step 3: Run the App

```bash
npm install
npm run dev
```

Open: `http://localhost:5173`

---

## First Time Usage

1. **Register** with email/password
2. **Verify email** (check your inbox)
3. **Login** with credentials
4. **Enter Master Password** (choose wisely - NO RECOVERY!)
5. **Start adding passwords**

---

## Key Features

- 🔐 **Add Password**: Click "Add New" button
- ✏️ **Edit Password**: Click edit icon on any entry
- 🗑️ **Delete Password**: Click trash icon
- 📋 **Copy**: Click copy icon next to username/password
- 🔍 **Search**: Use search bar to filter
- 📁 **Filter**: Select category from dropdown
- ✨ **Generate**: Click "Generate Password" for strong passwords
- 🔒 **Lock Vault**: Click "Lock" button (keeps you logged in)
- 🚪 **Logout**: Click "Logout" button

---

## ⚠️ Critical Warnings

1. **Master Password CANNOT be recovered if forgotten**
2. **All data will be lost if you forget your master password**
3. **This is intentional for maximum security (zero-knowledge)**

---

## Need Help?

- 📖 **Full Setup Guide**: See `SETUP.md`
- 📊 **Implementation Details**: See `IMPLEMENTATION_SUMMARY.md`
- 📚 **Documentation**: See `README.md`

---

**That's it! You're ready to use SecureVault 🔐**
