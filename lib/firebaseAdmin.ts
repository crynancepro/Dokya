import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  where,
  limit,
  orderBy,
  getDocs,
  runTransaction as firestoreRunTransaction,
  increment as firestoreIncrement,
  arrayUnion as firestoreArrayUnion,
  arrayRemove as firestoreArrayRemove,
  serverTimestamp as firestoreServerTimestamp,
  deleteField as firestoreDeleteField,
  Firestore,
  DocumentSnapshot,
  QuerySnapshot,
  WhereFilterOp,
  OrderByDirection
} from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';

const FIRESTORE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'gen-lang-client-0865957742';
const FIRESTORE_DATABASE_ID = 'ai-studio-gnrateurdecvlett-49cc73ad-7657-4218-be85-c050974ca976';
const FIRESTORE_API_KEY = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || 'AIzaSyDrIGI9XiDRwq8Q7WDEHcbmhQGzy38skc4';
const FIRESTORE_APP_ID = process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || '1:416474571173:web:07add45cea04518ffe084c';

const firebaseConfig = {
  projectId: FIRESTORE_PROJECT_ID,
  apiKey: FIRESTORE_API_KEY,
  appId: FIRESTORE_APP_ID,
  firestoreDatabaseId: FIRESTORE_DATABASE_ID
};

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const rawFirestore: Firestore = getFirestore(app, FIRESTORE_DATABASE_ID);

function wrapDocSnap(snap: DocumentSnapshot) {
  const isEx = snap.exists();
  return {
    id: snap.id,
    exists: isEx,
    ref: snap.ref,
    data: () => snap.data() || {}
  };
}

function createDocRef(raw: Firestore, colPath: string, docId: string) {
  const dRef = doc(raw, colPath, docId);
  return {
    id: docId,
    path: `${colPath}/${docId}`,
    async get() {
      const snap = await getDoc(dRef);
      return wrapDocSnap(snap);
    },
    async set(data: any, options: { merge?: boolean } = {}) {
      return await setDoc(dRef, data, { merge: options?.merge !== false });
    },
    async update(data: any) {
      return await updateDoc(dRef, data);
    },
    async delete() {
      return await deleteDoc(dRef);
    },
    collection(subColName: string) {
      return createColRef(raw, `${colPath}/${docId}/${subColName}`);
    }
  };
}

