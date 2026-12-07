import React, { useEffect, useState } from 'react';
import {
  X,
  Car,
  Sparkles,
  UserCheck,
  User,
  Phone,
  ArrowRight,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  Mail,
  Check
} from 'lucide-react';
import {
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import { auth, googleProvider } from '../../lib/firebase';
import { PRIMARY_ADMIN_EMAIL, isAdminEmail } from '../../lib/adminAuth';
import {
  checkUserRegistrationPinStatus,
  ensureHomeUserAccount
} from '../../lib/homeServicesDb';
import {
  PIN_REGEX,
  derivePhoneAuthPassword,
  formatPhoneToE164,
  isValidE164Phone,
  phoneToSyntheticEmail
} from '../../lib/secretPin';
import { HomeServiceRole, formatFCFA } from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { SecretPinSetupForm } from './SecretPinSetupForm';

interface RoleAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRole?: Exclude<HomeServiceRole, 'admin'>;
  defaultMode?: 'login' | 'signup';
  onAuthenticated: (role: HomeServiceRole) => void;
}

const ROLE_BASE_CARDS: Array<{
  id: Exclude<HomeServiceRole, 'admin'>;
  title: string;
  defaultSubtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'client',
    title: 'Client',
    defaultSubtitle: 'Commander & payer en ligne',
    icon: UserCheck
  },
  {
    id: 'operator',
    title: 'Laveur Auto',
    defaultSubtitle: 'Lavage Auto Mobile',
    icon: Car
  },
  {
    id: 'cleaner',
    title: "Agent d'Entretien",
    defaultSubtitle: 'Nettoyage Maison',
    icon: Sparkles
  }
];

const COUNTRY_CODES = [
  { code: '+221', label: 'Sénégal (+221)' },
  { code: '+225', label: 'Côte d’Ivoire (+225)' },
  { code: '+223', label: 'Mali (+223)' },
  { code: '+226', label: 'Burkina Faso (+226)' },
  { code: '+228', label: 'Togo (+228)' },
  { code: '+229', label: 'Bénin (+229)' },
  { code: '+237', label: 'Cameroun (+237)' },
  { code: '+33', label: 'France (+33)' }
];

