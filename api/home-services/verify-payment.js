import crypto from 'node:crypto';

const DEFAULT_PROJECT_ID = 'gen-lang-client-0865957742';
const DEFAULT_DATABASE_ID = 'ai-studio-gnrateurdecvlett-49cc73ad-7657-4218-be85-c050974ca976';

const DEFAULT_HOME_SERVICE_CATALOG = {
  car_wash: { clientPrice: 1750 },
  home_cleaning: { clientPrice: 5000 }
};

function extractFirestoreNumber(field, fallback) {
  if (!field || typeof field !== 'object') return fallback;
  const raw = field.integerValue ?? field.doubleValue;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
}

async function fetchLiveHomeServiceCatalog() {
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

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/settings/pricing`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return DEFAULT_HOME_SERVICE_CATALOG;
    const json = await res.json();
    const fields = json?.fields || {};
    const carFields = fields.car_wash?.mapValue?.fields || {};
    const cleanFields = fields.home_cleaning?.mapValue?.fields || {};
    return {
      car_wash: {
        clientPrice: extractFirestoreNumber(
          carFields.clientPrice,
          DEFAULT_HOME_SERVICE_CATALOG.car_wash.clientPrice
        )
      },
      home_cleaning: {
        clientPrice: extractFirestoreNumber(
          cleanFields.clientPrice,
          DEFAULT_HOME_SERVICE_CATALOG.home_cleaning.clientPrice
        )
      }
    };
  } catch {
    return DEFAULT_HOME_SERVICE_CATALOG;
  }
}

function sendJson(res, status, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(status).json(payload);
}

function parseBody(req) {
  if (!req || req.body === undefined || req.body === null) return {};
  if (typeof req.body === 'string') {
    if (!req.body.trim()) return {};
    return JSON.parse(req.body);
  }
  return typeof req.body === 'object' ? req.body : {};
}

function signHomeServicePaymentToken({ transactionId, serviceType, amount, userId }) {
  const secret =
    process.env.MONEYFUSION_API_KEY ||
    process.env.SESSION_SECRET ||
    'dokya-home-services-escrow-hmac-key';
  const raw = `${transactionId}|${serviceType}|${amount}|${userId}`;
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

async function verifyMoneyFusionStatus(tokenOrTxId) {
  const cleanId = String(tokenOrTxId || '').trim();
  if (!cleanId) {
    return { isPaid: false, isFailed: false, status: 'EMPTY_ID' };
  }

  try {
    const mfRes = await fetch(
      `https://pay.moneyfusion.net/paiementNotif/${encodeURIComponent(cleanId)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000)
      }
    );
    if (!mfRes.ok) {
      return { isPaid: false, isFailed: false, status: 'PENDING' };
    }
    const rawText = await mfRes.text();
    const json = rawText ? JSON.parse(rawText) : {};
    const pData = json.data && typeof json.data === 'object' ? json.data : json;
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
      isFailed,
      status: isPaid ? 'SUCCESS' : isFailed ? 'FAILED' : 'PENDING',
      transactionNumber: numeroTransaction,
      token: pData.tokenPay || pData._id || cleanId
    };
  } catch {
    return { isPaid: false, isFailed: false, status: 'PENDING' };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      paid: false,
      error: 'Méthode HTTP non autorisée.'
    });
  }

  let body;
  try {
    body = parseBody(req);
  } catch {
    return sendJson(res, 400, { paid: false, error: 'Corps JSON invalide.' });
  }

  try {
    const { mode, bookingId, transactionId, token, serverToken, serviceType, userId, amount } = body || {};
    const cleanBookingId = String(bookingId || '').trim();
    const liveCatalog = await fetchLiveHomeServiceCatalog();
    const catalogItem = liveCatalog[String(serviceType || '')];
    const passedAmount = Math.round(Number(amount) || 0);
    const resolvedAmount =
      cleanBookingId && passedAmount > 0
        ? passedAmount
        : catalogItem
          ? catalogItem.clientPrice
          : passedAmount;

    if ((!catalogItem && resolvedAmount <= 0) || (!transactionId && !token) || !userId) {
      return sendJson(res, 400, {
        paid: false,
        error: 'Paramètres de vérification invalides.'
      });
    }

    if (mode === 'moneyfusion') {
      const candidates = [String(token || '').trim(), String(transactionId || '').trim()].filter(
        (val, idx, arr) => Boolean(val) && arr.indexOf(val) === idx
      );
      let mfCheck = { isPaid: false, isFailed: false, status: 'PENDING', transactionNumber: '', token: '' };
      for (const candidate of candidates) {
        const resCheck = await verifyMoneyFusionStatus(candidate);
        mfCheck = resCheck;
        if (resCheck.isPaid || resCheck.isFailed) {
          break;
        }
      }

      if (!mfCheck.isPaid) {
        return sendJson(res, 200, {
          paid: false,
          failed: mfCheck.isFailed,
          status: mfCheck.status,
          error: mfCheck.isFailed
            ? 'Le paiement a été annulé ou refusé par Money Fusion.'
            : 'Paiement en attente de confirmation par Money Fusion.'
        });
      }

      return sendJson(res, 200, {
        paid: true,
        status: 'SUCCESS',
        paymentRef: String(mfCheck.transactionNumber || mfCheck.token || transactionId || token),
        amount: resolvedAmount,
        serviceType,
        verifiedAt: new Date().toISOString()
      });
    }

    const activeMfKey = String(process.env.MONEYFUSION_API_KEY || '').trim();
    if (activeMfKey) {
      return sendJson(res, 403, {
        paid: false,
        error: 'Mode sandbox désactivé lorsque Money Fusion est configuré.'
      });
    }

    const expectedSig = signHomeServicePaymentToken({
      transactionId: String(transactionId),
      serviceType: String(serviceType || ''),
      amount: resolvedAmount,
      userId: String(userId)
    });

    if (!serverToken || String(serverToken) !== expectedSig) {
      return sendJson(res, 403, {
        paid: false,
        error: 'Signature de paiement invalide.'
      });
    }

    return sendJson(res, 200, {
      paid: true,
      paymentRef: String(transactionId),
      amount: resolvedAmount,
      serviceType,
      verifiedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('[Vercel Home Services Verify Payment Error]:', err);
    return sendJson(res, 500, {
      paid: false,
      error: err?.message || 'Erreur de vérification du paiement.'
    });
  }
}
