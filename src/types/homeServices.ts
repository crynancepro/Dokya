export type HomeServiceRole = 'client' | 'operator' | 'cleaner' | 'admin';

export type HomeServiceType = 'car_wash' | 'home_cleaning';

export type ServiceOrderStatus =
  | 'paid_pending_dispatch'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled_refunded';

export type WithdrawalMethod = 'Wave' | 'Orange Money' | 'Crypto';
export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';

export interface ServiceCatalogItem {
  id: HomeServiceType;
  name: string;
  tagline: string;
  description: string;
  clientPrice: number;
  providerShare: number;
  commissionAmount: number;
  providerRole: 'operator' | 'cleaner';
  providerLabel: string;
  durationEstimate: string;
  includedItems: string[];
}

export const SERVICE_CATALOG: Record<HomeServiceType, ServiceCatalogItem> = {
  car_wash: {
    id: 'car_wash',
    name: 'Lavage Auto Mobile',
    tagline: 'À domicile ou au bureau',
    description:
      'Intervention rapide sur votre lieu de stationnement avec nettoyage carrosserie, jantes, vitres et aspiration intérieure.',
    clientPrice: 1750,
    providerShare: 1250,
    commissionAmount: 500,
    providerRole: 'operator',
    providerLabel: 'Opérateur Lavage Auto',
    durationEstimate: '35 - 45 min',
    includedItems: [
      'Lavage extérieur haute brillance',
      'Aspiration & dépoussiérage habitacle',
      'Nettoyage vitres, jantes et tapis'
    ]
  },
  home_cleaning: {
    id: 'home_cleaning',
    name: 'Nettoyage Maison',
    tagline: 'Entretien complet à domicile',
    description:
      'Nettoyage approfondi de votre logement : séjour, chambres, cuisine, sanitaires et désinfection des sols.',
    clientPrice: 5000,
    providerShare: 3000,
    commissionAmount: 2000,
    providerRole: 'cleaner',
    providerLabel: "Agent d'Entretien",
    durationEstimate: '2h - 3h',
    includedItems: [
      'Balayage, aspiration et lavage des sols',
      'Dégraissage cuisine & plan de travail',
      'Désinfection complète sanitaires & surfaces'
    ]
  }
};

export interface HomeUserAccount {
  uid: string;
  email: string;
  displayName: string;
  fullName?: string;
  phone: string;
  phoneNumber?: string;
  role: HomeServiceRole;
  hasSecretPin?: boolean;
  isOnline: boolean;
  isApproved: boolean;
  isSuspended: boolean;
  walletBalance: number;
  totalEarned: number;
  referralCode?: string;
  lastCreditedOrderId?: string;
  lastWithdrawalId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceOrder {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  neighborhood: string;
  address: string;
  clientLat?: number;
  clientLng?: number;
  serviceType: HomeServiceType;
  serviceName: string;
  serviceDetail?: string;
  scheduledAt?: string;
  totalAmount: number;
  providerShare: number;
  commissionAmount: number;
  status: ServiceOrderStatus;
  hasPaidOnline: boolean;
  paymentMethod: string;
  paymentRef: string;
  paidAt?: string;
  providerId: string | null;
  providerName?: string | null;
  providerPhone?: string | null;
  arrivalVideoUrl?: string;
  arrivalRecordedAt?: string;
  completionVideoUrl?: string;
  completionRecordedAt?: string;
  submittedPin?: string;
  submittedPinHash?: string;
  forceValidatedByAdmin?: boolean;
  refundReason?: string;
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  refundedAt?: string;
  updatedAt: string;
}

export interface WithdrawalRequest {
  id: string;
  providerId: string;
  providerName: string;
  providerRole: 'operator' | 'cleaner';
  amount: number;
  paymentMethod: WithdrawalMethod;
  destination: string;
  submittedPinHash?: string;
  status: WithdrawalStatus;
  adminNote?: string;
  processedBy?: string;
  createdAt: string;
  paidAt?: string;
  rejectedAt?: string;
  updatedAt: string;
}

export interface PlatformRevenue {
  id: string;
  orderId: string;
  serviceType: HomeServiceType;
  amount: number;
  providerId: string | null;
  createdAt: string;
}

export function formatFCFA(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toLocaleString('fr-FR')} FCFA`;
}
