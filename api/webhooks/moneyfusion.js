import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const DEFAULT_PROJECT_ID = 'gen-lang-client-0865957742';
const DEFAULT_DATABASE_ID = 'ai-studio-gnrateurdecvlett-49cc73ad-7657-4218-be85-c050974ca976';

const CATALOG_SHARES = {
  car_wash: { providerShare: 1250, commissionAmount: 500 },
  home_cleaning: { providerShare: 3000, commissionAmount: 2000 }
};

function sendJson(res, status, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(status).json(payload);
}

function normalizePrivateKey(rawKey) {
  if (!rawKey) return '';
  let cleaned = String(rawKey).trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, '\n');
}

function getFirebaseAdminDb() {
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    DEFAULT_PROJECT_ID
  ).trim();

  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    process.env.FIRESTORE_DATABASE_ID ||
    DEFAULT_DATABASE_ID
  ).trim();

  if (!getApps().length) {
    const rawServiceAccount = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '').trim();
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

    if (rawServiceAccount) {
      const parsed = JSON.parse(rawServiceAccount);
      if (parsed.private_key) {
        parsed.private_key = normalizePrivateKey(parsed.private_key);
      }
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId
      });
    } else if (clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey
        }),
        projectId
      });
    } else {
      console.warn(
        '[Firebase Admin] FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY absents dans les variables d’environnement Vercel. Repli sur les identifiants par défaut.'
      );
      initializeApp({ projectId });
    }
  }

  const app = getApp();
  return databaseId && databaseId !== '(default)'
    ? getFirestore(app, databaseId)
    : getFirestore(app);
}

function parseWebhookBody(rawBody) {
  if (rawBody === undefined || rawBody === null) return {};
  if (Buffer.isBuffer(rawBody)) {
    const text = rawBody.toString('utf8').trim();
    return text ? JSON.parse(text) : {};
  }
  if (typeof rawBody === 'string') {
    const text = rawBody.trim();
    return text ? JSON.parse(text) : {};
  }
  return typeof rawBody === 'object' ? rawBody : {};
}

