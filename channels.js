// src/services/channels.js
//
// Lead attribution: WHERE did each quote request come from?
//
// Every client gets a `channel` (one of the keys below). For website quotes
// it's worked out automatically from the link the visitor arrived on (UTM
// tags / Google Ads click id / referring site - see inferWebsiteChannel).
// For quotes typed in by hand, it's picked from the "Comment nous a-t-il
// trouvé ?" dropdown on the new-client form.
//
// The "Rapport Canaux" page groups clients by this to show which marketing
// actually turns into quotes, shipments and margin.

const CHANNELS = {
  google_ads:     'Google Ads',
  organic_search: 'Recherche Google (gratuite)',
  cold_email:     'Email de prospection',
  linkedin:       'LinkedIn',
  facebook:       'Facebook / Instagram',
  marketplace:    'Plateforme de demandes (Freightnet, CargoLinked…)',
  network:        'Réseau de transitaires (WCA, JCtrans…)',
  whatsapp:       'WhatsApp / contacts personnels',
  referral:       'Recommandation',
  phone:          'Appel téléphonique',
  direct:         'Site web (accès direct)',
  other:          'Autre'
};

// Older rows created before channel tracking existed have channel = null.
function channelKeyFor(client) {
  if (client.channel && CHANNELS[client.channel]) return client.channel;
  return client.source === 'website' ? '_legacy_website' : '_legacy_manual';
}

function channelLabel(keyOrClient) {
  const key = typeof keyOrClient === 'string' ? keyOrClient : channelKeyFor(keyOrClient || {});
  if (CHANNELS[key]) return CHANNELS[key];
  if (key === '_legacy_website') return 'Site web (avant le suivi)';
  if (key === '_legacy_manual') return 'Ajout manuel (non précisé)';
  return 'Autre';
}

const clean = (v, max = 200) => (v == null || v === '' ? null : String(v).slice(0, max));

// The website sends `attribution` = { utm_source, utm_medium, utm_campaign,
// utm_term, utm_content, gclid, landingPage, referrer, firstVisitAt }.
// Everything is optional and length-capped - it's visitor-controlled data.
function sanitizeAttribution(a) {
  if (!a || typeof a !== 'object') return {};
  const firstVisit = a.firstVisitAt ? new Date(a.firstVisitAt) : null;
  return {
    utmSource: clean(a.utm_source, 100),
    utmMedium: clean(a.utm_medium, 100),
    utmCampaign: clean(a.utm_campaign, 200),
    utmTerm: clean(a.utm_term, 200),
    utmContent: clean(a.utm_content, 200),
    gclid: clean(a.gclid, 300),
    landingPage: clean(a.landingPage, 500),
    referrer: clean(a.referrer, 500),
    firstVisitAt: firstVisit && !isNaN(firstVisit) ? firstVisit : null
  };
}

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; }
}

// Decide the channel for a website quote from its sanitized attribution.
// Order matters: an explicit tag on the link beats the referring site.
function inferWebsiteChannel(att) {
  const src = (att.utmSource || '').toLowerCase();
  const med = (att.utmMedium || '').toLowerCase();

  if (att.gclid || (src === 'google' && ['cpc', 'ppc', 'paid', 'ads'].includes(med))) return 'google_ads';
  if (med === 'email' || src === 'email' || src === 'cold_email') return 'cold_email';
  // Marketplaces/networks are checked before social networks so a name like
  // "freightnet" (contains "ig") or "cargolinked" can't be misread.
  if (['freightnet', 'cargolinked', 'searates', 'dfalliance'].some((s) => src.includes(s))) return 'marketplace';
  if (['wcaworld', 'jctrans'].some((s) => src.includes(s)) || ['wca', 'network'].includes(src)) return 'network';
  if (src.includes('linkedin')) return 'linkedin';
  // Short codes (fb, ig) must match exactly - as substrings they'd catch
  // unrelated words.
  if (src.includes('facebook') || src.includes('instagram') || ['fb', 'ig', 'meta'].includes(src)) return 'facebook';
  if (src.includes('whatsapp') || src === 'wa') return 'whatsapp';
  if (src) return 'other';

  const ref = hostOf(att.referrer);
  if (!ref) return 'direct';
  if (/(^|\.)google\.|(^|\.)bing\.com$|(^|\.)yahoo\.|duckduckgo\.com$/.test(ref)) return 'organic_search';
  if (ref.includes('linkedin.') || ref === 'lnkd.in') return 'linkedin';
  if (/(facebook|instagram|fb)\.(com|me)$/.test(ref) || ref === 'l.facebook.com' || ref === 'l.instagram.com') return 'facebook';
  if (ref.includes('whatsapp')) return 'whatsapp';
  if (ref.includes('unitedtransportsolutions.com')) return 'direct';
  return 'referral';
}

// For the manual form's dropdown - anything unknown is stored as null
// rather than an arbitrary string.
function normalizeManualChannel(value) {
  return value && CHANNELS[value] ? value : null;
}

module.exports = {
  CHANNELS,
  channelKeyFor,
  channelLabel,
  sanitizeAttribution,
  inferWebsiteChannel,
  normalizeManualChannel
};
