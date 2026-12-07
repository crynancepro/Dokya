import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth } from './lib/firebase';
import { isAdminEmail } from './lib/adminAuth';
import {
  ensureHomeUserAccount,
  getDashboardPathForRole,
  saveUserSecretPin,
  subscribeToCurrentUserAccount
} from './lib/homeServicesDb';
import { HomeServiceRole, HomeUserAccount } from './types/homeServices';
import { LandingHomeView } from './components/home/LandingHomeView';
import { RoleAuthModal } from './components/home/RoleAuthModal';
import { SecretPinSetupForm } from './components/home/SecretPinSetupForm';
import { ClientSpaceView } from './components/home/ClientSpaceView';
import { ProviderSpaceView } from './components/home/ProviderSpaceView';
import { AdminSpaceView } from './components/home/AdminSpaceView';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

type AppRoute = '/' | '/app/client' | '/app/operator' | '/app/cleaner' | '/admin';

function parsePath(): AppRoute {
  if (typeof window === 'undefined') return '/';
  const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const hash = window.location.hash.toLowerCase();

  if (pathname === '/admin' || hash.startsWith('#admin')) return '/admin';
  if (pathname === '/app/operator') return '/app/operator';
  if (pathname === '/app/cleaner') return '/app/cleaner';
  if (pathname === '/app/client') return '/app/client';
  return '/';
}

function syncBrowserPath(path: AppRoute) {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const search = window.location.search || '';
  if (current !== path || window.location.hash) {
    window.history.replaceState(null, '', `${path}${search}`);
  }
}

