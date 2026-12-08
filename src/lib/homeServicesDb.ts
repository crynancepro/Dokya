import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  orderBy,
  limit
} from 'firebase/firestore';
import {
  EmailAuthProvider,
  User as FirebaseUser,
  reauthenticateWithCredential,
  updatePassword
} from 'firebase/auth';
import { auth, db } from './firebase';
import { isAdminEmail } from './adminAuth';
import { buildGoogleMapsSearchLink } from './geolocation';
import {
  derivePhoneAuthPassword,
  extractPhoneFromSyntheticEmail,
  hashSecretPin,
  isPhoneAuthEmail,
  isValidSecretPin
} from './secretPin';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_PRICING_CONFIG,
  DraftOrderVehicle,
  DynamicPricingConfig,
  HomeServiceRole,
  HomeServiceTransaction,
  HomeServiceType,
  HomeUserAccount,
  PlatformRevenue,
  ProviderAdminAlert,
  SERVICE_CATALOG,
  STANDARD_WASH_MINUTES,
  ServiceOrder,
  ServiceOrderItem,
  ServicePricingEntry,
  URGENT_CAR_WASH_DEFAULT,
  URGENT_WASH_MINUTES,
  WithdrawalMethod,
  WithdrawalRequest,
  buildDynamicServiceCatalog,
  isServiceAvailableInConfig
} from '../types/homeServices';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

const VALID_HOME_ROLES: HomeServiceRole[] = ['client', 'operator', 'cleaner', 'admin'];

export function isValidHomeRole(role?: string | null): role is HomeServiceRole {
  return Boolean(role && VALID_HOME_ROLES.includes(role as HomeServiceRole));
}

export function getDashboardPathForRole(role: HomeServiceRole): string {
  if (role === 'admin') return '/admin';
  if (role === 'operator') return '/app/operator';
  if (role === 'cleaner') return '/app/cleaner';
  return '/app/client';
}

function toIsoDate(value: any, fallback: string): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value?.toDate === 'function') return value.toDate().toISOString();
  return fallback;
}

function requireAuthenticatedUser(expectedUid?: string): FirebaseUser {
  const current = auth.currentUser;
  if (!current || (expectedUid && current.uid !== expectedUid)) {
    throw new Error('Votre session a expiré. Veuillez vous reconnecter.');
  }
  return current;
}

function requireAdminUser(): FirebaseUser {
  const current = auth.currentUser;
  if (!current || !isAdminEmail(current.email)) {
    throw new Error('Session administrateur expirée. Veuillez vous reconnecter.');
  }
  return current;
}

export async function checkUserRegistrationPinStatus(uid: string): Promise<{
  exists: boolean;
  hasSecretPin: boolean;
  role?: HomeServiceRole;
}> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) {
    return { exists: false, hasSecretPin: false };
  }
  const data = snap.data() as Record<string, any>;
  return {
    exists: true,
    hasSecretPin: Boolean(data.secretPin || data.hasSecretPin),
    role: isValidHomeRole(data.role) ? data.role : undefined
  };
}

