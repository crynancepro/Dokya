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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Méthode non autorisée.' });
  }

  let body;
  try {
    body = parseBody(req);
  } catch {
    return sendJson(res, 400, { success: false, error: 'Corps JSON invalide.' });
  }

  try {
    const { address = '', neighborhood = '' } = body || {};
    const queryText = [
      String(address || '').trim(),
      String(neighborhood || '').trim(),
      'Sénégal'
    ]
      .filter(Boolean)
      .join(', ');

    if (!queryText) {
      return sendJson(res, 400, { success: false, error: 'Adresse manquante.' });
    }

    const apiKey = String(
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || ''
    ).trim();

    if (apiKey) {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        queryText
      )}&language=fr&key=${encodeURIComponent(apiKey)}`;
      const geoRes = await fetch(url);
      if (geoRes.status === 429) {
        return sendJson(res, 429, {
          success: false,
          error: { status: 'RESOURCE_EXHAUSTED', message: 'Geocoding quota reached' }
        });
      }
      const rawText = await geoRes.text();
      let geoData = {};
      try {
        geoData = rawText ? JSON.parse(rawText) : {};
      } catch {
        geoData = {};
      }
      if (geoData?.status === 'OVER_QUERY_LIMIT') {
        return sendJson(res, 429, {
          success: false,
          error: {
            status: 'RESOURCE_EXHAUSTED',
            message: geoData?.error_message || 'OVER_QUERY_LIMIT'
          }
        });
      }
      const loc = geoData?.results?.[0]?.geometry?.location;
      if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
        return sendJson(res, 200, {
          success: true,
          lat: loc.lat,
          lng: loc.lng,
          formattedAddress: geoData.results[0].formatted_address || queryText
        });
      }
    }

    const lower = queryText.toLowerCase();
    const presets = [
      ['almadies', 14.7453, -17.5144],
      ['plateau', 14.6697, -17.4381],
      ['mermoz', 14.7068, -17.4754],
      ['ngor', 14.7501, -17.5162],
      ['yoff', 14.7567, -17.4773],
      ['sacre coeur', 14.7165, -17.4662],
      ['sacré-cœur', 14.7165, -17.4662],
      ['ouakam', 14.7248, -17.4893],
      ['fann', 14.6919, -17.4685],
      ['point e', 14.6968, -17.4562],
      ['parcelles', 14.7647, -17.4417],
      ['pikine', 14.7549, -17.3907],
      ['guediawaye', 14.7761, -17.4005],
      ['rufisque', 14.7167, -17.2667],
      ['thies', 14.791, -16.9359]
    ];
    for (const [key, lat, lng] of presets) {
      if (lower.includes(key)) {
        return sendJson(res, 200, {
          success: true,
          lat,
          lng,
          formattedAddress: queryText,
          fallback: true
        });
      }
    }

    return sendJson(res, 200, {
      success: true,
      lat: 14.7167,
      lng: -17.4677,
      formattedAddress: queryText,
      fallback: true
    });
  } catch (err) {
    return sendJson(res, 500, {
      success: false,
      error: err?.message || 'Erreur de géocodage.'
    });
  }
}
