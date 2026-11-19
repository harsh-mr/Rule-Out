(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RuleOutUtils = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TRACKING_PARAM_PREFIXES = ['utm_', 'hsa_', 'mc_', 'pk_', 'mtm_', 'vero_', 'oly_'];
  const TRACKING_PARAMS = new Set([
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid',
    'ref', 'ref_', 'referer', 'referrer', 'source', 'src', 'srsltid',
    'trk', 'trkinfo', 'trackingid', 'clickid', 'click_id', 'campaign_id',
    'ad_id', 'adset_id', 'srp', 'searchid', 'search_id', 'pos', 'rank',
    'dib', 'dib_tag', '_trkparms', '_trksid', 'hash', 'itmprp', 'amdata',
    'qid', 'sr', 'sprefix', 'crid', 'keywords', 'dib_tag', 'th', 'psc',
    'impressionid', 'listing_page_source', 'attribution_id', 'si'
  ]);

  const MEANINGFUL_QUERY_KEYS = [
    'id', 'item_id', 'itemid', 'listing_id', 'listingid', 'posting_id',
    'postingid', 'jobid', 'job_id', 'jk', 'v', 'vin', 'sku', 'pid',
    'adid', 'ad_id', 'product_id', 'productid', 'propertyid', 'zpid'
  ];

  function getRootDomain(hostname) {
    if (!hostname) return '';
    const clean = String(hostname).toLowerCase().replace(/^www\./, '');
    const parts = clean.split('.').filter(Boolean);
    if (parts.length <= 2) return clean;
    const secondLast = parts[parts.length - 2];
    const last = parts[parts.length - 1];
    // Handle common ccTLD two-part suffixes like .co.uk, .com.au
    if (last.length === 2 && ['co', 'com', 'org', 'net', 'gov', 'edu'].includes(secondLast) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return parts.slice(-2).join('.');
  }

  function isTrackingParam(key) {
    const k = String(key || '').toLowerCase();
    if (TRACKING_PARAMS.has(k)) return true;
    return TRACKING_PARAM_PREFIXES.some((prefix) => k.startsWith(prefix));
  }

  /**
   * Produces a stable canonical key and clean URL for a listing across searches,
   * tracking parameters, and layout shifts.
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

    const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
    const rootDomain = getRootDomain(host);
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

    // Site-specific canonical IDs so listings still match even if URL slugs change
    if (rootDomain === 'zillow.com') {
      const zpidMatch = pathname.match(/\/(\d+_zpid)/i) || urlObj.search.match(/zpid=(\d+)/i);
      if (zpidMatch) {
        const zpid = zpidMatch[1].toLowerCase().endsWith('_zpid') ? zpidMatch[1].toLowerCase() : `${zpidMatch[1]}_zpid`;
        return {
          key: `zillow.com:${zpid}`,
          cleanUrl: `${urlObj.origin}${pathname}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'amazon.com' || /^amazon\./.test(rootDomain)) {
      const asinMatch = pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
      if (asinMatch) {
        const asin = asinMatch[1].toUpperCase();
        return {
          key: `${rootDomain}:asin:${asin}`,
          cleanUrl: `${urlObj.origin}/dp/${asin}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'ebay.com' || /^ebay\./.test(rootDomain)) {
      const itmMatch = pathname.match(/\/itm\/(?:[^/]+\/)?(\d{8,16})/);
      if (itmMatch) {
        return {
          key: `${rootDomain}:itm:${itmMatch[1]}`,
          cleanUrl: `${urlObj.origin}/itm/${itmMatch[1]}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'facebook.com') {
      const fbmMatch = pathname.match(/\/marketplace\/item\/(\d+)/);
      if (fbmMatch) {
        return {
          key: `facebook.com:mp:${fbmMatch[1]}`,
          cleanUrl: `https://www.facebook.com/marketplace/item/${fbmMatch[1]}/`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'indeed.com') {
      const jk = urlObj.searchParams.get('jk') || urlObj.searchParams.get('vjk');
      if (jk) {
        return {
          key: `indeed.com:jk:${jk}`,
          cleanUrl: `${urlObj.origin}/viewjob?jk=${encodeURIComponent(jk)}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'linkedin.com') {
      const liJob = pathname.match(/\/jobs\/view\/(\d+)/) || (urlObj.searchParams.get('currentJobId') ? [null, urlObj.searchParams.get('currentJobId')] : null);
      if (liJob && liJob[1]) {
        return {
          key: `linkedin.com:job:${liJob[1]}`,
          cleanUrl: `https://www.linkedin.com/jobs/view/${liJob[1]}/`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'cars.com') {
      const carMatch = pathname.match(/\/vehicledetail\/([a-f0-9-]+)/i);
      if (carMatch) {
        return {
          key: `cars.com:${carMatch[1].toLowerCase()}`,
          cleanUrl: `${urlObj.origin}/vehicledetail/${carMatch[1]}/`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'cargurus.com') {
      const cgHash = urlObj.hash.match(/listing=(\d+)/);
      const cgParam = urlObj.searchParams.get('listingId') || urlObj.searchParams.get('inventoryListing');
      const cgPath = pathname.match(/\/(?:Cars|details)\/.*?-(\d{6,})/i) || pathname.match(/\/listing\/(\d+)/i);
      const id = (cgHash && cgHash[1]) || cgParam || (cgPath && cgPath[1]);
      if (id) {
        return {
          key: `cargurus.com:${id}`,
          cleanUrl: `${urlObj.origin}${pathname}${cgHash ? `#listing=${id}` : ''}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'autotrader.com') {
      const atId = urlObj.searchParams.get('listingId') || (pathname.match(/\/vehicledetails\/(\d+)/i) || [])[1];
      if (atId) {
        return {
          key: `autotrader.com:${atId}`,
          cleanUrl: `${urlObj.origin}/cars-for-sale/vehicledetails.xhtml?listingId=${encodeURIComponent(atId)}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'apartments.com') {
      const aptMatch = pathname.match(/\/([a-z0-9-]+)\/([a-z0-9]{6,10})$/i);
      if (aptMatch) {
        return {
          key: `apartments.com:${aptMatch[2].toLowerCase()}`,
          cleanUrl: `${urlObj.origin}${pathname}/`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'craigslist.org') {
      const clMatch = pathname.match(/\/(\d{7,14})\.html$/);
      if (clMatch) {
        return {
          key: `craigslist.org:${clMatch[1]}`,
          cleanUrl: `${urlObj.origin}${pathname}`,
          domain: rootDomain,
          host
        };
      }
    }

    if (rootDomain === 'etsy.com') {
      const etsyMatch = pathname.match(/\/listing\/(\d+)/);
      if (etsyMatch) {
        return {
          key: `etsy.com:${etsyMatch[1]}`,
          cleanUrl: `https://www.etsy.com/listing/${etsyMatch[1]}/`,
          domain: rootDomain,
          host
        };
      }
    }

    // Generic normalization for ANY website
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
   * Extracts a readable price snapshot (e.g. "$18,950", "$2,400/mo") from card text.
   */
  function extractPrice(text) {
    if (!text) return '';
    const cleaned = String(text).replace(/\s+/g, ' ').trim();
    const match = cleaned.match(/([$£€¥]\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?(?:\s?(?:k|K|M))?(?:\s?\/\s?(?:mo|month|wk|yr|night))?)/);
    if (!match) return '';
    return match[1].replace(/\s+/g, '');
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
    const headers = ['Status', 'Title', 'Price Snapshot', 'Note', 'Domain', 'URL', 'Updated At'];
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
        escapeCsvCell(item.updatedAt ? new Date(item.updatedAt).toISOString() : '')
      ].join(','));
    }
    return rows.join('\n');
  }

  return {
    getRootDomain,
    isTrackingParam,
    normalizeListingUrl,
    extractPrice,
    toOriginPattern,
    escapeCsvCell,
    exportItemsToCsv
  };
});
