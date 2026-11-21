(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let sites = null;
    try {
      sites = require('./site-registry.js');
    } catch {
      sites = null;
    }
    module.exports = factory(sites);
  } else {
    root.RuleOutUtils = factory(root.RuleOutSites || null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Sites) {
  'use strict';

  const TRACKING_PARAM_PREFIXES = [
    'utm_', 'hsa_', 'mc_', 'pk_', 'mtm_', 'vero_', 'oly_',
    'pd_rd_', 'pf_rd_', 'ath', 'aff_', 'spm_'
  ];
  const TRACKING_PARAMS = new Set([
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid',
    'ttclid', 'twclid', 'li_fat_id', 'epik', 'irgwc', 'irclickid', 'cjevent',
    'ref', 'ref_', 'referer', 'referrer', 'source', 'src', 'srsltid',
    'trk', 'trkinfo', 'trackingid', 'clickid', 'click_id', 'campaign_id',
    'ad_id', 'adset_id', 'srp', 'searchid', 'search_id', 'pos', 'rank',
    'dib', 'dib_tag', '_trkparms', '_trksid', 'hash', 'itmprp', 'amdata',
    'qid', 'sr', 'sprefix', 'crid', 'keywords', 'th', 'psc', 'tag',
    'content-id', 'linkcode', 'camp', 'creative', 's_kwcid', 'ef_id',
    'spm', 'pvid', 'algo_pvid', 'algo_exp_id', 'otracker', 'otracker1',
    'ppt', 'ppn', 'ssid', 'lid', 'affid', 'aff_id', 'mkt_tok',
    'impressionid', 'listing_page_source', 'attribution_id', 'si'
  ]);

  const MEANINGFUL_QUERY_KEYS = [
    'id', 'item_id', 'itemid', 'listing_id', 'listingid', 'posting_id',
    'postingid', 'jobid', 'job_id', 'jk', 'vjk', 'v', 'vin', 'sku', 'skuid',
    'pid', 'p_id', 'productid', 'product_id', 'prodid', 'adid', 'ad_id',
    'propertyid', 'zpid', 'ean', 'isbn', 'partnum', 'goods_id', 'hotelid',
    'flatshare_id', 'currentjobid', 'joblistingid', 'jid', 'lk'
  ];

  function getSitesRegistry() {
    if (Sites) return Sites;
    if (typeof globalThis !== 'undefined' && globalThis.RuleOutSites) {
      return globalThis.RuleOutSites;
    }
    return null;
  }

  function getRootDomain(hostname) {
    if (!hostname) return '';
    const clean = String(hostname).toLowerCase().replace(/^www\./, '');
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return clean;
    const parts = clean.split('.').filter(Boolean);
    if (parts.length <= 2) return clean;
    const secondLast = parts[parts.length - 2];
    const last = parts[parts.length - 1];
    // Handle common ccTLD two-part suffixes like .co.uk, .com.au, .co.jp, .com.br
    if (last.length === 2 && ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'ne', 'or'].includes(secondLast) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return parts.slice(-2).join('.');
  }

  function isTrackingParam(key) {
    const k = String(key || '').toLowerCase();
    if (TRACKING_PARAMS.has(k)) return true;
    return TRACKING_PARAM_PREFIXES.some((prefix) => k.startsWith(prefix));
  }

  const REDIRECT_PATH_RE = /\/(?:sspa\/click|gp\/slredirect|sp\/track|adclick|aclk|click|redirect|out|clck)\b/i;
  const REDIRECT_PARAMS = ['url', 'rd', 'redirect', 'redirect_url', 'adurl', 'target', 'dest', 'destination', 'u'];

  function unwrapRedirectUrl(urlObj, depth) {
    const level = depth || 0;
    if (level >= 2 || !urlObj || !REDIRECT_PATH_RE.test(urlObj.pathname)) {
      return urlObj;
    }

    for (const param of REDIRECT_PARAMS) {
      const candidate = urlObj.searchParams.get(param);
      if (!candidate) continue;
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      // Only follow absolute http(s) URLs or root-relative paths
      if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
        try {
          const next = new URL(trimmed, urlObj.origin);
          if (next.protocol === 'http:' || next.protocol === 'https:') {
            return unwrapRedirectUrl(next, level + 1);
          }
        } catch {
          // Ignore malformed redirect target
        }
      }
    }

    return urlObj;
  }

  /**
   * Produces a stable canonical key and clean URL for a listing across searches,
   * tracking parameters, sponsored redirects, and layout shifts. Supports 300+ built-in
   * site profiles, major e-commerce storefront engines (Shopify, WooCommerce, etc.),
   * and any website generically.
   */
  function normalizeListingUrl(rawUrl, baseUrl) {
    if (!rawUrl) return null;
    let urlObj;
    try {
      urlObj = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    } catch {
      return null;
    }

    if (!['http:', 'https:', 'file:'].includes(urlObj.protocol)) {
      return null;
    }

    if (urlObj.protocol !== 'file:') {
      urlObj = unwrapRedirectUrl(urlObj, 0);
    }

    const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
    const rootDomain = getRootDomain(host);
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

    // 1. Site-specific & platform-specific canonical ID normalization
    const registry = getSitesRegistry();
    if (registry && typeof registry.normalizeWithSite === 'function' && urlObj.protocol !== 'file:') {
      const matched = registry.normalizeWithSite(urlObj, rootDomain, host, pathname);
      if (matched) {
        return matched;
      }
    }

    // 2. Generic normalization for ANY website
    const keptParams = new URLSearchParams();
    const entries = Array.from(urlObj.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b));
    for (const [k, v] of entries) {
      if (!v) continue;
      if (isTrackingParam(k)) continue;
      // Preserve explicit IDs or short non-noisy query args
      if (MEANINGFUL_QUERY_KEYS.includes(k.toLowerCase()) || entries.length <= 3) {
        keptParams.append(k, v);
      }
    }

    const queryString = keptParams.toString();
    const cleanPath = urlObj.protocol === 'file:' ? urlObj.pathname : pathname;
    const normalized = `${host}${cleanPath}${queryString ? `?${queryString}` : ''}`;
    const cleanUrl = `${urlObj.origin}${cleanPath}${queryString ? `?${queryString}` : ''}`;

    return {
      key: normalized,
      cleanUrl,
      domain: rootDomain || 'local-file',
      host: host || 'local-file'
    };
  }

  /**
   * Returns built-in site profile metadata (name, category, etc.) if recognized.
   */
  function getSiteInfo(urlOrHostname) {
    const registry = getSitesRegistry();
    if (!registry || typeof registry.findSiteProfile !== 'function') return null;
    let host = String(urlOrHostname || '');
    try {
      if (host.includes('://')) {
        host = new URL(host).hostname;
      }
    } catch {
      // treat as hostname
    }
    const cleanHost = host.toLowerCase().replace(/^www\./, '');
    const rootDomain = getRootDomain(cleanHost);
    const profile = registry.findSiteProfile(cleanHost, rootDomain);
    if (!profile) return null;
    return {
      name: profile.name,
      category: profile.category,
      categoryLabel: (registry.CATEGORIES && registry.CATEGORIES[profile.category]) || profile.category
    };
  }

  /**
   * Extracts a readable price snapshot (e.g. "$18,950", "$2,400/mo", "₹1,24,999", "€1.299,99", "299,90 €")
   * from card text without catching unrelated plain numbers.
   */
  function extractPrice(text) {
    if (!text) return '';
    const cleaned = String(text).replace(/\s+/g, ' ').trim();

    // Prefix symbol or ISO/regional currency code followed by formatted number
    const prefixRe = /(?:(?:US|CA|AU|NZ|HK|MX|SG)\$|R\$|A\$|C\$|S\$|[$£€¥₹₩₽฿₱₫]|(?:Rp|RM|CHF|AED|SAR|USD|EUR|GBP|CAD|AUD|INR|JPY|KRW|SGD|NZD|ZAR)\s)\s?\d{1,3}(?:[,.]\d{2,3})*(?:[.,]\d{1,2})?(?:\s?(?:k|K|M))?(?:\s?\/\s?(?:mo|month|wk|week|yr|year|night|day|hr))?/i;
    const prefixMatch = cleaned.match(prefixRe);
    if (prefixMatch) {
      return prefixMatch[0].replace(/\s+/g, ' ').replace(/^([$£€¥₹₩₽฿₱₫])\s+/, '$1').replace(/\s?\/\s?/, '/').trim();
    }

    // Suffix currency format common in Europe (e.g. "1.299,99 €", "299,00€", "199 zł", "499 kr")
    const suffixRe = /\b\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?\s?(?:€|£|₽|zł(?=$|[\s.,;!?)\/])|kr\b)(?:\s?\/\s?(?:mo|month|wk|yr|night)\b)?/i;
    const suffixMatch = cleaned.match(suffixRe);
    if (suffixMatch) {
      return suffixMatch[0].replace(/\s+/g, ' ').replace(/\s?\/\s?/, '/').trim();
    }

    return '';
  }

  const DEFAULT_PRESET_TAGS = [
    'Too expensive',
    'Hidden fees',
    'Bad location',
    'Contacted seller',
    'Top pick'
  ];

  const CURRENCY_CODE_TO_SYMBOL = {
    USD: '$',
    'US$': '$',
    INR: '₹',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    KRW: '₩',
    RUB: '₽',
    THB: '฿',
    PHP: '₱',
    VND: '₫',
    BRL: 'R$',
    CAD: 'CA$',
    'C$': 'CA$',
    AUD: 'A$',
    SGD: 'S$',
    NZD: 'NZ$',
    HKD: 'HK$',
    MXN: 'MX$'
  };

  const SYMBOL_CURRENCIES = new Set(Object.values(CURRENCY_CODE_TO_SYMBOL));

  /**
   * Formats a numeric amount and ISO currency code (e.g. from JSON-LD or meta tags)
   * into a consistent price snapshot string.
   */
  function formatStructuredPrice(amount, currencyCode) {
    if (amount === null || amount === undefined || amount === '') return '';
    const num = typeof amount === 'number'
      ? amount
      : Number.parseFloat(String(amount).replace(/,/g, '').trim());
    if (!Number.isFinite(num) || num <= 0) return '';

    const code = String(currencyCode || '').trim().toUpperCase();
    if (!code) return '';
    const sym = CURRENCY_CODE_TO_SYMBOL[code] || code;
    const isInt = Number.isInteger(num);
    const formatted = new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      maximumFractionDigits: isInt ? 0 : 2,
      minimumFractionDigits: isInt ? 0 : 2
    }).format(num);

    return SYMBOL_CURRENCIES.has(sym) ? `${sym}${formatted}` : `${sym} ${formatted}`;
  }

  /**
   * Parses a formatted price string into numeric amount, normalized currency, and period suffix.
   */
  function parsePriceAmount(priceStr) {
    if (!priceStr) return null;
    const raw = String(priceStr).replace(/\s+/g, ' ').trim();
    if (!raw) return null;

    let working = raw;
    let suffix = '';
    const suffixMatch = working.match(/\/(mo|month|wk|week|yr|year|night|day|hr)$/i);
    if (suffixMatch) {
      const s = suffixMatch[1].toLowerCase();
      suffix = s === 'month' ? 'mo' : s === 'week' ? 'wk' : s === 'year' ? 'yr' : s;
      working = working.slice(0, suffixMatch.index).trim();
    }

    let currency = '';
    const prefixCur = working.match(/^((?:US|CA|AU|NZ|HK|MX|SG)\$|R\$|A\$|C\$|S\$|[$£€¥₹₩₽฿₱₫]|(?:Rp|RM|CHF|AED|SAR|USD|EUR|GBP|CAD|AUD|INR|JPY|KRW|SGD|NZD|ZAR))\s*/i);
    if (prefixCur) {
      const rawCur = prefixCur[1].toUpperCase();
      currency = CURRENCY_CODE_TO_SYMBOL[rawCur] || rawCur;
      working = working.slice(prefixCur[0].length).trim();
    } else {
      const suffixCur = working.match(/\s*(€|£|₽|zł|kr)$/i);
      if (suffixCur) {
        const rawCur = suffixCur[1];
        currency = CURRENCY_CODE_TO_SYMBOL[rawCur.toUpperCase()] || rawCur.toLowerCase();
        working = working.slice(0, suffixCur.index).trim();
      }
    }

    let multiplier = 1;
    const multMatch = working.match(/\s*([kKmM])$/);
    if (multMatch) {
      multiplier = multMatch[1].toLowerCase() === 'm' ? 1000000 : 1000;
      working = working.slice(0, multMatch.index).trim();
    }

    const numStr = working.replace(/\s+/g, '');
    if (!/^\d[\d.,]*$/.test(numStr)) return null;

    let normalizedNum = numStr;
    const lastComma = numStr.lastIndexOf(',');
    const lastDot = numStr.lastIndexOf('.');

    if (lastComma !== -1 && lastDot !== -1) {
      if (lastComma > lastDot) {
        // European: 1.299,99 -> 1299.99
        normalizedNum = numStr.replace(/\./g, '').replace(',', '.');
      } else {
        // US/UK: 1,299.99 -> 1299.99
        normalizedNum = numStr.replace(/,/g, '');
      }
    } else if (lastComma !== -1) {
      const afterComma = numStr.slice(lastComma + 1);
      const commaCount = (numStr.match(/,/g) || []).length;
      if (commaCount === 1 && afterComma.length >= 1 && afterComma.length <= 2) {
        // European decimal: 499,90 -> 499.90
        normalizedNum = numStr.replace(',', '.');
      } else {
        // Thousands separator: 18,950 or 1,24,999
        normalizedNum = numStr.replace(/,/g, '');
      }
    } else if (lastDot !== -1) {
      const afterDot = numStr.slice(lastDot + 1);
      const dotCount = (numStr.match(/\./g) || []).length;
      if (dotCount > 1 || (dotCount === 1 && afterDot.length === 3 && numStr.slice(0, lastDot).length <= 3 && multiplier === 1)) {
        // European thousands: 1.299 or 1.299.000
        normalizedNum = numStr.replace(/\./g, '');
      }
    }

    const parsed = Number.parseFloat(normalizedNum);
    if (!Number.isFinite(parsed)) return null;

    return {
      amount: parsed * multiplier,
      currency,
      suffix
    };
  }

  /**
   * Compares an initial saved price snapshot with a newly observed price.
   */
  function comparePrices(initialPrice, currentPrice) {
    if (!initialPrice || !currentPrice) return null;
    const initStr = String(initialPrice).trim();
    const currStr = String(currentPrice).trim();
    if (!initStr || !currStr || initStr === currStr) return null;

    const init = parsePriceAmount(initStr);
    const curr = parsePriceAmount(currStr);
    if (init && curr && init.currency === curr.currency && init.suffix === curr.suffix) {
      const diff = Number((curr.amount - init.amount).toFixed(2));
      if (Math.abs(diff) < 0.005) {
        return null;
      }
      const direction = diff < 0 ? 'down' : 'up';
      const percent = init.amount > 0 ? Math.round((Math.abs(diff) / init.amount) * 100) : 0;
      return {
        changed: true,
        direction,
        diff,
        percent,
        initialPrice: initStr,
        currentPrice: currStr
      };
    }

    return {
      changed: true,
      direction: 'changed',
      diff: null,
      percent: null,
      initialPrice: initStr,
      currentPrice: currStr
    };
  }

  /**
   * Builds a clean host permission pattern for Chrome optional_host_permissions.
   */
  function toOriginPattern(urlOrOrigin) {
    try {
      const u = new URL(urlOrOrigin);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      const root = getRootDomain(u.hostname);
      if (!root) return null;
      // Cover both apex and subdomains cleanly (e.g. *://*.cars.com/*)
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname) || u.hostname === 'localhost') {
        return `${u.protocol}//${u.hostname}/*`;
      }
      return `*://*.${root}/*`;
    } catch {
      return null;
    }
  }

  function escapeCsvCell(val) {
    const str = String(val == null ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportItemsToCsv(itemsObj) {
    const headers = ['Status', 'Title', 'Price Snapshot', 'Note', 'Domain', 'URL', 'Updated At', 'Collection', 'Initial Price'];
    const rows = [headers.join(',')];
    const items = Object.values(itemsObj || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    for (const item of items) {
      const status = item.hidden ? (item.saved ? 'Saved + Hidden' : 'Hidden') : (item.saved ? 'Saved' : 'Noted');
      rows.push([
        escapeCsvCell(status),
        escapeCsvCell(item.title || ''),
        escapeCsvCell(item.price || ''),
        escapeCsvCell(item.note || ''),
        escapeCsvCell(item.domain || ''),
        escapeCsvCell(item.url || ''),
        escapeCsvCell(item.updatedAt ? new Date(item.updatedAt).toISOString() : ''),
        escapeCsvCell(item.collection || ''),
        escapeCsvCell(item.initialPrice || item.price || '')
      ].join(','));
    }
    return rows.join('\n');
  }

  function utf8ByteLength(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    return unescape(encodeURIComponent(str)).length;
  }

  const SYNC_CHUNK_PREFIX = 'ro_sync_c_';
  const SYNC_META_KEY = 'ro_sync_meta';

  /**
   * Splits RuleOut state into chrome.storage.sync-safe chunks (<= 8KB per key, <= 100KB total).
   * Keeps the most recently updated items first if total data exceeds Chrome sync quota.
   */
  function buildSyncChunks(stateObj, opts) {
    const maxChunkBytes = (opts && opts.maxChunkBytes) || 7000;
    const maxTotalBytes = (opts && opts.maxTotalBytes) || 90000;
    const allItems = Object.values((stateObj && stateObj.items) || {})
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    const basePayload = {
      v: 1,
      settings: (stateObj && stateObj.settings) || {},
      customSelectors: (stateObj && stateObj.customSelectors) || {}
    };

    const serializeWithCount = (count, omitImages) => {
      const itemsSubset = {};
      for (let i = 0; i < count; i++) {
        const it = allItems[i];
        if (!it || !it.key) continue;
        if (omitImages) {
          const { image, ...rest } = it;
          itemsSubset[it.key] = rest;
        } else {
          itemsSubset[it.key] = it;
        }
      }
      return JSON.stringify({ ...basePayload, items: itemsSubset });
    };

    let omitImages = false;
    let chosenCount = allItems.length;
    let jsonStr = serializeWithCount(chosenCount, omitImages);

    if (utf8ByteLength(jsonStr) > maxTotalBytes) {
      omitImages = true;
      jsonStr = serializeWithCount(chosenCount, omitImages);
    }

    while (utf8ByteLength(jsonStr) > maxTotalBytes && chosenCount > 0) {
      chosenCount = Math.max(0, Math.floor(chosenCount * 0.8) - 1);
      jsonStr = serializeWithCount(chosenCount, omitImages);
    }

    // Split into UTF-8 safe chunks within maxChunkBytes (accounting for JSON escaping overhead)
    const chunks = {};
    const safeCharBudget = Math.max(200, Math.floor(maxChunkBytes * 0.85));
    let chunkIndex = 0;
    let offset = 0;
    while (offset < jsonStr.length) {
      let slice = jsonStr.slice(offset, offset + safeCharBudget);
      while (utf8ByteLength(JSON.stringify(slice)) > maxChunkBytes && slice.length > 1) {
        slice = slice.slice(0, Math.floor(slice.length * 0.8));
      }
      chunks[`${SYNC_CHUNK_PREFIX}${chunkIndex}`] = slice;
      offset += slice.length;
      chunkIndex += 1;
    }

    chunks[SYNC_META_KEY] = {
      v: 1,
      count: chunkIndex,
      updatedAt: Date.now(),
      syncedItems: chosenCount,
      totalItems: allItems.length,
      truncated: chosenCount < allItems.length
    };

    return {
      chunks,
      meta: chunks[SYNC_META_KEY]
    };
  }

  /**
   * Reassembles state stored by buildSyncChunks from chrome.storage.sync.get(null).
   */
  function parseSyncChunks(storageObj) {
    if (!storageObj || !storageObj[SYNC_META_KEY]) return null;
    const meta = storageObj[SYNC_META_KEY];
    if (!meta || typeof meta.count !== 'number' || meta.count < 1) return null;

    let joined = '';
    for (let i = 0; i < meta.count; i++) {
      const part = storageObj[`${SYNC_CHUNK_PREFIX}${i}`];
      if (typeof part !== 'string') return null;
      joined += part;
    }

    try {
      const parsed = JSON.parse(joined);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        settings: parsed.settings || {},
        customSelectors: parsed.customSelectors || {},
        items: parsed.items || {},
        meta
      };
    } catch {
      return null;
    }
  }

  return {
    DEFAULT_PRESET_TAGS,
    SYNC_CHUNK_PREFIX,
    SYNC_META_KEY,
    getRootDomain,
    isTrackingParam,
    normalizeListingUrl,
    getSiteInfo,
    extractPrice,
    formatStructuredPrice,
    parsePriceAmount,
    comparePrices,
    toOriginPattern,
    escapeCsvCell,
    exportItemsToCsv,
    buildSyncChunks,
    parseSyncChunks
  };
});