export const RootApp: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [account, setAccount] = useState<HomeUserAccount | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);

  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() => parsePath());
  const [adminPreviewRole, setAdminPreviewRole] = useState<'client' | 'operator' | 'cleaner' | null>(() => {
    const initial = parsePath();
    if (initial === '/app/client') return 'client';
    if (initial === '/app/operator') return 'operator';
    if (initial === '/app/cleaner') return 'cleaner';
    return null;
  });

  // Auth modal state for unauthenticated users
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(() => {
    const initial = parsePath();
    return initial !== '/';
  });
  const [authDefaultRole, setAuthDefaultRole] = useState<Exclude<HomeServiceRole, 'admin'>>(() => {
    const initial = parsePath();
    if (initial === '/app/operator') return 'operator';
    if (initial === '/app/cleaner') return 'cleaner';
    return 'client';
  });
  const [authDefaultMode, setAuthDefaultMode] = useState<'login' | 'signup'>(() => {
    const initial = parsePath();
    return initial === '/admin' ? 'login' : 'signup';
  });

  useEffect(() => {
    const handlePopState = () => {
      const next = parsePath();
      setCurrentRoute(next);
      if (next === '/admin') {
        setAdminPreviewRole(null);
      } else if (next === '/app/client') {
        setAdminPreviewRole('client');
      } else if (next === '/app/operator') {
        setAdminPreviewRole('operator');
      } else if (next === '/app/cleaner') {
        setAdminPreviewRole('cleaner');
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setAccount(null);
        setLoadingAccount(false);
        setAdminPreviewRole(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoadingAccount(true);
    let mounted = true;

    const unsubDoc = subscribeToCurrentUserAccount(
      user.uid,
      async (docAccount) => {
        if (!mounted) return;
        if (docAccount) {
          if (isAdminEmail(user.email) && docAccount.role !== 'admin') {
            try {
              const synced = await ensureHomeUserAccount(user);
              if (mounted) {
                setAccount(synced);
                setLoadingAccount(false);
              }
              return;
            } catch {
              // Fall through to docAccount
            }
          }
          setAccount(docAccount);
          setLoadingAccount(false);
        } else if (!authModalOpen) {
          try {
            const ensured = await ensureHomeUserAccount(user);
            if (mounted) {
              setAccount(ensured);
              setLoadingAccount(false);
            }
          } catch {
            if (mounted) setLoadingAccount(false);
          }
        } else {
          setLoadingAccount(false);
        }
      },
      () => {
        if (mounted) setLoadingAccount(false);
      }
    );

    return () => {
      mounted = false;
      unsubDoc();
    };
  }, [user, authModalOpen]);

  const handleOpenAuth = (role: Exclude<HomeServiceRole, 'admin'>, mode: 'login' | 'signup') => {
    setAuthDefaultRole(role);
    setAuthDefaultMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (role: HomeServiceRole) => {
    const targetPath = getDashboardPathForRole(role) as AppRoute;
    setCurrentRoute(targetPath);
    setAdminPreviewRole(null);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', targetPath);
    }
  };

  const handleSignOut = async () => {
    setLoadingAccount(false);
    setAccount(null);
    setAdminPreviewRole(null);
    setCurrentRoute('/');
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
    }
    await signOut(auth).catch(() => {});
  };

  const resolvedTargetPath: AppRoute | null = React.useMemo(() => {
    if (!authReady || !user || !account) return null;
    const isAdmin = account.role === 'admin' && isAdminEmail(user.email);
    if (isAdmin) {
      if (adminPreviewRole === 'client') return '/app/client';
      if (adminPreviewRole === 'operator') return '/app/operator';
      if (adminPreviewRole === 'cleaner') return '/app/cleaner';
      return '/admin';
    }
    if (account.role === 'operator') return '/app/operator';
    if (account.role === 'cleaner') return '/app/cleaner';
    return '/app/client';
  }, [authReady, user, account, adminPreviewRole]);

  useEffect(() => {
    if (resolvedTargetPath) {
      syncBrowserPath(resolvedTargetPath);
    }
  }, [resolvedTargetPath]);

  const renderAppView = () => {
    if (!authReady || (user && loadingAccount && !account)) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 className="w-7 h-7 animate-spin text-slate-900" />
          <p className="text-sm font-semibold">Chargement de votre espace Dokya…</p>
        </div>
      );
    }

    // Unauthenticated OR mid-registration inside RoleAuthModal (e.g. completing PIN step)
    if (!user || !account || authModalOpen) {
      return (
        <>
          <LandingHomeView onOpenAuth={handleOpenAuth} />
          <RoleAuthModal
            isOpen={authModalOpen}
            onClose={() => {
              setAuthModalOpen(false);
              if (currentRoute !== '/') {
                setCurrentRoute('/');
                syncBrowserPath('/');
              }
            }}
            defaultRole={authDefaultRole}
            defaultMode={authDefaultMode}
            onAuthenticated={handleAuthenticated}
          />
        </>
      );
    }

    const isAdmin = account.role === 'admin' && isAdminEmail(user.email);

    // Enforce 4-digit secret PIN setup for existing non-admin users who haven't created one yet
    if (!isAdmin && !account.hasSecretPin) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Sécurité du compte Dokya
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900 tracking-tight">
                Créez votre code secret de sécurité
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                Ce code à 4 chiffres vous sera demandé pour valider vos missions et vos retraits d’argent.
              </p>
            </div>
            <SecretPinSetupForm
              onSubmitPin={async (pinCode) => {
                await saveUserSecretPin(account.uid, pinCode);
              }}
            />
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Déconnexion
            </button>
          </div>
        </div>
      );
    }

    // Admin Account (/admin) with optional space preview switcher
    if (isAdmin) {
      if (adminPreviewRole === 'client') {
        return (
          <ClientSpaceView
            account={account}
            onSignOut={handleSignOut}
            onSwitchAdminView={() => {
              setAdminPreviewRole(null);
              setCurrentRoute('/admin');
              window.history.pushState(null, '', '/admin');
            }}
          />
        );
      }

      if (adminPreviewRole === 'operator' || adminPreviewRole === 'cleaner') {
        return (
          <ProviderSpaceView
            account={account}
            providerRole={adminPreviewRole}
            onSignOut={handleSignOut}
            onSwitchAdminView={() => {
              setAdminPreviewRole(null);
              setCurrentRoute('/admin');
              window.history.pushState(null, '', '/admin');
            }}
          />
        );
      }

      return (
        <AdminSpaceView
          account={account}
          onSignOut={handleSignOut}
          onPreviewRole={(role) => {
            setAdminPreviewRole(role);
            const nextPath = getDashboardPathForRole(role) as AppRoute;
            setCurrentRoute(nextPath);
            window.history.pushState(null, '', nextPath);
          }}
        />
      );
    }

    // Role-isolated dashboards for client / operator / cleaner
    if (account.role === 'operator') {
      return <ProviderSpaceView account={account} providerRole="operator" onSignOut={handleSignOut} />;
    }

    if (account.role === 'cleaner') {
      return <ProviderSpaceView account={account} providerRole="cleaner" onSignOut={handleSignOut} />;
    }

    return <ClientSpaceView account={account} onSignOut={handleSignOut} />;
  };

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  return (
    <>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {renderAppView()}
      <OfflineIndicator />
    </>
  );
};

export default RootApp;
