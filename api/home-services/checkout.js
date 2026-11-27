import crypto from 'node:crypto';

const HOME_SERVICE_CATALOG = {
  car_wash: {
    name: 'Lavage Auto Mobile',
    clientPrice: 1750,
    providerShare: 1250,
    commissionAmount: 500
  },
  home_cleaning: {
    name: 'Nettoyage Maison',
    clientPrice: 5000,
    providerShare: 3000,
    commissionAmount: 2000
  }
};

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

    const cleanServiceType = String(serviceType || '').trim();
    const catalogItem = HOME_SERVICE_CATALOG[cleanServiceType];

    const resolvedAmount = catalogItem ? catalogItem.clientPrice : Math.round(Number(amount) || 0);
    const resolvedServiceName = catalogItem ? catalogItem.name : cleanServiceType || 'Service Dokya';

    if (!catalogItem && resolvedAmount <= 0) {
      return sendJson(res, 400, {
        success: false,
        error: 'Service ou montant invalide. Choisissez Lavage Auto Mobile ou Nettoyage Maison.'
      });
    }

    const cleanBookingId = String(bookingId || '').trim();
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
      )}&serviceType=${encodeURIComponent(cleanServiceType)}${
        cleanBookingId ? `&bookingId=${encodeURIComponent(cleanBookingId)}` : ''
      }`;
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
            transactionId,
            amount: resolvedAmount
          }
        ],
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