export async function ensureHomeUserAccount(
  firebaseUser: FirebaseUser,
  options?: {
    preferredRole?: Exclude<HomeServiceRole, 'admin'>;
    displayName?: string;
    phone?: string;
    secretPin?: string;
    vehiclePlate?: string;
  }
): Promise<HomeUserAccount> {
  if (!auth.currentUser || auth.currentUser.uid !== firebaseUser.uid) {
    throw new Error('Session utilisateur interrompue. Veuillez vous reconnecter.');
  }
  const userRef = doc(db, 'users', firebaseUser.uid);
  const nowIso = new Date().toISOString();
  const isAdmin = isAdminEmail(firebaseUser.email);

  let hashedSecretPin: string | undefined;
  if (options?.secretPin) {
    const trimmed = options.secretPin.trim();
    hashedSecretPin = trimmed.startsWith('sha256$') && trimmed.length === 71
      ? trimmed
      : await hashSecretPin(firebaseUser.uid, trimmed);
  }

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const assignedRole: HomeServiceRole = isAdmin ? 'admin' : options?.preferredRole || 'client';
      const resolvedName =
        options?.displayName?.trim() ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Utilisateur Dokya';
      const resolvedPhone = options?.phone?.trim() || firebaseUser.phoneNumber || '';
      const resolvedPlate = (options?.vehiclePlate || '').trim().toUpperCase().slice(0, 40);

      const newUser: HomeUserAccount & { secretPin?: string } = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: resolvedName,
        displayName: resolvedName,
        phoneNumber: resolvedPhone,
        phone: resolvedPhone,
        role: assignedRole,
        ...(hashedSecretPin ? { secretPin: hashedSecretPin, hasSecretPin: true } : { hasSecretPin: false }),
        ...(resolvedPlate ? { vehiclePlate: resolvedPlate } : {}),
        isOnline: false,
        isAvailable: false,
        currentNeighborhood: '',
        isApproved: isAdmin,
        isCertified: isAdmin,
        isSuspended: false,
        walletBalance: 0,
        totalEarned: 0,
        referralCode: `DOK-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(userRef, newUser);
      return {
        ...newUser,
        hasSecretPin: Boolean(hashedSecretPin)
      };
    }

    const data = snap.data() as Partial<HomeUserAccount> & { role?: string; secretPin?: string };
    const storedNonAdminRole: HomeServiceRole =
      isValidHomeRole(data.role) && data.role !== 'admin'
        ? data.role
        : options?.preferredRole || 'client';
    let resolvedRole: HomeServiceRole = isAdmin ? 'admin' : storedNonAdminRole;
    let resolvedIsApproved = Boolean(data.isApproved);
    let resolvedIsCertified = Boolean(data.isCertified);

    const resolvedName =
      options?.displayName?.trim() ||
      data.fullName ||
      data.displayName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Utilisateur Dokya';
    const resolvedPhone = options?.phone?.trim() || data.phoneNumber || data.phone || firebaseUser.phoneNumber || '';

    const resolvedPlate =
      (options?.vehiclePlate || '').trim().toUpperCase().slice(0, 40) ||
      (typeof data.vehiclePlate === 'string' ? data.vehiclePlate : '');

    // Force role: 'admin' in Firestore for the sole authorized Super-Admin email
    if (isAdmin && (data.role !== 'admin' || !data.isApproved || !data.isCertified)) {
      await updateDoc(userRef, {
        role: 'admin',
        isApproved: true,
        isCertified: true,
        isSuspended: false,
        email: firebaseUser.email || data.email || '',
        updatedAt: nowIso
      });
      resolvedRole = 'admin';
      resolvedIsApproved = true;
      resolvedIsCertified = true;
    } else if (
      !isAdmin &&
      options?.preferredRole &&
      (!isValidHomeRole(data.role) || data.role !== options.preferredRole)
    ) {
      const currentWallet = Number(data.walletBalance || 0);
      if (isValidHomeRole(data.role) && data.role !== 'admin' && currentWallet > 0) {
        const existingRoleLabel =
          data.role === 'operator'
            ? 'Laveur Auto'
            : data.role === 'cleaner'
              ? "Agent d'Entretien"
              : 'Client';
        throw new Error(
          `Ce numéro possède déjà un compte ${existingRoleLabel} avec un solde actif. Sélectionnez « ${existingRoleLabel} » pour vous connecter.`
        );
      }

      if (!data.isSuspended) {
        await updateDoc(userRef, {
          role: options.preferredRole,
          isCertified: false,
          isApproved: false,
          fullName: resolvedName,
          displayName: resolvedName,
          phoneNumber: resolvedPhone,
          phone: resolvedPhone,
          ...(resolvedPlate ? { vehiclePlate: resolvedPlate } : {}),
          ...(hashedSecretPin && !data.secretPin ? { secretPin: hashedSecretPin, hasSecretPin: true } : {}),
          updatedAt: nowIso
        });
        resolvedRole = options.preferredRole;
        resolvedIsApproved = false;
        resolvedIsCertified = false;
      }
    } else if (hashedSecretPin && !data.secretPin) {
      await updateDoc(userRef, {
        secretPin: hashedSecretPin,
        hasSecretPin: true,
        ...(resolvedName ? { fullName: resolvedName, displayName: resolvedName } : {}),
        ...(resolvedPhone ? { phoneNumber: resolvedPhone, phone: resolvedPhone } : {}),
        ...(resolvedPlate ? { vehiclePlate: resolvedPlate } : {}),
        updatedAt: nowIso
      });
    } else if (options?.vehiclePlate?.trim() && options.vehiclePlate.trim().toUpperCase() !== (data.vehiclePlate || '')) {
      await updateDoc(userRef, {
        vehiclePlate: options.vehiclePlate.trim().toUpperCase().slice(0, 40),
        updatedAt: nowIso
      });
    }

    return {
      uid: firebaseUser.uid,
      email: data.email || firebaseUser.email || '',
      fullName: resolvedName,
      displayName: resolvedName,
      phoneNumber: resolvedPhone,
      phone: resolvedPhone,
      role: resolvedRole,
      hasSecretPin: Boolean(data.secretPin || hashedSecretPin || data.hasSecretPin),
      isOnline: Boolean(data.isOnline),
      isAvailable: typeof data.isAvailable === 'boolean' ? data.isAvailable : Boolean(data.isOnline),
      currentNeighborhood: typeof data.currentNeighborhood === 'string' ? data.currentNeighborhood : '',
      lastLocation: data.lastLocation,
      isApproved: resolvedIsApproved,
      isCertified: resolvedIsCertified,
      isSuspended: Boolean(data.isSuspended),
      walletBalance: typeof data.walletBalance === 'number' ? data.walletBalance : 0,
      totalEarned: typeof data.totalEarned === 'number' ? data.totalEarned : 0,
      referralCode: data.referralCode || `DOK-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
      lastCreditedOrderId: data.lastCreditedOrderId,
      lastWithdrawalId: data.lastWithdrawalId,
      averageRating: typeof data.averageRating === 'number' ? data.averageRating : undefined,
      totalReviews: typeof data.totalReviews === 'number' ? data.totalReviews : 0,
      ratingSum: typeof data.ratingSum === 'number' ? data.ratingSum : 0,
      lastRatedOrderId: data.lastRatedOrderId,
      vehiclePlate: resolvedPlate || undefined,
      vehicleModel: typeof data.vehicleModel === 'string' ? data.vehicleModel : undefined,
      vehiclePhotoBase64: typeof data.vehiclePhotoBase64 === 'string' ? data.vehiclePhotoBase64 : undefined,
      createdAt: toIsoDate(data.createdAt, nowIso),
      updatedAt: toIsoDate(data.updatedAt, nowIso)
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export function subscribeToCurrentUserAccount(
  uid: string,
  onData: (account: HomeUserAccount | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!uid) return () => {};
  const userRef = doc(db, 'users', uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const nowIso = new Date().toISOString();
      const data = snap.data() as Partial<HomeUserAccount> & { role?: string; secretPin?: string };
      const email = data.email || auth.currentUser?.email || '';
      const role: HomeServiceRole = isAdminEmail(email)
        ? 'admin'
        : isValidHomeRole(data.role)
          ? data.role
          : 'client';
      const resolvedName =
        data.fullName || data.displayName || auth.currentUser?.displayName || email.split('@')[0] || 'Utilisateur';
      const resolvedPhone = data.phoneNumber || data.phone || '';
      onData({
        uid: snap.id,
        email,
        fullName: resolvedName,
        displayName: resolvedName,
        phoneNumber: resolvedPhone,
        phone: resolvedPhone,
        role,
        hasSecretPin: Boolean(data.secretPin || data.hasSecretPin),
        isOnline: Boolean(data.isOnline),
        isAvailable: typeof data.isAvailable === 'boolean' ? data.isAvailable : Boolean(data.isOnline),
        currentNeighborhood: typeof data.currentNeighborhood === 'string' ? data.currentNeighborhood : '',
        lastLocation: data.lastLocation,
        isApproved: Boolean(data.isApproved),
        isCertified: Boolean(data.isCertified),
        isSuspended: Boolean(data.isSuspended),
        walletBalance: typeof data.walletBalance === 'number' ? data.walletBalance : 0,
        totalEarned: typeof data.totalEarned === 'number' ? data.totalEarned : 0,
        referralCode: data.referralCode || `DOK-${snap.id.slice(0, 6).toUpperCase()}`,
        lastCreditedOrderId: data.lastCreditedOrderId,
        lastWithdrawalId: data.lastWithdrawalId,
        averageRating: typeof data.averageRating === 'number' ? data.averageRating : undefined,
        totalReviews: typeof data.totalReviews === 'number' ? data.totalReviews : 0,
        ratingSum: typeof data.ratingSum === 'number' ? data.ratingSum : 0,
        lastRatedOrderId: data.lastRatedOrderId,
        vehiclePlate: typeof data.vehiclePlate === 'string' ? data.vehiclePlate : undefined,
        vehicleModel: typeof data.vehicleModel === 'string' ? data.vehicleModel : undefined,
        vehiclePhotoBase64: typeof data.vehiclePhotoBase64 === 'string' ? data.vehiclePhotoBase64 : undefined,
        createdAt: toIsoDate(data.createdAt, nowIso),
        updatedAt: toIsoDate(data.updatedAt, nowIso)
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveUserSecretPin(
  uid: string,
  rawPin: string,
  extra?: { fullName?: string; phoneNumber?: string; currentPin?: string }
): Promise<void> {
  requireAuthenticatedUser(uid);
  if (!isValidSecretPin(rawPin)) {
    throw new Error('Le code secret doit contenir exactement 4 chiffres numériques.');
  }

  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid && isPhoneAuthEmail(currentUser.email)) {
    const resolvedPhone =
      extractPhoneFromSyntheticEmail(currentUser.email) ||
      extra?.phoneNumber?.trim() ||
      currentUser.phoneNumber ||
      '';
    if (resolvedPhone) {
      const nextPassword = derivePhoneAuthPassword(resolvedPhone, rawPin);
      try {
        if (extra?.currentPin) {
          if (!isValidSecretPin(extra.currentPin)) {
            throw new Error('Votre code secret actuel doit contenir exactement 4 chiffres.');
          }
          const currentPassword = derivePhoneAuthPassword(resolvedPhone, extra.currentPin);
          const cred = EmailAuthProvider.credential(currentUser.email!, currentPassword);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await updatePassword(currentUser, nextPassword);
      } catch (authErr: any) {
        const code = authErr?.code || '';
        if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
          throw new Error('Votre code secret actuel à 4 chiffres est incorrect.');
        }
        if (code === 'auth/requires-recent-login') {
          throw new Error(
            'Pour votre sécurité, veuillez saisir votre code secret actuel ou vous reconnecter avant de le modifier.'
          );
        }
        throw new Error(authErr?.message || 'Impossible de mettre à jour votre code secret.');
      }
    }
  }

  const hashedPin = await hashSecretPin(uid, rawPin);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      secretPin: hashedPin,
      hasSecretPin: true,
      ...(extra?.fullName?.trim()
        ? { fullName: extra.fullName.trim(), displayName: extra.fullName.trim() }
        : {}),
      ...(extra?.phoneNumber?.trim()
        ? { phoneNumber: extra.phoneNumber.trim(), phone: extra.phoneNumber.trim() }
        : {}),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleProviderOnlineStatus(uid: string, isOnline: boolean): Promise<void> {
  requireAuthenticatedUser(uid);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      isAvailable: isOnline,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateProviderLiveLocation(
  uid: string,
  params: {
    lat: number;
    lng: number;
    neighborhood: string;
    isAvailable?: boolean;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }
  if (
    typeof params.lat !== 'number' ||
    !Number.isFinite(params.lat) ||
    params.lat < -90 ||
    params.lat > 90 ||
    typeof params.lng !== 'number' ||
    !Number.isFinite(params.lng) ||
    params.lng < -180 ||
    params.lng > 180
  ) {
    return;
  }
  const path = `users/${uid}`;
  const nowIso = new Date().toISOString();
  const cleanNeighborhood = (params.neighborhood || '').trim().slice(0, 160) || 'Position détectée';
  try {
    await updateDoc(doc(db, 'users', uid), {
      currentNeighborhood: cleanNeighborhood,
      lastLocation: {
        lat: params.lat,
        lng: params.lng,
        updatedAt: nowIso
      },
      ...(typeof params.isAvailable === 'boolean' ? { isAvailable: params.isAvailable } : {}),
      updatedAt: nowIso
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPhoneAndName(uid: string, displayName: string, phone: string): Promise<void> {
  requireAuthenticatedUser(uid);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: displayName.trim(),
      displayName: displayName.trim(),
      phoneNumber: phone.trim(),
      phone: phone.trim(),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateClientVehicleProfile(
  uid: string,
  params: {
    vehiclePlate: string;
    vehicleModel: string;
    vehiclePhotoBase64?: string;
  }
): Promise<void> {
  requireAuthenticatedUser(uid);
  const cleanPlate = params.vehiclePlate.trim().toUpperCase().slice(0, 40);
  const cleanModel = params.vehicleModel.trim().slice(0, 120);
  const cleanPhoto =
    typeof params.vehiclePhotoBase64 === 'string' ? params.vehiclePhotoBase64.trim() : undefined;

  if (cleanPhoto !== undefined && cleanPhoto !== '') {
    if (!cleanPhoto.startsWith('data:image/jpeg;base64,') || cleanPhoto.length > 350000) {
      throw new Error('La photo du véhicule est invalide ou dépasse la taille maximale autorisée.');
    }
  }

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      vehiclePlate: cleanPlate,
      vehicleModel: cleanModel,
      ...(cleanPhoto !== undefined ? { vehiclePhotoBase64: cleanPhoto } : {}),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ============================================================================
// CLIENT ORDERS (NO MISSION PIN REQUIRED)
// ============================================================================
export async function createPaidServiceOrder(params: {
  clientId: string;
  clientName: string;
  clientPhone: string;
  neighborhood: string;
  address: string;
  landmark?: string;
  clientLat?: number;
  clientLng?: number;
  serviceType: HomeServiceType;
  isUrgent?: boolean;
  serviceDetail?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  vehiclePhotoBase64?: string;
  vehicles?: DraftOrderVehicle[];
  scheduledAt?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  hasPaidOnline?: boolean;
  paymentMethod?: string;
  paymentRef?: string;
}): Promise<{ orderId: string }> {
  requireAuthenticatedUser(params.clientId);
  if (
    typeof params.clientLat !== 'number' ||
    !Number.isFinite(params.clientLat) ||
    typeof params.clientLng !== 'number' ||
    !Number.isFinite(params.clientLng)
  ) {
    throw new Error(
      'Votre position GPS exacte (latitude/longitude) est requise avant de valider la commande.'
    );
  }

  const livePricing = await getLivePricingConfig();
  const paidOnline = params.hasPaidOnline === true;
  if (!isServiceAvailableInConfig(livePricing, params.serviceType)) {
    throw new Error(
      livePricing.maintenance_message || DEFAULT_MAINTENANCE_MESSAGE
    );
  }
  const catalog = buildDynamicServiceCatalog(livePricing)[params.serviceType];
  const orderId = `BOOK-${String(Date.now()).slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
  const nowIso = new Date().toISOString();

  const cleanNeighborhood = params.neighborhood.trim();
  const cleanAddress = params.address.trim();
  const cleanLandmark = (params.landmark || '').trim();
  const googleMapsLink = buildGoogleMapsSearchLink(params.clientLat, params.clientLng);

  const isCarWash = params.serviceType === 'car_wash';
  const defaultUrgent = isCarWash && Boolean(params.isUrgent);
  const rawPhotoFallback =
    isCarWash && typeof params.vehiclePhotoBase64 === 'string'
      ? params.vehiclePhotoBase64.trim()
      : '';
  const cleanPhotoFallback =
    rawPhotoFallback.startsWith('data:image/jpeg;base64,') && rawPhotoFallback.length <= 350000
      ? rawPhotoFallback
      : '';

  const draftVehicles: DraftOrderVehicle[] =
    isCarWash && Array.isArray(params.vehicles) && params.vehicles.length > 0
      ? params.vehicles
      : isCarWash
        ? [
            {
              vehicleType: 'Berline',
              washOption: defaultUrgent ? 'urgent' : 'standard',
              vehicleModel: (params.vehicleModel || params.serviceDetail || '').trim(),
              vehicleColor: '',
              vehiclePlate: (params.vehiclePlate || '').trim().toUpperCase(),
              vehiclePhotoBase64: cleanPhotoFallback,
              notes: ''
            }
          ]
        : [];

  if (isCarWash && draftVehicles.length > 20) {
    throw new Error('Maximum 20 véhicules autorisés par commande groupée.');
  }

  if (isCarWash && draftVehicles.length >= 2) {
    const missingIndex = draftVehicles.findIndex(
      (v) =>
        !String(v.vehicleModel || '').trim() &&
        !String(v.vehicleColor || '').trim() &&
        !String(v.vehiclePlate || '').trim()
    );
    if (missingIndex >= 0) {
      throw new Error(
        `Véhicule #${missingIndex + 1} : renseignez au moins la marque/modèle, la couleur ou la plaque d’immatriculation pour éviter toute confusion sur place.`
      );
    }
  }

  const stdPricing = livePricing.car_wash || DEFAULT_PRICING_CONFIG.car_wash;
  const urgPricing = livePricing.car_wash_urgent || URGENT_CAR_WASH_DEFAULT;

  let standardCount = 0;
  let urgentCount = 0;
  let totalAmount = 0;
  let totalProviderShare = 0;
  let totalCommissionAmount = 0;
  let estimatedDurationMinutes = 0;

  const orderItemsToCreate: ServiceOrderItem[] = [];
  if (isCarWash) {
    draftVehicles.forEach((v, idx) => {
      const washOption: 'standard' | 'urgent' = v.washOption === 'urgent' ? 'urgent' : 'standard';
      const itemUrgent = washOption === 'urgent';
      const entry = itemUrgent ? urgPricing : stdPricing;
      const estMins = itemUrgent ? URGENT_WASH_MINUTES : STANDARD_WASH_MINUTES;
      if (itemUrgent) urgentCount += 1;
      else standardCount += 1;
      totalAmount += entry.clientPrice;
      totalProviderShare += entry.providerShare;
      totalCommissionAmount += entry.commissionAmount;
      estimatedDurationMinutes += estMins;

      const rawItemPhoto = typeof v.vehiclePhotoBase64 === 'string' ? v.vehiclePhotoBase64.trim() : '';
      const cleanItemPhoto =
        rawItemPhoto.startsWith('data:image/jpeg;base64,') && rawItemPhoto.length <= 350000
          ? rawItemPhoto
          : '';

      const itemId = `VEH-${String(idx + 1).padStart(2, '0')}`;
      orderItemsToCreate.push({
        id: itemId,
        orderId,
        clientId: params.clientId,
        orderIndex: idx + 1,
        vehicleType: v.vehicleType || 'Berline',
        washOption,
        isUrgent: itemUrgent,
        vehicleModel: String(v.vehicleModel || '').trim().slice(0, 120),
        vehicleColor: String(v.vehicleColor || '').trim().slice(0, 60),
        vehiclePlate: String(v.vehiclePlate || '').trim().toUpperCase().slice(0, 40),
        ...(cleanItemPhoto ? { vehiclePhotoBase64: cleanItemPhoto } : {}),
        ...(v.notes && String(v.notes).trim() ? { notes: String(v.notes).trim().slice(0, 240) } : {}),
        unitPrice: entry.clientPrice,
        providerShare: entry.providerShare,
        commissionAmount: entry.commissionAmount,
        estimatedMinutes: estMins,
        status: 'en_attente',
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    });
  } else {
    totalAmount = catalog.clientPrice;
    totalProviderShare = catalog.providerShare;
    totalCommissionAmount = catalog.commissionAmount;
    estimatedDurationMinutes = 150;
  }

  const isGroupOrder = isCarWash && orderItemsToCreate.length >= 2;
  const isUrgent = isCarWash
    ? urgentCount > 0 && standardCount === 0
    : false;
  const washOption: 'standard' | 'urgent' = isUrgent ? 'urgent' : 'standard';
  const effectiveServiceName = isCarWash
    ? isGroupOrder
      ? `Lavage Auto Groupé (${orderItemsToCreate.length} véhicules)`
      : isUrgent
        ? 'Lavage Auto Urgent ⚡'
        : catalog.name
    : catalog.name;

  const firstItem = orderItemsToCreate[0];
  const cleanVehiclePlate = isCarWash
    ? (firstItem?.vehiclePlate || params.vehiclePlate || '').trim().toUpperCase().slice(0, 40)
    : '';
  const cleanVehicleModel = isCarWash
    ? (firstItem?.vehicleModel || params.vehicleModel || params.serviceDetail || '').trim().slice(0, 120)
    : '';
  const cleanVehiclePhoto = isCarWash
    ? firstItem?.vehiclePhotoBase64 || cleanPhotoFallback
    : '';

  const computedServiceDetail = isCarWash
    ? isGroupOrder
      ? `${orderItemsToCreate.length} véhicules (${[
          standardCount > 0 ? `${standardCount} Standard` : '',
          urgentCount > 0 ? `${urgentCount} Urgent` : ''
        ]
          .filter(Boolean)
          .join(' · ')})`
      : firstItem
        ? [firstItem.vehicleType, firstItem.vehicleModel, firstItem.vehicleColor]
            .filter(Boolean)
            .join(' · ') || 'Véhicule standard'
        : 'Véhicule standard'
    : params.serviceDetail?.trim() || 'Logement standard';

  const orderRef = doc(db, 'service_orders', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);

  const orderDoc: ServiceOrder = {
    id: orderId,
    clientId: params.clientId,
    clientName: params.clientName.trim() || 'Client Dokya',
    clientPhone: params.clientPhone.trim(),
    neighborhood: cleanNeighborhood,
    address: cleanAddress,
    landmark: cleanLandmark,
    clientLat: params.clientLat,
    clientLng: params.clientLng,
    googleMapsLink,
    location: {
      lat: params.clientLat,
      lng: params.clientLng,
      neighborhood: cleanNeighborhood,
      address: cleanAddress,
      landmark: cleanLandmark,
      googleMapsLink,
      capturedAt: serverTimestamp()
    },
    serviceType: params.serviceType,
    serviceName: effectiveServiceName,
    isUrgent,
    washOption,
    serviceDetail: computedServiceDetail,
    ...(cleanVehiclePlate ? { vehiclePlate: cleanVehiclePlate } : {}),
    ...(cleanVehicleModel ? { vehicleModel: cleanVehicleModel } : {}),
    ...(cleanVehiclePhoto ? { vehiclePhotoBase64: cleanVehiclePhoto } : {}),
    ...(isCarWash
      ? {
          isGroupOrder,
          vehicleCount: orderItemsToCreate.length,
          activeVehicleCount: orderItemsToCreate.length,
          completedVehicleCount: 0,
          standardCount,
          urgentCount,
          estimatedDurationMinutes
        }
      : {}),
    scheduledAt: params.scheduledAt?.trim() || 'Dès que possible',
    ...(params.scheduledDate?.trim() ? { scheduledDate: params.scheduledDate.trim() } : {}),
    ...(params.scheduledTime?.trim() ? { scheduledTime: params.scheduledTime.trim() } : {}),
    totalAmount,
    providerShare: totalProviderShare,
    commissionAmount: totalCommissionAmount,
    status: paidOnline ? 'paid_pending_dispatch' : 'pending',
    hasPaidOnline: paidOnline,
    paymentStatus: paidOnline ? 'paid' : 'unpaid',
    escrowStatus: paidOnline ? 'held' : 'pending',
    payoutDone: false,
    rated: false,
    paymentMethod: params.paymentMethod || 'Wave / Orange Money (après acceptation)',
    paymentRef: params.paymentRef || 'UNPAID_AFTER_ACCEPT',
    ...(paidOnline ? { paidAt: nowIso } : {}),
    providerId: null,
    providerName: null,
    providerPhone: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  try {
    if (paidOnline) {
      const txDoc: HomeServiceTransaction = {
        id: orderId,
        transactionId: orderId,
        orderId,
        type: 'home_service_payout',
        serviceType: params.serviceType,
        serviceName: effectiveServiceName,
        isUrgent,
        washOption,
        totalAmount,
        amount: totalAmount,
        providerShare: totalProviderShare,
        operatorShare: totalProviderShare,
        adminMargin: totalCommissionAmount,
        commissionAmount: totalCommissionAmount,
        providerId: null,
        providerName: null,
        clientId: params.clientId,
        clientName: params.clientName.trim() || 'Client Dokya',
        paymentMethod: params.paymentMethod,
        paymentRef: params.paymentRef,
        paymentGateway: 'Money Fusion',
        status: 'ESCROW_HELD',
        escrowStatus: 'held',
        isProcessed: false,
        paidAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await runTransaction(db, async (tx) => {
        tx.set(orderRef, orderDoc);
        tx.set(txLedgerRef, txDoc);
        orderItemsToCreate.forEach((item) => {
          tx.set(doc(db, 'service_orders', orderId, 'order_items', item.id), item);
        });
      });
    } else {
      const batch = writeBatch(db);
      batch.set(orderRef, orderDoc);
      orderItemsToCreate.forEach((item) => {
        batch.set(doc(db, 'service_orders', orderId, 'order_items', item.id), item);
      });
      await batch.commit();
    }
    return { orderId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `service_orders/${orderId}`);
  }
}

export function subscribeToOrderItems(
  orderId: string,
  onData: (items: ServiceOrderItem[]) => void
): () => void {
  if (!orderId) return () => {};
  const q = query(
    collection(db, 'service_orders', orderId, 'order_items'),
    orderBy('orderIndex', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ServiceOrderItem[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<ServiceOrderItem, 'id'>) }));
      list.sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
      onData(list);
    },
    (err) => console.warn(`[subscribeToOrderItems ${orderId} warn]:`, err)
  );
}

export async function savePendingOrderCheckoutRef(
  orderId: string,
  params: {
    pendingPaymentToken?: string;
    pendingTxId?: string;
    pendingPaymentMethod?: string;
  }
): Promise<void> {
  if (!auth.currentUser) return;
  const cleanToken = String(params.pendingPaymentToken || '').trim();
  const cleanTxId = String(params.pendingTxId || '').trim();
  const cleanMethod = String(params.pendingPaymentMethod || '').trim();
  if (!cleanToken && !cleanTxId) return;

  try {
    await updateDoc(doc(db, 'service_orders', orderId), {
      ...(cleanToken ? { pendingPaymentToken: cleanToken } : {}),
      ...(cleanTxId ? { pendingTxId: cleanTxId } : {}),
      ...(cleanMethod ? { pendingPaymentMethod: cleanMethod } : {}),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[savePendingOrderCheckoutRef warn]:', err);
  }
}

export async function confirmPendingOrderOnlinePayment(
  orderId: string,
  params: { paymentMethod: string; paymentRef: string }
): Promise<void> {
  requireAuthenticatedUser();
  const orderRef = doc(db, 'service_orders', orderId);
  const revenueRef = doc(db, 'platform_revenues', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);
  const nowIso = new Date().toISOString();
  const safePaymentMethod = (params.paymentMethod || '').trim() || 'Mobile Money (Money Fusion)';
  const safePaymentRef =
    params.paymentRef && params.paymentRef.trim().length >= 4
      ? params.paymentRef.trim()
      : `MF-${orderId}`;

  try {
    await runTransaction(db, async (tx) => {
      const [orderSnap, revenueSnap, txLedgerSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(revenueRef),
        tx.get(txLedgerRef)
      ]);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;
      const existingLedger = txLedgerSnap.exists() ? (txLedgerSnap.data() as Partial<HomeServiceTransaction>) : {};
      const isUrgent = Boolean(order.isUrgent) || order.washOption === 'urgent';
      const washOption: 'standard' | 'urgent' = isUrgent ? 'urgent' : 'standard';
      const totalAmount = Math.round(Number(order.totalAmount) || 0);
      const shareAmount = Math.round(Number(order.providerShare) || 0);
      const commissionAmount = Math.round(Number(order.commissionAmount) || 0);
      const ledgerTotal = typeof existingLedger.totalAmount === 'number' ? existingLedger.totalAmount : totalAmount;
      const ledgerShare = typeof existingLedger.providerShare === 'number' ? existingLedger.providerShare : shareAmount;
      const ledgerMargin = typeof existingLedger.adminMargin === 'number' ? existingLedger.adminMargin : commissionAmount;
      const assignedProviderId = typeof order.providerId === 'string' && order.providerId.trim() ? order.providerId.trim() : null;
      const baseTxRecord = {
        id: orderId,
        transactionId: orderId,
        orderId: existingLedger.orderId || orderId,
        type: 'home_service_payout',
        serviceType: order.serviceType,
        serviceName: order.serviceName,
        isUrgent,
        washOption,
        totalAmount: ledgerTotal,
        amount: ledgerTotal,
        providerShare: ledgerShare,
        operatorShare: ledgerShare,
        adminMargin: ledgerMargin,
        commissionAmount: ledgerMargin,
        providerId: assignedProviderId,
        providerName: order.providerName || null,
        clientId: order.clientId,
        clientName: order.clientName || 'Client Dokya',
        paymentMethod: safePaymentMethod,
        paymentRef: safePaymentRef,
        paymentGateway: 'Money Fusion',
        paidAt: nowIso,
        createdAt: existingLedger.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso
      };

      // Idempotent exit only if already paid AND (not yet completed OR payout already released)
      if (
        order.hasPaidOnline === true &&
        order.paymentStatus === 'paid' &&
        (order.status !== 'completed' || order.payoutDone === true)
      ) {
        return;
      }

      if (order.status === 'completed' && order.payoutDone === true) {
        tx.update(orderRef, {
          hasPaidOnline: true,
          paymentStatus: 'paid',
          escrowStatus: 'released',
          paymentMethod: safePaymentMethod,
          paymentRef: safePaymentRef,
          paidAt: nowIso,
          updatedAt: nowIso
        });
        tx.set(txLedgerRef, {
          ...baseTxRecord,
          status: 'SUCCESS',
          escrowStatus: 'released',
          isProcessed: true
        });
        return;
      }

      if (order.status === 'completed' && order.payoutDone !== true) {
        tx.update(orderRef, {
          hasPaidOnline: true,
          paymentStatus: 'paid',
          escrowStatus: 'released',
          payoutDone: true,
          paymentMethod: safePaymentMethod,
          paymentRef: safePaymentRef,
          paidAt: nowIso,
          updatedAt: nowIso
        });

        if (assignedProviderId) {
          const exactShareAmount = typeof order.providerShare === 'number' && Number.isFinite(order.providerShare)
            ? order.providerShare
            : shareAmount;
          tx.update(doc(db, 'users', assignedProviderId), {
            walletBalance: increment(exactShareAmount),
            totalEarned: increment(exactShareAmount),
            lastCreditedOrderId: orderId,
            updatedAt: nowIso
          });
        }

        if (!revenueSnap.exists()) {
          const revenueDoc: PlatformRevenue = {
            id: orderId,
            orderId,
            serviceType: order.serviceType,
            amount: commissionAmount,
            providerId: assignedProviderId,
            createdAt: nowIso
          };
          tx.set(revenueRef, revenueDoc);
        }
        tx.set(txLedgerRef, {
          ...baseTxRecord,
          status: 'SUCCESS',
          escrowStatus: 'released',
          isProcessed: true
        });
        return;
      }

      tx.update(orderRef, {
        hasPaidOnline: true,
        paymentStatus: 'paid',
        escrowStatus: 'held',
        paymentMethod: safePaymentMethod,
        paymentRef: safePaymentRef,
        paidAt: nowIso,
        updatedAt: nowIso
      });
      if (existingLedger.status !== 'SUCCESS') {
        tx.set(txLedgerRef, {
          ...baseTxRecord,
          status: 'ESCROW_HELD',
          escrowStatus: 'held',
          isProcessed: false
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

export function subscribeToClientOrders(clientId: string, onData: (orders: ServiceOrder[]) => void): () => void {
  if (!clientId) return () => {};
  const q = query(collection(db, 'service_orders'), where('clientId', '==', clientId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ServiceOrder[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<ServiceOrder, 'id'>) }));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToClientOrders warn]:', err)
  );
}

// ============================================================================
// PROVIDER DISPATCH & YANGO MISSION WORKFLOW (operator / cleaner)
// ============================================================================
export function subscribeToAvailableProviderOrders(
  serviceType: HomeServiceType,
  onData: (orders: ServiceOrder[]) => void
): () => void {
  const q = query(
    collection(db, 'service_orders'),
    where('serviceType', '==', serviceType),
    where('status', 'in', ['pending', 'paid_pending_dispatch']),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ServiceOrder[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<ServiceOrder, 'id'>) }));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToAvailableProviderOrders warn]:', err)
  );
}

export function subscribeToProviderAssignedOrders(
  providerId: string,
  onData: (orders: ServiceOrder[]) => void
): () => void {
  if (!providerId) return () => {};
  const q = query(collection(db, 'service_orders'), where('providerId', '==', providerId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ServiceOrder[] = [];
      snap.forEach((d) => {
        const raw = d.data() as Omit<ServiceOrder, 'id'>;
        const shouldMaskPii =
          raw.payoutDone === true ||
          raw.status === 'completed' ||
          raw.status === 'cancelled_refunded';
        if (shouldMaskPii) {
          const {
            clientLat: _lat,
            clientLng: _lng,
            clientPhone: _phone,
            address: _addr,
            neighborhood: _nb,
            landmark: _lm,
            googleMapsLink: _gml,
            location: _loc,
            vehiclePlate: _vp,
            vehicleModel: _vm,
            vehiclePhotoBase64: _vphoto,
            beforePhotoUrl: _beforePhoto,
            afterPhotoUrl: _afterPhoto,
            arrivalVideoUrl: _arrivalVideo,
            completionVideoUrl: _completionVideo,
            ...safeOrder
          } = raw as Omit<ServiceOrder, 'id'> & {
            beforePhotoUrl?: string;
            afterPhotoUrl?: string;
            arrivalVideoUrl?: string;
            completionVideoUrl?: string;
          };
          list.push({
            id: d.id,
            ...safeOrder,
            clientPhone: '',
            address: '',
            neighborhood: ''
          });
        } else {
          list.push({ id: d.id, ...raw });
        }
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToProviderAssignedOrders warn]:', err)
  );
}

export async function acceptServiceOrder(
  orderId: string,
  provider: { uid: string; displayName: string; phone: string }
): Promise<void> {
  requireAuthenticatedUser(provider.uid);
  const orderRef = doc(db, 'service_orders', orderId);
  const providerRef = doc(db, 'users', provider.uid);
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const [snap, providerSnap] = await Promise.all([tx.get(orderRef), tx.get(providerRef)]);
      if (!providerSnap.exists()) {
        throw new Error('Profil prestataire introuvable.');
      }
      const providerData = providerSnap.data() as Partial<HomeUserAccount>;
      if (providerData.isSuspended) {
        throw new Error('Votre compte est suspendu : acceptation impossible.');
      }
      if (providerData.role !== 'operator' && providerData.role !== 'cleaner') {
        throw new Error('Seuls les prestataires certifiés peuvent accepter une mission.');
      }
      if (providerData.isCertified !== true) {
        throw new Error('Compte en attente de certification administrative pour accéder aux missions.');
      }
      if (!snap.exists()) throw new Error('Commande introuvable.');
      const data = snap.data() as ServiceOrder;
      if (
        (data.serviceType === 'car_wash' && providerData.role !== 'operator') ||
        (data.serviceType === 'home_cleaning' && providerData.role !== 'cleaner')
      ) {
        throw new Error('Cette mission ne correspond pas à votre rôle de prestataire.');
      }
      if ((data.status !== 'pending' && data.status !== 'paid_pending_dispatch') || data.providerId) {
        throw new Error('Cette mission vient déjà d’être acceptée par un autre prestataire.');
      }
      tx.update(orderRef, {
        status: 'accepted',
        providerId: provider.uid,
        providerName: provider.displayName || 'Prestataire Dokya',
        providerPhone: provider.phone || '',
        acceptedAt: nowIso,
        updatedAt: nowIso
      });
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('mission vient déjà') ||
      msg.includes('en attente de certification') ||
      msg.includes('suspendu') ||
      msg.includes('prestataires certifiés') ||
      msg.includes('ne correspond pas') ||
      msg.includes('introuvable')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ÉTAPE 1 : Le prestataire confirme son arrivée sur place
export async function markProviderArrived(orderId: string): Promise<void> {
  requireAuthenticatedUser();
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'service_orders', orderId), {
      status: 'arrived',
      arrivedAt: nowIso,
      updatedAt: nowIso
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ÉTAPE 2 : Démarrer le service + Chronomètre en direct (+ activation véhicule #1 si commande multi-véhicules)
export async function startProviderService(orderId: string): Promise<void> {
  requireAuthenticatedUser();
  const orderRef = doc(db, 'service_orders', orderId);
  const nowIso = new Date().toISOString();
  try {
    const itemsSnap = await getDocs(
      query(collection(db, 'service_orders', orderId, 'order_items'), orderBy('orderIndex', 'asc'))
    );
    const itemRefs = itemsSnap.docs.map((d) => d.ref);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) throw new Error('Commande introuvable.');
      const order = snap.data() as ServiceOrder;
      if (order.status !== 'arrived') {
        throw new Error('Confirmez d’abord votre arrivée sur place.');
      }

      const itemSnaps = await Promise.all(itemRefs.map((ref) => tx.get(ref)));
      const firstWaitingSnap = itemSnaps.find((s) => {
        if (!s.exists()) return false;
        const d = s.data() as ServiceOrderItem;
        return d.status === 'en_attente';
      });
      const alreadyRunning = itemSnaps.some(
        (s) => s.exists() && (s.data() as ServiceOrderItem).status === 'en_cours'
      );

      tx.update(orderRef, {
        status: 'in_progress',
        startedAt: nowIso,
        updatedAt: nowIso
      });

      if (!alreadyRunning && firstWaitingSnap) {
        tx.update(firstWaitingSnap.ref, {
          status: 'en_cours',
          startedAt: nowIso,
          updatedAt: nowIso
        });
      }
    });
  } catch (err: any) {
    if (err?.message?.includes('arrivée')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ÉTAPE 3 : Clôture finale + arrêt du chronomètre + libération séquestre (commande simple ou fallback)
export async function completeMissionAndReleaseEscrow(
  orderId: string,
  providerId: string
): Promise<{ creditedAmount: number; isPaidOnline: boolean; durationSeconds: number }> {
  requireAuthenticatedUser(providerId);
  const orderRef = doc(db, 'service_orders', orderId);
  const providerRef = doc(db, 'users', providerId);
  const revenueRef = doc(db, 'platform_revenues', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;

      if (order.status !== 'in_progress') {
        throw new Error('La mission doit être en cours pour être clôturée.');
      }
      if (order.providerId !== providerId) {
        throw new Error('Vous n’êtes pas le prestataire assigné à cette mission.');
      }

      const startedMs = order.startedAt ? new Date(order.startedAt).getTime() : NaN;
      const durationSeconds = Number.isFinite(startedMs)
        ? Math.max(0, Math.round((nowMs - startedMs) / 1000))
        : 0;

      const isPaidOnline =
        order.paymentStatus === 'paid' ||
        (order.hasPaidOnline === true &&
          order.paymentStatus !== 'unpaid' &&
          order.paymentStatus !== 'pending');

      if (!isPaidOnline) {
        tx.update(orderRef, {
          status: 'completed',
          paymentStatus: order.paymentStatus === 'pending' ? 'pending' : 'unpaid',
          escrowStatus: 'pending',
          payoutDone: false,
          durationSeconds,
          completedAt: nowIso,
          updatedAt: nowIso
        });
        return { creditedAmount: 0, isPaidOnline: false, durationSeconds };
      }

      const [providerSnap, revenueSnap, txLedgerSnap] = await Promise.all([
        tx.get(providerRef),
        tx.get(revenueRef),
        tx.get(txLedgerRef)
      ]);
      if (!providerSnap.exists()) throw new Error('Compte prestataire introuvable.');
      const pData = providerSnap.data() as Partial<HomeUserAccount>;
      const prevBal = typeof pData.walletBalance === 'number' ? pData.walletBalance : 0;
      const prevEarned = typeof pData.totalEarned === 'number' ? pData.totalEarned : 0;
      const existingLedger = txLedgerSnap.exists() ? (txLedgerSnap.data() as Partial<HomeServiceTransaction>) : {};
      const isUrgent = Boolean(order.isUrgent) || order.washOption === 'urgent';
      const washOption: 'standard' | 'urgent' = isUrgent ? 'urgent' : 'standard';
      const totalAmount = Math.round(Number(order.totalAmount) || 0);
      const shareAmount = Math.round(Number(order.providerShare) || 0);
      const commissionAmount = Math.round(Number(order.commissionAmount) || 0);
      const ledgerTotal = typeof existingLedger.totalAmount === 'number' ? existingLedger.totalAmount : totalAmount;
      const ledgerShare = typeof existingLedger.providerShare === 'number' ? existingLedger.providerShare : shareAmount;
      const ledgerMargin = typeof existingLedger.adminMargin === 'number' ? existingLedger.adminMargin : commissionAmount;

      tx.update(orderRef, {
        status: 'completed',
        paymentStatus: 'paid',
        escrowStatus: 'released',
        payoutDone: true,
        durationSeconds,
        completedAt: nowIso,
        updatedAt: nowIso
      });

      if (pData.lastCreditedOrderId !== orderId) {
        tx.update(providerRef, {
          walletBalance: prevBal + shareAmount,
          totalEarned: prevEarned + shareAmount,
          lastCreditedOrderId: orderId,
          updatedAt: nowIso
        });
      }

      if (!revenueSnap.exists()) {
        const revenueDoc: PlatformRevenue = {
          id: orderId,
          orderId,
          serviceType: order.serviceType,
          amount: commissionAmount,
          providerId,
          createdAt: nowIso
        };
        tx.set(revenueRef, revenueDoc);
      }

      tx.set(txLedgerRef, {
        id: orderId,
        transactionId: orderId,
        orderId: existingLedger.orderId || orderId,
        type: 'home_service_payout',
        serviceType: order.serviceType,
        serviceName: order.serviceName,
        isUrgent,
        washOption,
        totalAmount: ledgerTotal,
        amount: ledgerTotal,
        providerShare: ledgerShare,
        operatorShare: ledgerShare,
        adminMargin: ledgerMargin,
        commissionAmount: ledgerMargin,
        providerId,
        providerName: order.providerName || pData.displayName || 'Prestataire',
        clientId: order.clientId,
        clientName: order.clientName || 'Client Dokya',
        paymentMethod: order.paymentMethod || 'Money Fusion',
        paymentRef: order.paymentRef || orderId,
        paymentGateway: 'Money Fusion',
        status: 'SUCCESS',
        escrowStatus: 'released',
        isProcessed: true,
        paidAt: order.paidAt || nowIso,
        createdAt: existingLedger.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso
      });

      return { creditedAmount: shareAmount, isPaidOnline: true, durationSeconds };
    });
  } catch (err: any) {
    if (
      err?.message?.includes('en cours') ||
      err?.message?.includes('assigné')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ÉTAPE 3 SÉQUENTIELLE : Valider 1 véhicule (avance vers le suivant, ou clôture la commande s'il s'agit du dernier)
export async function completeVehicleItemAndAdvance(params: {
  orderId: string;
  itemId: string;
  providerId: string;
}): Promise<{
  orderCompleted: boolean;
  nextItemId: string | null;
  creditedAmount: number;
  isPaidOnline: boolean;
  durationSeconds: number;
}> {
  const { orderId, itemId, providerId } = params;
  requireAuthenticatedUser(providerId);
  const orderRef = doc(db, 'service_orders', orderId);
  const providerRef = doc(db, 'users', providerId);
  const revenueRef = doc(db, 'platform_revenues', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  try {
    const itemsSnap = await getDocs(
      query(collection(db, 'service_orders', orderId, 'order_items'), orderBy('orderIndex', 'asc'))
    );
    const itemRefs = itemsSnap.docs.map((d) => d.ref);

    return await runTransaction(db, async (tx) => {
      const [orderSnap, ...itemSnaps] = await Promise.all([
        tx.get(orderRef),
        ...itemRefs.map((r) => tx.get(r))
      ]);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;
      if (order.status !== 'in_progress') {
        throw new Error('La mission doit être en cours pour valider ce véhicule.');
      }
      if (order.providerId !== providerId) {
        throw new Error('Vous n’êtes pas le prestataire assigné à cette mission.');
      }

      const items = itemSnaps
        .filter((s) => s.exists())
        .map((s) => ({ ref: s.ref, data: { id: s.id, ...(s.data() as Omit<ServiceOrderItem, 'id'>) } }))
        .sort((a, b) => (a.data.orderIndex || 0) - (b.data.orderIndex || 0));

      const target = items.find((i) => i.data.id === itemId);
      if (!target) throw new Error('Véhicule introuvable dans cette commande.');
      if (target.data.status !== 'en_cours') {
        throw new Error('Ce véhicule n’est pas actuellement en cours de traitement.');
      }

      const nextWaiting = items.find((i) => i.data.id !== itemId && i.data.status === 'en_attente');
      const nextCompletedCount =
        items.filter((i) => i.data.id !== itemId && i.data.status === 'termine').length + 1;

      if (nextWaiting) {
        tx.update(target.ref, {
          status: 'termine',
          completedAt: nowIso,
          updatedAt: nowIso
        });
        tx.update(nextWaiting.ref, {
          status: 'en_cours',
          startedAt: nowIso,
          updatedAt: nowIso
        });
        tx.update(orderRef, {
          completedVehicleCount: nextCompletedCount,
          updatedAt: nowIso
        });
        return {
          orderCompleted: false,
          nextItemId: nextWaiting.data.id,
          creditedAmount: 0,
          isPaidOnline: false,
          durationSeconds: 0
        };
      }

      // Dernier véhicule actif : clôture complète de la commande parente
      const startedMs = order.startedAt ? new Date(order.startedAt).getTime() : NaN;
      const durationSeconds = Number.isFinite(startedMs)
        ? Math.max(0, Math.round((nowMs - startedMs) / 1000))
        : 0;
      const isPaidOnline =
        order.paymentStatus === 'paid' ||
        (order.hasPaidOnline === true &&
          order.paymentStatus !== 'unpaid' &&
          order.paymentStatus !== 'pending');

      if (!isPaidOnline) {
        tx.update(target.ref, {
          status: 'termine',
          completedAt: nowIso,
          updatedAt: nowIso
        });
        tx.update(orderRef, {
          status: 'completed',
          paymentStatus: order.paymentStatus === 'pending' ? 'pending' : 'unpaid',
          escrowStatus: 'pending',
          payoutDone: false,
          completedVehicleCount: nextCompletedCount,
          durationSeconds,
          completedAt: nowIso,
          updatedAt: nowIso
        });
        return {
          orderCompleted: true,
          nextItemId: null,
          creditedAmount: 0,
          isPaidOnline: false,
          durationSeconds
        };
      }

      const [providerSnap, revenueSnap, txLedgerSnap] = await Promise.all([
        tx.get(providerRef),
        tx.get(revenueRef),
        tx.get(txLedgerRef)
      ]);
      if (!providerSnap.exists()) throw new Error('Compte prestataire introuvable.');
      const pData = providerSnap.data() as Partial<HomeUserAccount>;
      const prevBal = typeof pData.walletBalance === 'number' ? pData.walletBalance : 0;
      const prevEarned = typeof pData.totalEarned === 'number' ? pData.totalEarned : 0;
      const existingLedger = txLedgerSnap.exists() ? (txLedgerSnap.data() as Partial<HomeServiceTransaction>) : {};
      const isUrgent = Boolean(order.isUrgent) || order.washOption === 'urgent';
      const washOption: 'standard' | 'urgent' = isUrgent ? 'urgent' : 'standard';
      const totalAmount = Math.round(Number(order.totalAmount) || 0);
      const shareAmount = Math.round(Number(order.providerShare) || 0);
      const commissionAmount = Math.round(Number(order.commissionAmount) || 0);
      const ledgerTotal = typeof existingLedger.totalAmount === 'number' ? existingLedger.totalAmount : totalAmount;
      const ledgerShare = typeof existingLedger.providerShare === 'number' ? existingLedger.providerShare : shareAmount;
      const ledgerMargin = typeof existingLedger.adminMargin === 'number' ? existingLedger.adminMargin : commissionAmount;

      tx.update(target.ref, {
        status: 'termine',
        completedAt: nowIso,
        updatedAt: nowIso
      });

      tx.update(orderRef, {
        status: 'completed',
        paymentStatus: 'paid',
        escrowStatus: 'released',
        payoutDone: true,
        completedVehicleCount: nextCompletedCount,
        durationSeconds,
        completedAt: nowIso,
        updatedAt: nowIso
      });

      if (pData.lastCreditedOrderId !== orderId) {
        tx.update(providerRef, {
          walletBalance: prevBal + shareAmount,
          totalEarned: prevEarned + shareAmount,
          lastCreditedOrderId: orderId,
          updatedAt: nowIso
        });
      }

      if (!revenueSnap.exists()) {
        const revenueDoc: PlatformRevenue = {
          id: orderId,
          orderId,
          serviceType: order.serviceType,
          amount: commissionAmount,
          providerId,
          createdAt: nowIso
        };
        tx.set(revenueRef, revenueDoc);
      }

      tx.set(txLedgerRef, {
        id: orderId,
        transactionId: orderId,
        orderId: existingLedger.orderId || orderId,
        type: 'home_service_payout',
        serviceType: order.serviceType,
        serviceName: order.serviceName,
        isUrgent,
        washOption,
        totalAmount: ledgerTotal,
        amount: ledgerTotal,
        providerShare: ledgerShare,
        operatorShare: ledgerShare,
        adminMargin: ledgerMargin,
        commissionAmount: ledgerMargin,
        providerId,
        providerName: order.providerName || pData.displayName || 'Prestataire',
        clientId: order.clientId,
        clientName: order.clientName || 'Client Dokya',
        paymentMethod: order.paymentMethod || 'Money Fusion',
        paymentRef: order.paymentRef || orderId,
        paymentGateway: 'Money Fusion',
        status: 'SUCCESS',
        escrowStatus: 'released',
        isProcessed: true,
        paidAt: order.paidAt || nowIso,
        createdAt: existingLedger.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso
      });

      return {
        orderCompleted: true,
        nextItemId: null,
        creditedAmount: shareAmount,
        isPaidOnline: true,
        durationSeconds
      };
    });
  } catch (err: any) {
    if (
      err?.message?.includes('en cours') ||
      err?.message?.includes('assigné') ||
      err?.message?.includes('introuvable') ||
      err?.message?.includes('actuellement')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ANNULATION PARTIELLE CLIENT : Annule un véhicule encore "en_attente" et recalcule la commande parente
export async function cancelOrderVehicleItem(params: {
  orderId: string;
  itemId: string;
  clientId: string;
}): Promise<{
  activeVehicleCount: number;
  newTotal: number;
  orderCancelled: boolean;
  orderCompleted: boolean;
}> {
  const { orderId, itemId, clientId } = params;
  requireAuthenticatedUser(clientId);
  const orderRef = doc(db, 'service_orders', orderId);
  const revenueRef = doc(db, 'platform_revenues', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  try {
    const [livePricing, itemsSnap] = await Promise.all([
      getLivePricingConfig(),
      getDocs(query(collection(db, 'service_orders', orderId, 'order_items'), orderBy('orderIndex', 'asc')))
    ]);
    const itemRefs = itemsSnap.docs.map((d) => d.ref);
    const stdPricing = livePricing.car_wash || DEFAULT_PRICING_CONFIG.car_wash;
    const urgPricing = livePricing.car_wash_urgent || URGENT_CAR_WASH_DEFAULT;

    return await runTransaction(db, async (tx) => {
      const [orderSnap, ...itemSnaps] = await Promise.all([
        tx.get(orderRef),
        ...itemRefs.map((r) => tx.get(r))
      ]);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;
      if (order.clientId !== clientId) {
        throw new Error('Vous ne pouvez modifier que vos propres commandes.');
      }
      if (order.serviceType !== 'car_wash') {
        throw new Error('L’annulation partielle concerne uniquement les commandes de lavage auto.');
      }
      if (!['pending', 'paid_pending_dispatch', 'accepted', 'arrived', 'in_progress'].includes(order.status)) {
        throw new Error('Cette commande ne peut plus être modifiée.');
      }

      const items = itemSnaps
        .filter((s) => s.exists())
        .map((s) => ({ ref: s.ref, data: { id: s.id, ...(s.data() as Omit<ServiceOrderItem, 'id'>) } }))
        .sort((a, b) => (a.data.orderIndex || 0) - (b.data.orderIndex || 0));

      const target = items.find((i) => i.data.id === itemId);
      if (!target) throw new Error('Véhicule introuvable.');
      if (target.data.status !== 'en_attente') {
        throw new Error('Ce véhicule est déjà en cours de lavage ou terminé et ne peut plus être annulé.');
      }

      const remaining = items.filter((i) => i.data.id !== itemId && i.data.status !== 'annule');
      const nextStdCount = remaining.filter((i) => !i.data.isUrgent).length;
      const nextUrgCount = remaining.filter((i) => i.data.isUrgent).length;
      const activeVehicleCount = remaining.length;
      const completedCount = remaining.filter((i) => i.data.status === 'termine').length;

      const newTotal = nextStdCount * stdPricing.clientPrice + nextUrgCount * urgPricing.clientPrice;
      const newShare = nextStdCount * stdPricing.providerShare + nextUrgCount * urgPricing.providerShare;
      const newComm = nextStdCount * stdPricing.commissionAmount + nextUrgCount * urgPricing.commissionAmount;
      const newEstMinutes = nextStdCount * STANDARD_WASH_MINUTES + nextUrgCount * URGENT_WASH_MINUTES;

      const isPaidOnline =
        order.paymentStatus === 'paid' ||
        (order.hasPaidOnline === true &&
          order.paymentStatus !== 'unpaid' &&
          order.paymentStatus !== 'pending');

      const nextIsUrgent = nextUrgCount > 0 && nextStdCount === 0;
      const nextWashOption: 'standard' | 'urgent' = nextIsUrgent ? 'urgent' : 'standard';
      const nextServiceName =
        activeVehicleCount === 0
          ? 'Lavage Auto (Annulé)'
          : activeVehicleCount >= 2
            ? `Lavage Auto Groupé (${activeVehicleCount} véhicules)`
            : nextIsUrgent
              ? 'Lavage Auto Urgent ⚡'
              : SERVICE_CATALOG.car_wash.name;
      const firstRemaining = remaining[0]?.data;
      const nextServiceDetail =
        activeVehicleCount === 0
          ? 'Tous les véhicules annulés'
          : activeVehicleCount >= 2
            ? `${activeVehicleCount} véhicules (${[
                nextStdCount > 0 ? `${nextStdCount} Standard` : '',
                nextUrgCount > 0 ? `${nextUrgCount} Urgent` : ''
              ]
                .filter(Boolean)
                .join(' · ')})`
            : [firstRemaining?.vehicleType, firstRemaining?.vehicleModel, firstRemaining?.vehicleColor]
                .filter(Boolean)
                .join(' · ') || 'Véhicule standard';

      // Subcase 2: Zero active vehicles remaining -> Cancel parent order
      if (activeVehicleCount === 0) {
        tx.update(target.ref, {
          status: 'annule',
          cancelledAt: nowIso,
          updatedAt: nowIso
        });
        tx.update(orderRef, {
          activeVehicleCount: 0,
          standardCount: 0,
          urgentCount: 0,
          isGroupOrder: false,
          totalAmount: 0,
          providerShare: 0,
          commissionAmount: 0,
          estimatedDurationMinutes: 0,
          serviceName: nextServiceName,
          serviceDetail: nextServiceDetail,
          isUrgent: false,
          washOption: 'standard',
          pendingPaymentToken: '',
          pendingTxId: '',
          pendingPaymentMethod: '',
          status: 'cancelled_refunded',
          paymentStatus: isPaidOnline ? 'refunded' : (order.paymentStatus || 'unpaid'),
          escrowStatus: isPaidOnline ? 'refunded' : 'pending',
          refundReason: 'Tous les véhicules annulés par le client',
          refundedAt: nowIso,
          updatedAt: nowIso
        });
        return {
          activeVehicleCount: 0,
          newTotal: 0,
          orderCancelled: true,
          orderCompleted: false
        };
      }

      // Subcase 3: In-progress order where cancelling this unstarted item leaves all remaining vehicles completed
      const shouldCompleteOrder =
        order.status === 'in_progress' &&
        activeVehicleCount === completedCount &&
        completedCount > 0;

      if (shouldCompleteOrder) {
        const startedMs = order.startedAt ? new Date(order.startedAt).getTime() : NaN;
        const durationSeconds = Number.isFinite(startedMs)
          ? Math.max(0, Math.round((nowMs - startedMs) / 1000))
          : 0;
        const assignedProviderId =
          typeof order.providerId === 'string' && order.providerId.trim() ? order.providerId.trim() : null;

        let pData: Partial<HomeUserAccount> | null = null;
        let revenueExists = false;
        if (isPaidOnline) {
          const [providerSnap, revenueSnap] = await Promise.all([
            assignedProviderId ? tx.get(doc(db, 'users', assignedProviderId)) : Promise.resolve(null),
            tx.get(revenueRef)
          ]);
          pData = providerSnap?.exists() ? (providerSnap.data() as Partial<HomeUserAccount>) : null;
          revenueExists = revenueSnap.exists();
        }

        tx.update(target.ref, {
          status: 'annule',
          cancelledAt: nowIso,
          updatedAt: nowIso
        });
        tx.update(orderRef, {
          activeVehicleCount,
          standardCount: nextStdCount,
          urgentCount: nextUrgCount,
          isGroupOrder: activeVehicleCount >= 2,
          totalAmount: newTotal,
          providerShare: newShare,
          commissionAmount: newComm,
          estimatedDurationMinutes: newEstMinutes,
          serviceName: nextServiceName,
          serviceDetail: nextServiceDetail,
          isUrgent: nextIsUrgent,
          washOption: nextWashOption,
          pendingPaymentToken: '',
          pendingTxId: '',
          pendingPaymentMethod: '',
          status: 'completed',
          durationSeconds,
          completedAt: nowIso,
          ...(isPaidOnline
            ? { paymentStatus: 'paid', escrowStatus: 'released', payoutDone: true }
            : {
                paymentStatus: order.paymentStatus === 'pending' ? 'pending' : 'unpaid',
                escrowStatus: 'pending',
                payoutDone: false
              }),
          updatedAt: nowIso
        });

        if (isPaidOnline) {
          if (assignedProviderId && pData && pData.lastCreditedOrderId !== orderId) {
            const prevBal = typeof pData.walletBalance === 'number' ? pData.walletBalance : 0;
            const prevEarned = typeof pData.totalEarned === 'number' ? pData.totalEarned : 0;
            tx.update(doc(db, 'users', assignedProviderId), {
              walletBalance: prevBal + newShare,
              totalEarned: prevEarned + newShare,
              lastCreditedOrderId: orderId,
              updatedAt: nowIso
            });
          }
          if (!revenueExists) {
            tx.set(revenueRef, {
              id: orderId,
              orderId,
              serviceType: order.serviceType,
              amount: newComm,
              providerId: assignedProviderId,
              createdAt: nowIso
            });
          }
          tx.set(txLedgerRef, {
            id: orderId,
            transactionId: orderId,
            orderId,
            type: 'home_service_payout',
            serviceType: order.serviceType,
            serviceName: nextServiceName,
            isUrgent: nextIsUrgent,
            washOption: nextWashOption,
            totalAmount: newTotal,
            amount: newTotal,
            providerShare: newShare,
            operatorShare: newShare,
            adminMargin: newComm,
            commissionAmount: newComm,
            providerId: assignedProviderId,
            providerName: order.providerName || pData?.displayName || null,
            clientId: order.clientId,
            clientName: order.clientName || 'Client Dokya',
            paymentMethod: order.paymentMethod || 'Money Fusion',
            paymentRef: order.paymentRef || orderId,
            paymentGateway: 'Money Fusion',
            status: 'SUCCESS',
            escrowStatus: 'released',
            isProcessed: true,
            paidAt: order.paidAt || nowIso,
            createdAt: order.createdAt || nowIso,
            updatedAt: nowIso
          });
        }

        return {
          activeVehicleCount,
          newTotal,
          orderCancelled: false,
          orderCompleted: true
        };
      }

      // Subcase 1: Parent stays active with updated counts & exact summed total
      tx.update(target.ref, {
        status: 'annule',
        cancelledAt: nowIso,
        updatedAt: nowIso
      });
      tx.update(orderRef, {
        activeVehicleCount,
        standardCount: nextStdCount,
        urgentCount: nextUrgCount,
        isGroupOrder: activeVehicleCount >= 2,
        totalAmount: newTotal,
        providerShare: newShare,
        commissionAmount: newComm,
        estimatedDurationMinutes: newEstMinutes,
        serviceName: nextServiceName,
        serviceDetail: nextServiceDetail,
        isUrgent: nextIsUrgent,
        washOption: nextWashOption,
        pendingPaymentToken: '',
        pendingTxId: '',
        pendingPaymentMethod: '',
        updatedAt: nowIso
      });

      return {
        activeVehicleCount,
        newTotal,
        orderCancelled: false,
        orderCompleted: false
      };
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('introuvable') ||
      msg.includes('propres commandes') ||
      msg.includes('déjà en cours') ||
      msg.includes('modifiée') ||
      msg.includes('lavage auto')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

// ============================================================================
// CLIENT STAR RATING & REVIEW SUBMISSION (1..5 STARS + BADGES)
// ============================================================================
export async function submitOrderRating(params: {
  orderId: string;
  clientId: string;
  rating: number;
  reviewTags: string[];
}): Promise<{ averageRating: number | null; totalReviews: number }> {
  requireAuthenticatedUser(params.clientId);
  const safeRating = Math.round(Number(params.rating) || 0);
  if (safeRating < 1 || safeRating > 5) {
    throw new Error('Veuillez sélectionner une note entre 1 et 5 étoiles.');
  }
  const cleanTags = Array.from(
    new Set(
      (params.reviewTags || [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 5);

  const orderRef = doc(db, 'service_orders', params.orderId);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;

      if (order.clientId !== params.clientId) {
        throw new Error('Vous ne pouvez noter que vos propres réservations.');
      }
      if (order.status !== 'completed') {
        throw new Error('La prestation doit être terminée avant d’envoyer votre avis.');
      }
      if (order.rated === true) {
        throw new Error('Vous avez déjà envoyé un avis pour cette prestation.');
      }

      let nextAverage: number | null = null;
      let nextTotalReviews = 0;

      if (order.providerId) {
        // Read non-PII provider_ratings summary (clients cannot read users/{providerId} due to PII isolation)
        const ratingSummaryRef = doc(db, 'provider_ratings', order.providerId);
        const ratingSummarySnap = await tx.get(ratingSummaryRef);
        const rData = ratingSummarySnap.exists()
          ? (ratingSummarySnap.data() as Record<string, any>)
          : {};
        const prevTotal =
          typeof rData.totalReviews === 'number' && Number.isFinite(rData.totalReviews) && rData.totalReviews >= 0
            ? rData.totalReviews
            : 0;
        const prevSum =
          typeof rData.ratingSum === 'number' && Number.isFinite(rData.ratingSum) && rData.ratingSum >= 0
            ? rData.ratingSum
            : 0;

        nextTotalReviews = prevTotal + 1;
        const nextSum = prevSum + safeRating;
        nextAverage = Math.round((nextSum / nextTotalReviews) * 10) / 10;

        tx.set(ratingSummaryRef, {
          providerId: order.providerId,
          averageRating: nextAverage,
          totalReviews: nextTotalReviews,
          ratingSum: nextSum,
          lastRatedOrderId: params.orderId,
          updatedAt: nowIso
        });

        tx.update(doc(db, 'users', order.providerId), {
          averageRating: nextAverage,
          totalReviews: increment(1),
          ratingSum: increment(safeRating),
          lastRatedOrderId: params.orderId,
          updatedAt: nowIso
        });
      }

      tx.update(orderRef, {
        rating: safeRating,
        reviewTags: cleanTags,
        rated: true,
        ratedAt: nowIso,
        updatedAt: nowIso
      });

      return { averageRating: nextAverage, totalReviews: nextTotalReviews };
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('étoiles') ||
      msg.includes('propres réservations') ||
      msg.includes('terminée') ||
      msg.includes('déjà envoyé')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${params.orderId}`);
  }
}

// ============================================================================
// PROVIDER WITHDRAWAL REQUESTS (MINIMUM 1 000 FCFA)
// ============================================================================
export async function submitWithdrawalRequest(params: {
  providerId: string;
  providerName: string;
  providerRole: 'operator' | 'cleaner';
  amount: number;
  paymentMethod: WithdrawalMethod;
  destination: string;
  secretPin: string;
}): Promise<string> {
  requireAuthenticatedUser(params.providerId);
  const numericAmount = Math.round(Number(params.amount) || 0);
  if (numericAmount < 1000) {
    throw new Error('Le montant minimum de retrait est de 1 000 FCFA.');
  }
  const cleanDest = params.destination.trim();
  if (cleanDest.length < 4) {
    throw new Error('Veuillez saisir un numéro ou une adresse de réception valide.');
  }
  if (!isValidSecretPin(params.secretPin)) {
    throw new Error('Veuillez saisir votre code secret de sécurité à 4 chiffres.');
  }

  const submittedPinHash = await hashSecretPin(params.providerId, params.secretPin);
  const withdrawalId = `RET-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const nowIso = new Date().toISOString();
  const userRef = doc(db, 'users', params.providerId);
  const withdrawalRef = doc(db, 'withdrawal_requests', withdrawalId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Compte introuvable.');
      const uData = userSnap.data() as Partial<HomeUserAccount> & { secretPin?: string };
      if (uData.isSuspended) {
        throw new Error('Votre compte est suspendu. Retrait impossible.');
      }
      if (!uData.secretPin) {
        throw new Error('Veuillez d’abord configurer votre code secret à 4 chiffres dans votre profil.');
      }
      if (uData.secretPin !== submittedPinHash) {
        throw new Error('Code secret à 4 chiffres incorrect.');
      }
      const prevBal = typeof uData.walletBalance === 'number' ? uData.walletBalance : 0;
      if (prevBal < 1000 || numericAmount > prevBal) {
        throw new Error(`Solde insuffisant (${prevBal.toLocaleString('fr-FR')} FCFA disponible).`);
      }

      tx.update(userRef, {
        walletBalance: prevBal - numericAmount,
        lastWithdrawalId: withdrawalId,
        updatedAt: nowIso
      });

      const reqDoc: WithdrawalRequest = {
        id: withdrawalId,
        providerId: params.providerId,
        providerName: params.providerName || uData.displayName || 'Prestataire',
        providerRole: params.providerRole,
        amount: numericAmount,
        paymentMethod: params.paymentMethod,
        destination: cleanDest,
        submittedPinHash,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      tx.set(withdrawalRef, reqDoc);
    });
    return withdrawalId;
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('Solde insuffisant') ||
      msg.includes('suspendu') ||
      msg.includes('Code secret')
    ) {
      throw err;
    }
    if (msg.includes('permission-denied') || err?.code === 'permission-denied') {
      throw new Error('Code secret à 4 chiffres incorrect. Retrait refusé.');
    }
    handleFirestoreError(err, OperationType.WRITE, `withdrawal_requests/${withdrawalId}`);
  }
}

export function subscribeToProviderWithdrawals(
  providerId: string,
  onData: (items: WithdrawalRequest[]) => void
): () => void {
  if (!providerId) return () => {};
  const q = query(collection(db, 'withdrawal_requests'), where('providerId', '==', providerId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: WithdrawalRequest[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToProviderWithdrawals warn]:', err)
  );
}

// ============================================================================
// ADMIN REALTIME SUBSCRIPTIONS & CONTROL ACTIONS
// ============================================================================
export function subscribeToAllUsers(onData: (users: HomeUserAccount[]) => void): () => void {
  const q = query(collection(db, 'users'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const list: HomeUserAccount[] = [];
      snap.forEach((d) => {
        const data = d.data() as Partial<HomeUserAccount>;
        const rawRole = data.role;
        const role: HomeServiceRole = isValidHomeRole(rawRole) ? rawRole : 'client';
        if (role === 'admin') return;
        list.push({
          uid: d.id,
          email: data.email || '',
          fullName: data.fullName || data.displayName || 'Utilisateur Dokya',
          displayName: data.fullName || data.displayName || 'Utilisateur Dokya',
          phoneNumber: data.phoneNumber || data.phone || '',
          phone: data.phoneNumber || data.phone || '',
          role,
          hasSecretPin: Boolean((data as any).secretPin || data.hasSecretPin),
          isOnline: Boolean(data.isOnline),
          isAvailable: typeof data.isAvailable === 'boolean' ? data.isAvailable : Boolean(data.isOnline),
          currentNeighborhood: typeof data.currentNeighborhood === 'string' ? data.currentNeighborhood : '',
          lastLocation: data.lastLocation,
          isApproved: Boolean(data.isApproved),
          isCertified: Boolean(data.isCertified),
          isSuspended: Boolean(data.isSuspended),
          walletBalance: typeof data.walletBalance === 'number' ? data.walletBalance : 0,
          totalEarned: typeof data.totalEarned === 'number' ? data.totalEarned : 0,
          averageRating: typeof data.averageRating === 'number' ? data.averageRating : undefined,
          totalReviews: typeof data.totalReviews === 'number' ? data.totalReviews : 0,
          ratingSum: typeof data.ratingSum === 'number' ? data.ratingSum : 0,
          referralCode: data.referralCode,
          vehiclePlate: typeof data.vehiclePlate === 'string' ? data.vehiclePlate : undefined,
          vehicleModel: typeof data.vehicleModel === 'string' ? data.vehicleModel : undefined,
          vehiclePhotoBase64: typeof data.vehiclePhotoBase64 === 'string' ? data.vehiclePhotoBase64 : undefined,
          createdAt: toIsoDate(data.createdAt, new Date().toISOString()),
          updatedAt: toIsoDate(data.updatedAt, new Date().toISOString())
        });
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToAllUsers warn]:', err)
  );
}

export function subscribeToAllProviders(onData: (providers: HomeUserAccount[]) => void): () => void {
  const q = query(collection(db, 'users'), where('role', 'in', ['operator', 'cleaner']));
  return onSnapshot(
    q,
    (snap) => {
      const list: HomeUserAccount[] = [];
      snap.forEach((d) => {
        const data = d.data() as Partial<HomeUserAccount>;
        list.push({
          uid: d.id,
          email: data.email || '',
          fullName: data.fullName || data.displayName || 'Prestataire',
          displayName: data.fullName || data.displayName || 'Prestataire',
          phoneNumber: data.phoneNumber || data.phone || '',
          phone: data.phoneNumber || data.phone || '',
          role: (data.role as HomeServiceRole) || 'operator',
          hasSecretPin: Boolean((data as any).secretPin || data.hasSecretPin),
          isOnline: Boolean(data.isOnline),
          isAvailable: typeof data.isAvailable === 'boolean' ? data.isAvailable : Boolean(data.isOnline),
          currentNeighborhood: typeof data.currentNeighborhood === 'string' ? data.currentNeighborhood : '',
          lastLocation: data.lastLocation,
          isApproved: Boolean(data.isApproved),
          isCertified: Boolean(data.isCertified),
          isSuspended: Boolean(data.isSuspended),
          walletBalance: typeof data.walletBalance === 'number' ? data.walletBalance : 0,
          totalEarned: typeof data.totalEarned === 'number' ? data.totalEarned : 0,
          averageRating: typeof data.averageRating === 'number' ? data.averageRating : undefined,
          totalReviews: typeof data.totalReviews === 'number' ? data.totalReviews : 0,
          ratingSum: typeof data.ratingSum === 'number' ? data.ratingSum : 0,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString()
        });
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToAllProviders warn]:', err)
  );
}

export function subscribeToAllOrders(onData: (orders: ServiceOrder[]) => void): () => void {
  const q = query(collection(db, 'service_orders'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const nowIso = new Date().toISOString();
      const list: ServiceOrder[] = [];
      snap.forEach((d) => {
        const raw = d.data() as Record<string, any>;
        list.push({
          ...(raw as Omit<ServiceOrder, 'id'>),
          id: d.id,
          createdAt: toIsoDate(raw.createdAt, nowIso),
          updatedAt: toIsoDate(raw.updatedAt, nowIso)
        });
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToAllOrders warn]:', err)
  );
}

export function subscribeToAllWithdrawals(onData: (withdrawals: WithdrawalRequest[]) => void): () => void {
  const q = query(collection(db, 'withdrawal_requests'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: WithdrawalRequest[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }));
      onData(list);
    },
    (err) => console.warn('[subscribeToAllWithdrawals warn]:', err)
  );
}

export function subscribeToPlatformRevenues(onData: (revenues: PlatformRevenue[]) => void): () => void {
  const q = query(collection(db, 'platform_revenues'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: PlatformRevenue[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<PlatformRevenue, 'id'>) }));
      onData(list);
    },
    (err) => console.warn('[subscribeToPlatformRevenues warn]:', err)
  );
}

export function subscribeToTransactions(
  onData: (transactions: HomeServiceTransaction[]) => void
): () => void {
  const q = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: HomeServiceTransaction[] = [];
      snap.forEach((d) =>
        list.push({ id: d.id, ...(d.data() as Omit<HomeServiceTransaction, 'id'>) })
      );
      onData(list);
    },
    (err) => console.warn('[subscribeToTransactions warn]:', err)
  );
}

export async function adminToggleProviderCertification(
  providerId: string,
  isCertified: boolean
): Promise<void> {
  requireAdminUser();
  try {
    await updateDoc(doc(db, 'users', providerId), {
      isCertified,
      isApproved: isCertified,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${providerId}`);
  }
}

export async function adminToggleProviderApproval(providerId: string, isApproved: boolean): Promise<void> {
  return adminToggleProviderCertification(providerId, isApproved);
}

export async function adminToggleProviderSuspension(providerId: string, isSuspended: boolean): Promise<void> {
  requireAdminUser();
  try {
    await updateDoc(doc(db, 'users', providerId), {
      isSuspended,
      ...(isSuspended ? { isOnline: false, isAvailable: false } : {}),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${providerId}`);
  }
}

export async function adminAdjustProviderBalance(params: {
  providerId: string;
  amount: number;
  type: 'credit' | 'debit';
  reason: string;
  adminEmail: string;
}): Promise<number> {
  requireAdminUser();
  const delta = Math.abs(Math.round(Number(params.amount) || 0));
  if (delta <= 0) throw new Error('Le montant doit être supérieur à 0 FCFA.');

  const userRef = doc(db, 'users', params.providerId);
  const adjId = `ADJ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const adjRef = doc(db, 'wallet_adjustments', adjId);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Prestataire introuvable.');
      const prevBal = Number(userSnap.data().walletBalance || 0);
      const nextBal = params.type === 'credit' ? prevBal + delta : Math.max(0, prevBal - delta);

      tx.update(userRef, {
        walletBalance: nextBal,
        updatedAt: nowIso
      });
      tx.set(adjRef, {
        id: adjId,
        providerId: params.providerId,
        amount: delta,
        type: params.type,
        reason: params.reason.trim() || 'Ajustement manuel administrateur',
        adminEmail: params.adminEmail,
        createdAt: nowIso
      });
      return nextBal;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.providerId}`);
  }
}

export async function adminMarkWithdrawalPaid(withdrawalId: string, adminEmail: string): Promise<void> {
  requireAdminUser();
  const ref = doc(db, 'withdrawal_requests', withdrawalId);
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Demande introuvable.');
      if (snap.data().status !== 'pending') throw new Error('Cette demande a déjà été traitée.');
      tx.update(ref, {
        status: 'paid',
        paidAt: nowIso,
        processedBy: adminEmail,
        updatedAt: nowIso
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `withdrawal_requests/${withdrawalId}`);
  }
}

export async function adminRejectWithdrawalAndRefund(
  withdrawalId: string,
  adminEmail: string,
  reason = 'Demande rejetée par l’administrateur'
): Promise<void> {
  requireAdminUser();
  const wRef = doc(db, 'withdrawal_requests', withdrawalId);
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(wRef);
      if (!wSnap.exists()) throw new Error('Demande introuvable.');
      const wData = wSnap.data() as WithdrawalRequest;
      if (wData.status !== 'pending') throw new Error('Cette demande a déjà été traitée.');

      const userRef = doc(db, 'users', wData.providerId);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Compte prestataire introuvable.');
      const prevBal = Number(userSnap.data().walletBalance || 0);

      tx.update(wRef, {
        status: 'rejected',
        rejectedAt: nowIso,
        processedBy: adminEmail,
        adminNote: reason,
        updatedAt: nowIso
      });

      tx.update(userRef, {
        walletBalance: prevBal + wData.amount,
        updatedAt: nowIso
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `withdrawal_requests/${withdrawalId}`);
  }
}

export async function adminDeleteUserAccount(userId: string): Promise<void> {
  requireAdminUser();
  if (!userId) throw new Error('Identifiant utilisateur invalide.');
  if (auth.currentUser?.uid === userId) {
    throw new Error('Impossible de supprimer votre propre compte administrateur.');
  }
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
  }
}

export async function adminForceValidateOrder(orderId: string, adminEmail: string): Promise<void> {
  requireAdminUser();
  const orderRef = doc(db, 'service_orders', orderId);
  const revenueRef = doc(db, 'platform_revenues', orderId);
  const txLedgerRef = doc(db, 'transactions', orderId);
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const [orderSnap, revenueSnap, txLedgerSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(revenueRef),
        tx.get(txLedgerRef)
      ]);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;
      if (order.status === 'completed' || order.status === 'cancelled_refunded') {
        throw new Error('Cette commande est déjà clôturée.');
      }

      let providerSnap = null;
      let providerRef = null;
      if (order.providerId) {
        providerRef = doc(db, 'users', order.providerId);
        providerSnap = await tx.get(providerRef);
      }

      const existingLedger = txLedgerSnap.exists() ? (txLedgerSnap.data() as Partial<HomeServiceTransaction>) : {};
      const isUrgent = Boolean(order.isUrgent) || order.washOption === 'urgent';
      const washOption: 'standard' | 'urgent' = isUrgent ? 'urgent' : 'standard';
      const totalAmount = Math.round(Number(order.totalAmount) || 0);
      const shareAmount = Math.round(Number(order.providerShare) || 0);
      const commissionAmount = Math.round(Number(order.commissionAmount) || 0);

      tx.update(orderRef, {
        status: 'completed',
        hasPaidOnline: true,
        paymentStatus: 'paid',
        escrowStatus: 'released',
        payoutDone: true,
        forceValidatedByAdmin: true,
        completedAt: nowIso,
        updatedAt: nowIso
      });

      if (providerRef && providerSnap && providerSnap.exists()) {
        const pData = providerSnap.data() as Partial<HomeUserAccount>;
        if (pData.lastCreditedOrderId !== orderId) {
          const prevBal = Number(pData.walletBalance || 0);
          const prevEarned = Number(pData.totalEarned || 0);
          tx.update(providerRef, {
            walletBalance: prevBal + shareAmount,
            totalEarned: prevEarned + shareAmount,
            lastCreditedOrderId: orderId,
            updatedAt: nowIso
          });
        }
      }

      if (!revenueSnap.exists()) {
        tx.set(revenueRef, {
          id: orderId,
          orderId,
          serviceType: order.serviceType,
          amount: commissionAmount,
          providerId: order.providerId || null,
          forcedByAdmin: adminEmail,
          createdAt: nowIso
        });
      }

      tx.set(txLedgerRef, {
        id: orderId,
        transactionId: orderId,
        orderId,
        type: 'home_service_payout',
        serviceType: order.serviceType,
        serviceName: order.serviceName,
        isUrgent,
        washOption,
        totalAmount,
        amount: totalAmount,
        providerShare: shareAmount,
        operatorShare: shareAmount,
        adminMargin: commissionAmount,
        commissionAmount,
        providerId: order.providerId || null,
        providerName: order.providerName || null,
        clientId: order.clientId,
        clientName: order.clientName || 'Client Dokya',
        paymentMethod: order.paymentMethod || 'Validation Admin',
        paymentRef: order.paymentRef || orderId,
        paymentGateway: 'Admin Validation',
        status: 'SUCCESS',
        escrowStatus: 'released',
        isProcessed: true,
        paidAt: order.paidAt || nowIso,
        createdAt: existingLedger.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

export async function adminCancelAndRefundOrder(
  orderId: string,
  adminEmail: string,
  reason = 'Annulation et remboursement par l’administrateur'
): Promise<void> {
  requireAdminUser();
  const orderRef = doc(db, 'service_orders', orderId);
  const nowIso = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      const order = orderSnap.data() as ServiceOrder;
      if (order.status === 'completed' || order.status === 'cancelled_refunded') {
        throw new Error('Impossible d’annuler une commande déjà finalisée.');
      }

      tx.update(orderRef, {
        status: 'cancelled_refunded',
        escrowStatus: 'refunded',
        paymentStatus: 'refunded',
        refundedAt: nowIso,
        refundReason: `${reason} (${adminEmail})`,
        updatedAt: nowIso
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${orderId}`);
  }
}

export async function adminAssignOrderToProvider(params: {
  orderId: string;
  providerId: string;
  adminEmail: string;
}): Promise<{ providerName: string }> {
  requireAdminUser();
  const orderRef = doc(db, 'service_orders', params.orderId);
  const providerRef = doc(db, 'users', params.providerId);
  const txLedgerRef = doc(db, 'transactions', params.orderId);
  const nowIso = new Date().toISOString();
  const alertId = `ALERT-ASSIGN-${params.orderId}-${Date.now()}`;
  const alertRef = doc(db, 'provider_alerts', alertId);

  try {
    return await runTransaction(db, async (tx) => {
      const [orderSnap, providerSnap, txSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(providerRef),
        tx.get(txLedgerRef)
      ]);

      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      if (!providerSnap.exists()) throw new Error('Prestataire introuvable.');

      const order = orderSnap.data() as ServiceOrder;
      const provider = providerSnap.data() as Partial<HomeUserAccount>;

      if (order.status !== 'pending' && order.status !== 'paid_pending_dispatch') {
        throw new Error('Cette commande a déjà été assignée. Utilisez la réaffectation.');
      }
      if (provider.isSuspended) {
        throw new Error('Impossible d’assigner une mission à un prestataire suspendu.');
      }
      if (provider.isCertified !== true) {
        throw new Error('Seuls les prestataires certifiés peuvent recevoir des missions.');
      }
      const expectedRole = order.serviceType === 'car_wash' ? 'operator' : 'cleaner';
      if (provider.role !== expectedRole) {
        throw new Error('Ce prestataire ne correspond pas au type de service de cette commande.');
      }

      const resolvedName = provider.displayName || provider.fullName || 'Prestataire Dokya';
      const resolvedPhone = provider.phone || provider.phoneNumber || '';

      tx.update(orderRef, {
        status: 'accepted',
        providerId: params.providerId,
        providerName: resolvedName,
        providerPhone: resolvedPhone,
        acceptedAt: nowIso,
        assignedByAdmin: true,
        updatedAt: nowIso
      });

      if (txSnap.exists()) {
        tx.update(txLedgerRef, {
          providerId: params.providerId,
          providerName: resolvedName,
          updatedAt: nowIso
        });
      }

      const alertDoc: ProviderAdminAlert = {
        id: alertId,
        providerId: params.providerId,
        orderId: params.orderId,
        type: 'admin_assigned',
        title: 'Nouvelle mission attribuée par l’administrateur',
        message: `L’administrateur vous a assigné la mission ${order.serviceName} à ${order.neighborhood} (+${Math.round(Number(order.providerShare) || 0).toLocaleString('fr-FR')} FCFA).`,
        serviceName: order.serviceName,
        neighborhood: order.neighborhood,
        providerShare: Number(order.providerShare) || 0,
        read: false,
        createdAt: nowIso
      };
      tx.set(alertRef, alertDoc);

      return { providerName: resolvedName };
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('Commande introuvable') ||
      msg.includes('Prestataire introuvable') ||
      msg.includes('déjà été assignée') ||
      msg.includes('suspendu') ||
      msg.includes('certifiés') ||
      msg.includes('ne correspond pas')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${params.orderId}`);
  }
}

export async function adminReassignOrderProvider(params: {
  orderId: string;
  newProviderId: string;
  adminEmail: string;
}): Promise<{ newProviderName: string; previousProviderName: string | null }> {
  requireAdminUser();
  const orderRef = doc(db, 'service_orders', params.orderId);
  const newProviderRef = doc(db, 'users', params.newProviderId);
  const txLedgerRef = doc(db, 'transactions', params.orderId);
  const nowIso = new Date().toISOString();
  const stamp = Date.now();
  const newAlertId = `ALERT-REASSIGN-IN-${params.orderId}-${stamp}`;
  const oldAlertId = `ALERT-REASSIGN-OUT-${params.orderId}-${stamp}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [orderSnap, newProviderSnap, txSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(newProviderRef),
        tx.get(txLedgerRef)
      ]);

      if (!orderSnap.exists()) throw new Error('Commande introuvable.');
      if (!newProviderSnap.exists()) throw new Error('Nouveau prestataire introuvable.');

      const order = orderSnap.data() as ServiceOrder;
      const newProvider = newProviderSnap.data() as Partial<HomeUserAccount>;

      if (
        order.status !== 'accepted' &&
        order.status !== 'arrived' &&
        order.status !== 'in_progress'
      ) {
        throw new Error('Seules les missions non clôturées déjà assignées peuvent être réaffectées.');
      }

      const oldProviderId = order.providerId;
      const oldProviderName = order.providerName || null;
      if (oldProviderId === params.newProviderId) {
        throw new Error('Ce prestataire est déjà assigné à cette mission.');
      }
      if (newProvider.isSuspended) {
        throw new Error('Impossible de réaffecter à un prestataire suspendu.');
      }
      if (newProvider.isCertified !== true) {
        throw new Error('Seuls les prestataires certifiés peuvent recevoir des missions.');
      }
      const expectedRole = order.serviceType === 'car_wash' ? 'operator' : 'cleaner';
      if (newProvider.role !== expectedRole) {
        throw new Error('Ce prestataire ne correspond pas au type de service de cette commande.');
      }

      const resolvedName = newProvider.displayName || newProvider.fullName || 'Prestataire Dokya';
      const resolvedPhone = newProvider.phone || newProvider.phoneNumber || '';

      tx.update(orderRef, {
        status: 'accepted',
        providerId: params.newProviderId,
        providerName: resolvedName,
        providerPhone: resolvedPhone,
        acceptedAt: nowIso,
        arrivedAt: null,
        startedAt: null,
        assignedByAdmin: true,
        reassignedAt: nowIso,
        reassignedBy: params.adminEmail,
        updatedAt: nowIso
      });

      if (txSnap.exists()) {
        tx.update(txLedgerRef, {
          providerId: params.newProviderId,
          providerName: resolvedName,
          updatedAt: nowIso
        });
      }

      if (oldProviderId) {
        const oldAlertDoc: ProviderAdminAlert = {
          id: oldAlertId,
          providerId: oldProviderId,
          orderId: params.orderId,
          type: 'reassigned_removed',
          title: "Mission réaffectée par l'administrateur",
          message: `Mission réaffectée par l'administrateur : la commande ${params.orderId} (${order.serviceName} · ${order.neighborhood}) a été transférée à un autre prestataire.`,
          serviceName: order.serviceName,
          neighborhood: order.neighborhood,
          read: false,
          createdAt: nowIso
        };
        tx.set(doc(db, 'provider_alerts', oldAlertId), oldAlertDoc);
      }

      const newAlertDoc: ProviderAdminAlert = {
        id: newAlertId,
        providerId: params.newProviderId,
        orderId: params.orderId,
        type: 'admin_assigned',
        title: 'Nouvelle mission attribuée par l’administrateur',
        message: `L’administrateur vous a réaffecté la mission ${order.serviceName} à ${order.neighborhood} (+${Math.round(Number(order.providerShare) || 0).toLocaleString('fr-FR')} FCFA).`,
        serviceName: order.serviceName,
        neighborhood: order.neighborhood,
        providerShare: Number(order.providerShare) || 0,
        read: false,
        createdAt: nowIso
      };
      tx.set(doc(db, 'provider_alerts', newAlertId), newAlertDoc);

      return { newProviderName: resolvedName, previousProviderName: oldProviderName };
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (
      msg.includes('Commande introuvable') ||
      msg.includes('prestataire') ||
      msg.includes('réaffectées') ||
      msg.includes('suspendu') ||
      msg.includes('certifiés') ||
      msg.includes('ne correspond pas')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${params.orderId}`);
  }
}

export function subscribeToProviderAlerts(
  providerId: string,
  onData: (alerts: ProviderAdminAlert[]) => void
): () => void {
  if (!providerId) return () => {};
  const q = query(
    collection(db, 'provider_alerts'),
    where('providerId', '==', providerId),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ProviderAdminAlert[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<ProviderAdminAlert, 'id'>) }));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (err) => console.warn('[subscribeToProviderAlerts warn]:', err)
  );
}

export async function markProviderAlertRead(alertId: string): Promise<void> {
  if (!alertId || !auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'provider_alerts', alertId), {
      read: true,
      readAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[markProviderAlertRead warn]:', err);
  }
}

// ============================================================================
// DYNAMIC PRICING CONFIGURATION (settings/pricing)
// ============================================================================
function normalizePricingEntry(
  raw: Partial<ServicePricingEntry> | undefined,
  fallback: ServicePricingEntry
): ServicePricingEntry {
  const clientPrice = Math.round(Number(raw?.clientPrice));
  const providerShare = Math.round(Number(raw?.providerShare));
  const commissionAmount = Math.round(Number(raw?.commissionAmount));

  if (
    Number.isFinite(clientPrice) &&
    clientPrice >= 100 &&
    Number.isFinite(providerShare) &&
    providerShare >= 0 &&
    Number.isFinite(commissionAmount) &&
    commissionAmount >= 0 &&
    providerShare + commissionAmount === clientPrice
  ) {
    return { clientPrice, providerShare, commissionAmount };
  }
  return { ...fallback };
}

export function normalizePricingConfig(raw?: Record<string, any> | null): DynamicPricingConfig {
  const rawMessage =
    typeof raw?.maintenance_message === 'string' ? raw.maintenance_message.trim() : '';
  return {
    car_wash: normalizePricingEntry(raw?.car_wash, DEFAULT_PRICING_CONFIG.car_wash),
    car_wash_urgent: normalizePricingEntry(
      raw?.car_wash_urgent,
      DEFAULT_PRICING_CONFIG.car_wash_urgent
    ),
    home_cleaning: normalizePricingEntry(raw?.home_cleaning, DEFAULT_PRICING_CONFIG.home_cleaning),
    car_wash_available:
      typeof raw?.car_wash_available === 'boolean' ? raw.car_wash_available : true,
    home_cleaning_available:
      typeof raw?.home_cleaning_available === 'boolean' ? raw.home_cleaning_available : true,
    maintenance_message: rawMessage || DEFAULT_MAINTENANCE_MESSAGE,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : undefined
  };
}

export async function getLivePricingConfig(): Promise<DynamicPricingConfig> {
  const ref = doc(db, 'settings', 'pricing');
  try {
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      return normalizePricingConfig(snap.data() as Record<string, any>);
    }
    return {
      car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
      car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
      home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning },
      car_wash_available: true,
      home_cleaning_available: true,
      maintenance_message: DEFAULT_MAINTENANCE_MESSAGE
    };
  } catch (serverErr) {
    try {
      const cachedSnap = await getDoc(ref);
      if (cachedSnap.exists()) {
        return normalizePricingConfig(cachedSnap.data() as Record<string, any>);
      }
    } catch (cacheErr) {
      console.warn('[getLivePricingConfig warn]:', serverErr, cacheErr);
    }
  }
  return {
    car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
    car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
    home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning },
    car_wash_available: true,
    home_cleaning_available: true,
    maintenance_message: DEFAULT_MAINTENANCE_MESSAGE
  };
}

export function subscribeToPricingConfig(
  onData: (config: DynamicPricingConfig) => void
): () => void {
  const ref = doc(db, 'settings', 'pricing');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
          car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
          home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning },
          car_wash_available: true,
          home_cleaning_available: true,
          maintenance_message: DEFAULT_MAINTENANCE_MESSAGE
        });
        return;
      }
      onData(normalizePricingConfig(snap.data() as Record<string, any>));
    },
    (err) => {
      console.warn('[subscribeToPricingConfig warn]:', err);
    }
  );
}

export async function ensureDefaultPricingConfig(adminEmail: string): Promise<void> {
  const ref = doc(db, 'settings', 'pricing');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
        car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
        home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning },
        car_wash_available: true,
        home_cleaning_available: true,
        maintenance_message: DEFAULT_MAINTENANCE_MESSAGE,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail
      });
    }
  } catch (err) {
    console.warn('[ensureDefaultPricingConfig warn]:', err);
  }
}

export async function adminUpdatePricingConfig(
  config: Pick<DynamicPricingConfig, 'car_wash' | 'home_cleaning'> &
    Partial<
      Pick<
        DynamicPricingConfig,
        'car_wash_urgent' | 'car_wash_available' | 'home_cleaning_available' | 'maintenance_message'
      >
    >,
  adminEmail: string
): Promise<DynamicPricingConfig> {
  requireAdminUser();
  const validateEntry = (label: string, entry: ServicePricingEntry): ServicePricingEntry => {
    const clientPrice = Math.round(Number(entry.clientPrice));
    const providerShare = Math.round(Number(entry.providerShare));
    const commissionAmount = Math.round(Number(entry.commissionAmount));

    if (!Number.isFinite(clientPrice) || clientPrice < 100) {
      throw new Error(`${label} : le prix client doit être d’au moins 100 FCFA.`);
    }
    if (!Number.isFinite(providerShare) || providerShare < 0) {
      throw new Error(`${label} : la part prestataire doit être positive ou nulle.`);
    }
    if (!Number.isFinite(commissionAmount) || commissionAmount < 0) {
      throw new Error(`${label} : la commission Dokya doit être positive ou nulle.`);
    }
    if (providerShare + commissionAmount !== clientPrice) {
      throw new Error(
        `${label} : la part prestataire (${providerShare} FCFA) + la commission (${commissionAmount} FCFA) doivent égaler le prix client (${clientPrice} FCFA).`
      );
    }
    return { clientPrice, providerShare, commissionAmount };
  };

  const current = await getLivePricingConfig();
  const resolvedMessage =
    typeof config.maintenance_message === 'string'
      ? config.maintenance_message.trim().slice(0, 280) || DEFAULT_MAINTENANCE_MESSAGE
      : current.maintenance_message;

  const payload: DynamicPricingConfig = {
    car_wash: validateEntry('Lavage Auto Mobile', config.car_wash),
    car_wash_urgent: validateEntry(
      'Lavage Urgent ⚡',
      config.car_wash_urgent || current.car_wash_urgent || DEFAULT_PRICING_CONFIG.car_wash_urgent
    ),
    home_cleaning: validateEntry('Nettoyage Maison', config.home_cleaning),
    car_wash_available:
      typeof config.car_wash_available === 'boolean'
        ? config.car_wash_available
        : current.car_wash_available,
    home_cleaning_available:
      typeof config.home_cleaning_available === 'boolean'
        ? config.home_cleaning_available
        : current.home_cleaning_available,
    maintenance_message: resolvedMessage,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail
  };

  try {
    await setDoc(doc(db, 'settings', 'pricing'), payload);

    // Synchroniser les commandes « Commander & payer en direct » non encore réglées en ligne
    try {
      const unpaidSnap = await getDocs(
        query(collection(db, 'service_orders'), where('hasPaidOnline', '==', false))
      );
      const nowSyncIso = new Date().toISOString();
      const pendingUpdates: Array<{
        ref: ReturnType<typeof doc>;
        data: Record<string, any>;
      }> = [];

      unpaidSnap.forEach((docSnap) => {
        const order = docSnap.data() as Partial<ServiceOrder>;
        if (
          order.hasPaidOnline !== false ||
          order.payoutDone === true ||
          order.status === 'cancelled_refunded' ||
          order.paymentStatus === 'paid'
        ) {
          return;
        }
        const isUrgent =
          order.serviceType === 'car_wash' &&
          (Boolean(order.isUrgent) || order.washOption === 'urgent');

        let targetTotal = 0;
        let targetShare = 0;
        let targetCommission = 0;

        if (order.serviceType === 'car_wash') {
          const stdCount =
            typeof order.standardCount === 'number'
              ? order.standardCount
              : isUrgent
                ? 0
                : 1;
          const urgCount =
            typeof order.urgentCount === 'number'
              ? order.urgentCount
              : isUrgent
                ? 1
                : 0;
          targetTotal =
            stdCount * payload.car_wash.clientPrice +
            urgCount * payload.car_wash_urgent.clientPrice;
          targetShare =
            stdCount * payload.car_wash.providerShare +
            urgCount * payload.car_wash_urgent.providerShare;
          targetCommission =
            stdCount * payload.car_wash.commissionAmount +
            urgCount * payload.car_wash_urgent.commissionAmount;
        } else {
          targetTotal = payload.home_cleaning.clientPrice;
          targetShare = payload.home_cleaning.providerShare;
          targetCommission = payload.home_cleaning.commissionAmount;
        }

        const priceChanged = Number(order.totalAmount) !== targetTotal;
        const shareChanged = Number(order.providerShare) !== targetShare;
        const marginChanged = Number(order.commissionAmount) !== targetCommission;

        if (priceChanged || shareChanged || marginChanged) {
          pendingUpdates.push({
            ref: docSnap.ref,
            data: {
              totalAmount: targetTotal,
              providerShare: targetShare,
              commissionAmount: targetCommission,
              ...(priceChanged
                ? {
                    pendingPaymentToken: deleteField(),
                    pendingTxId: deleteField(),
                    pendingPaymentMethod: deleteField()
                  }
                : {}),
              updatedAt: nowSyncIso
            }
          });
        }
      });

      for (let i = 0; i < pendingUpdates.length; i += 400) {
        const batch = writeBatch(db);
        pendingUpdates.slice(i, i + 400).forEach(({ ref, data }) => {
          batch.update(ref, data);
        });
        await batch.commit();
      }
    } catch (syncErr) {
      console.warn('[adminUpdatePricingConfig unpaid orders sync warn]:', syncErr);
    }

    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/pricing');
  }
}

export async function adminUpdateServiceAvailability(
  params: {
    car_wash_available?: boolean;
    home_cleaning_available?: boolean;
    maintenance_message?: string;
  },
  adminEmail: string
): Promise<DynamicPricingConfig> {
  requireAdminUser();
  const current = await getLivePricingConfig();
  const nextMessage =
    typeof params.maintenance_message === 'string'
      ? params.maintenance_message.trim().slice(0, 280) || DEFAULT_MAINTENANCE_MESSAGE
      : current.maintenance_message;

  const payload: DynamicPricingConfig = {
    car_wash: current.car_wash,
    car_wash_urgent: current.car_wash_urgent || { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
    home_cleaning: current.home_cleaning,
    car_wash_available:
      typeof params.car_wash_available === 'boolean'
        ? params.car_wash_available
        : current.car_wash_available,
    home_cleaning_available:
      typeof params.home_cleaning_available === 'boolean'
        ? params.home_cleaning_available
        : current.home_cleaning_available,
    maintenance_message: nextMessage,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail
  };

  try {
    await setDoc(doc(db, 'settings', 'pricing'), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/pricing');
  }
}
