import React, { useEffect, useRef, useState } from 'react';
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
  MessageSquareCode,
  RotateCcw
} from 'lucide-react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup
} from 'firebase/auth';
import { auth, googleProvider } from '../../lib/firebase';
import { ensureHomeUserAccount } from '../../lib/homeServicesDb';
import { HomeServiceRole } from '../../types/homeServices';

interface RoleAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRole?: Exclude<HomeServiceRole, 'admin'>;
  defaultMode?: 'login' | 'signup';
  onAuthenticated: (role: HomeServiceRole) => void;
}

const ROLE_CARDS: Array<{
  id: Exclude<HomeServiceRole, 'admin'>;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'client',
    title: 'Client',
    subtitle: 'Commander & payer en ligne',
    icon: UserCheck
  },
  {
    id: 'operator',
    title: 'Opérateur Lavage',
    subtitle: 'Lavage Auto Mobile · 1 250 FCFA/mission',
    icon: Car
  },
  {
    id: 'cleaner',
    title: 'Agent d’Entretien',
    subtitle: 'Nettoyage Maison · 3 000 FCFA/mission',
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

function formatPhoneToE164(prefix: string, rawInput: string): string {
  const cleaned = rawInput.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '').replace(/^0+/, '');
  return `${prefix}${digits}`;
}

export const RoleAuthModal: React.FC<RoleAuthModalProps> = ({
  isOpen,
  onClose,
  defaultRole = 'client',
  defaultMode = 'signup',
  onAuthenticated
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(defaultMode);
  const [selectedRole, setSelectedRole] = useState<Exclude<HomeServiceRole, 'admin'>>(defaultRole);
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+221');
  const [phoneInput, setPhoneInput] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [sentPhoneDisplay, setSentPhoneDisplay] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const cleanupRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors on unmounted widgets
      }
      recaptchaRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setMode(defaultMode);
      setSelectedRole(defaultRole);
      setStep('phone');
      setSmsCode('');
      setConfirmationResult(null);
      setError(null);
    } else {
      cleanupRecaptcha();
    }
    return () => {
      cleanupRecaptcha();
    };
  }, [isOpen, defaultMode, defaultRole]);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const formattedPhone = formatPhoneToE164(countryCode, phoneInput);
      const account = await ensureHomeUserAccount(cred.user, {
        preferredRole: selectedRole,
        displayName: fullName,
        phone: formattedPhone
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

  const handleSendSmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Veuillez indiquer votre nom complet.');
      return;
    }

    const e164Phone = formatPhoneToE164(countryCode, phoneInput);
    if (!/^\+[1-9]\d{7,14}$/.test(e164Phone)) {
      setError('Numéro de téléphone invalide. Exemple : 77 123 45 67 (ou format international +221...).');
      return;
    }

    setLoading(true);
    try {
      auth.languageCode = 'fr';
      cleanupRecaptcha();
      if (!recaptchaContainerRef.current) {
        throw new Error('Conteneur reCAPTCHA indisponible.');
      }

      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible'
      });
      recaptchaRef.current = verifier;

      const result = await signInWithPhoneNumber(auth, e164Phone, verifier);
      setConfirmationResult(result);
      setSentPhoneDisplay(e164Phone);
      setSmsCode('');
      setStep('otp');
    } catch (err: any) {
      cleanupRecaptcha();
      const code = err?.code || '';
      if (code === 'auth/invalid-phone-number') {
        setError('Format de numéro de téléphone incorrect. Vérifiez l’indicatif et les chiffres.');
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          'L’authentification par téléphone SMS n’est pas encore activée dans Firebase Console (Authentication > Sign-in method > Phone).'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Trop de tentatives SMS. Patientez quelques minutes avant de réessayer.');
      } else if (code === 'auth/captcha-check-failed' || code === 'auth/unauthorized-domain') {
        setError(
          'Vérification de sécurité SMS refusée sur ce domaine. Vérifiez les domaines autorisés dans Firebase Authentication.'
        );
      } else {
        setError(err?.message || 'Impossible d’envoyer le code SMS de vérification.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) {
      setError('Session SMS expirée. Demandez un nouveau code.');
      setStep('phone');
      return;
    }
    const cleanCode = smsCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Veuillez saisir le code SMS à 6 chiffres reçu sur votre téléphone.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const cred = await confirmationResult.confirm(cleanCode);
      const account = await ensureHomeUserAccount(cred.user, {
        preferredRole: selectedRole,
        displayName: fullName.trim() || undefined,
        phone: sentPhoneDisplay || cred.user.phoneNumber || ''
      });
      cleanupRecaptcha();
      onAuthenticated(account.role);
      onClose();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-verification-code') {
        setError('Code SMS incorrect. Vérifiez les 6 chiffres reçus.');
      } else if (code === 'auth/code-expired') {
        setError('Ce code SMS a expiré. Demandez un nouvel envoi.');
      } else {
        setError(err?.message || 'Impossible de vérifier le code SMS.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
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
            {step === 'otp'
              ? 'Vérification par SMS'
              : mode === 'login'
                ? 'Connexion par téléphone'
                : 'Créer votre compte'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {step === 'otp'
              ? `Saisissez le code à 6 chiffres envoyé au ${sentPhoneDisplay}.`
              : mode === 'login'
                ? 'Entrez votre numéro de téléphone pour recevoir votre code SMS.'
                : 'Choisissez votre profil et vérifiez votre numéro de téléphone par SMS.'}
          </p>
        </div>

        {step === 'phone' && (
          <>
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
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
                  setError(null);
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Connexion
              </button>
            </div>

            {/* Role Selector (Signup) */}
            {mode === 'signup' && (
              <div className="mb-5 space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Type de compte
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {ROLE_CARDS.map((roleItem) => {
                    const Icon = roleItem.icon;
                    const active = selectedRole === roleItem.id;
                    return (
                      <button
                        key={roleItem.id}
                        type="button"
                        onClick={() => setSelectedRole(roleItem.id)}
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
                          <p className="text-xs text-slate-600 truncate">{roleItem.subtitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'phone' ? (
          <>
            <form onSubmit={handleSendSmsCode} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nom complet</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Numéro de téléphone (SMS)
                </label>
                <div className="flex gap-2">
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
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      inputMode="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="77 123 45 67"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono font-semibold focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] mt-2 rounded-xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Recevoir le code SMS</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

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
        ) : (
          <form onSubmit={handleVerifySmsCode} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Code de vérification SMS (6 chiffres)
              </label>
              <div className="relative">
                <MessageSquareCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={smsCode}
                  onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full min-h-[52px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-2xl font-extrabold tracking-[0.35em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || smsCode.length !== 6}
              className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Valider le code SMS</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setSmsCode('');
                setError(null);
                cleanupRecaptcha();
              }}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Modifier le numéro ou renvoyer le SMS</span>
            </button>
          </form>
        )}

        {/* Invisible reCAPTCHA mount node */}
        <div ref={recaptchaContainerRef} id="dokya-recaptcha-container" />
      </div>
    </div>
  );
};