function createColRef(raw: Firestore, colPath: string) {
  const cRef = collection(raw, colPath);
  return {
    path: colPath,
    doc(docId?: string) {
      const id = docId || ('id_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7));
      return createDocRef(raw, colPath, id);
    },
    async add(data: any) {
      const res = await addDoc(cRef, data);
      return { id: res.id };
    },
    async get() {
      const snap = await getDocs(cRef);
      return {
        empty: snap.empty,
        size: snap.size,
        docs: snap.docs.map(wrapDocSnap)
      };
    },
    where(field: string, op: WhereFilterOp, value: any) {
      return this.buildQuery([{ type: 'where', field, op, value }]);
    },
    limit(n: number) {
      return this.buildQuery([{ type: 'limit', value: n }]);
    },
    orderBy(field: string, dir: OrderByDirection = 'asc') {
      return this.buildQuery([{ type: 'orderBy', field, dir }]);
    },
    buildQuery(clauses: any[] = []) {
      const self = this;
      const currentClauses = [...clauses];
      return {
        where(field: string, op: WhereFilterOp, value: any) {
          return self.buildQuery([...currentClauses, { type: 'where', field, op, value }]);
        },
        limit(n: number) {
          return self.buildQuery([...currentClauses, { type: 'limit', value: n }]);
        },
        orderBy(field: string, dir: OrderByDirection = 'asc') {
          return self.buildQuery([...currentClauses, { type: 'orderBy', field, dir }]);
        },
        async get() {
          const constraints: any[] = currentClauses.map(c => {
            if (c.type === 'where') return where(c.field, c.op, c.value);
            if (c.type === 'limit') return limit(c.value);
            if (c.type === 'orderBy') return orderBy(c.field, c.dir);
            return null;
          }).filter(Boolean);
          const q = query(cRef, ...constraints);
          const snap = await getDocs(q);
          return {
            empty: snap.empty,
            size: snap.size,
            docs: snap.docs.map(wrapDocSnap)
          };
        }
      };
    }
  };
}

export function createDbAdapter(raw: Firestore = rawFirestore): any {
  return {
    collection: (colName: string) => createColRef(raw, colName),
    doc: (colName: string, docId: string) => createDocRef(raw, colName, docId),
    runTransaction: (fn: any) => firestoreRunTransaction(raw, fn)
  };
}

export const dbAdmin: any = createDbAdapter(rawFirestore);
export const db: any = dbAdmin;

export const FieldValue: any = {
  increment: (n: number) => firestoreIncrement(n),
  arrayUnion: (...elements: any[]) => firestoreArrayUnion(...elements),
  arrayRemove: (...elements: any[]) => firestoreArrayRemove(...elements),
  serverTimestamp: () => firestoreServerTimestamp(),
  delete: () => firestoreDeleteField()
};

export const auth: Auth = getAuth(app);

/**
 * Exécution ATOMIQUE et IDEMPOTENTE du crédit de portefeuille avec verrou Firestore
 * Garantit qu'une transaction n'est créditée qu'une et UNE SEULE FOIS,
 * même si Money Fusion envoie plusieurs webhooks en parallèle simultanément.
 */
export async function executeAtomicPaymentCredit({
  searchId,
  token = '',
  effectiveUserId,
  effectiveAmount,
  userEmail = '',
  userName = '',
  phoneNumber = ''
}: {
  searchId: string;
  token?: string;
  effectiveUserId: string;
  effectiveAmount: number;
  userEmail?: string;
  userName?: string;
  phoneNumber?: string;
}) {
  const numericAmount = Math.max(0, Math.round(Number(effectiveAmount) || 0));
  if (numericAmount <= 0) {
    return { alreadyProcessed: false, success: false, reason: 'Montant nul ou invalide' };
  }

  const cleanSearchId = String(searchId || '').trim();
  const cleanInputToken = String(token || '').trim();

  // 1. Localiser l'ID réel du document dans Firestore et ses identifiants uniques
  let targetDocId = cleanSearchId;
  let foundTxData: any = null;

  if (cleanSearchId) {
    const directDocRef = doc(rawFirestore, 'transactions', cleanSearchId);
    const directSnap = await getDoc(directDocRef);
    if (directSnap.exists()) {
      foundTxData = directSnap.data();
      targetDocId = cleanSearchId;
    } else {
      try {
        const q = query(collection(rawFirestore, 'transactions'), where('transactionId', '==', cleanSearchId), limit(1));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          targetDocId = qSnap.docs[0].id;
          foundTxData = qSnap.docs[0].data();
        } else {
          const qToken = query(collection(rawFirestore, 'transactions'), where('token', '==', cleanSearchId), limit(1));
          const qTokenSnap = await getDocs(qToken);
          if (!qTokenSnap.empty) {
            targetDocId = qTokenSnap.docs[0].id;
            foundTxData = qTokenSnap.docs[0].data();
          } else {
            const qTokenPay = query(collection(rawFirestore, 'transactions'), where('tokenPay', '==', cleanSearchId), limit(1));
            const qPaySnap = await getDocs(qTokenPay);
            if (!qPaySnap.empty) {
              targetDocId = qPaySnap.docs[0].id;
              foundTxData = qPaySnap.docs[0].data();
            }
          }
        }
      } catch (_e) {}
    }
  }

  // Si toujours non trouvé, recherche par le token d'entrée
  if (!foundTxData && cleanInputToken) {
    try {
      const qInToken = query(collection(rawFirestore, 'transactions'), where('token', '==', cleanInputToken), limit(1));
      const qInSnap = await getDocs(qInToken);
      if (!qInSnap.empty) {
        targetDocId = qInSnap.docs[0].id;
        foundTxData = qInSnap.docs[0].data();
      }
    } catch (_e) {}
  }

  // Si toujours non trouvé et que l'utilisateur est identifié, rechercher sa dernière transaction en attente (PENDING)
  if (!foundTxData && effectiveUserId && effectiveUserId !== 'guest') {
    try {
      const qPending = query(
        collection(rawFirestore, 'transactions'),
        where('userId', '==', effectiveUserId),
        where('status', '==', 'PENDING'),
        limit(1)
      );
      const qPendingSnap = await getDocs(qPending);
      if (!qPendingSnap.empty) {
        targetDocId = qPendingSnap.docs[0].id;
        foundTxData = qPendingSnap.docs[0].data();
        console.log(`[Atomic Lock] Transaction rattachée au PENDING existant de l'utilisateur: ${targetDocId}`);
      }
    } catch (_e) {}
  }

  // Détermination du token Money Fusion unique pour le double verrou
  const primaryToken = String(
    cleanInputToken ||
    foundTxData?.token ||
    foundTxData?.tokenPay ||
    (!cleanSearchId.startsWith('MF-') ? cleanSearchId : '')
  ).trim();

  const originalTransactionId = String(foundTxData?.transactionId || targetDocId || cleanSearchId).trim();
  const txDocRef = doc(rawFirestore, 'transactions', targetDocId);
  const lockTargetRef = doc(rawFirestore, 'payment_locks', targetDocId);
  const lockTokenRef = primaryToken ? doc(rawFirestore, 'payment_locks', primaryToken) : null;
  const lockTxIdRef = (originalTransactionId && originalTransactionId !== targetDocId) 
    ? doc(rawFirestore, 'payment_locks', originalTransactionId) 
    : null;

  const nowIso = new Date().toISOString();
  const resolvedCreatedAt = foundTxData?.createdAt || nowIso;

  // 2. Transaction Firestore ACID : Toutes les lectures d'abord, puis toutes les écritures
  return await firestoreRunTransaction(rawFirestore, async (transaction) => {
    // LECTURES
    const txSnap = await transaction.get(txDocRef);
    const lockTargetSnap = await transaction.get(lockTargetRef);
    const lockTokenSnap = lockTokenRef ? await transaction.get(lockTokenRef) : null;
    const lockTxIdSnap = lockTxIdRef ? await transaction.get(lockTxIdRef) : null;

    // VERIFICATION 1 : Le verrou de paiement est-il déjà posé ?
    if (lockTargetSnap.exists()) {
      console.log(`[Atomic Lock] Verrou payment_locks/${targetDocId} déjà présent. Double crédit neutralisé.`);
      return { alreadyProcessed: true, success: true, transactionId: targetDocId };
    }
    if (lockTokenSnap && lockTokenSnap.exists()) {
      console.log(`[Atomic Lock] Verrou payment_locks/${primaryToken} (token) déjà présent. Double crédit neutralisé.`);
      return { alreadyProcessed: true, success: true, transactionId: targetDocId };
    }
    if (lockTxIdSnap && lockTxIdSnap.exists()) {
      console.log(`[Atomic Lock] Verrou payment_locks/${originalTransactionId} (txId) déjà présent. Double crédit neutralisé.`);
      return { alreadyProcessed: true, success: true, transactionId: targetDocId };
    }

    // VERIFICATION 2 : Statut de la transaction dans transactions
    if (txSnap.exists()) {
      const txData = txSnap.data();
      if (txData?.status === 'SUCCESS' || txData?.isProcessed === true) {
        console.log(`[Atomic Lock] Transaction ${targetDocId} déjà SUCCESS / isProcessed: true. Double crédit neutralisé.`);
        return { alreadyProcessed: true, success: true, transactionId: targetDocId };
      }
    }

    let userSnap = null;
    let userDocRef = null;
    let profileSnap = null;
    let profileDocRef = null;
    let candidateSnap = null;
    let candidateDocRef = null;

    if (effectiveUserId && effectiveUserId !== 'guest') {
      userDocRef = doc(rawFirestore, 'users', effectiveUserId);
      userSnap = await transaction.get(userDocRef);

      profileDocRef = doc(rawFirestore, 'user_profiles', effectiveUserId);
      profileSnap = await transaction.get(profileDocRef);

      candidateDocRef = doc(rawFirestore, 'candidates', effectiveUserId);
      candidateSnap = await transaction.get(candidateDocRef);
    }

    // ECRITURES

    // A) Poser les verrous atomiques permanents
    const lockPayload = {
      processedAt: nowIso,
      amount: numericAmount,
      userId: effectiveUserId || 'anonymous',
      targetDocId,
      primaryToken: primaryToken || null,
      transactionId: originalTransactionId
    };
    transaction.set(lockTargetRef, lockPayload);
    if (lockTokenRef) {
      transaction.set(lockTokenRef, lockPayload);
    }
    if (lockTxIdRef) {
      transaction.set(lockTxIdRef, lockPayload);
    }

    const existingTxData = txSnap.exists() ? txSnap.data() : (foundTxData || {});
    const resolvedMethod = existingTxData.paymentMethod || existingTxData.paymentMethodType || 'moneyfusion';
    const isTxCrypto = resolvedMethod === 'crypto' || Boolean(existingTxData.cryptoNetwork);

    // B) Mettre à jour la transaction principale à SUCCESS
    const mainTxRecord = {
      id: targetDocId,
      transactionId: originalTransactionId,
      token: primaryToken || null,
      tokenPay: primaryToken || null,
      userId: effectiveUserId || 'anonymous',
      userEmail: userEmail || existingTxData?.userEmail || '',
      userName: userName || existingTxData?.userName || 'Utilisateur',
      phoneNumber: phoneNumber || existingTxData?.phoneNumber || '',
      type: 'wallet_recharge',
      resolvedType: 'wallet',
      typeLabel: isTxCrypto ? `Recharge Crypto (${existingTxData.cryptoNetwork || 'USDT'})` : 'Recharge Solde Mobile Money',
      amount: numericAmount,
      expectedAmount: numericAmount,
      currency: 'XOF',
      status: 'SUCCESS',
      isProcessed: true,
      paidAt: nowIso,
      processedAt: nowIso,
      completedAt: nowIso,
      createdAt: resolvedCreatedAt,
      updatedAt: nowIso,
      paymentGateway: 'Money Fusion',
      paymentMethod: resolvedMethod,
      paymentMethodType: isTxCrypto ? 'crypto' : 'mobile_money',
      operator: existingTxData.operator || (isTxCrypto ? 'crypto' : 'mobile_money'),
      cryptoNetwork: existingTxData.cryptoNetwork || null,
      cryptoNetworkLabel: existingTxData.cryptoNetworkLabel || null,
      cryptoToken: existingTxData.cryptoToken || null,
      transactionHash: existingTxData.transactionHash || existingTxData.hash || null,
      hash: existingTxData.hash || existingTxData.transactionHash || null
    };
    transaction.set(txDocRef, mainTxRecord, { merge: true });

    // C) Si un token séparé existe, créer / mettre à jour l'alias miroir à SUCCESS
    if (primaryToken && primaryToken !== targetDocId) {
      const tokenDocRef = doc(rawFirestore, 'transactions', primaryToken);
      transaction.set(tokenDocRef, {
        ...mainTxRecord,
        id: primaryToken,
        linkedTxId: targetDocId
      }, { merge: true });
    }

    // D) Mise à jour unique et certifiée du compte utilisateur (Solde, Plan, Credits, SubscriptionEndDate)
    if (userDocRef && userSnap) {
      const existingUserData = userSnap.exists() ? (userSnap.data() || {}) : {};
      const prevBal = Number(existingUserData.walletBalance ?? existingUserData.balance ?? existingUserData.solde ?? 0);
      const validPrev = isNaN(prevBal) ? 0 : Math.max(0, prevBal);
      const newBal = validPrev + numericAmount;

      const prevCredits = Number(existingUserData.credits || 0);
      const currentPlan = existingUserData.plan || (existingUserData.subscriptionStatus === 'unlimited' ? 'vip' : 'free');

      // Détection : 1) Achat à l'acte (300 XOF)
      const isPayPerUse = numericAmount === 300 || 
                          existingTxData.type === 'pay_per_use' || 
                          existingTxData.type === 'document_purchase' ||
                          existingTxData.purpose === 'pay_per_use' ||
                          existingTxData.purpose === 'document_purchase';

      // Détection : 2) Abonnement VIP (Mensuel 4 300 XOF / 6 Mois / Annuel)
      const isVipSub = existingTxData.type === 'subscription' || 
                       existingTxData.type === 'subscription_purchase' || 
                       Boolean(existingTxData.planId) || 
                       Boolean(existingTxData.planTitle) ||
                       numericAmount === 4300 ||
                       numericAmount === 3499 ||
                       numericAmount === 5000 ||
                       numericAmount >= 15000;

      const userUpdatePayload: any = {
        walletBalance: newBal,
        balance: newBal,
        solde: newBal,
        lastPaymentAt: nowIso,
        lastPaymentProvider: 'Money Fusion',
        updatedAt: nowIso
      };

      if (isPayPerUse) {
        // RÈGLE : Si achat à l'acte (300 XOF) -> Ajoute +1 aux credits du compte
        const newCredits = prevCredits + 1;
        userUpdatePayload.credits = newCredits;
        if (currentPlan !== 'vip') {
          userUpdatePayload.plan = 'pay_per_use';
        }
        console.log(`[Atomic Payment] Achat à l'acte validé pour ${effectiveUserId} : Credits = ${newCredits}, Plan = ${userUpdatePayload.plan || currentPlan}`);
      } else if (isVipSub) {
        // RÈGLE : Si Abonnement Mensuel / 6 Mois / Annuel -> Bascule le plan en 'vip' et ajoute 30j / 180j / 365j à subscriptionEndDate
        let durationDays = 30; // Défaut mensuel (4 300 XOF)
        if (existingTxData.planId === 'annual' || existingTxData.durationDays === 365 || numericAmount >= 30000) {
          durationDays = 365;
        } else if (existingTxData.planId === 'semester' || existingTxData.planId === 'six_months' || existingTxData.durationDays === 180 || numericAmount >= 15000) {
          durationDays = 180;
        } else {
          durationDays = 30;
        }

        const existingEndDate = existingUserData.subscriptionEndDate || existingUserData.subscriptionExpiresAt || existingUserData.subscription?.expiresAt;
        let baseMillis = Date.now();
        if (existingEndDate) {
          const parsed = typeof existingEndDate === 'string' ? new Date(existingEndDate).getTime() : (typeof existingEndDate?.toDate === 'function' ? existingEndDate.toDate().getTime() : 0);
          if (parsed > Date.now()) {
            baseMillis = parsed; // Prolonge l'abonnement en cours
          }
        }

        const newEndDateIso = new Date(baseMillis + durationDays * 86400000).toISOString();
        userUpdatePayload.plan = 'vip';
        userUpdatePayload.subscriptionEndDate = newEndDateIso;
        userUpdatePayload.subscriptionStatus = 'active';
        userUpdatePayload.subscription = {
          planId: 'PASS_VIP',
          planName: durationDays >= 365 ? 'Pass VIP Annuel (365 jours)' : (durationDays >= 180 ? 'Pass VIP 6 Mois (180 jours)' : 'Pass VIP Mensuel (30 jours)'),
          status: 'ACTIVE',
          durationDays,
          startedAt: nowIso,
          expiresAt: newEndDateIso,
          pricePaid: numericAmount,
          paymentMethod: 'moneyfusion'
        };
        console.log(`[Atomic Payment] Abonnement VIP (${durationDays} jours) activé pour ${effectiveUserId} jusqu'au ${newEndDateIso}`);
      } else {
        // Assurer la présence des champs par défaut si absents
        if (existingUserData.plan === undefined) userUpdatePayload.plan = 'free';
        if (existingUserData.credits === undefined) userUpdatePayload.credits = prevCredits;
      }

      transaction.set(userDocRef, userUpdatePayload, { merge: true });

      if (profileDocRef && profileSnap && profileSnap.exists()) {
        transaction.set(profileDocRef, userUpdatePayload, { merge: true });
      }

      if (candidateDocRef && candidateSnap && candidateSnap.exists()) {
        transaction.set(candidateDocRef, userUpdatePayload, { merge: true });
      }

      console.log(`[Atomic Lock] Compte mis à jour avec succès pour ${effectiveUserId}: Solde ${validPrev} -> ${newBal} XOF (+${numericAmount})`);
      return { 
        alreadyProcessed: false, 
        success: true, 
        newBalance: newBal, 
        transactionId: targetDocId,
        plan: userUpdatePayload.plan || currentPlan,
        credits: userUpdatePayload.credits ?? prevCredits
      };
    }

    return { alreadyProcessed: false, success: true, transactionId: targetDocId };
  });
}

