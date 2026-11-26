'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { CountryOption, COUNTRIES, DEFAULT_COUNTRY, detectUserCountry } from '../constants/countries';

export type SupportedCurrency = 'XOF' | 'XAF' | 'EUR' | 'USD';

export interface CurrencyConfig {
  code: SupportedCurrency;
  name: string;
  symbol: string;
  flag: string;
  rateFromXOF: number;
  decimals: number;
}

/**
 * Dictionnaire centralisé des tarifs Dokya (Price Map)
 * Devise unique de la plateforme : XOF (Franc CFA)
 */
export const CENTRALIZED_PRICE_MAP: Record<SupportedCurrency, {
  payPerUse: { value: number; formatted: string };
  monthly: { value: number; formatted: string };
  semester: { value: number; formatted: string };
  annual: { value: number; formatted: string };
  teleSellerBadge: { value: number; formatted: string };
  singleDoc: { value: number; formatted: string };
  packDuo: { value: number; formatted: string };
}> = {
  XOF: {
    payPerUse: { value: 300, formatted: '300 XOF' },
    monthly: { value: 3600, formatted: '3 600 XOF' },
    semester: { value: 25000, formatted: '25 000 XOF' },
    annual: { value: 39300, formatted: '39 300 XOF' },
    teleSellerBadge: { value: 10000, formatted: '10 000 XOF' },
    singleDoc: { value: 1000, formatted: '1 000 XOF' },
    packDuo: { value: 1500, formatted: '1 500 XOF' }
  },
  XAF: {
    payPerUse: { value: 300, formatted: '300 XOF' },
    monthly: { value: 3600, formatted: '3 600 XOF' },
    semester: { value: 25000, formatted: '25 000 XOF' },
    annual: { value: 39300, formatted: '39 300 XOF' },
    teleSellerBadge: { value: 10000, formatted: '10 000 XOF' },
    singleDoc: { value: 1000, formatted: '1 000 XOF' },
    packDuo: { value: 1500, formatted: '1 500 XOF' }
  },
  USD: {
    payPerUse: { value: 300, formatted: '300 XOF' },
    monthly: { value: 3600, formatted: '3 600 XOF' },
    semester: { value: 25000, formatted: '25 000 XOF' },
    annual: { value: 39300, formatted: '39 300 XOF' },
    teleSellerBadge: { value: 10000, formatted: '10 000 XOF' },
    singleDoc: { value: 1000, formatted: '1 000 XOF' },
    packDuo: { value: 1500, formatted: '1 500 XOF' }
  },
  EUR: {
    payPerUse: { value: 300, formatted: '300 XOF' },
    monthly: { value: 3600, formatted: '3 600 XOF' },
    semester: { value: 25000, formatted: '25 000 XOF' },
    annual: { value: 39300, formatted: '39 300 XOF' },
    teleSellerBadge: { value: 10000, formatted: '10 000 XOF' },
    singleDoc: { value: 1000, formatted: '1 000 XOF' },
    packDuo: { value: 1500, formatted: '1 500 XOF' }
  }
};

export const CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  XOF: {
    code: 'XOF',
    name: 'Franc CFA (XOF)',
    symbol: 'XOF',
    flag: '🇸🇳 🇨🇮',
    rateFromXOF: 1,
    decimals: 0
  },
  XAF: {
    code: 'XOF',
    name: 'Franc CFA (XOF)',
    symbol: 'XOF',
    flag: '🇸🇳 🇨🇮',
    rateFromXOF: 1,
    decimals: 0
  },
  EUR: {
    code: 'XOF',
    name: 'Franc CFA (XOF)',
    symbol: 'XOF',
    flag: '🇸🇳 🇨🇮',
    rateFromXOF: 1,
    decimals: 0
  },
  USD: {
    code: 'XOF',
    name: 'Franc CFA (XOF)',
    symbol: 'XOF',
    flag: '🇸🇳 🇨🇮',
    rateFromXOF: 1,
    decimals: 0
  }
};