export const RoleAuthModal: React.FC<RoleAuthModalProps> = ({
  isOpen,
  onClose,
  defaultRole = 'client',
  defaultMode = 'signup',
  onAuthenticated
}) => {
  const { catalog: dynamicCatalog } = useDynamicPricing();
  const [mode, setMode] = useState<'login' | 'signup'>(defaultMode);
  const [selectedRole, setSelectedRole] = useState<Exclude<HomeServiceRole, 'admin'> | null>(() =>
    defaultMode === 'signup' && (defaultRole === 'operator' || defaultRole === 'cleaner')
      ? defaultRole
      : null
  );
  const [fullName, setFullName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [countryCode, setCountryCode] = useState('+221');
  const [identifierInput, setIdentifierInput] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [confirmPinCode, setConfirmPinCode] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);

  // Alphanumeric password state strictly for Super-Admin email detection
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Only used when a brand-new non-admin Google sign-in user needs to set their 4-digit PIN
  const [step, setStep] = useState<'form' | 'pin'>('form');
  const [pendingUser, setPendingUser] = useState<FirebaseUser | null>(null);
  const [pendingPhone, setPendingPhone] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedIdentifier = identifierInput.trim().toLowerCase();
  const isAdminIdentifier = normalizedIdentifier === PRIMARY_ADMIN_EMAIL.toLowerCase();
  const isOtherEmail = !isAdminIdentifier && normalizedIdentifier.includes('@');

  useEffect(() => {
    if (isOpen) {
      setMode(defaultMode);
      setSelectedRole(
        defaultMode === 'signup' && (defaultRole === 'operator' || defaultRole === 'cleaner')
          ? defaultRole
          : null
      );
      setStep('form');
      setVehiclePlate('');
      setPinCode('');
      setConfirmPinCode('');
      setAdminPassword('');
      setShowPin(false);
      setShowConfirmPin(false);
      setShowAdminPassword(false);
      setPendingUser(null);
      setPendingPhone('');
      setError(null);
    }
  }, [isOpen, defaultMode, defaultRole]);

  if (!isOpen) return null;

  const handleCloseModal = async () => {
    if (step === 'pin' && pendingUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut error
      }
      setPendingUser(null);
    }
    onClose();
  };

  const handleAdminEmailLogin = async () => {
    if (!isAdminEmail(normalizedIdentifier)) {
      setError('Accès administrateur strictement réservé.');
      return;
    }
    if (adminPassword.length < 6) {
      setError('Veuillez saisir le mot de passe administrateur.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, PRIMARY_ADMIN_EMAIL, adminPassword);
      } catch (signInErr: any) {
        const signInCode = signInErr?.code || '';
        if (signInCode === 'auth/user-not-found' || signInCode === 'auth/invalid-credential') {
          try {
            cred = await createUserWithEmailAndPassword(auth, PRIMARY_ADMIN_EMAIL, adminPassword);
            await updateProfile(cred.user, { displayName: 'Super Administrateur Dokya' }).catch(
              () => {}
            );
          } catch (createErr: any) {
            const createCode = createErr?.code || '';
            if (createCode === 'auth/email-already-in-use') {
              throw new Error(
                'Mot de passe administrateur incorrect (ou compte déjà lié à Google : utilisez « Continuer avec Google »).'
              );
            }
            throw createErr;
          }
        } else {
          throw signInErr;
        }
      }

      const account = await ensureHomeUserAccount(cred.user, {
        displayName: cred.user.displayName || 'Super Administrateur Dokya'
      });

      if (account.role !== 'admin' || !isAdminEmail(account.email)) {
        await signOut(auth).catch(() => {});
        throw new Error('Compte non autorisé pour l’accès Super-Administrateur.');
      }

      onAuthenticated('admin');
      onClose();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Activez la méthode Email/Mot de passe dans Firebase Console (Authentication > Sign-in method) pour connecter le Super-Administrateur.'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Trop de tentatives. Patientez quelques minutes avant de réessayer.');
      } else if (code === 'auth/wrong-password') {
        setError('Mot de passe administrateur incorrect.');
      } else {
        setError(err?.message || 'Impossible de connecter le Super-Administrateur.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Hybrid branch 1: Exact Super-Admin email detected
    if (isAdminIdentifier) {
      await handleAdminEmailLogin();
      return;
    }

    // Strict guard: block any other email address in the unified identifier field
    if (isOtherEmail) {
      setError(
        'Seul l’email Super-Administrateur est autorisé par email. Utilisez votre numéro de téléphone pour les comptes Clients et Prestataires.'
      );
      return;
    }

    // Mandatory role check for all non-admin accounts
    if (!selectedRole) {
      setError(
        "Veuillez d'abord sélectionner votre rôle (Client, Laveur Auto ou Agent d'Entretien) avant de valider votre numéro."
      );
      return;
    }

    // Hybrid branch 2: Standard Phone + 4-digit PIN flow
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Veuillez renseigner votre nom complet.');
      return;
    }

    const e164Phone = formatPhoneToE164(countryCode, identifierInput);
    if (!isValidE164Phone(e164Phone)) {
      setError(
        'Numéro de téléphone invalide. Exemple : 77 123 45 67 (ou format international +221...).'
      );
      return;
    }

    if (!PIN_REGEX.test(pinCode)) {
      setError('Votre code secret doit contenir exactement 4 chiffres numériques.');
      return;
    }

    if (mode === 'signup' && pinCode !== confirmPinCode) {
      setError('Les deux codes secrets à 4 chiffres ne correspondent pas.');
      return;
    }

    const syntheticEmail = phoneToSyntheticEmail(e164Phone);
    const derivedPassword = derivePhoneAuthPassword(e164Phone, pinCode);

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, derivedPassword);
        await updateProfile(cred.user, { displayName: fullName.trim() }).catch(() => {});
        try {
          const account = await ensureHomeUserAccount(cred.user, {
            preferredRole: selectedRole,
            displayName: fullName.trim(),
            phone: e164Phone,
            secretPin: pinCode,
            vehiclePlate:
              selectedRole === 'client' && vehiclePlate.trim()
                ? vehiclePlate.trim().toUpperCase()
                : undefined
          });
          onAuthenticated(account.role);
          onClose();
        } catch (syncErr) {
          await signOut(auth).catch(() => {});
          throw syncErr;
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, syntheticEmail, derivedPassword);
        try {
          const account = await ensureHomeUserAccount(cred.user, {
            preferredRole: selectedRole,
            phone: e164Phone,
            secretPin: pinCode
          });
          onAuthenticated(account.role);
          onClose();
        } catch (syncErr) {
          await signOut(auth).catch(() => {});
          throw syncErr;
        }
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setError('Ce numéro de téléphone possède déjà un compte. Passez à l’onglet « Connexion ».');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Numéro de téléphone ou code secret à 4 chiffres incorrect.');
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          'La méthode Email/Mot de passe doit être activée dans Firebase Console (Authentication > Sign-in method > Email/Password) pour permettre la connexion directe.'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Trop de tentatives. Patientez quelques minutes avant de réessayer.');
      } else {
        setError(err?.message || 'Impossible de finaliser l’authentification.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const isGoogleAdmin = isAdminEmail(cred.user.email);
      if (!isGoogleAdmin && !selectedRole) {
        await signOut(auth).catch(() => {});
        setError("Veuillez d'abord sélectionner votre rôle (Client, Laveur Auto ou Agent d'Entretien).");
        return;
      }
      const formattedPhone = !isOtherEmail && !isAdminIdentifier
        ? formatPhoneToE164(countryCode, identifierInput)
        : '';
      const pinStatus = await checkUserRegistrationPinStatus(cred.user.uid);
      if ((!pinStatus.exists || !pinStatus.hasSecretPin) && !isGoogleAdmin) {
        setPendingUser(cred.user);
        setPendingPhone(formattedPhone || cred.user.phoneNumber || '');
        setStep('pin');
        return;
      }
      const account = await ensureHomeUserAccount(cred.user, {
        preferredRole: selectedRole || undefined,
        displayName: fullName.trim() || undefined,
        phone: formattedPhone || undefined
      });
      onAuthenticated(account.role);
      onClose();
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Connexion Google annulée.');
      } else {
        setError(err?.message || 'Impossible de continuer avec Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSavePinAndFinish = async (newPin: string) => {
    if (!pendingUser) {
      throw new Error('Session expirée. Veuillez vous reconnecter.');
    }
    const account = await ensureHomeUserAccount(pendingUser, {
      preferredRole: selectedRole || 'client',
      displayName: fullName.trim() || pendingUser.displayName || undefined,
      phone: pendingPhone || pendingUser.phoneNumber || '',
      secretPin: newPin,
      vehiclePlate:
        (selectedRole || 'client') === 'client' && vehiclePlate.trim()
          ? vehiclePlate.trim().toUpperCase()
          : undefined
    });
    setPendingUser(null);
    onAuthenticated(account.role);
    onClose();
  };

  return (
    <div
      onClick={handleCloseModal}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl p-5 sm:p-8 pb-safe sm:pb-8 max-h-[92dvh] overflow-y-auto animate-sheetUp"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3" />
        <button
          type="button"
          onClick={handleCloseModal}
          aria-label="Fermer"
          className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Dokya Services à Domicile
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900 tracking-tight">
            {step === 'pin'
              ? 'Créez votre code secret de sécurité'
              : isAdminIdentifier
                ? 'Connexion Super-Administrateur'
                : mode === 'login'
                  ? 'Connexion rapide'
                  : 'Créer votre compte'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {step === 'pin'
              ? 'Ce code à 4 chiffres vous sera demandé pour valider vos missions et vos retraits d’argent.'
              : isAdminIdentifier
                ? 'Saisissez votre mot de passe administrateur pour accéder au contrôle total (/admin).'
                : mode === 'login'
                  ? 'Entrez votre numéro de téléphone et votre code secret à 4 chiffres.'
                  : 'Renseignez votre nom, votre numéro et choisissez votre code secret à 4 chiffres.'}
          </p>
        </div>

        {step === 'form' && !isAdminIdentifier && (
          <>
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setPinCode('');
                  setConfirmPinCode('');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inscription
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setPinCode('');
                  setConfirmPinCode('');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Connexion
              </button>
            </div>

            {/* Mandatory Role Selector (Signup & Login, bypassed only for Super-Admin email) */}
            <div className="mb-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  1. Choisissez votre rôle <span className="text-rose-600">*</span>
                </label>
                {!selectedRole && (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                    Choix obligatoire
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {ROLE_BASE_CARDS.map((roleItem) => {
                  const Icon = roleItem.icon;
                  const active = selectedRole === roleItem.id;
                  const dynamicSubtitle =
                    roleItem.id === 'operator'
                      ? `${roleItem.defaultSubtitle} · ${formatFCFA(dynamicCatalog.car_wash.providerShare)}/mission`
                      : roleItem.id === 'cleaner'
                        ? `${roleItem.defaultSubtitle} · ${formatFCFA(dynamicCatalog.home_cleaning.providerShare)}/mission`
                        : roleItem.defaultSubtitle;
                  return (
                    <button
                      key={roleItem.id}
                      type="button"
                      onClick={() => {
                        setSelectedRole(roleItem.id);
                        if (error) setError(null);
                      }}
                      className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        active
                          ? 'border-[#0052D4] bg-blue-50/70 ring-2 ring-[#0052D4]/15'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#0052D4] text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900">{roleItem.title}</p>
                        <p className="text-xs text-slate-600 truncate">{dynamicSubtitle}</p>
                      </div>
                      {active && (
                        <div className="w-6 h-6 rounded-full bg-[#0052D4] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {isAdminIdentifier && step === 'form' && (
          <div className="mb-4 rounded-2xl border border-slate-900/15 bg-slate-900 text-white p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Super-Administrateur détecté
              </p>
              <p className="text-xs text-slate-300 truncate">{PRIMARY_ADMIN_EMAIL}</p>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'form' ? (
          <>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && !isAdminIdentifier && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                    Nom complet
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Moussa Diallo"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                    />
                  </div>
                </div>
              )}

              {mode === 'signup' && !isAdminIdentifier && selectedRole === 'client' && (
                <div>
                  <label htmlFor="auth-vehicle-plate" className="block text-xs font-semibold text-slate-700 mb-1">
                    Matricule du véhicule <span className="text-slate-400 font-normal">(pour Lavage Auto)</span>
                  </label>
                  <div className="relative">
                    <Car className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-vehicle-plate"
                      type="text"
                      maxLength={40}
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      placeholder="Ex: AA-123-BB"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-bold text-sm uppercase focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-identifier" className="block text-xs font-semibold text-slate-700 mb-1">
                  {isAdminIdentifier
                    ? 'Identifiant Super-Administrateur'
                    : 'Numéro de téléphone (ou email Admin)'}
                </label>
                <div className="flex gap-2">
                  {!isAdminIdentifier && !isOtherEmail && (
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      aria-label="Indicatif pays"
                      className="min-h-[46px] px-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:outline-none focus:border-[#0052D4]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="relative flex-1">
                    {isAdminIdentifier || isOtherEmail ? (
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    ) : (
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    )}
                    <input
                      id="auth-identifier"
                      type="text"
                      inputMode={isAdminIdentifier || isOtherEmail ? 'email' : 'tel'}
                      required
                      autoComplete="username"
                      value={identifierInput}
                      onChange={(e) => {
                        setIdentifierInput(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="77 123 45 67"
                      className={`w-full min-h-[48px] pl-10 pr-4 rounded-xl border bg-white text-slate-900 text-sm font-semibold focus:outline-none focus:ring-2 ${
                        isAdminIdentifier
                          ? 'border-slate-900 focus:border-slate-900 focus:ring-slate-900/15'
                          : 'border-slate-300 font-mono focus:border-[#0052D4] focus:ring-[#0052D4]/20'
                      }`}
                    />
                  </div>
                </div>
                {isOtherEmail && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-600">
                    Les comptes Clients et Prestataires se connectent uniquement par numéro de téléphone.
                  </p>
                )}
              </div>

              {isAdminIdentifier ? (
                <div>
                  <label htmlFor="auth-admin-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Mot de passe Administrateur
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-admin-password"
                      type={showAdminPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full min-h-[48px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      aria-label={showAdminPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="auth-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                      {mode === 'signup'
                        ? 'Créez votre code secret (4 chiffres)'
                        : 'Votre code secret (4 chiffres)'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="\d{4}"
                        maxLength={4}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        value={pinCode}
                        onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="••••"
                        className="w-full min-h-[48px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xl font-extrabold tracking-[0.4em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((v) => !v)}
                        aria-label={showPin ? 'Masquer le code secret' : 'Afficher le code secret'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label htmlFor="auth-confirm-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                        Confirmez votre code secret (4 chiffres)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-confirm-pin"
                          type={showConfirmPin ? 'text' : 'password'}
                          inputMode="numeric"
                          pattern="\d{4}"
                          maxLength={4}
                          autoComplete="new-password"
                          required
                          value={confirmPinCode}
                          onChange={(e) => setConfirmPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="••••"
                          className="w-full min-h-[48px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xl font-extrabold tracking-[0.4em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPin((v) => !v)}
                          aria-label={showConfirmPin ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={loading || (!isAdminIdentifier && !selectedRole)}
                className={`w-full min-h-[48px] mt-2 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isAdminIdentifier
                    ? 'bg-slate-900 hover:bg-slate-800'
                    : 'bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95'
                }`}
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>
                      {isAdminIdentifier
                        ? 'Se connecter en Super-Admin'
                        : !selectedRole
                          ? 'Sélectionnez un rôle ci-dessus'
                          : mode === 'signup'
                            ? 'Créer mon compte'
                            : 'Se connecter'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {!isAdminIdentifier && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">ou</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={loading}
                  className="w-full min-h-[48px] px-4 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Continuer avec Google (ou Admin)</span>
                </button>
              </>
            )}
          </>
        ) : (
          <div className="space-y-4">
            {!fullName.trim() && !pendingUser?.displayName && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Votre nom complet
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Moussa Diallo"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                  />
                </div>
              </div>
            )}

            <SecretPinSetupForm
              onSubmitPin={handleSavePinAndFinish}
              submitLabel="Valider mon code secret et accéder à Dokya"
            />
          </div>
        )}
      </div>
    </div>
  );
};
