import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { importMasterKey } from "./lib/crypto";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import VaultUnlock from "./pages/VaultUnlock";
import { Lock, LogOut } from "lucide-react";

function App() {
  const [session, setSession] = useState(null);
  const [masterKeyMaterial, setMasterKeyMaterial] = useState(null);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  useEffect(() => {
    // Ambil session saat ini
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // Listen perubahan status auth (login/logout)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (!session) {
    return <Auth />;
  }

  if (!vaultUnlocked) {
    return (
      <VaultUnlock
        session={session}
        onUnlock={async (password) => {
          const key = await importMasterKey(password);
          setMasterKeyMaterial(key);
          setVaultUnlocked(true);
          // 'password' string falls out of scope and can be GC'd
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-900">
      <header className="bg-gray-800 border-b border-gray-700 p-4 flex justify-between items-center">
        <h1 className="text-xl font-bold text-white">SecureVault</h1>
        <div className="flex items-center gap-4">
          <span className="text-gray-300 text-sm">{session.user.email}</span>
          <button
            onClick={() => {
              setMasterKeyMaterial(null);
              setVaultUnlocked(false);
            }}
            className="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded transition-colors flex items-center gap-2"
            title="Lock Vault"
          >
            <Lock size={16} />
            <span className="hidden sm:inline">Lock</span>
          </button>
          <button
            onClick={() => {
              setMasterKeyMaterial(null);
              setVaultUnlocked(false);
              supabase.auth.signOut();
            }}
            className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded transition-colors flex items-center gap-2"
            title="Logout"
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>
      <Dashboard
        session={session}
        masterKeyMaterial={masterKeyMaterial}
        onLock={() => {
          setMasterKeyMaterial(null);
          setVaultUnlocked(false);
        }}
      />
    </div>
  );
}

export default App;
