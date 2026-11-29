(function () {
  'use strict';

  if (window.__ruleOutInitialized) {
    if (typeof window.__ruleOutRefresh === 'function') {
      window.__ruleOutRefresh();
    }
    return;
  }
  window.__ruleOutInitialized = true;

  const Utils = window.RuleOutUtils;
  const Sites = window.RuleOutSites || null;
  if (!Utils) return;

  const DEFAULT_TAGS = (Utils.DEFAULT_PRESET_TAGS && Utils.DEFAULT_PRESET_TAGS.slice()) || [
    'Too expensive',
    'Hidden fees',
    'Bad location',
    'Contacted seller',
    'Top pick'
  ];

  let state = {
    items: {},
    settings: {
      hideMode: 'dim',
      peekHidden: false,
      showButtonsMode: 'hover',
      collections: [],
      presetTags: DEFAULT_TAGS
    },
    customSelectors: {}
  };

  let scanTimer = null;
  let undoToastTimer = null;
  let pickerActive = false;
  let pickerHoveredEl = null;
  let pickerPendingTarget = null;
  let pickerRafId = 0;
  let lastKnownUrl = location.href;
  let writeSeq = 0;
  let scanGeneration = 0;
  let lastScrollAt = 0;
  let detailPriceCache = { url: '', price: '', ts: 0 };
  const unackedWriteIds = new Set();
  const cardMetaMap = new WeakMap();
  const cardCacheMap = new WeakMap();
  const observedPriceSynced = new Map();

  function yieldToMain() {
    if (typeof window !== 'undefined' && 'scheduler' in window && 'yield' in window.scheduler) {
      return window.scheduler.yield();
    }
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  async function writeLocalStorage(patch) {
    const id = ++writeSeq;
    unackedWriteIds.add(id);
    const fallbackTimer = setTimeout(() => unackedWriteIds.delete(id), 1500);
    try {
      await chrome.storage.local.set(patch);
    } catch (err) {
      clearTimeout(fallbackTimer);
      unackedWriteIds.delete(id);
      throw err;
    }
  }

  function getCurrentDomain() {
    return Utils.getRootDomain(location.hostname) || 'local-file';
  }

  function isCurrentPageDetailListing() {
    if (!Sites || typeof Sites.normalizeWithSite !== 'function') return false;
    try {
      const urlObj = new URL(location.href);
      if (urlObj.protocol === 'file:') return false;
      const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
      const rootDomain = Utils.getRootDomain(host);
      const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
      return Boolean(Sites.normalizeWithSite(urlObj, rootDomain, host, pathname));
    } catch {
      return false;
    }
  }

  function getPresetTags() {
    return Array.isArray(state.settings.presetTags) && state.settings.presetTags.length > 0
      ? state.settings.presetTags
      : DEFAULT_TAGS;
  }

  function getCollections() {
    return Array.isArray(state.settings.collections) ? state.settings.collections : [];
  }

  async function loadState() {
    const data = await chrome.storage.local.get(['items', 'settings', 'customSelectors']);
    state.items = data.items || {};
    state.settings = Object.assign(
      {
        hideMode: 'dim',
        peekHidden: false,
        showButtonsMode: 'hover',
        collections: [],
        presetTags: DEFAULT_TAGS
      },
      data.settings || {}
    );
    if (!Array.isArray(state.settings.collections)) state.settings.collections = [];
    if (!Array.isArray(state.settings.presetTags) || state.settings.presetTags.length === 0) {
      state.settings.presetTags = DEFAULT_TAGS.slice();
    }
    state.customSelectors = data.customSelectors || {};
    document.documentElement.classList.toggle('lk-always-show', state.settings.showButtonsMode === 'always');
  }

  function ensureCollectionExistsSync(name) {
    const clean = String(name || '').trim();
    if (!clean) return false;
    const list = getCollections();
    if (list.includes(clean)) return false;
    const nextCollections = [...list, clean].sort((a, b) => a.localeCompare(b));
    state.settings = { ...state.settings, collections: nextCollections };
    return true;
  }

  function dismissUndoToast() {
    if (undoToastTimer) {
      clearTimeout(undoToastTimer);
      undoToastTimer = null;
    }
    const existing = document.getElementById('lk-undo-toast');
    if (existing) existing.remove();
  }

  function showUndoToast(title, key, prevSnapshot) {
    dismissUndoToast();
    if (!document.body) return;

    const toast = document.createElement('div');
    toast.id = 'lk-undo-toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <span class="lk-toast-msg">Hidden: ${escapeHtml(title || 'Listing')}</span>
      <button type="button" class="lk-toast-undo">Undo</button>
      <button type="button" class="lk-toast-close" aria-label="Dismiss">✕</button>
    `;

    toast.querySelector('.lk-toast-undo').addEventListener('click', () => {
      dismissUndoToast();
      const items = { ...state.items };
      if (prevSnapshot) {
        items[key] = prevSnapshot;
      } else {
        delete items[key];
      }
      state.items = items;
      refreshRenderedCards(key);
      renderDetailPill();
      writeLocalStorage({ items }).catch(() => {});
    });

    toast.querySelector('.lk-toast-close').addEventListener('click', dismissUndoToast);
    document.body.appendChild(toast);

    undoToastTimer = setTimeout(dismissUndoToast, 5500);
  }

  async function saveItem(itemData, opts) {
    const items = { ...state.items };
    const existing = items[itemData.key] || null;
    const prevSnapshot = existing ? { ...existing } : null;

    const nextPrice = itemData.price || (existing && existing.price) || '';
    const initialPrice = (existing && (existing.initialPrice || existing.price)) || nextPrice || '';
    const priceChanged = Boolean(existing && existing.price && nextPrice && existing.price !== nextPrice);
    const nextCollection = typeof itemData.collection === 'string'
      ? itemData.collection.trim()
      : ((existing && existing.collection) || '');

    const collectionAdded = nextCollection ? ensureCollectionExistsSync(nextCollection) : false;

    const merged = {
      key: itemData.key,
      url: itemData.url || (existing && existing.url),
      domain: itemData.domain || (existing && existing.domain),
      title: itemData.title || (existing && existing.title) || 'Saved listing',
      price: nextPrice,
      initialPrice,
      priceUpdatedAt: priceChanged ? Date.now() : ((existing && existing.priceUpdatedAt) || undefined),
      image: itemData.image || (existing && existing.image) || '',
      collection: nextCollection,
      hidden: typeof itemData.hidden === 'boolean' ? itemData.hidden : Boolean(existing && existing.hidden),
      saved: typeof itemData.saved === 'boolean' ? itemData.saved : Boolean(existing && existing.saved),
      note: typeof itemData.note === 'string' ? itemData.note.trim() : ((existing && existing.note) || ''),
      createdAt: (existing && existing.createdAt) || Date.now(),
      updatedAt: Date.now()
    };

    if (!merged.hidden && !merged.saved && !merged.note) {
      delete items[itemData.key];
    } else {
      items[itemData.key] = merged;
    }

    state.items = items;
    refreshRenderedCards(itemData.key);
    renderDetailPill();

    if (opts && opts.showUndoOnHide && merged.hidden && !(prevSnapshot && prevSnapshot.hidden)) {
      showUndoToast(merged.title, itemData.key, prevSnapshot);
    }

    const patch = collectionAdded ? { items, settings: state.settings } : { items };
    await writeLocalStorage(patch);
  }

  async function recordObservedPrice(key, livePrice) {
    if (!key || !livePrice) return;
    if (observedPriceSynced.get(key) === livePrice) return;
    observedPriceSynced.set(key, livePrice);

    const existing = state.items[key];
    if (!existing || existing.price === livePrice) return;

    const items = {
      ...state.items,
      [key]: {
        ...existing,
        initialPrice: existing.initialPrice || existing.price || livePrice,
        price: livePrice,
        priceUpdatedAt: Date.now()
      }
    };
    state.items = items;
    await writeLocalStorage({ items });
  }

  function isInsideChromeUi(el) {
    if (!el || !el.closest) return false;
    return Boolean(
      el.closest('header, nav, footer, #lk-modal-backdrop, #lk-detail-pill, #lk-picker-banner, #lk-undo-toast, .lk-toolbar, .lk-note-badge, .lk-price-badge')
    );
  }

  function pickBestLink(card) {
    if (!card) return null;
    if (card.tagName === 'A' && card.getAttribute('href')) {
      return card;
    }
    const rawAnchors = card.querySelectorAll('a[href]');
    const valid = [];
    for (const a of rawAnchors) {
      if (a.closest('.lk-toolbar, .lk-note-badge')) continue;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        continue;
      }
      const text = (a.textContent || '').trim().toLowerCase();
      if (
        text === 'save' || text === 'favorite' || text === 'compare' ||
        text === 'share' || text === 'report' || text === 'hide' ||
        text === 'quick view' || text === 'add to cart' || text === 'add to bag' ||
        text === 'wishlist' || text === 'buy now'
      ) {
        continue;
      }
      valid.push(a);
    }

    if (valid.length === 0) return null;
    if (valid.length === 1) return valid[0];

    let bestAnchor = valid[0];
    let bestScore = scoreAnchor(valid[0]);
    for (let i = 1; i < valid.length; i++) {
      const s = scoreAnchor(valid[i]);
      if (s > bestScore) {
        bestScore = s;
        bestAnchor = valid[i];
      }
    }
    return bestAnchor;
  }

  function scoreAnchor(a) {
    let score = 0;
    if (a.closest('h1, h2, h3, h4')) score += 40;
    const textLen = (a.textContent || '').trim().length;
    if (textLen >= 8 && textLen <= 140) score += 20;
    if (a.querySelector('img')) score += 10;
    const href = a.getAttribute('href') || '';
    if (/\/(item|items|listing|listings|dp|itm|ip|pd|p|product|products|sku|offer|deal|buy|shop|rooms|hotel|property|home|homedetails|vehicledetail|vehicle|car|job|jobs|viewjob|app|game|event)\b/i.test(href)) {
      score += 30;
    }
    if (href.length > 12) score += 5;
    return score;
  }

  function isUiNoiseOrPrice(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return true;
    const extracted = Utils.extractPrice(t);
    if (extracted && extracted.length >= t.length - 3) return true;
    if (/^[$£€¥₹₩₽฿₱₫]\s*\d/.test(t) && t.length <= 20) return true;
    return /^(bestseller|sponsored|ad|featured|promoted|add to compare|bank offer|free delivery|assured|flipkart assured|only \d+ left|quick view|view details|\d+(?:\.\d+)?\s*★?|\d[\d,]*\s*(?:ratings?|reviews?)(?:\s*&\s*\d[\d,]*\s*(?:ratings?|reviews?))?|\d+%\s*off)$/i.test(t);
  }

  function getCardPriceText(card) {
    if (!card.classList.contains('lk-card-host')) {
      return card.textContent || '';
    }
    let out = '';
    for (const node of card.childNodes) {
      if (node.nodeType === 1) {
        const cl = node.classList;
        if (
          cl &&
          (cl.contains('lk-toolbar') ||
            cl.contains('lk-note-badge') ||
            cl.contains('lk-hidden-banner') ||
            cl.contains('lk-price-badge'))
        ) {
          continue;
        }
      }
      out += node.textContent || '';
    }
    return out;
  }

  function extractCardMetadata(card, anchor) {
    let normalized = Utils.normalizeListingUrl(anchor.href, location.href);
    const asinAttr = card.getAttribute && card.getAttribute('data-asin');
    if (asinAttr && /^[A-Z0-9]{10}$/i.test(asinAttr.trim())) {
      const domain = getCurrentDomain();
      if (domain.startsWith('amazon.') && (!normalized || !normalized.key.includes(':asin:'))) {
        normalized = Utils.normalizeListingUrl(`${location.origin}/dp/${asinAttr.trim().toUpperCase()}`, location.href);
      }
    }
    if (!normalized) return null;

    let image = '';
    let imageAltTitle = '';
    const imgs = card.querySelectorAll('img');
    for (const img of imgs) {
      let w = img.naturalWidth || img.width || Number.parseInt(img.getAttribute('width'), 10) || 0;
      let h = img.naturalHeight || img.height || Number.parseInt(img.getAttribute('height'), 10) || 0;
      if (w === 0 && h === 0) {
        const rect = img.getBoundingClientRect();
        w = rect.width;
        h = rect.height;
      }
      if (w >= 50 && h >= 40) {
        if (!image) {
          image = img.currentSrc || img.src || '';
        }
        const alt = (img.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
        if (
          !imageAltTitle &&
          alt.length >= 4 &&
          alt.length <= 160 &&
          !/^(image|img|product|photo|thumbnail|logo|icon|banner|assured|flipkart|amazon)$/i.test(alt)
        ) {
          imageAltTitle = alt;
        }
        if (image && imageAltTitle) break;
      }
    }

    // Priority 1: Explicit heading or title element
    let title = '';
    const heading = card.querySelector('h1, h2, h3, h4, [class*="title" i], [data-testid*="title" i]');
    if (heading && !heading.closest('.lk-toolbar, .lk-note-badge')) {
      title = heading.textContent.replace(/\s+/g, ' ').trim();
    }

    // Priority 2: Explicit anchor title / aria-label attributes
    if (!title) {
      const attrTitle = (anchor.getAttribute('title') || anchor.getAttribute('aria-label') || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (attrTitle && !isUiNoiseOrPrice(attrTitle)) {
        title = attrTitle;
      }
    }

    // Priority 3: Compact link text (skip full-card anchor wrappers)
    if (!title) {
      const anchorText = (anchor.textContent || '').replace(/\s+/g, ' ').trim();
      const nestedBlocks = anchor.querySelectorAll('div, ul, li, p').length;
      if (nestedBlocks <= 1 && anchorText.length >= 4 && anchorText.length <= 100 && !isUiNoiseOrPrice(anchorText)) {
        title = anchorText;
      }
    }

    // Priority 4a: Product image alt text
    if (!title && imageAltTitle) {
      title = imageAltTitle;
    }

    // Priority 4b: Prominent non-price leaf text inside card
    if (!title) {
      let bestText = '';
      let bestScore = -1;
      const leaves = card.querySelectorAll('div, span, p, a');
      for (const el of leaves) {
        if (el.children.length > 0) continue;
        if (el.closest('.lk-toolbar, .lk-note-badge, .lk-hidden-banner, .lk-price-badge')) continue;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.length < 6 || t.length > 130) continue;
        if (isUiNoiseOrPrice(t)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const fs = Number.parseFloat(cs.fontSize) || 12;
        const fw = Number.parseInt(cs.fontWeight, 10) || 400;
        const score = fs + (fw >= 500 ? 4 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestText = t;
        }
      }
      if (bestText) title = bestText;
    }

    // Priority 4c: Raw anchor fallback
    if (!title) {
      title = (anchor.textContent || '').replace(/\s+/g, ' ').trim();
    }
    if (!title || title.length < 3) {
      title = normalized.cleanUrl;
    }
    if (title.length > 140) title = title.slice(0, 137) + '...';

    // Grab price without cloning DOM or reading RuleOut badges
    const price = Utils.extractPrice(getCardPriceText(card));

    return {
      key: normalized.key,
      url: normalized.cleanUrl,
      domain: normalized.domain,
      title,
      price,
      image
    };
  }

  function findCandidateCards() {
    const domain = getCurrentDomain();
    const isDetailPage = isCurrentPageDetailListing();
    const candidates = new Set();
    const linkMap = new WeakMap();

    // 1. Custom domain selectors picked by user
    const customList = state.customSelectors[domain] || [];
    for (const sel of customList) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          if (!isInsideChromeUi(el)) candidates.add(el);
        });
      } catch {
        // Ignore invalid selector
      }
    }

    // 2. Built-in site registry selectors (300+ sites) & storefront platform adapters (Shopify, WooCommerce, etc.)
    if (Sites && typeof Sites.getCardSelectorsForDomain === 'function') {
      const { siteSelector, platformSelectors } = Sites.getCardSelectorsForDomain(location.hostname, domain);
      if (siteSelector) {
        try {
          document.querySelectorAll(siteSelector).forEach((el) => {
            if (!isInsideChromeUi(el)) candidates.add(el);
          });
        } catch {
          // Ignore invalid selector
        }
      }
      if (candidates.size === 0 && platformSelectors && platformSelectors.length > 0) {
        for (const pSel of platformSelectors) {
          try {
            document.querySelectorAll(pSel).forEach((el) => {
              if (isInsideChromeUi(el)) return;
              const rect = el.getBoundingClientRect();
              if (rect.width >= 110 && rect.height >= 60 && rect.height <= 950) {
                candidates.add(el);
              }
            });
          } catch {
            // Ignore invalid selector
          }
        }
      }
    }

    // 3. Explicit attribute hook
    document.querySelectorAll('[data-ruleout-card]').forEach((el) => candidates.add(el));

    // 4. Universal repeating-sibling card heuristic (fallback only when selectors didn't match and never on detail pages)
    if (candidates.size === 0 && !isDetailPage) {
      const maxCardWidth = Math.min(window.innerWidth * 0.92, 1280);
      const containers = document.querySelectorAll('ul, ol, main, section, div');
      for (const parent of containers) {
        if (isInsideChromeUi(parent)) continue;
        const children = Array.from(parent.children).filter(
          (c) => ['DIV', 'LI', 'ARTICLE', 'A'].includes(c.tagName) && !isInsideChromeUi(c)
        );
        if (children.length < 3 || children.length > 250) continue;

        const validChildren = [];
        for (const child of children) {
          if (candidates.has(child)) continue;
          if (child.querySelector('nav, [role="navigation"]')) continue;
          const rect = child.getBoundingClientRect();
          if (rect.width < 150 || rect.width > maxCardWidth || rect.height < 65 || rect.height > 900) continue;
          // Skip tiny chip/filter strips or full-page wrappers
          if (rect.height < 90 && rect.width > window.innerWidth * 0.75) continue;
          const link = pickBestLink(child);
          if (!link) continue;
          validChildren.push({ el: child, link });
        }

        if (validChildren.length >= 3) {
          const firstTag = validChildren[0].el.tagName;
          const matchingTag = validChildren.filter((item) => item.el.tagName === firstTag);
          if (matchingTag.length >= 3) {
            const distinctKeys = new Set();
            for (const item of matchingTag) {
              const norm = Utils.normalizeListingUrl(item.link.href, location.href);
              if (norm && norm.key) distinctKeys.add(norm.key);
            }
            if (distinctKeys.size >= 2) {
              matchingTag.forEach((item) => {
                candidates.add(item.el);
                linkMap.set(item.el, item.link);
              });
            }
          }
        }
      }
    }

    // Remove ancestor elements that wrap already-detected inner cards and self-referential cards on detail pages
    const pageNorm = isDetailPage ? Utils.normalizeListingUrl(location.href) : null;
    const allArr = Array.from(candidates);
    const results = [];
    for (const el of allArr) {
      if (el.offsetParent === null && !el.classList.contains('lk-card-collapsed')) continue;
      let wrapsChild = false;
      for (const other of allArr) {
        if (other !== el && el.contains(other)) {
          wrapsChild = true;
          break;
        }
      }
      if (wrapsChild) continue;
      const bestLink = linkMap.get(el) || pickBestLink(el);
      if (!bestLink) continue;
      if (pageNorm && pageNorm.key) {
        const cardNorm = Utils.normalizeListingUrl(bestLink.href, location.href);
        if (cardNorm && cardNorm.key === pageNorm.key) continue;
      }
      results.push({ card: el, link: bestLink });
    }
    return results;
  }

  function getCardStateSignature(item, meta) {
    const isHidden = Boolean(item && item.hidden);
    const isSaved = Boolean(item && item.saved);
    const noteText = (item && item.note) || '';
    const itemPrice = (item && item.price) || '';
    const initialPrice = (item && item.initialPrice) || '';
    const metaPrice = (meta && meta.price) || '';
    return `${isHidden ? '1' : '0'}\u0001${isSaved ? '1' : '0'}\u0001${noteText}\u0001${itemPrice}\u0001${initialPrice}\u0001${metaPrice}\u0001${state.settings.hideMode}\u0001${state.settings.peekHidden ? '1' : '0'}`;
  }

  function attachCardControls(card, precomputedLink) {
    const link = precomputedLink || pickBestLink(card);
    if (!link) return false;

    const rawHref = link.getAttribute('href') || '';
    const asin = (card.getAttribute && card.getAttribute('data-asin')) || '';
    const cached = cardCacheMap.get(card);

    if (
      cached &&
      card.classList.contains('lk-card-host') &&
      cached.anchor &&
      cached.anchor.isConnected &&
      card.contains(cached.anchor) &&
      cached.rawHref === rawHref &&
      cached.asin === asin
    ) {
      const nextSig = getCardStateSignature(state.items[cached.meta.key], cached.meta);
      if (cached.stateSig !== nextSig) {
        renderCardState(card, cached.meta);
      }
      return false;
    }

    const meta = extractCardMetadata(card, link);
    if (!meta) return false;

    card.classList.add('lk-card-host');
    card.dataset.lkKey = meta.key;
    cardMetaMap.set(card, meta);
    cardCacheMap.set(card, { anchor: link, rawHref, asin, meta, stateSig: null });

    let toolbar = card.querySelector(':scope > .lk-toolbar');
    const isNewAttachment = !toolbar;
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'lk-toolbar';
      toolbar.innerHTML = `
        <button type="button" class="lk-btn lk-btn-hide" title="Hide this listing">Hide</button>
        <button type="button" class="lk-btn lk-btn-note" title="Add or edit note">Note</button>
        <button type="button" class="lk-btn lk-btn-save" title="Save to shortlist">Save</button>
      `;

      const stopOnly = (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      };

      const stopAndRun = (fn) => (e) => {
        stopOnly(e);
        fn();
      };

      // Prevent host sites that listen on pointerdown/mousedown/mouseup/click from navigating away
      for (const evt of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick', 'click']) {
        toolbar.addEventListener(evt, stopOnly);
      }

      toolbar.querySelector('.lk-btn-hide').addEventListener('click', stopAndRun(() => {
        const latest = cardMetaMap.get(card);
        if (!latest) return;
        const current = state.items[latest.key];
        const nextHidden = !(current && current.hidden);
        saveItem({ ...latest, hidden: nextHidden }, { showUndoOnHide: nextHidden });
      }));

      toolbar.querySelector('.lk-btn-note').addEventListener('click', stopAndRun(() => {
        const latest = cardMetaMap.get(card);
        if (!latest) return;
        openNoteModal(latest);
      }));

      toolbar.querySelector('.lk-btn-save').addEventListener('click', stopAndRun(() => {
        const latest = cardMetaMap.get(card);
        if (!latest) return;
        const current = state.items[latest.key];
        saveItem({ ...latest, saved: !(current && current.saved) });
      }));

      card.appendChild(toolbar);
    }

    renderCardState(card, meta);
    return isNewAttachment;
  }

  function formatPriceChangeBadge(cmp) {
    if (!cmp || !cmp.changed) return '';
    if (cmp.direction === 'down') {
      const pct = cmp.percent ? ` (-${cmp.percent}%)` : '';
      return `↓ ${cmp.initialPrice} → ${cmp.currentPrice}${pct}`;
    }
    if (cmp.direction === 'up') {
      const pct = cmp.percent ? ` (+${cmp.percent}%)` : '';
      return `↑ ${cmp.initialPrice} → ${cmp.currentPrice}${pct}`;
    }
    return `Price: ${cmp.initialPrice} → ${cmp.currentPrice}`;
  }

  function renderCardState(card, meta) {
    const cached = cardCacheMap.get(card);
    const item = state.items[meta.key];
    const stateSig = getCardStateSignature(item, meta);
    if (cached && cached.stateSig === stateSig) {
      return;
    }
    if (cached) {
      cached.stateSig = stateSig;
    }

    const hideBtn = card.querySelector(':scope > .lk-toolbar .lk-btn-hide');
    const noteBtn = card.querySelector(':scope > .lk-toolbar .lk-btn-note');
    const saveBtn = card.querySelector(':scope > .lk-toolbar .lk-btn-save');

    const isHidden = Boolean(item && item.hidden);
    const isSaved = Boolean(item && item.saved);
    const noteText = (item && item.note) || '';

    card.classList.toggle('lk-has-state', isHidden || isSaved || Boolean(noteText));

    if (hideBtn) {
      hideBtn.textContent = isHidden ? 'Unhide' : 'Hide';
      hideBtn.classList.toggle('lk-active-hide', isHidden);
    }
    if (noteBtn) {
      noteBtn.textContent = noteText ? 'Edit note' : 'Note';
      noteBtn.classList.toggle('lk-active-note', Boolean(noteText));
    }
    if (saveBtn) {
      saveBtn.textContent = isSaved ? 'Saved ★' : 'Save';
      saveBtn.classList.toggle('lk-active-save', isSaved);
    }

    // Apply hide behavior
    const shouldCollapse = isHidden && state.settings.hideMode === 'collapse' && !state.settings.peekHidden;
    const shouldDim = isHidden && (!shouldCollapse);

    card.classList.toggle('lk-card-collapsed', shouldCollapse);
    card.classList.toggle('lk-card-dimmed', shouldDim);

    let hiddenBanner = card.querySelector(':scope > .lk-hidden-banner');
    if (shouldDim) {
      if (!hiddenBanner) {
        hiddenBanner = document.createElement('div');
        hiddenBanner.className = 'lk-hidden-banner';
        hiddenBanner.textContent = state.settings.peekHidden ? 'Hidden (peeking)' : 'Hidden';
        card.appendChild(hiddenBanner);
      } else {
        hiddenBanner.textContent = state.settings.peekHidden ? 'Hidden (peeking)' : 'Hidden';
      }
    } else if (hiddenBanner) {
      hiddenBanner.remove();
    }

    // Track price changes on revisited tracked listings
    if (item && meta.price && item.price && meta.price !== item.price) {
      recordObservedPrice(item.key, meta.price);
    }

    const basePrice = item ? (item.initialPrice || item.price) : '';
    const livePrice = (meta && meta.price) || (item && item.price) || '';
    const priceCmp = item && typeof Utils.comparePrices === 'function'
      ? Utils.comparePrices(basePrice, livePrice)
      : null;

    let priceBadge = card.querySelector(':scope > .lk-price-badge');
    if (priceCmp && priceCmp.changed && !shouldCollapse) {
      if (!priceBadge) {
        priceBadge = document.createElement('div');
        priceBadge.className = 'lk-price-badge';
        card.appendChild(priceBadge);
      }
      priceBadge.className = `lk-price-badge lk-price-${priceCmp.direction}`;
      priceBadge.textContent = formatPriceChangeBadge(priceCmp);
    } else if (priceBadge) {
      priceBadge.remove();
    }

    // Render note badge on card
    let noteBadge = card.querySelector(':scope > .lk-note-badge');
    if (noteText && !shouldCollapse) {
      if (!noteBadge) {
        noteBadge = document.createElement('div');
        noteBadge.className = 'lk-note-badge';
        noteBadge.title = 'Click to edit note';
        noteBadge.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const latest = cardMetaMap.get(card);
          if (latest) openNoteModal(latest);
        });
        card.appendChild(noteBadge);
      }
      noteBadge.innerHTML = `<span class="lk-note-text">📝 ${escapeHtml(noteText)}</span><span style="font-size:11px;opacity:.75;">Edit</span>`;
    } else if (noteBadge) {
      noteBadge.remove();
    }
  }

  function refreshRenderedCards(targetKey) {
    const hosts = document.querySelectorAll('.lk-card-host');
    for (const card of hosts) {
      if (targetKey && card.dataset.lkKey !== targetKey) continue;
      const meta = cardMetaMap.get(card);
      if (meta) {
        renderCardState(card, meta);
      }
    }
  }

  async function applyToAllCards() {
    const myGen = ++scanGeneration;
    const entries = findCandidateCards();
    let deadline = performance.now() + 32;
    let attachedSinceYield = 0;

    for (const { card, link } of entries) {
      if (myGen !== scanGeneration) return;
      const didAttach = attachCardControls(card, link);
      if (didAttach) {
        attachedSinceYield += 1;
        if (attachedSinceYield >= 8 && performance.now() >= deadline) {
          await yieldToMain();
          if (myGen !== scanGeneration) return;
          deadline = performance.now() + 32;
          attachedSinceYield = 0;
        }
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openNoteModal(meta) {
    const existingBackdrop = document.getElementById('lk-modal-backdrop');
    if (existingBackdrop) existingBackdrop.remove();

    const current = state.items[meta.key] || {};
    const backdrop = document.createElement('div');
    backdrop.id = 'lk-modal-backdrop';

    const shadowHost = document.createElement('div');
    const shadow = shadowHost.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        .box {
          width: 360px;
          max-width: calc(100vw - 32px);
          background: #ffffff;
          color: #0f172a;
          border-radius: 14px;
          padding: 16px;
          box-shadow: 0 24px 48px rgba(2, 6, 23, 0.35);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          box-sizing: border-box;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
          margin-bottom: 10px;
        }
        .title {
          font-size: 14px;
          font-weight: 700;
          line-height: 1.3;
          margin: 0;
        }
        .sub {
          font-size: 12px;
          color: #475569;
          margin-top: 3px;
        }
        .close {
          border: none;
          background: #f1f5f9;
          color: #334155;
          width: 26px;
          height: 26px;
          border-radius: 999px;
          cursor: pointer;
          font-weight: 700;
          flex-shrink: 0;
        }
        .chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin: 10px 0;
        }
        .chip {
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          color: #1e293b;
          border-radius: 999px;
          padding: 4px 9px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .chip:hover { background: #e2e8f0; }
        textarea {
          width: 100%;
          min-height: 76px;
          box-sizing: border-box;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 9px 10px;
          font-family: inherit;
          font-size: 13px;
          resize: vertical;
          color: #0f172a;
        }
        textarea:focus {
          outline: 2px solid #2563eb;
          border-color: #2563eb;
        }
        .collection-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 10px 0 4px;
          font-size: 12px;
          font-weight: 600;
          color: #334155;
        }
        .collection-row select,
        .collection-row input {
          flex: 1;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 5px 8px;
          font-size: 12px;
          color: #0f172a;
          background: #ffffff;
          font-family: inherit;
        }
        .new-list-row {
          display: none;
          margin: 6px 0 4px;
        }
        .new-list-row.visible {
          display: flex;
          gap: 6px;
        }
        .new-list-row input {
          flex: 1;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 6px 9px;
          font-size: 12px;
          color: #0f172a;
          font-family: inherit;
        }
        .toggles {
          display: flex;
          gap: 14px;
          margin: 10px 0 14px;
          font-size: 12px;
          font-weight: 600;
          color: #334155;
        }
        .toggles label {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
        }
        .actions {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
        }
        .btn {
          border: none;
          border-radius: 8px;
          padding: 8px 13px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .btn-clear { background: #f1f5f9; color: #475569; margin-right: auto; }
        .btn-save { background: #2563eb; color: #ffffff; }
        .btn-save:hover { background: #1d4ed8; }
      </style>
      <div class="box">
        <div class="header">
          <div>
            <p class="title">${escapeHtml(meta.title)}</p>
            <div class="sub">${escapeHtml(meta.domain)}${meta.price ? ' • ' + escapeHtml(meta.price) : ''}</div>
          </div>
          <button class="close" type="button" aria-label="Close">✕</button>
        </div>
        <div class="chips">
          ${getPresetTags().map((t) => `<button type="button" class="chip" data-tag="${escapeHtml(t)}">+ ${escapeHtml(t)}</button>`).join('')}
        </div>
        <textarea placeholder="Write your quick note (e.g. No parking, $1,500 dealer fee, Great layout)...">${escapeHtml(current.note || '')}</textarea>
        <div class="collection-row">
          <label for="lk-col-sel">List:</label>
          <select id="lk-col-sel" class="sel-collection">
            <option value="">No list</option>
            ${Array.from(new Set([...getCollections(), ...(current.collection ? [current.collection] : [])]))
              .sort((a, b) => a.localeCompare(b))
              .map((c) => `<option value="${escapeHtml(c)}" ${current.collection === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
              .join('')}
            <option value="__new__">+ New list…</option>
          </select>
        </div>
        <div class="new-list-row">
          <input type="text" class="inp-new-list" placeholder="New list name (e.g. SF Apartments, Used Cars)" maxlength="40" />
        </div>
        <div class="toggles">
          <label><input type="checkbox" class="chk-hide" ${current.hidden ? 'checked' : ''}> Hide listing</label>
          <label><input type="checkbox" class="chk-save" ${current.saved ? 'checked' : ''}> Shortlist ★</label>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-clear">Clear</button>
          <button type="button" class="btn btn-save">Save</button>
        </div>
      </div>
    `;

    backdrop.appendChild(shadowHost);
    document.body.appendChild(backdrop);

    const textarea = shadow.querySelector('textarea');
    const selCollection = shadow.querySelector('.sel-collection');
    const newListRow = shadow.querySelector('.new-list-row');
    const inpNewList = shadow.querySelector('.inp-new-list');
    const chkHide = shadow.querySelector('.chk-hide');
    const chkSave = shadow.querySelector('.chk-save');

    selCollection.addEventListener('change', () => {
      if (selCollection.value === '__new__') {
        newListRow.classList.add('visible');
        inpNewList.focus();
      } else {
        newListRow.classList.remove('visible');
      }
    });

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }, 20);

    const close = () => backdrop.remove();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    shadow.querySelector('.close').addEventListener('click', close);

    shadow.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const tag = chip.dataset.tag;
        const val = textarea.value.trim();
        if (!val) {
          textarea.value = tag;
        } else if (!val.toLowerCase().includes(tag.toLowerCase())) {
          textarea.value = `${val}; ${tag}`;
        }
        textarea.focus();
      });
    });

    shadow.querySelector('.btn-clear').addEventListener('click', async () => {
      await saveItem({ ...meta, hidden: false, saved: false, note: '', collection: '' });
      close();
    });

    const commitSave = async () => {
      const chosenCollection = selCollection.value === '__new__'
        ? inpNewList.value.trim()
        : selCollection.value;
      const shouldShowUndo = chkHide.checked && !current.hidden;
      await saveItem(
        {
          ...meta,
          note: textarea.value,
          hidden: chkHide.checked,
          saved: chkSave.checked,
          collection: chosenCollection
        },
        { showUndoOnHide: shouldShowUndo }
      );
      close();
    };

    shadow.querySelector('.btn-save').addEventListener('click', commitSave);
    textarea.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        commitSave();
      } else if (e.key === 'Escape') {
        close();
      }
    });
  }

  function hasLineThrough(el) {
    let cur = el;
    for (let i = 0; i < 3 && cur && cur !== document.body; i++) {
      const deco = getComputedStyle(cur).textDecorationLine || '';
      if (deco.includes('line-through')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function extractJsonLdOfferPrice() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const visit = (node, depth) => {
      if (!node || depth > 8) return '';
      if (Array.isArray(node)) {
        for (const item of node) {
          const found = visit(item, depth + 1);
          if (found) return found;
        }
        return '';
      }
      if (typeof node !== 'object') return '';

      const typeVal = node['@type'];
      const types = Array.isArray(typeVal) ? typeVal : (typeVal ? [typeVal] : []);
      const isOffer = types.some((t) => /^(Offer|AggregateOffer)$/i.test(String(t)));
      if (isOffer) {
        const rawAmount = node.price !== undefined ? node.price : node.lowPrice;
        if (rawAmount !== undefined && node.priceCurrency && typeof Utils.formatStructuredPrice === 'function') {
          const formatted = Utils.formatStructuredPrice(rawAmount, node.priceCurrency);
          if (formatted) return formatted;
        }
      }

      if (node.offers) {
        const fromOffers = visit(node.offers, depth + 1);
        if (fromOffers) return fromOffers;
      }
      if (node['@graph']) {
        const fromGraph = visit(node['@graph'], depth + 1);
        if (fromGraph) return fromGraph;
      }
      return '';
    };

    for (const s of scripts) {
      try {
        const parsed = JSON.parse(s.textContent || '');
        const found = visit(parsed, 0);
        if (found) return found;
      } catch {
        // Ignore malformed JSON-LD
      }
    }
    return '';
  }

  const CURRENCY_HINT_RE = /[$£€¥₹₩₽฿₱₫]|(?:USD|EUR|GBP|INR|CAD|AUD|CHF|AED|SAR|Rp|RM|zł|kr)/i;

  function findBestPriceInRoot(root, h1Rect) {
    let bestPrice = '';
    let bestScore = -Infinity;
    const priceEls = root.querySelectorAll('div, span, p, b, strong, ins');
    for (const el of priceEls) {
      if (el.children.length > 2) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 28 || !/\d/.test(t) || !CURRENCY_HINT_RE.test(t)) continue;
      if (/\b(emi|off|save|exchange|cashback|fee|coupon|mrp|was|protect|promise|month|yr)\b|x\s*\d+\s*m\b/i.test(t)) {
        continue;
      }
      if (el.closest('header, nav, footer, aside, s, del, #lk-detail-pill, #lk-modal-backdrop, .lk-toolbar, .lk-price-badge, .lk-note-badge, [aria-hidden="true"]')) {
        continue;
      }
      const p = Utils.extractPrice(t);
      if (!p || p.length < t.length - 5) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.left < 0 || rect.right > window.innerWidth + 40) continue;
      const dy = rect.top - h1Rect.top;
      if (dy < -40 || dy > 420) continue;

      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      if (hasLineThrough(el)) continue;

      const fs = Number.parseFloat(cs.fontSize) || 12;
      const fw = Number.parseInt(cs.fontWeight, 10) || 400;
      const aligned = rect.left < h1Rect.right + 160 && rect.right > h1Rect.left - 80;
      const score = fs * 4 + (fw >= 600 ? 12 : 0) + (aligned ? 25 : 0) - Math.max(0, dy) * 0.15 - (dy < 0 ? 20 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestPrice = p;
      }
    }
    return bestPrice;
  }

  function extractDetailPagePrice() {
    if (detailPriceCache.url === location.href && detailPriceCache.price && Date.now() - detailPriceCache.ts < 8000) {
      return detailPriceCache.price;
    }

    const cacheAndReturn = (val) => {
      if (val) {
        detailPriceCache = { url: location.href, price: val, ts: Date.now() };
      }
      return val;
    };

    // Priority 1: Primary visible DOM price near main product <h1>
    const h1s = document.querySelectorAll('h1');
    let h1El = null;
    let h1Rect = null;
    for (const h of h1s) {
      if (h.closest('header, nav, footer, .lk-toolbar, #lk-detail-pill, #lk-modal-backdrop')) continue;
      const text = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 3) continue;
      const r = h.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        h1El = h;
        h1Rect = r;
        break;
      }
    }

    if (h1El && h1Rect) {
      let searchRoot = document.body;
      let cur = h1El.parentElement;
      for (let i = 0; i < 6 && cur && cur !== document.body && cur !== document.documentElement; i++) {
        const cr = cur.getBoundingClientRect();
        if (cr.height >= 260 && cr.height <= 2400 && cr.width >= 240) {
          searchRoot = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (searchRoot === document.body) {
        searchRoot = h1El.closest('main, article') || document.body;
      }

      if (searchRoot) {
        let bestPrice = findBestPriceInRoot(searchRoot, h1Rect);
        if (!bestPrice && searchRoot !== document.body) {
          const broader = h1El.closest('main, article') || document.body;
          if (broader && broader !== searchRoot) {
            bestPrice = findBestPriceInRoot(broader, h1Rect);
          }
        }
        if (bestPrice) return cacheAndReturn(bestPrice);
      }
    }

    // Priority 2: Structured metadata (JSON-LD, meta tags, microdata)
    const ldPrice = extractJsonLdOfferPrice();
    if (ldPrice) return cacheAndReturn(ldPrice);

    const metaAmt = document.querySelector('meta[property="product:price:amount"], meta[property="og:price:amount"]');
    if (metaAmt && metaAmt.content && typeof Utils.formatStructuredPrice === 'function') {
      const metaCur = document.querySelector('meta[property="product:price:currency"], meta[property="og:price:currency"], meta[itemprop="priceCurrency"]');
      const formatted = Utils.formatStructuredPrice(metaAmt.content, metaCur ? metaCur.content : '');
      if (formatted) return cacheAndReturn(formatted);
    }

    const microEl = document.querySelector('[itemprop="price"]');
    if (microEl && !microEl.closest('s, del, header, nav, footer') && !hasLineThrough(microEl)) {
      const rawVal = microEl.getAttribute('content') || microEl.textContent || '';
      const microCur = document.querySelector('[itemprop="priceCurrency"]');
      const curVal = microCur ? (microCur.getAttribute('content') || microCur.textContent || '') : '';
      if (curVal && typeof Utils.formatStructuredPrice === 'function') {
        const formatted = Utils.formatStructuredPrice(rawVal, curVal);
        if (formatted) return cacheAndReturn(formatted);
      }
      const extracted = Utils.extractPrice(rawVal);
      if (extracted) return cacheAndReturn(extracted);
    }

    // Priority 3: Generic fallback only when not on a recognized site detail page
    if (!isCurrentPageDetailListing()) {
      const root = document.querySelector('main, article') || document.body;
      return cacheAndReturn(Utils.extractPrice(root ? (root.innerText || '').slice(0, 4000) : ''));
    }

    return '';
  }

  function renderDetailPill() {
    const existing = document.getElementById('lk-detail-pill');
    const norm = Utils.normalizeListingUrl(location.href);
    if (!norm) {
      if (existing) existing.remove();
      return;
    }

    const item = state.items[norm.key];
    if (!item) {
      if (existing) existing.remove();
      return;
    }

    const currentPrice = extractDetailPagePrice();
    if (currentPrice && item.price && currentPrice !== item.price) {
      recordObservedPrice(item.key, currentPrice);
    }

    const pill = existing || document.createElement('div');
    pill.id = 'lk-detail-pill';

    const statusTags = [];
    if (item.saved) statusTags.push('★ Shortlisted');
    if (item.hidden) statusTags.push('Hidden');
    if (item.collection) statusTags.push(item.collection);

    const basePrice = item.initialPrice || item.price || '';
    const latestPrice = currentPrice || item.price || '';
    const priceCmp = typeof Utils.comparePrices === 'function'
      ? Utils.comparePrices(basePrice, latestPrice)
      : null;

    let priceDiffHtml = '';
    if (priceCmp && priceCmp.changed) {
      const arrow = priceCmp.direction === 'down' ? '↓ Price dropped: ' : priceCmp.direction === 'up' ? '↑ Price rose: ' : 'Price changed: ';
      const pct = priceCmp.percent ? ` (${priceCmp.direction === 'down' ? '-' : '+'}${priceCmp.percent}%)` : '';
      priceDiffHtml = `<div class="lk-pill-price-diff lk-price-${priceCmp.direction}">${arrow}${escapeHtml(priceCmp.initialPrice)} → ${escapeHtml(priceCmp.currentPrice)}${pct}</div>`;
    } else if (latestPrice) {
      priceDiffHtml = `<div class="lk-pill-price-diff">Saved price: ${escapeHtml(latestPrice)}</div>`;
    }

    pill.innerHTML = `
      <div class="lk-pill-row">
        <strong>RuleOut ${statusTags.length ? '• ' + escapeHtml(statusTags.join(' • ')) : ''}</strong>
        <button type="button" class="lk-btn" data-act="close" title="Minimize">✕</button>
      </div>
      ${priceDiffHtml}
      ${item.note ? `<div class="lk-pill-note">📝 ${escapeHtml(item.note)}</div>` : ''}
      <div class="lk-pill-actions">
        <button type="button" class="lk-btn ${item.hidden ? 'lk-active-hide' : ''}" data-act="hide">${item.hidden ? 'Unhide' : 'Hide'}</button>
        <button type="button" class="lk-btn ${item.note ? 'lk-active-note' : ''}" data-act="note">${item.note ? 'Edit note' : 'Add note'}</button>
        <button type="button" class="lk-btn ${item.saved ? 'lk-active-save' : ''}" data-act="save">${item.saved ? 'Saved ★' : 'Save'}</button>
      </div>
    `;

    const meta = {
      key: norm.key,
      url: norm.cleanUrl,
      domain: norm.domain,
      title: document.title || item.title,
      price: currentPrice || item.price
    };

    pill.querySelector('[data-act="close"]').onclick = () => pill.remove();
    pill.querySelector('[data-act="hide"]').onclick = () => {
      const nextHidden = !item.hidden;
      saveItem({ ...meta, hidden: nextHidden }, { showUndoOnHide: nextHidden });
    };
    pill.querySelector('[data-act="save"]').onclick = () => saveItem({ ...meta, saved: !item.saved });
    pill.querySelector('[data-act="note"]').onclick = () => openNoteModal(meta);

    if (!existing) document.body.appendChild(pill);
  }

  // Interactive Picker Mode for any custom website
  function findPickableCardContainer(target) {
    let cur = target;
    let best = null;
    for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
      if (isInsideChromeUi(cur)) return null;
      const rect = cur.getBoundingClientRect();
      if (rect.width >= 140 && rect.height >= 60 && rect.height <= 900 && pickBestLink(cur)) {
        best = cur;
        // Stop right when parent is a list container with multiple similar siblings
        if (cur.parentElement && cur.parentElement.children.length >= 2) {
          const sameTagSiblings = Array.from(cur.parentElement.children).filter((s) => s.tagName === cur.tagName);
          if (sameTagSiblings.length >= 2) return cur;
        }
      }
      cur = cur.parentElement;
    }
    return best;
  }

  function deriveSelector(el) {
    if (!el) return null;
    const classes = Array.from(el.classList || [])
      .filter((c) => !c.startsWith('lk-') && /^[a-zA-Z_-][a-zA-Z0-9_-]{1,40}$/.test(c) && !/\d{4,}/.test(c));
    if (classes.length > 0) {
      return `${el.tagName.toLowerCase()}.${classes.slice(0, 2).map((c) => CSS.escape(c)).join('.')}`;
    }
    if (el.parentElement) {
      const pClasses = Array.from(el.parentElement.classList || [])
        .filter((c) => !c.startsWith('lk-') && /^[a-zA-Z_-][a-zA-Z0-9_-]{1,40}$/.test(c) && !/\d{4,}/.test(c));
      if (pClasses.length > 0) {
        return `${el.parentElement.tagName.toLowerCase()}.${CSS.escape(pClasses[0])} > ${el.tagName.toLowerCase()}`;
      }
    }
    return null;
  }

  function stopPicker() {
    pickerActive = false;
    pickerPendingTarget = null;
    if (pickerRafId) {
      cancelAnimationFrame(pickerRafId);
      pickerRafId = 0;
    }
    if (pickerHoveredEl) {
      pickerHoveredEl.classList.remove('lk-picker-hover');
      pickerHoveredEl = null;
    }
    const banner = document.getElementById('lk-picker-banner');
    if (banner) banner.remove();
    document.removeEventListener('mousemove', onPickerMove, true);
    document.removeEventListener('click', onPickerClick, true);
    document.removeEventListener('keydown', onPickerKey, true);
  }

  function onPickerMove(e) {
    if (!pickerActive) return;
    pickerPendingTarget = e.target;
    if (pickerRafId) return;
    pickerRafId = requestAnimationFrame(() => {
      pickerRafId = 0;
      if (!pickerActive || !pickerPendingTarget) return;
      const card = findPickableCardContainer(pickerPendingTarget);
      if (pickerHoveredEl && pickerHoveredEl !== card) {
        pickerHoveredEl.classList.remove('lk-picker-hover');
      }
      pickerHoveredEl = card;
      if (pickerHoveredEl) {
        pickerHoveredEl.classList.add('lk-picker-hover');
      }
    });
  }

  async function onPickerClick(e) {
    if (!pickerActive) return;
    if (e.target && e.target.id === 'lk-picker-cancel') return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const card = findPickableCardContainer(e.target);
    stopPicker();
    if (!card) return;

    const sel = deriveSelector(card);
    const domain = getCurrentDomain();
    if (sel) {
      const customSelectors = { ...state.customSelectors };
      const list = Array.from(new Set([...(customSelectors[domain] || []), sel]));
      customSelectors[domain] = list;
      state.customSelectors = customSelectors;
      await writeLocalStorage({ customSelectors });
    } else {
      card.setAttribute('data-ruleout-card', '1');
    }

    await applyToAllCards();
    const link = pickBestLink(card);
    if (link) {
      const meta = extractCardMetadata(card, link);
      if (meta) openNoteModal(meta);
    }
  }

  function onPickerKey(e) {
    if (e.key === 'Escape') stopPicker();
  }

  function startPicker() {
    if (pickerActive) return;
    pickerActive = true;
    const banner = document.createElement('div');
    banner.id = 'lk-picker-banner';
    banner.innerHTML = `
      <span>Click any listing card on this page to mark it</span>
      <button id="lk-picker-cancel" type="button">Cancel (Esc)</button>
    `;
    document.body.appendChild(banner);
    banner.querySelector('#lk-picker-cancel').addEventListener('click', stopPicker);

    document.addEventListener('mousemove', onPickerMove, true);
    document.addEventListener('click', onPickerClick, true);
    document.addEventListener('keydown', onPickerKey, true);
  }

  function scheduleScan(delay) {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(async () => {
      scanTimer = null;
      if (Date.now() - lastScrollAt < 120) {
        scheduleScan(120);
        return;
      }
      await applyToAllCards();
      if (location.href !== lastKnownUrl) {
        lastKnownUrl = location.href;
        renderDetailPill();
      }
    }, typeof delay === 'number' ? delay : 180);
  }

  function handleUrlChange() {
    if (location.href !== lastKnownUrl) {
      lastKnownUrl = location.href;
      renderDetailPill();
    }
    scheduleScan();
  }

  window.__ruleOutRefresh = async () => {
    lastKnownUrl = location.href;
    await loadState();
    await applyToAllCards();
    renderDetailPill();
  };

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (unackedWriteIds.size > 0) {
      const firstId = unackedWriteIds.values().next().value;
      unackedWriteIds.delete(firstId);
      return;
    }
    await loadState();
    if (changes && changes.customSelectors) {
      await applyToAllCards();
    } else {
      refreshRenderedCards();
    }
    renderDetailPill();
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return false;

    if (msg.type === 'RULEOUT_PING') {
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'RULEOUT_REAPPLY') {
      window.__ruleOutRefresh().then(() => sendResponse({ ok: true }));
      return true;
    }

    if (msg.type === 'RULEOUT_START_PICKER') {
      startPicker();
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'RULEOUT_OPEN_FOR_URL') {
      const norm = Utils.normalizeListingUrl(msg.url || location.href, location.href);
      if (norm) {
        openNoteModal({
          key: norm.key,
          url: norm.cleanUrl,
          domain: norm.domain,
          title: document.title || norm.cleanUrl,
          price: extractDetailPagePrice()
        });
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  const IGNORED_MUTATION_TAGS = new Set([
    'SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'SVG', 'PATH', 'IMG', 'BR', 'HR'
  ]);

  // Boot
  (async () => {
    await loadState();
    await applyToAllCards();
    renderDetailPill();

    window.addEventListener('scroll', () => {
      lastScrollAt = Date.now();
    }, { passive: true, capture: true });
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    const observer = new MutationObserver((mutations) => {
      if (location.href !== lastKnownUrl) {
        scheduleScan();
        return;
      }
      for (const m of mutations) {
        if (m.type === 'attributes') {
          if (m.target && !isInsideChromeUi(m.target)) {
            scheduleScan();
            return;
          }
        } else if (m.addedNodes && m.addedNodes.length > 0) {
          if (isInsideChromeUi(m.target)) continue;
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (IGNORED_MUTATION_TAGS.has(n.tagName)) continue;
            if (
              n.classList?.contains('lk-toolbar') ||
              n.classList?.contains('lk-note-badge') ||
              n.classList?.contains('lk-hidden-banner') ||
              n.classList?.contains('lk-price-badge') ||
              n.id?.startsWith('lk-')
            ) {
              continue;
            }
            scheduleScan();
            return;
          }
        }
      }
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'data-asin', 'data-item-id', 'data-listing-id']
      });
    }
  })();
})();
