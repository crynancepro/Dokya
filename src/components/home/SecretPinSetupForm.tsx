import React, { useState } from 'react';
import { Lock, Eye, EyeOff, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { PIN_REGEX } from '../../lib/secretPin';

interface SecretPinSetupFormProps {
  onSubmitPin: (pinCode: string, currentPin?: string) => Promise<void>;
  submitLabel?: string;
  requireCurrentPin?: boolean;
}

export const SecretPinSetupForm: React.FC<SecretPinSetupFormProps> = ({
  onSubmitPin,
  submitLabel = 'Enregistrer mon code secret',
  requireCurrentPin = false
}) => {
  const [currentPinCode, setCurrentPinCode] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [confirmPinCode, setConfirmPinCode] = useState('');
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (requireCurrentPin && !PIN_REGEX.test(currentPinCode)) {
      setError('Veuillez saisir votre code secret actuel à 4 chiffres.');
      return;
    }
    if (!PIN_REGEX.test(pinCode)) {
      setError('Le champ « Entrez votre code à 4 chiffres » doit contenir exactement 4 chiffres numériques.');
      return;
    }
    if (!PIN_REGEX.test(confirmPinCode)) {
      setError('Le champ « Confirmez votre code à 4 chiffres » doit contenir exactement 4 chiffres numériques.');
      return;
    }
    if (pinCode !== confirmPinCode) {
      setError('Les deux codes secrets ne correspondent pas. Veuillez vérifier votre saisie.');
      return;
    }

    setLoading(true);
    try {
      await onSubmitPin(pinCode, requireCurrentPin ? currentPinCode : undefined);
      setCurrentPinCode('');
      setPinCode('');
      setConfirmPinCode('');
    } catch (err: any) {
      setError(err?.message || 'Impossible d’enregistrer votre code secret de sécurité.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {requireCurrentPin && (
        <div>
          <label htmlFor="currentPinCode" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Code secret actuel (4 chiffres)
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="currentPinCode"
              name="currentPinCode"
              type={showCurrentPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="current-password"
              required
              value={currentPinCode}
              onChange={(e) => setCurrentPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-[50px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xl font-extrabold tracking-[0.4em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
            />
            <button
              type="button"
              onClick={() => setShowCurrentPin((v) => !v)}
              aria-label={showCurrentPin ? 'Masquer le code actuel' : 'Afficher le code actuel'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="pinCode" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Entrez votre code à 4 chiffres
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="pinCode"
            name="pinCode"
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            autoComplete="new-password"
            required
            value={pinCode}
            onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            className="w-full min-h-[50px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xl font-extrabold tracking-[0.4em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
          />
          <button
            type="button"
            onClick={() => setShowPin((v) => !v)}
            aria-label={showPin ? 'Masquer le code' : 'Afficher le code'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="confirmPinCode" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Confirmez votre code à 4 chiffres
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="confirmPinCode"
            name="confirmPinCode"
            type={showConfirmPin ? 'text' : 'password'}
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            autoComplete="new-password"
            required
            value={confirmPinCode}
            onChange={(e) => setConfirmPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            className="w-full min-h-[50px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xl font-extrabold tracking-[0.4em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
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

      <button
        type="submit"
        disabled={
          loading ||
          !PIN_REGEX.test(pinCode) ||
          !PIN_REGEX.test(confirmPinCode) ||
          (requireCurrentPin && !PIN_REGEX.test(currentPinCode))
        }
        className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <>
            <ShieldCheck className="w-4 h-4" />
            <span>{submitLabel}</span>
          </>
        )}
      </button>
    </form>
  );
};
