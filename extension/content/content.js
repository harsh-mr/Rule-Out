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
  let lastKnownUrl = location.href;
  const cardMetaMap = new WeakMap();
  const observedPriceSynced = new Map();

  function getCurrentDomain() {
    return Utils.getRootDomain(location.hostname) || 'local-file';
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

  async function ensureCollectionExists(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const list = getCollections();
    if (list.includes(clean)) return;
    const nextCollections = [...list, clean].sort((a, b) => a.localeCompare(b));
    state.settings = { ...state.settings, collections: nextCollections };
    await chrome.storage.local.set({ settings: state.settings });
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

    toast.querySelector('.lk-toast-undo').addEventListener('click', async () => {
      dismissUndoToast();
      const data = await chrome.storage.local.get(['items']);
      const items = data.items || {};
      if (prevSnapshot) {
        items[key] = prevSnapshot;
      } else {
        delete items[key];
      }
      state.items = items;
      await chrome.storage.local.set({ items });
      applyToAllCards();
      renderDetailPill();
    });

    toast.querySelector('.lk-toast-close').addEventListener('click', dismissUndoToast);
    document.body.appendChild(toast);

    undoToastTimer = setTimeout(dismissUndoToast, 5500);
  }

  async function saveItem(itemData, opts) {
    const data = await chrome.storage.local.get(['items']);
    const items = data.items || {};
    const existing = items[itemData.key] || null;
    const prevSnapshot = existing ? { ...existing } : null;

    const nextPrice = itemData.price || (existing && existing.price) || '';
    const initialPrice = (existing && (existing.initialPrice || existing.price)) || nextPrice || '';
    const priceChanged = Boolean(existing && existing.price && nextPrice && existing.price !== nextPrice);
    const nextCollection = typeof itemData.collection === 'string'
      ? itemData.collection.trim()
      : ((existing && existing.collection) || '');

    if (nextCollection) {
      await ensureCollectionExists(nextCollection);
    }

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
    await chrome.storage.local.set({ items });
    applyToAllCards();
    renderDetailPill();

    if (opts && opts.showUndoOnHide && merged.hidden && !(prevSnapshot && prevSnapshot.hidden)) {
      showUndoToast(merged.title, itemData.key, prevSnapshot);
    }
  }

  async function recordObservedPrice(key, livePrice) {
    if (!key || !livePrice) return;
    if (observedPriceSynced.get(key) === livePrice) return;
    observedPriceSynced.set(key, livePrice);

    const data = await chrome.storage.local.get(['items']);
    const items = data.items || {};
    const existing = items[key];
    if (!existing || existing.price === livePrice) return;

    items[key] = {
      ...existing,
      initialPrice: existing.initialPrice || existing.price || livePrice,
      price: livePrice,
      priceUpdatedAt: Date.now()
    };
    state.items = items;
    await chrome.storage.local.set({ items });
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
    const anchors = Array.from(card.querySelectorAll('a[href]')).filter((a) => {
      if (a.closest('.lk-toolbar, .lk-note-badge')) return false;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return false;
      }
      const text = (a.textContent || '').trim().toLowerCase();
      if ([
        'save', 'favorite', 'compare', 'share', 'report', 'hide',
        'quick view', 'add to cart', 'add to bag', 'wishlist', 'buy now'
      ].includes(text)) {
        return false;
      }
      return true;
    });

    if (anchors.length === 0) return null;

    // Score anchors: prefer links in headings, links with long titles, or links containing item-like paths
    anchors.sort((a, b) => scoreAnchor(b) - scoreAnchor(a));
    return anchors[0];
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

    // Clone text safely without injected RuleOut nodes
    let title = '';
    const heading = card.querySelector('h1, h2, h3, h4, [class*="title" i], [data-testid*="title" i]');
    if (heading && !heading.closest('.lk-toolbar, .lk-note-badge')) {
      title = heading.textContent.replace(/\s+/g, ' ').trim();
    }
    if (!title) {
      title = (anchor.getAttribute('title') || anchor.getAttribute('aria-label') || anchor.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
    }
    if (!title || title.length < 3) {
      title = normalized.cleanUrl;
    }
    if (title.length > 140) title = title.slice(0, 137) + '...';

    // Grab price without reading note or price badge text
    const clone = card.cloneNode(true);
    clone.querySelectorAll('.lk-toolbar, .lk-note-badge, .lk-hidden-banner, .lk-price-badge').forEach((n) => n.remove());
    const price = Utils.extractPrice(clone.textContent || '');

    let image = '';
    const imgs = Array.from(card.querySelectorAll('img'));
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      if (rect.width >= 50 && rect.height >= 40) {
        image = img.currentSrc || img.src || '';
        break;
      }
    }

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
    const candidates = new Set();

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

    // 4. Universal repeating-sibling card heuristic
    const containers = document.querySelectorAll('ul, ol, main, section, div');
    for (const parent of containers) {
      if (isInsideChromeUi(parent)) continue;
      const children = Array.from(parent.children).filter(
        (c) => ['DIV', 'LI', 'ARTICLE', 'A'].includes(c.tagName) && !isInsideChromeUi(c)
      );
      if (children.length < 3 || children.length > 250) continue;

      // Check if at least 3 children share the same tag and look like listing cards
      const validChildren = [];
      for (const child of children) {
        if (candidates.has(child)) continue;
        const rect = child.getBoundingClientRect();
        if (rect.width < 150 || rect.height < 65 || rect.height > 900) continue;
        // Skip tiny chip/filter strips or full-page wrappers
        if (rect.height < 90 && rect.width > window.innerWidth * 0.75) continue;
        const link = pickBestLink(child);
        if (!link) continue;
        validChildren.push(child);
      }

      if (validChildren.length >= 3) {
        // Verify signature similarity (same tag and either matching class count or similar width)
        const firstTag = validChildren[0].tagName;
        const matchingTag = validChildren.filter((c) => c.tagName === firstTag);
        if (matchingTag.length >= 3) {
          matchingTag.forEach((c) => candidates.add(c));
        }
      }
    }

    // Remove ancestor elements that wrap already-detected inner cards
    const allArr = Array.from(candidates);
    return allArr.filter((el) => {
      if (el.offsetParent === null && !el.classList.contains('lk-card-collapsed')) return false;
      for (const other of allArr) {
        if (other !== el && el.contains(other)) return false;
      }
      return Boolean(pickBestLink(el));
    });
  }

  function attachCardControls(card) {
    const link = pickBestLink(card);
    if (!link) return;
    const meta = extractCardMetadata(card, link);
    if (!meta) return;

    card.classList.add('lk-card-host');
    card.dataset.lkKey = meta.key;
    cardMetaMap.set(card, meta);

    let toolbar = card.querySelector(':scope > .lk-toolbar');
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'lk-toolbar';
      toolbar.innerHTML = `
        <button type="button" class="lk-btn lk-btn-hide" title="Hide this listing">Hide</button>
        <button type="button" class="lk-btn lk-btn-note" title="Add or edit note">Note</button>
        <button type="button" class="lk-btn lk-btn-save" title="Save to shortlist">Save</button>
      `;

      const stopAndRun = (fn) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        fn();
      };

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
    const item = state.items[meta.key];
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

  function applyToAllCards() {
    const cards = findCandidateCards();
    for (const card of cards) {
      attachCardControls(card);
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

    const currentPrice = Utils.extractPrice(document.body ? document.body.innerText.slice(0, 4000) : '');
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
    const card = findPickableCardContainer(e.target);
    if (pickerHoveredEl && pickerHoveredEl !== card) {
      pickerHoveredEl.classList.remove('lk-picker-hover');
    }
    pickerHoveredEl = card;
    if (pickerHoveredEl) {
      pickerHoveredEl.classList.add('lk-picker-hover');
    }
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
      const data = await chrome.storage.local.get(['customSelectors']);
      const customSelectors = data.customSelectors || {};
      const list = Array.from(new Set([...(customSelectors[domain] || []), sel]));
      customSelectors[domain] = list;
      state.customSelectors = customSelectors;
      await chrome.storage.local.set({ customSelectors });
    } else {
      card.setAttribute('data-ruleout-card', '1');
    }

    applyToAllCards();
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

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      applyToAllCards();
      if (location.href !== lastKnownUrl) {
        lastKnownUrl = location.href;
        renderDetailPill();
      }
    }, 250);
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
    applyToAllCards();
    renderDetailPill();
  };

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'local') {
      await loadState();
      applyToAllCards();
      renderDetailPill();
    }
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
          price: Utils.extractPrice(document.body ? document.body.innerText.slice(0, 4000) : '')
        });
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  // Boot
  (async () => {
    await loadState();
    applyToAllCards();
    renderDetailPill();

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes') {
          if (m.target && !isInsideChromeUi(m.target)) {
            scheduleScan();
            break;
          }
        } else if (m.addedNodes && m.addedNodes.length > 0) {
          const onlyOurs = Array.from(m.addedNodes).every(
            (n) => n.nodeType === 1 && (
              n.classList?.contains('lk-toolbar') ||
              n.classList?.contains('lk-note-badge') ||
              n.classList?.contains('lk-hidden-banner') ||
              n.classList?.contains('lk-price-badge') ||
              n.id?.startsWith('lk-')
            )
          );
          if (!onlyOurs) {
            scheduleScan();
            break;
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