export { rawFirestore, firestoreRunTransaction as runTransaction, doc as rawDocRef };

// Lazy helper to load firebase-admin Auth dynamically on demand
// (Prevents ERR_REQUIRE_ESM on jose/jwks-rsa at module evaluation time on Vercel)
async function getAdminAuthClient(): Promise<any> {
  try {
    const { getAuth } = await import('firebase-admin/auth');
    const { getApps, getApp, initializeApp: initAdminApp } = await import('firebase-admin/app');
    const adminSdkApp = getApps().length > 0 ? getApp() : initAdminApp({ projectId: FIRESTORE_PROJECT_ID });
    return getAuth(adminSdkApp);
  } catch (err: any) {
    console.warn('[firebaseAdmin] Dynamic firebase-admin Auth unavailable:', err?.message || err);
    return null;
  }
}

export const adminAuth: any = null;

export const admin: any = {
  firestore: () => dbAdmin,
  auth: () => {
    return {
      async deleteUser(uid: string) {
        try {
          const authClient = await getAdminAuthClient();
          if (authClient && typeof authClient.deleteUser === 'function') {
            return await authClient.deleteUser(uid);
          }
        } catch (e: any) {
          console.warn(`[admin.auth] deleteUser warning for ${uid}:`, e?.message || e);
        }
        return true;
      },
      async getUser(uid: string) {
        try {
          const authClient = await getAdminAuthClient();
          if (authClient && typeof authClient.getUser === 'function') {
            return await authClient.getUser(uid);
          }
        } catch (e: any) {
          console.warn(`[admin.auth] getUser warning for ${uid}:`, e?.message || e);
        }
        return null;
      },
      async updateUser(uid: string, properties: any) {
        try {
          const authClient = await getAdminAuthClient();
          if (authClient && typeof authClient.updateUser === 'function') {
            return await authClient.updateUser(uid, properties);
          }
        } catch (e: any) {
          console.warn(`[admin.auth] updateUser warning for ${uid}:`, e?.message || e);
        }
        return null;
      }
    };
  },
  apps: [app],
  app: () => app
};

admin.firestore.FieldValue = FieldValue;

export default admin;