async function verifyMoneyFusionWithOfficialApi(tokenOrTxId) {
  const cleanId = String(tokenOrTxId || '').trim();
  if (!cleanId) {
    return { isPaid: false, isPending: false, isFailed: false, status: 'EMPTY_ID', amount: 0 };
  }

  try {
    const url = `https://pay.moneyfusion.net/paiementNotif/${encodeURIComponent(cleanId)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });

    if (res.ok) {
      const rawText = await res.text();
      const json = rawText ? JSON.parse(rawText) : {};
      const pData = json.data || json;
      const rawStatut = String(pData.statut ?? json.statut ?? '')
        .trim()
        .toLowerCase();
      const montant = Number(pData.Montant ?? pData.amount ?? pData.totalPrice ?? 0);
      const numeroTransaction = String(
        pData.numeroTransaction || pData.transactionNumber || ''
      ).trim();

      const isPaid =
        ['paid', 'success', 'completed', 'payé'].includes(rawStatut) &&
        (montant > 0 || Boolean(numeroTransaction));

      const isFailed = [
        'cancel',
        'cancelled',
        'failed',
        'echec',
        'refused',
        'no paid'
      ].includes(rawStatut);

      return {
        isPaid,
        isPending: !isPaid && !isFailed,
        isFailed,
        status: isPaid ? 'SUCCESS' : isFailed ? 'FAILED' : 'PENDING',
        amount: montant,
        transactionNumber: numeroTransaction,
        token: pData.tokenPay || pData._id || cleanId
      };
    }
  } catch (err) {
    console.warn('[Webhook MoneyFusion] Erreur vérification API officielle:', err?.message || err);
  }

  return { isPaid: false, isPending: true, isFailed: false, status: 'PENDING', amount: 0 };
}

async function findHomeServiceBookingId(db, candidates) {
  for (const id of candidates.directIds) {
    if (!id) continue;
    const snap = await db.collection('service_orders').doc(id).get();
    if (snap.exists) {
      return snap.id;
    }
  }

  for (const refValue of candidates.paymentRefs) {
    if (!refValue) continue;
    const qSnap = await db
      .collection('service_orders')
      .where('paymentRef', '==', refValue)
      .limit(1)
      .get();
    if (!qSnap.empty) {
      return qSnap.docs[0].id;
    }
  }

  return null;
}

function resolvePayoutAmounts(orderData, providerData, pricingSettings) {
  const storedShare = Math.round(Number(orderData?.providerShare || 0));
  const rawStoredCommission = orderData?.commissionAmount;
  const storedCommission =
    rawStoredCommission !== undefined && rawStoredCommission !== null
      ? Math.round(Number(rawStoredCommission))
      : NaN;

  if (storedShare > 0 && Number.isFinite(storedCommission) && storedCommission >= 0) {
    return {
      providerShare: storedShare,
      commissionAmount: storedCommission
    };
  }

  const serviceKey = String(orderData?.serviceType || '').trim();
  const providerRole = String(providerData?.role || '').trim();
  const resolvedServiceKey =
    serviceKey === 'car_wash' || serviceKey === 'home_cleaning'
      ? serviceKey
      : providerRole === 'cleaner'
        ? 'home_cleaning'
        : providerRole === 'operator'
          ? 'car_wash'
          : '';

  if (resolvedServiceKey && pricingSettings && pricingSettings[resolvedServiceKey]) {
    const dyn = pricingSettings[resolvedServiceKey];
    const dynShare = Math.round(Number(dyn.providerShare || 0));
    const dynComm = Math.round(Number(dyn.commissionAmount || 0));
    if (dynShare > 0) {
      return {
        providerShare: dynShare,
        commissionAmount: Number.isFinite(dynComm) && dynComm >= 0 ? dynComm : 0
      };
    }
  }

  if (resolvedServiceKey && CATALOG_SHARES[resolvedServiceKey]) {
    return CATALOG_SHARES[resolvedServiceKey];
  }

  return {
    providerShare: storedShare > 0 ? storedShare : 1250,
    commissionAmount: Number.isFinite(storedCommission) && storedCommission >= 0 ? storedCommission : 500
  };
}

async function processBookingPaymentWebhook(db, bookingId, paymentRef) {
  const orderRef = db.collection('service_orders').doc(bookingId);
  const revenueRef = db.collection('platform_revenues').doc(bookingId);
  const pricingRef = db.collection('settings').doc('pricing');
  const nowIso = new Date().toISOString();

  return await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      return { found: false };
    }

    const booking = orderSnap.data() || {};
    const revenueSnap = await tx.get(revenueRef);
    const pricingSnap = await tx.get(pricingRef);

    let providerRef = null;
    let providerSnap = null;
    if (booking.providerId) {
      providerRef = db.collection('users').doc(String(booking.providerId));
      providerSnap = await tx.get(providerRef);
    }

    const basePaymentFields = {
      hasPaidOnline: true,
      paymentStatus: 'paid',
      paidAt: FieldValue.serverTimestamp(),
      ...(paymentRef ? { paymentRef } : {}),
      updatedAt: nowIso
    };

    // CAS A : Client paie AVANT la fin du travail -> Fonds conservés en séquestre
    if (booking.status !== 'completed') {
      tx.update(orderRef, {
        ...basePaymentFields,
        escrowStatus: 'held'
      });

      return {
        found: true,
        caseType: 'A_ESCROW_HELD',
        bookingId,
        bookingStatus: booking.status || 'paid_pending_dispatch',
        escrowStatus: 'held',
        payoutDone: Boolean(booking.payoutDone)
      };
    }

    // CAS B : Client paie APRÈS la fin du travail -> Déblocage immédiat si payoutDone !== true
    if (booking.payoutDone === true || revenueSnap.exists) {
      tx.update(orderRef, {
        ...basePaymentFields,
        escrowStatus: 'released',
        payoutDone: true
      });

      return {
        found: true,
        caseType: 'B_ALREADY_PAID_OUT',
        bookingId,
        bookingStatus: booking.status,
        escrowStatus: 'released',
        payoutDone: true
      };
    }

    const providerData = providerSnap && providerSnap.exists ? providerSnap.data() || {} : null;
    const pricingData = pricingSnap && pricingSnap.exists ? pricingSnap.data() || null : null;
    const { providerShare, commissionAmount } = resolvePayoutAmounts(booking, providerData, pricingData);
    const alreadyCreditedToProvider =
      providerData && providerData.lastCreditedOrderId === bookingId;

    if (providerRef && providerSnap && providerSnap.exists && !alreadyCreditedToProvider) {
      const prevBalance = Number(providerData?.walletBalance || 0);
      const prevTotalEarned = Number(providerData?.totalEarned || 0);

      tx.update(providerRef, {
        walletBalance: (Number.isFinite(prevBalance) ? prevBalance : 0) + providerShare,
        totalEarned: (Number.isFinite(prevTotalEarned) ? prevTotalEarned : 0) + providerShare,
        lastCreditedOrderId: bookingId,
        updatedAt: nowIso
      });
    }

    tx.set(revenueRef, {
      id: bookingId,
      orderId: bookingId,
      serviceType: booking.serviceType || (providerData?.role === 'cleaner' ? 'home_cleaning' : 'car_wash'),
      amount: commissionAmount,
      providerId: booking.providerId || null,
      createdAt: nowIso
    });

    tx.update(orderRef, {
      ...basePaymentFields,
      escrowStatus: 'released',
      payoutDone: true
    });

    return {
      found: true,
      caseType: 'B_PAYOUT_RELEASED',
      bookingId,
      bookingStatus: booking.status,
      escrowStatus: 'released',
      payoutDone: true,
      providerCredited: Boolean(providerRef && providerSnap && providerSnap.exists && !alreadyCreditedToProvider),
      providerShare,
      commissionAmount
    };
  });
}

async function processLegacyTransactionCredit(db, { searchId, token, userId, amount, userEmail, userName, phoneNumber }) {
  let targetDocId = searchId;
  let foundTxData = null;

  const directSnap = await db.collection('transactions').doc(searchId).get();
  if (directSnap.exists) {
    foundTxData = directSnap.data();
  } else {
    const qTx = await db
      .collection('transactions')
      .where('transactionId', '==', searchId)
      .limit(1)
      .get();
    if (!qTx.empty) {
      targetDocId = qTx.docs[0].id;
      foundTxData = qTx.docs[0].data();
    } else if (token) {
      const qTok = await db
        .collection('transactions')
        .where('token', '==', token)
        .limit(1)
        .get();
      if (!qTok.empty) {
        targetDocId = qTok.docs[0].id;
        foundTxData = qTok.docs[0].data();
      }
    }
  }

  if (!foundTxData && !userId) {
    return { skipped: true, reason: 'Aucune transaction ou réservation correspondante trouvée.' };
  }

  const effectiveUserId =
    foundTxData?.userId && foundTxData.userId !== 'guest' ? foundTxData.userId : userId;
  const effectiveAmount = Math.round(
    Number(foundTxData?.expectedAmount || foundTxData?.amount || amount || 0)
  );
  if (effectiveAmount <= 0) {
    return { skipped: true, reason: 'Montant nul.' };
  }

  const txRef = db.collection('transactions').doc(targetDocId);
  const lockRef = db.collection('payment_locks').doc(targetDocId);
  const nowIso = new Date().toISOString();

  return await db.runTransaction(async (tx) => {
    const [txSnap, lockSnap] = await Promise.all([tx.get(txRef), tx.get(lockRef)]);
    if (lockSnap.exists || (txSnap.exists && txSnap.data()?.status === 'SUCCESS')) {
      return { alreadyProcessed: true };
    }

    let userRef = null;
    let userSnap = null;
    if (effectiveUserId && effectiveUserId !== 'guest') {
      userRef = db.collection('users').doc(String(effectiveUserId));
      userSnap = await tx.get(userRef);
    }

    tx.set(lockRef, {
      processedAt: nowIso,
      amount: effectiveAmount,
      userId: effectiveUserId || 'anonymous',
      targetDocId,
      token: token || null
    });

    tx.set(
      txRef,
      {
        id: targetDocId,
        status: 'SUCCESS',
        isProcessed: true,
        paymentStatus: 'paid',
        paidAt: FieldValue.serverTimestamp(),
        updatedAt: nowIso,
        amount: effectiveAmount,
        userId: effectiveUserId || 'anonymous',
        userEmail: userEmail || foundTxData?.userEmail || '',
        userName: userName || foundTxData?.userName || 'Client Dokya',
        phoneNumber: phoneNumber || foundTxData?.phoneNumber || ''
      },
      { merge: true }
    );

    if (userRef && userSnap) {
      const uData = userSnap.exists ? userSnap.data() || {} : {};
      const prevBal = Number(uData.walletBalance ?? uData.balance ?? uData.solde ?? 0);
      const newBal = (Number.isFinite(prevBal) ? Math.max(0, prevBal) : 0) + effectiveAmount;
      tx.set(
        userRef,
        {
          walletBalance: newBal,
          balance: newBal,
          solde: newBal,
          lastPaymentAt: nowIso,
          updatedAt: nowIso
        },
        { merge: true }
      );
      return { alreadyProcessed: false, newBalance: newBal };
    }

    return { alreadyProcessed: false };
  });
}

export default async function handler(req, res) {
  console.log('Payload reçu:', req.body);

  if (req.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Méthode non autorisée. Utilisez POST.' });
  }

  try {
    const body = parseWebhookBody(req.body);
    const payloadData = body.data && typeof body.data === 'object' ? body.data : body;
    const personalInfoRaw =
      body.personal_Info ?? payloadData.personal_Info ?? body.personalInfo ?? {};
    const personalInfo = Array.isArray(personalInfoRaw)
      ? personalInfoRaw[0] || {}
      : personalInfoRaw || {};
    const metadata = body.metadata || payloadData.metadata || body.customData || {};

    const eventName = String(body.event || payloadData.event || '').trim().toLowerCase();
    const rawStatut = String(
      payloadData.statut ?? payloadData.status ?? body.statut ?? body.status ?? ''
    )
      .trim()
      .toLowerCase();

    const token = String(
      body.token ||
        body.tokenPay ||
        payloadData.tokenPay ||
        payloadData.token ||
        payloadData._id ||
        ''
    ).trim();

    const transactionNumber = String(
      payloadData.numeroTransaction ||
        payloadData.transactionNumber ||
        body.numeroTransaction ||
        ''
    ).trim();

    const transactionId = String(
      body.transactionId ||
        payloadData.transactionId ||
        personalInfo.transactionId ||
        metadata.transactionId ||
        ''
    ).trim();

    const explicitBookingId = String(
      body.bookingId ||
        payloadData.bookingId ||
        personalInfo.bookingId ||
        metadata.bookingId ||
        body.orderId ||
        personalInfo.orderId ||
        metadata.orderId ||
        (transactionId.startsWith('BOOK-') ? transactionId : '')
    ).trim();

    const payloadAmount = Number(
      payloadData.Montant ||
        payloadData.amount ||
        body.totalPrice ||
        body.amount ||
        personalInfo.amount ||
        metadata.amount ||
        0
    );

    const isExplicitPaidEvent =
      eventName === 'payin.session.completed' ||
      ['paid', 'success', 'completed', 'payé'].includes(rawStatut);

    let isConfirmedPaid = false;
    let isConfirmedFailed = false;
    let verifiedAmount = payloadAmount;
    let verifiedRef = transactionNumber || token || transactionId;

    const queryToken = token || transactionId;
    if (queryToken) {
      const mfCheck = await verifyMoneyFusionWithOfficialApi(queryToken);
      if (mfCheck.isPaid) {
        isConfirmedPaid = true;
        verifiedAmount = mfCheck.amount || verifiedAmount;
        verifiedRef = mfCheck.transactionNumber || mfCheck.token || verifiedRef;
      } else if (mfCheck.isFailed) {
        isConfirmedFailed = true;
      }
    }

    if (!isConfirmedPaid && !isConfirmedFailed && isExplicitPaidEvent) {
      if (eventName === 'payin.session.completed' || payloadAmount > 0 || Boolean(transactionNumber)) {
        isConfirmedPaid = true;
      }
    }

    if (isConfirmedFailed) {
      return sendJson(res, 200, {
        success: true,
        paid: false,
        message: 'Paiement échoué ou annulé selon Money Fusion.'
      });
    }

    if (!isConfirmedPaid) {
      return sendJson(res, 200, {
        success: true,
        paid: false,
        message: 'Notification reçue : paiement non encore confirmé.'
      });
    }

    const db = getFirebaseAdminDb();

    const matchedBookingId = await findHomeServiceBookingId(db, {
      directIds: [explicitBookingId],
      paymentRefs: [token, transactionId, transactionNumber]
    });

    if (matchedBookingId) {
      const bookingResult = await processBookingPaymentWebhook(
        db,
        matchedBookingId,
        verifiedRef
      );
      return sendJson(res, 200, {
        success: true,
        paid: true,
        ...bookingResult
      });
    }

    const searchId = transactionId || token;
    if (!searchId) {
      return sendJson(res, 200, {
        success: true,
        paid: true,
        message: 'Paiement confirmé mais aucun bookingId ni transactionId trouvé.'
      });
    }

    const legacyResult = await processLegacyTransactionCredit(db, {
      searchId,
      token,
      userId: String(personalInfo.userId || body.userId || metadata.userId || '').trim(),
      amount: verifiedAmount,
      userEmail: String(
        personalInfo.userEmail || personalInfo.email || body.email || metadata.userEmail || ''
      ).trim(),
      userName: String(
        personalInfo.userName || personalInfo.nom || body.nomclient || ''
      ).trim(),
      phoneNumber: String(
        body.numeroSend || personalInfo.phoneNumber || personalInfo.userPhone || ''
      ).trim()
    });

    return sendJson(res, 200, {
      success: true,
      paid: true,
      ...legacyResult
    });
  } catch (error) {
    console.error('Erreur Webhook MoneyFusion:', error);
    return sendJson(res, 500, {
      success: false,
      error: error?.message || 'Erreur interne lors du traitement du webhook Money Fusion.'
    });
  }
}