/**
 * Fonction helper universelle : formate tout montant exclusivement en XOF
 */
export function formatPrice(
  amountInXOF: number, 
  _targetCurrency?: SupportedCurrency | string,
  _options?: { showEquivalent?: boolean }
): string {
  const raw = Number(amountInXOF) || 0;
  if (raw === 0) return '0 XOF';

  // Si le montant correspond à un forfait standard
  if (Math.abs(raw - 300) < 1) return CENTRALIZED_PRICE_MAP.XOF.payPerUse.formatted;
  if (Math.abs(raw - 3600) < 1 || Math.abs(raw - 4300) < 1 || Math.abs(raw - 5000) < 1) return CENTRALIZED_PRICE_MAP.XOF.monthly.formatted;
  if (Math.abs(raw - 25000) < 1) return CENTRALIZED_PRICE_MAP.XOF.semester.formatted;
  if (Math.abs(raw - 39300) < 1 || Math.abs(raw - 40000) < 1) return CENTRALIZED_PRICE_MAP.XOF.annual.formatted;
  if (Math.abs(raw - 10000) < 1) return CENTRALIZED_PRICE_MAP.XOF.teleSellerBadge.formatted;
  if (Math.abs(raw - 1000) < 1) return CENTRALIZED_PRICE_MAP.XOF.singleDoc.formatted;
  if (Math.abs(raw - 1500) < 1) return CENTRALIZED_PRICE_MAP.XOF.packDuo.formatted;

  return `${Math.round(raw).toLocaleString('fr-FR')} XOF`;
}

interface LocaleContextType {
  userCountry: CountryOption;
  setUserCountry: (country: CountryOption) => void;
  userCurrency: SupportedCurrency;
  setUserCurrency: (currency: SupportedCurrency) => void;
  currencies: Record<SupportedCurrency, CurrencyConfig>;
  /** Convertit un montant XOF dans la devise cible (toujours 1:1 en XOF) */
  convertAmount: (amountXOF: number, targetCurrency?: SupportedCurrency) => number;
  /** Formate un montant en XOF */
  formatPrice: (amountXOF: number, targetCurrency?: SupportedCurrency, options?: { showEquivalent?: boolean }) => string;
  /** Renvoie la mention de devise officielle */
  getConversionRateSnippet: (amountXOF?: number) => string;
  /** Détermine si l'utilisateur est international */
  isInternational: boolean;
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

export const LocaleProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [userCountry, setUserCountryState] = useState<CountryOption>(() => {
    return detectUserCountry();
  });

  // La plateforme opère exclusivement en devise XOF
  const userCurrency: SupportedCurrency = 'XOF';

  const setUserCountry = (country: CountryOption) => {
    setUserCountryState(country);
    try {
      localStorage.setItem('dokya_user_country_code', country.code);
    } catch (_e) {}
  };

  const setUserCurrency = (_currency: SupportedCurrency) => {
    // La plateforme est strictement verrouillée sur XOF
    try {
      localStorage.setItem('dokya_user_currency', 'XOF');
    } catch (_e) {}
  };

  const convertAmount = (amountXOF: number, _targetCurrency?: SupportedCurrency): number => {
    return Math.round(Number(amountXOF) || 0);
  };

  const formatPriceState = (
    amountXOF: number, 
    _targetCurrency?: SupportedCurrency,
    _options?: { showEquivalent?: boolean }
  ): string => {
    return formatPrice(amountXOF);
  };

  const getConversionRateSnippet = (amountXOF: number = 1000): string => {
    return `${Math.round(amountXOF).toLocaleString('fr-FR')} XOF`;
  };

  return (
    <LocaleContext.Provider
      value={{
        userCountry,
        setUserCountry,
        userCurrency,
        setUserCurrency,
        currencies: CURRENCIES,
        convertAmount,
        formatPrice: formatPriceState,
        getConversionRateSnippet,
        isInternational: false
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
};

export const useLocale = (): LocaleContextType => {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }
  return ctx;
};
