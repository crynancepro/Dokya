import crypto from 'node:crypto';

const DEFAULT_PROJECT_ID = 'gen-lang-client-0865957742';
const DEFAULT_DATABASE_ID = 'ai-studio-gnrateurdecvlett-49cc73ad-7657-4218-be85-c050974ca976';

const DEFAULT_HOME_SERVICE_CATALOG = {
  car_wash: {
    name: 'Lavage Auto Mobile',
    clientPrice: 1750,
    providerShare: 1250,
    commissionAmount: 500
  },
  car_wash_urgent: {
    name: 'Lavage Auto Urgent ⚡',
    clientPrice: 3000,
    providerShare: 1750,
    commissionAmount: 1250
  },
  home_cleaning: {
    name: 'Nettoyage Maison',
    clientPrice: 5000,
    providerShare: 3000,
    commissionAmount: 2000
  }
};

function extractFirestoreNumber(field, fallback) {
  if (!field || typeof field !== 'object') return fallback;
  const raw = field.integerValue ?? field.doubleValue;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

async function fetchLiveHomeServiceCatalog() {
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    DEFAULT_PROJECT_ID
  ).trim();
  const envDatabaseId = (
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.FIREBASE_DATABASE_ID ||
    process.env.FIRESTORE_DATABASE_ID ||
    ''
  ).trim();
  const databaseId =
    envDatabaseId && envDatabaseId !== '(default)' ? envDatabaseId : DEFAULT_DATABASE_ID;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/settings/pricing`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return { live: false, catalog: DEFAULT_HOME_SERVICE_CATALOG };
    const json = await res.json();
    const fields = json?.fields || {};
    const carFields = fields.car_wash?.mapValue?.fields || {};
    const carUrgentFields = fields.car_wash_urgent?.mapValue?.fields || {};
    const cleanFields = fields.home_cleaning?.mapValue?.fields || {};

    return {
      live: true,
      catalog: {
        car_wash: {
          name: 'Lavage Auto Mobile',
          clientPrice:
            extractFirestoreNumber(carFields.clientPrice, DEFAULT_HOME_SERVICE_CATALOG.car_wash.clientPrice) ||
            DEFAULT_HOME_SERVICE_CATALOG.car_wash.clientPrice,
          providerShare: extractFirestoreNumber(
            carFields.providerShare,
            DEFAULT_HOME_SERVICE_CATALOG.car_wash.providerShare
          ),
          commissionAmount: extractFirestoreNumber(
            carFields.commissionAmount,
            DEFAULT_HOME_SERVICE_CATALOG.car_wash.commissionAmount
          )
        },
        car_wash_urgent: {
          name: 'Lavage Auto Urgent ⚡',
          clientPrice:
            extractFirestoreNumber(
              carUrgentFields.clientPrice,
              DEFAULT_HOME_SERVICE_CATALOG.car_wash_urgent.clientPrice
            ) || DEFAULT_HOME_SERVICE_CATALOG.car_wash_urgent.clientPrice,
          providerShare: extractFirestoreNumber(
            carUrgentFields.providerShare,
            DEFAULT_HOME_SERVICE_CATALOG.car_wash_urgent.providerShare
          ),
          commissionAmount: extractFirestoreNumber(
            carUrgentFields.commissionAmount,
            DEFAULT_HOME_SERVICE_CATALOG.car_wash_urgent.commissionAmount
          )
        },
        home_cleaning: {
          name: 'Nettoyage Maison',
          clientPrice:
            extractFirestoreNumber(
              cleanFields.clientPrice,
              DEFAULT_HOME_SERVICE_CATALOG.home_cleaning.clientPrice
            ) || DEFAULT_HOME_SERVICE_CATALOG.home_cleaning.clientPrice,
          providerShare: extractFirestoreNumber(
            cleanFields.providerShare,
            DEFAULT_HOME_SERVICE_CATALOG.home_cleaning.providerShare
          ),
          commissionAmount: extractFirestoreNumber(
            cleanFields.commissionAmount,
            DEFAULT_HOME_SERVICE_CATALOG.home_cleaning.commissionAmount
          )
        }
      }
    };
  } catch {
    return { live: false, catalog: DEFAULT_HOME_SERVICE_CATALOG };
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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      success: false,
      error: 'Méthode HTTP non autorisée. Utilisez POST.'
    });
  }

  let body;
  try {
    body = parseBody(req);
  } catch {
    return sendJson(res, 400, {
      success: false,
      error: 'Corps de requête JSON invalide.'
    });
  }

  try {
    const {
      bookingId = '',
      amount,
      serviceType = '',
      isUrgent = false,
      washOption = '',
      standardCount,
      urgentCount,
      customerName = '',
      customerPhone = '',
      phoneNumber = '',
      neighborhood = '',
      address = '',
      userId = '',
      userEmail = '',
      userName = '',
      paymentMethodType = 'mobile_money',
      operator = 'wave',
      cryptoNetwork = 'USDTTRC20'
    } = body || {};

    const cleanBookingId = String(bookingId || '').trim();
    const cleanServiceType = String(serviceType || '').trim();
    const cleanIsUrgent =
      cleanServiceType === 'car_wash' &&
      (Boolean(isUrgent) || String(washOption || '').trim().toLowerCase() === 'urgent');
    const hasExplicitCounts =
      cleanServiceType === 'car_wash' &&
      (standardCount !== undefined || urgentCount !== undefined);
    const resolvedStdCount =
      cleanServiceType === 'car_wash'
        ? hasExplicitCounts
          ? Math.max(0, Math.min(20, Math.floor(Number(standardCount) || 0)))
          : cleanIsUrgent
            ? 0
            : 1
        : 0;
    const resolvedUrgCount =
      cleanServiceType === 'car_wash'
        ? hasExplicitCounts
          ? Math.max(0, Math.min(20, Math.floor(Number(urgentCount) || 0)))
          : cleanIsUrgent
            ? 1
            : 0
        : 0;
    const totalVehicleCount = resolvedStdCount + resolvedUrgCount;
    const resolvedWashOption =
      cleanServiceType === 'car_wash' && resolvedUrgCount > 0 && resolvedStdCount === 0
        ? 'urgent'
        : 'standard';

    const { live: hasLiveCatalog, catalog: liveCatalog } = await fetchLiveHomeServiceCatalog();
    const stdCatalogItem = liveCatalog.car_wash;
    const urgCatalogItem = liveCatalog.car_wash_urgent;
    const catalogItem = liveCatalog[cleanIsUrgent ? 'car_wash_urgent' : cleanServiceType];

    const passedAmount = Math.round(Number(amount) || 0);
    let resolvedAmount = passedAmount;
    let resolvedProviderShare = cleanIsUrgent ? 1750 : 1250;
    let resolvedAdminMargin = Math.max(0, resolvedAmount - resolvedProviderShare);
    let resolvedServiceName = catalogItem ? catalogItem.name : cleanServiceType || 'Service Dokya';

    if (cleanServiceType === 'car_wash' && stdCatalogItem && urgCatalogItem) {
      if (totalVehicleCount < 1 || totalVehicleCount > 20) {
        return sendJson(res, 400, {
          success: false,
          error: 'Le nombre de véhicules doit être compris entre 1 et 20.'
        });
      }
      resolvedAmount =
        resolvedStdCount * stdCatalogItem.clientPrice +
        resolvedUrgCount * urgCatalogItem.clientPrice;
      resolvedProviderShare =
        resolvedStdCount * stdCatalogItem.providerShare +
        resolvedUrgCount * urgCatalogItem.providerShare;
      resolvedAdminMargin =
        resolvedStdCount * stdCatalogItem.commissionAmount +
        resolvedUrgCount * urgCatalogItem.commissionAmount;
      resolvedServiceName =
        totalVehicleCount >= 2
          ? `Lavage Auto Groupé (${totalVehicleCount} véhicules)`
          : resolvedUrgCount > 0
            ? urgCatalogItem.name
            : stdCatalogItem.name;
    } else if (hasLiveCatalog && catalogItem) {
      resolvedAmount = catalogItem.clientPrice;
      resolvedProviderShare = catalogItem.providerShare;
      resolvedAdminMargin = catalogItem.commissionAmount;
    } else if (catalogItem) {
      resolvedAmount = passedAmount >= 100 ? passedAmount : catalogItem.clientPrice;
      resolvedProviderShare = catalogItem.providerShare;
      resolvedAdminMargin = catalogItem.commissionAmount;
    }

    if (!catalogItem && resolvedAmount <= 0) {
      return sendJson(res, 400, {
        success: false,
        error: 'Service ou montant invalide. Choisissez Lavage Auto Mobile ou Nettoyage Maison.'
      });
    }

    const cleanUserId = String(userId || '').trim();
    const cleanCustomerName = String(customerName || userName || 'Client Dokya').trim() || 'Client Dokya';
    const cleanPhone = String(customerPhone || phoneNumber || '').trim();
    const cleanNeighborhood = String(neighborhood || '').trim();
    const cleanAddress = String(address || '').trim();

    if (!cleanUserId && !cleanBookingId) {
      return sendJson(res, 401, {
        success: false,
        error: 'Authentification ou identifiant de réservation requis.'
      });
    }

    if (!cleanBookingId && (cleanNeighborhood.length < 2 || cleanAddress.length < 3)) {
      return sendJson(res, 400, {
        success: false,
        error: 'Veuillez renseigner votre quartier et votre adresse complète.'
      });
    }

    if (paymentMethodType !== 'crypto' && cleanPhone.length < 6) {
      return sendJson(res, 400, {
        success: false,
        error: 'Veuillez renseigner un numéro de téléphone valide.'
      });
    }

    const transactionId = `HS-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const paymentMethodLabel =
      paymentMethodType === 'crypto' ? `Crypto (${cryptoNetwork})` : `Mobile Money (${operator})`;

    const apiKey = String(process.env.MONEYFUSION_API_KEY || '').trim();
    const explicitPaymentUrl = String(process.env.MONEYFUSION_PAYMENT_URL || '').trim();
    const customMfUrl = String(process.env.MONEYFUSION_API_URL || '').trim();

    if (apiKey || explicitPaymentUrl) {
      let targetEndpoint = explicitPaymentUrl || customMfUrl || 'https://api.moneyfusion.net/api/v1/payments';
      if (targetEndpoint === 'https://api.moneyfusion.net' || targetEndpoint === 'https://api.moneyfusion.net/') {
        targetEndpoint = 'https://api.moneyfusion.net/api/v1/payments';
      }

      const hostProto = req.headers['x-forwarded-proto'] || 'https';
      const hostName = req.headers['x-forwarded-host'] || req.headers.host;
      const inferredOrigin = hostName ? `${hostProto}://${hostName}` : '';
      const appBaseUrl = (
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.VITE_APP_URL ||
        inferredOrigin ||
        'https://www.dokya.site'
      ).replace(/\/$/, '');

      const returnUrl = `${appBaseUrl}/app/client?hs_payment=return&tx=${encodeURIComponent(
        transactionId
      )}&serviceType=${encodeURIComponent(cleanServiceType)}&washOption=${encodeURIComponent(
        resolvedWashOption
      )}${
        cleanServiceType === 'car_wash'
          ? `&standardCount=${resolvedStdCount}&urgentCount=${resolvedUrgCount}`
          : ''
      }${cleanBookingId ? `&bookingId=${encodeURIComponent(cleanBookingId)}` : ''}`;
      const webhookUrl = `${appBaseUrl}/api/webhooks/moneyfusion`;

      const paymentPayload = {
        amount: resolvedAmount,
        totalPrice: resolvedAmount,
        fee_take_over: true,
        moyen_paiement: paymentMethodType === 'crypto' ? 'crypto' : 'mobile_money',
        payment_method: paymentMethodType === 'crypto' ? 'crypto' : operator,
        crypto_currency: paymentMethodType === 'crypto' ? cryptoNetwork : undefined,
        article: [{ [resolvedServiceName]: resolvedAmount }],
        personal_Info: [
          {
            userId: cleanUserId || cleanBookingId,
            bookingId: cleanBookingId || undefined,
            userEmail: String(userEmail || ''),
            serviceType: cleanServiceType,
            isUrgent: resolvedWashOption === 'urgent',
            washOption: resolvedWashOption,
            standardCount: resolvedStdCount,
            urgentCount: resolvedUrgCount,
            vehicleCount: totalVehicleCount,
            providerShare: resolvedProviderShare,
            adminMargin: resolvedAdminMargin,
            transactionId,
            amount: resolvedAmount
          }
        ],
        metadata: {
          bookingId: cleanBookingId || undefined,
          serviceType: cleanServiceType,
          isUrgent: resolvedWashOption === 'urgent',
          washOption: resolvedWashOption,
          standardCount: resolvedStdCount,
          urgentCount: resolvedUrgCount,
          vehicleCount: totalVehicleCount,
          providerShare: resolvedProviderShare,
          adminMargin: resolvedAdminMargin,
          transactionId,
          amount: resolvedAmount
        },
        numeroSend: cleanPhone || '00000000',
        nomclient: cleanCustomerName,
        return_url: returnUrl,
        webhook_url: webhookUrl
      };

      try {
        const mfRes = await fetch(targetEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}`, 'X-API-KEY': apiKey } : {})
          },
          body: JSON.stringify(paymentPayload)
        });

        const rawMfText = await mfRes.text();
        let mfData = {};
        try {
          mfData = rawMfText ? JSON.parse(rawMfText) : {};
        } catch {
          mfData = { message: rawMfText.slice(0, 200) };
        }

        const paymentUrl =
          mfData.url ||
          mfData.paymentUrl ||
          (mfData.token ? `https://pay.moneyfusion.net/checkout/${mfData.token}` : null);

        if (mfRes.ok && paymentUrl) {
          return sendJson(res, 200, {
            success: true,
            mode: 'moneyfusion',
            paymentUrl,
            checkoutUrl: paymentUrl,
            token: mfData.token || transactionId,
            transactionId,
            bookingId: cleanBookingId || null,
            amount: resolvedAmount,
            serviceType: cleanServiceType,
            serviceName: resolvedServiceName,
            isUrgent: cleanIsUrgent,
            washOption: resolvedWashOption,
            providerShare: resolvedProviderShare,
            adminMargin: resolvedAdminMargin,
            paymentMethodLabel
          });
        }

        return sendJson(res, mfRes.status >= 400 ? mfRes.status : 502, {
          success: false,
          error:
            mfData.message ||
            mfData.error ||
            'Impossible de générer le lien de paiement Money Fusion.'
        });
      } catch (mfErr) {
        return sendJson(res, 502, {
          success: false,
          error: mfErr?.message || 'Erreur de communication avec Money Fusion.'
        });
      }
    }

    // Preview / Sandbox checkout fallback when Money Fusion merchant API key is not configured
    const serverToken = signHomeServicePaymentToken({
      transactionId,
      serviceType: cleanServiceType,
      amount: resolvedAmount,
      userId: cleanUserId || cleanBookingId
    });

    return sendJson(res, 200, {
      success: true,
      mode: 'sandbox',
      paymentUrl: null,
      checkoutUrl: null,
      transactionId,
      bookingId: cleanBookingId || null,
      serverToken,
      amount: resolvedAmount,
      serviceType: cleanServiceType,
      serviceName: resolvedServiceName,
      isUrgent: cleanIsUrgent,
      washOption: resolvedWashOption,
      providerShare: resolvedProviderShare,
      adminMargin: resolvedAdminMargin,
      paymentMethodLabel
    });
  } catch (err) {
    console.error('[Vercel Home Services Checkout Error]:', err);
    return sendJson(res, 500, {
      success: false,
      error: err?.message || 'Erreur interne lors de l’initialisation du paiement.'
    });
  }
}
