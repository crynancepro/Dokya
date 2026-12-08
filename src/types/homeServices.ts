export type HomeServiceRole = 'client' | 'operator' | 'cleaner' | 'admin';

export type HomeServiceType = 'car_wash' | 'home_cleaning';

export type ServiceOrderStatus =
  | 'pending'
  | 'paid_pending_dispatch'
  | 'accepted'
  | 'arrived'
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

export interface ServicePricingEntry {
  clientPrice: number;
  providerShare: number;
  commissionAmount: number;
}

export const URGENT_CAR_WASH_DEFAULT: ServicePricingEntry = {
  clientPrice: 3000,
  providerShare: 1750,
  commissionAmount: 1250
};

export const DEFAULT_MAINTENANCE_MESSAGE =
  'Service temporairement indisponible pour mise à jour.';

export const SUPPORT_WHATSAPP_DISPLAY = '+221 78 961 90 88';
export const SUPPORT_WHATSAPP_URL =
  'https://wa.me/221789619088?text=Bonjour%20Dokya%2C%20j%E2%80%99ai%20besoin%20d%E2%80%99aide%20avec%20le%20service%20client.';

export interface DynamicPricingConfig {
  car_wash: ServicePricingEntry;
  car_wash_urgent: ServicePricingEntry;
  home_cleaning: ServicePricingEntry;
  car_wash_available: boolean;
  home_cleaning_available: boolean;
  maintenance_message: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_PRICING_CONFIG: DynamicPricingConfig = {
  car_wash: {
    clientPrice: SERVICE_CATALOG.car_wash.clientPrice,
    providerShare: SERVICE_CATALOG.car_wash.providerShare,
    commissionAmount: SERVICE_CATALOG.car_wash.commissionAmount
  },
  car_wash_urgent: {
    clientPrice: URGENT_CAR_WASH_DEFAULT.clientPrice,
    providerShare: URGENT_CAR_WASH_DEFAULT.providerShare,
    commissionAmount: URGENT_CAR_WASH_DEFAULT.commissionAmount
  },
  home_cleaning: {
    clientPrice: SERVICE_CATALOG.home_cleaning.clientPrice,
    providerShare: SERVICE_CATALOG.home_cleaning.providerShare,
    commissionAmount: SERVICE_CATALOG.home_cleaning.commissionAmount
  },
  car_wash_available: true,
  home_cleaning_available: true,
  maintenance_message: DEFAULT_MAINTENANCE_MESSAGE
};

export function isServiceAvailableInConfig(
  pricing: DynamicPricingConfig | null | undefined,
  serviceType: HomeServiceType
): boolean {
  if (!pricing) return true;
  return serviceType === 'car_wash'
    ? pricing.car_wash_available !== false
    : pricing.home_cleaning_available !== false;
}

export function buildDynamicServiceCatalog(
  pricing?: DynamicPricingConfig | null
): Record<HomeServiceType, ServiceCatalogItem> {
  const carWashPricing = pricing?.car_wash || DEFAULT_PRICING_CONFIG.car_wash;
  const homeCleaningPricing = pricing?.home_cleaning || DEFAULT_PRICING_CONFIG.home_cleaning;
  return {
    car_wash: {
      ...SERVICE_CATALOG.car_wash,
      clientPrice: Number(carWashPricing.clientPrice) || DEFAULT_PRICING_CONFIG.car_wash.clientPrice,
      providerShare:
        typeof carWashPricing.providerShare === 'number'
          ? carWashPricing.providerShare
          : DEFAULT_PRICING_CONFIG.car_wash.providerShare,
      commissionAmount:
        typeof carWashPricing.commissionAmount === 'number'
          ? carWashPricing.commissionAmount
          : DEFAULT_PRICING_CONFIG.car_wash.commissionAmount
    },
    home_cleaning: {
      ...SERVICE_CATALOG.home_cleaning,
      clientPrice: Number(homeCleaningPricing.clientPrice) || DEFAULT_PRICING_CONFIG.home_cleaning.clientPrice,
      providerShare:
        typeof homeCleaningPricing.providerShare === 'number'
          ? homeCleaningPricing.providerShare
          : DEFAULT_PRICING_CONFIG.home_cleaning.providerShare,
      commissionAmount:
        typeof homeCleaningPricing.commissionAmount === 'number'
          ? homeCleaningPricing.commissionAmount
          : DEFAULT_PRICING_CONFIG.home_cleaning.commissionAmount
    }
  };
}

export interface ProviderLastLocation {
  lat: number;
  lng: number;
  updatedAt: string;
}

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
  isAvailable?: boolean;
  currentNeighborhood?: string;
  lastLocation?: ProviderLastLocation;
  isApproved: boolean;
  isCertified: boolean;
  isSuspended: boolean;
  walletBalance: number;
  totalEarned: number;
  referralCode?: string;
  lastCreditedOrderId?: string;
  lastWithdrawalId?: string;
  averageRating?: number;
  totalReviews?: number;
  ratingSum?: number;
  lastRatedOrderId?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  vehiclePhotoBase64?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderVehicleType = 'Citadine' | 'Berline' | 'SUV / 4x4' | 'Utilitaire';

export type OrderItemStatus = 'en_attente' | 'en_cours' | 'termine' | 'annule';

export const ORDER_VEHICLE_TYPES: OrderVehicleType[] = [
  'Citadine',
  'Berline',
  'SUV / 4x4',
  'Utilitaire'
];

export const STANDARD_WASH_MINUTES = 40;
export const URGENT_WASH_MINUTES = 35;

export interface DraftOrderVehicle {
  vehicleType: OrderVehicleType;
  washOption: 'standard' | 'urgent';
  vehicleModel: string;
  vehicleColor: string;
  vehiclePlate: string;
  vehiclePhotoBase64?: string;
  notes?: string;
}

export interface ServiceOrderItem {
  id: string;
  orderId: string;
  clientId: string;
  orderIndex: number;
  vehicleType: OrderVehicleType;
  washOption: 'standard' | 'urgent';
  isUrgent: boolean;
  vehicleModel: string;
  vehicleColor: string;
  vehiclePlate: string;
  vehiclePhotoBase64?: string;
  notes?: string;
  unitPrice: number;
  providerShare: number;
  commissionAmount: number;
  estimatedMinutes: number;
  status: OrderItemStatus;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceOrderLocation {
  lat: number;
  lng: number;
  neighborhood: string;
  address: string;
  landmark: string;
  googleMapsLink: string;
  capturedAt?: any;
}

export interface ServiceOrder {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  neighborhood: string;
  address: string;
  landmark?: string;
  clientLat?: number;
  clientLng?: number;
  googleMapsLink?: string;
  location?: ServiceOrderLocation;
  serviceType: HomeServiceType;
  serviceName: string;
  isUrgent?: boolean;
  washOption?: 'standard' | 'urgent';
  serviceDetail?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  vehiclePhotoBase64?: string;
  isGroupOrder?: boolean;
  vehicleCount?: number;
  activeVehicleCount?: number;
  completedVehicleCount?: number;
  standardCount?: number;
  urgentCount?: number;
  estimatedDurationMinutes?: number;
  scheduledAt?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  totalAmount: number;
  providerShare: number;
  commissionAmount: number;
  status: ServiceOrderStatus;
  hasPaidOnline: boolean;
  paymentStatus?: 'unpaid' | 'pending' | 'paid' | 'refunded';
  escrowStatus?: 'pending' | 'held' | 'released' | 'refunded';
  payoutDone?: boolean;
  paymentMethod: string;
  paymentRef: string;
  pendingPaymentToken?: string;
  pendingTxId?: string;
  pendingPaymentMethod?: string;
  paidAt?: string;
  providerId: string | null;
  providerName?: string | null;
  providerPhone?: string | null;
  arrivedAt?: string | null;
  assignedByAdmin?: boolean;
  reassignedAt?: string;
  reassignedBy?: string;
  durationSeconds?: number;
  rating?: number;
  reviewTags?: string[];
  rated?: boolean;
  ratedAt?: string;
  forceValidatedByAdmin?: boolean;
  refundReason?: string;
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string | null;
  completedAt?: string;
  refundedAt?: string;
  updatedAt: string;
}

export interface ProviderAdminAlert {
  id: string;
  providerId: string;
  orderId: string;
  type: 'admin_assigned' | 'reassigned_removed';
  title: string;
  message: string;
  serviceName?: string;
  neighborhood?: string;
  providerShare?: number;
  read: boolean;
  createdAt: string;
  readAt?: string;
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

export interface HomeServiceTransaction {
  id: string;
  transactionId: string;
  orderId?: string;
  type?: string;
  serviceType?: HomeServiceType;
  serviceName?: string;
  isUrgent?: boolean;
  washOption?: 'standard' | 'urgent';
  totalAmount: number;
  amount: number;
  providerShare: number;
  operatorShare?: number;
  adminMargin: number;
  commissionAmount?: number;
  providerId?: string | null;
  providerName?: string | null;
  clientId?: string;
  clientName?: string;
  userId?: string;
  userName?: string;
  paymentMethod?: string;
  paymentRef?: string;
  paymentGateway?: string;
  status: 'PENDING' | 'ESCROW_HELD' | 'SUCCESS' | 'FAILED' | string;
  escrowStatus?: 'pending' | 'held' | 'released' | 'refunded';
  isProcessed?: boolean;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export function formatFCFA(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toLocaleString('fr-FR')} FCFA`;
}

export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((v) => String(v).padStart(2, '0')).join(':');
}
