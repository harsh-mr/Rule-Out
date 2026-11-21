(function () {
  'use strict';

  const Utils = window.RuleOutUtils;
  const DEFAULT_TAGS = (Utils && Utils.DEFAULT_PRESET_TAGS && Utils.DEFAULT_PRESET_TAGS.slice()) || [
    'Too expensive',
    'Hidden fees',
    'Bad location',
    'Contacted seller',
    'Top pick'
  ];

  let activeTab = null;
  let currentTabKey = 'saved';
  let editingItemKey = null;
  let statusTimer = null;

  let state = {
    items: {},
    settings: {
      hideMode: 'dim',
      peekHidden: false,
      showButtonsMode: 'hover',
      syncEnabled: false,
      collections: [],
      presetTags: DEFAULT_TAGS.slice()
    },
    customSelectors: {},
    grantedOrigins: [],
    localBytesUsed: 0
  };

  const els = {
    statsLine: document.getElementById('stats-line'),
    currentDomain: document.getElementById('current-domain'),
    siteActions: document.getElementById('site-actions'),
    siteHint: document.getElementById('site-hint'),
    selHideMode: document.getElementById('sel-hide-mode'),
    selButtonsMode: document.getElementById('sel-buttons-mode'),
    chkPeek: document.getElementById('chk-peek'),
    cntSaved: document.getElementById('cnt-saved'),
    cntHidden: document.getElementById('cnt-hidden'),
    searchWrap: document.getElementById('search-wrap'),
    searchInput: document.getElementById('search-input'),
    filterDomain: document.getElementById('filter-domain'),
    filterCollection: document.getElementById('filter-collection'),
    statusBanner: document.getElementById('status-banner'),
    listArea: document.getElementById('list-area'),
    btnMarkPage: document.getElementById('btn-mark-page'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnExportJson: document.getElementById('btn-export-json'),
    inputImportJson: document.getElementById('input-import-json')
  };

  function showStatus(msg, isError) {
    if (statusTimer) clearTimeout(statusTimer);
    els.statusBanner.textContent = msg;
    els.statusBanner.classList.toggle('error', Boolean(isError));
    els.statusBanner.hidden = false;
    statusTimer = setTimeout(() => {
      els.statusBanner.hidden = true;
    }, 4000);
  }

  function getAllCollections() {
    const fromSettings = Array.isArray(state.settings.collections) ? state.settings.collections : [];
    const fromItems = Object.values(state.items).map((i) => i.collection).filter(Boolean);
    return Array.from(new Set([...fromSettings, ...fromItems])).sort((a, b) => a.localeCompare(b));
  }

  async function refreshState() {
    const data = await chrome.storage.local.get(['items', 'settings', 'customSelectors']);
    const perms = await chrome.permissions.getAll();
    state.items = data.items || {};
    state.settings = Object.assign(
      {
        hideMode: 'dim',
        peekHidden: false,
        showButtonsMode: 'hover',
        syncEnabled: false,
        collections: [],
        presetTags: DEFAULT_TAGS.slice()
      },
      data.settings || {}
    );
    if (!Array.isArray(state.settings.collections)) state.settings.collections = [];
    if (!Array.isArray(state.settings.presetTags) || state.settings.presetTags.length === 0) {
      state.settings.presetTags = DEFAULT_TAGS.slice();
    }
    state.customSelectors = data.customSelectors || {};
    state.grantedOrigins = (perms.origins || []).filter((o) => o.startsWith('http') || o.startsWith('*://'));

    try {
      if (typeof chrome.storage.local.getBytesInUse === 'function') {
        state.localBytesUsed = await chrome.storage.local.getBytesInUse(null);
      } else {
        state.localBytesUsed = new Blob([JSON.stringify(data)]).size;
      }
    } catch {
      state.localBytesUsed = 0;
    }
  }

  async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
  }

  async function notifyActiveTab(type) {
    if (!activeTab || !activeTab.id) return false;
    try {
      await chrome.tabs.sendMessage(activeTab.id, { type });
      return true;
    } catch {
      return false;
    }
  }

  async function ensureInjectedOnActiveTab() {
    if (!activeTab || !activeTab.id) return false;
    const res = await chrome.runtime.sendMessage({
      type: 'RULEOUT_ENSURE_INJECTED',
      tabId: activeTab.id
    });
    return Boolean(res && res.ok);
  }

  async function renderSiteHeader() {
    if (!activeTab || !activeTab.url) {
      els.currentDomain.textContent = 'Unavailable tab';
      els.siteActions.innerHTML = '';
      els.siteHint.textContent = '';
      return;
    }

    const url = activeTab.url;
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('edge://')) {
      els.currentDomain.textContent = 'Browser page';
      els.siteActions.innerHTML = '';
      els.siteHint.textContent = 'Open any shopping, car, home, or job website to turn on RuleOut.';
      return;
    }

    if (url.startsWith('file://')) {
      els.currentDomain.textContent = 'Local file';
      els.siteActions.innerHTML = `
        <button type="button" class="btn-primary" id="btn-inject-file">Run here</button>
        <button type="button" class="btn-secondary" id="btn-pick-card">Pick Card</button>
      `;
      els.siteHint.textContent = 'Tip: allow "Access to file URLs" in chrome://extensions for local test pages.';
      document.getElementById('btn-inject-file').onclick = async () => {
        const ok = await ensureInjectedOnActiveTab();
        if (ok) {
          await notifyActiveTab('RULEOUT_REAPPLY');
          els.siteHint.textContent = 'Running on this tab! Hover any listing card to Hide, Note, or Save.';
        } else {
          els.siteHint.textContent = 'Blocked: open chrome://extensions -> RuleOut Details -> enable "Allow access to file URLs", then try again.';
        }
      };
      document.getElementById('btn-pick-card').onclick = startPickerFlow;
      return;
    }

    const norm = Utils.normalizeListingUrl(url);
    const domain = (norm && norm.domain) || new URL(url).hostname;
    const siteInfo = typeof Utils.getSiteInfo === 'function' ? Utils.getSiteInfo(url) : null;
    const pattern = Utils.toOriginPattern(url);
    els.currentDomain.textContent = siteInfo ? `${siteInfo.name} (${domain})` : domain;

    if (!pattern) {
      els.siteActions.innerHTML = '';
      els.siteHint.textContent = '';
      return;
    }

    const hasPerm = await chrome.permissions.contains({ origins: [pattern] });

    if (hasPerm) {
      els.siteActions.innerHTML = `
        <button type="button" class="btn-secondary" id="btn-pick-card" title="Click a listing card if this site isn't auto-detected">Pick Card</button>
        <button type="button" class="btn-danger-link" id="btn-disable-site">Disable</button>
      `;
      els.siteHint.textContent = siteInfo
        ? `Built-in ${siteInfo.categoryLabel} support active on ${siteInfo.name}. Hover any listing for Hide / Note / Save.`
        : `Active on ${domain}. Hover any listing for Hide / Note / Save, or click Pick Card on unusual layouts.`;

      document.getElementById('btn-pick-card').onclick = startPickerFlow;
      document.getElementById('btn-disable-site').onclick = async () => {
        try {
          await chrome.permissions.remove({ origins: [pattern] });
          await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_SCRIPTS' });
          await refreshState();
          await renderAll();
          showStatus(`Disabled RuleOut on ${domain}.`);
        } catch (err) {
          showStatus(`Could not disable ${domain}: ${(err && err.message) || err}`, true);
        }
      };
    } else {
      els.siteActions.innerHTML = `<button type="button" class="btn-primary" id="btn-enable-site">Enable on ${escapeHtml(domain)}</button>`;
      els.siteHint.textContent = siteInfo
        ? `Built-in ${siteInfo.categoryLabel} support ready for ${siteInfo.name}. Enable to activate on this site.`
        : 'Privacy-first: RuleOut only runs on websites you explicitly enable.';

      document.getElementById('btn-enable-site').onclick = async () => {
        try {
          const granted = await chrome.permissions.request({ origins: [pattern] });
          if (granted) {
            await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_SCRIPTS' });
            await ensureInjectedOnActiveTab();
            await refreshState();
            await renderAll();
            showStatus(`Enabled RuleOut on ${domain}!`);
          } else {
            els.siteHint.textContent = `Permission was not granted for ${domain}. Click Enable to try again.`;
          }
        } catch (err) {
          const msg = (err && err.message) || String(err);
          els.siteHint.textContent = `Could not enable on ${domain}: ${msg}`;
          showStatus(`Permission error: ${msg}`, true);
        }
      };
    }
  }

  async function startPickerFlow() {
    const ok = await ensureInjectedOnActiveTab();
    if (!ok) {
      els.siteHint.textContent = 'Could not access this tab. Try reloading the page first.';
      return;
    }
    await notifyActiveTab('RULEOUT_START_PICKER');
    window.close();
  }

  function renderControls() {
    const allItems = Object.values(state.items);
    const savedCount = allItems.filter((i) => i.saved).length;
    const hiddenCount = allItems.filter((i) => i.hidden).length;

    els.statsLine.textContent = `${savedCount} saved · ${hiddenCount} hidden`;
    els.cntSaved.textContent = savedCount;
    els.cntHidden.textContent = hiddenCount;

    els.selHideMode.value = state.settings.hideMode;
    els.selButtonsMode.value = state.settings.showButtonsMode;
    els.chkPeek.checked = Boolean(state.settings.peekHidden);

    // Populate domain dropdown
    const prevDom = els.filterDomain.value;
    const domains = Array.from(new Set(allItems.map((i) => i.domain).filter(Boolean))).sort();
    els.filterDomain.innerHTML = '<option value="">All sites</option>' +
      domains.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    if (domains.includes(prevDom)) els.filterDomain.value = prevDom;

    // Populate collection dropdown
    const collections = getAllCollections();
    const prevCol = els.filterCollection.value;
    if (collections.length > 0) {
      els.filterCollection.hidden = false;
      els.filterCollection.innerHTML = '<option value="">All lists</option>' +
        collections.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      if (collections.includes(prevCol)) els.filterCollection.value = prevCol;
    } else {
      els.filterCollection.hidden = true;
      els.filterCollection.value = '';
    }
  }

  function filterItems(list) {
    const q = (els.searchInput.value || '').trim().toLowerCase();
    const dom = els.filterDomain.value;
    const col = els.filterCollection.value;
    return list
      .filter((it) => {
        if (dom && it.domain !== dom) return false;
        if (col && it.collection !== col) return false;
        if (!q) return true;
        return (
          (it.title || '').toLowerCase().includes(q) ||
          (it.note || '').toLowerCase().includes(q) ||
          (it.price || '').toLowerCase().includes(q) ||
          (it.collection || '').toLowerCase().includes(q) ||
          (it.domain || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  function renderPriceDeltaHtml(item) {
    if (!item || !item.initialPrice || !item.price || typeof Utils.comparePrices !== 'function') {
      return '';
    }
    const cmp = Utils.comparePrices(item.initialPrice, item.price);
    if (!cmp || !cmp.changed) return '';
    if (cmp.direction === 'down') {
      const pct = cmp.percent ? ` (-${cmp.percent}%)` : '';
      return `<span class="price-delta down" title="Originally ${escapeHtml(cmp.initialPrice)}">↓ was ${escapeHtml(cmp.initialPrice)}${pct}</span>`;
    }
    if (cmp.direction === 'up') {
      const pct = cmp.percent ? ` (+${cmp.percent}%)` : '';
      return `<span class="price-delta up" title="Originally ${escapeHtml(cmp.initialPrice)}">↑ was ${escapeHtml(cmp.initialPrice)}${pct}</span>`;
    }
    return `<span class="price-delta changed">was ${escapeHtml(cmp.initialPrice)}</span>`;
  }

  function renderItemRow(item, mode, cachedCollections) {
    const div = document.createElement('div');
    div.className = 'item-card';

    const thumbHtml = item.image
      ? `<img class="item-thumb" src="${escapeHtml(item.image)}" alt="" />`
      : '';

    const priceHtml = item.price ? `<span class="price-tag">${escapeHtml(item.price)}</span>` : '';
    const priceDeltaHtml = renderPriceDeltaHtml(item);
    const colHtml = item.collection ? `<span class="collection-pill">${escapeHtml(item.collection)}</span>` : '';
    const noteHtml = item.note ? `<div class="item-note">📝 ${escapeHtml(item.note)}</div>` : '';

    const isEditing = editingItemKey === item.key;
    const collections = cachedCollections || getAllCollections();
    const editorHtml = isEditing
      ? `
        <div class="inline-editor">
          <textarea class="edit-note-input" placeholder="Write a quick note...">${escapeHtml(item.note || '')}</textarea>
          <div class="inline-editor-row">
            <select class="edit-col-select" aria-label="List">
              <option value="">No list</option>
              ${collections.map((c) => `<option value="${escapeHtml(c)}" ${item.collection === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              <option value="__new__">+ New list…</option>
            </select>
            <input type="text" class="edit-col-new" placeholder="New list name" maxlength="40" hidden />
          </div>
          <div class="inline-editor-actions">
            <button type="button" class="btn-mini" data-act="cancel-edit">Cancel</button>
            <button type="button" class="btn-mini-primary" data-act="save-edit">Save</button>
          </div>
        </div>
      `
      : '';

    div.innerHTML = `
      ${thumbHtml}
      <div class="item-body">
        <a class="item-title" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || item.url)}</a>
        <div class="item-meta">
          <span>${escapeHtml(item.domain)}</span>
          ${priceHtml}
          ${priceDeltaHtml}
          ${colHtml}
          ${item.hidden && mode !== 'hidden' ? '<span>· Hidden</span>' : ''}
          ${item.saved && mode !== 'saved' ? '<span>· ★ Saved</span>' : ''}
        </div>
        ${!isEditing ? noteHtml : ''}
        ${editorHtml}
        <div class="item-btns">
          ${item.hidden ? `<button type="button" class="btn-mini" data-act="unhide">Unhide</button>` : `<button type="button" class="btn-mini" data-act="hide">Hide</button>`}
          ${item.saved ? `<button type="button" class="btn-mini" data-act="unsave">Unstar</button>` : `<button type="button" class="btn-mini" data-act="save">Save ★</button>`}
          <button type="button" class="btn-mini" data-act="edit-note">${isEditing ? 'Close' : (item.note ? 'Edit note' : 'Add note')}</button>
          <button type="button" class="btn-mini" data-act="delete">Remove</button>
        </div>
      </div>
    `;

    div.querySelector('[data-act="unhide"], [data-act="hide"]').onclick = async () => {
      await mutateItem(item.key, { hidden: !item.hidden });
    };
    div.querySelector('[data-act="unsave"], [data-act="save"]').onclick = async () => {
      await mutateItem(item.key, { saved: !item.saved });
    };
    div.querySelector('[data-act="edit-note"]').onclick = () => {
      editingItemKey = isEditing ? null : item.key;
      renderListArea();
      if (!isEditing) {
        const ta = els.listArea.querySelector('.edit-note-input');
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }
    };
    div.querySelector('[data-act="delete"]').onclick = async () => {
      if (editingItemKey === item.key) editingItemKey = null;
      const items = { ...state.items };
      delete items[item.key];
      state.items = items;
      await chrome.storage.local.set({ items });
      await refreshState();
      await notifyActiveTab('RULEOUT_REAPPLY');
      renderAll();
    };

    if (isEditing) {
      const ta = div.querySelector('.edit-note-input');
      const selCol = div.querySelector('.edit-col-select');
      const inpNewCol = div.querySelector('.edit-col-new');

      selCol.onchange = () => {
        if (selCol.value === '__new__') {
          inpNewCol.hidden = false;
          inpNewCol.focus();
        } else {
          inpNewCol.hidden = true;
        }
      };

      const commitInline = async () => {
        const chosenCol = selCol.value === '__new__' ? inpNewCol.value.trim() : selCol.value;
        if (chosenCol && !state.settings.collections.includes(chosenCol)) {
          await saveSettings({
            collections: [...state.settings.collections, chosenCol].sort((a, b) => a.localeCompare(b))
          });
        }
        editingItemKey = null;
        await mutateItem(item.key, { note: ta.value.trim(), collection: chosenCol });
      };

      div.querySelector('[data-act="save-edit"]').onclick = commitInline;
      div.querySelector('[data-act="cancel-edit"]').onclick = () => {
        editingItemKey = null;
        renderListArea();
      };
      ta.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          commitInline();
        } else if (e.key === 'Escape') {
          editingItemKey = null;
          renderListArea();
        }
      });
    }

    return div;
  }

  async function mutateItem(key, patch) {
    const items = { ...state.items };
    const cur = items[key];
    if (!cur) return;
    const next = { ...cur, ...patch, updatedAt: Date.now() };
    if (!next.hidden && !next.saved && !next.note) {
      delete items[key];
    } else {
      items[key] = next;
    }
    state.items = items;
    await chrome.storage.local.set({ items });
    await refreshState();
    await notifyActiveTab('RULEOUT_REAPPLY');
    renderAll();
  }

  function renderManageTab(allItems, allCollections) {
    // 1. Noted listings
    const noted = filterItems(allItems.filter((i) => i.note));
    const hNotes = document.createElement('div');
    hNotes.className = 'section-heading';
    hNotes.textContent = `Noted listings (${noted.length})`;
    els.listArea.appendChild(hNotes);

    if (noted.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No notes yet. Click "Note" on any listing card or "+ Note URL" above.';
      els.listArea.appendChild(empty);
    } else {
      const frag = document.createDocumentFragment();
      noted.forEach((it) => frag.appendChild(renderItemRow(it, 'notes', allCollections)));
      els.listArea.appendChild(frag);
    }

    // 2. Collections (Lists)
    const collections = allCollections || getAllCollections();
    const hCols = document.createElement('div');
    hCols.className = 'section-heading';
    hCols.textContent = `Shortlist Lists (${collections.length})`;
    els.listArea.appendChild(hCols);

    const colCard = document.createElement('div');
    colCard.className = 'manage-card';
    colCard.innerHTML = `
      <div class="inline-add-row">
        <input type="text" id="inp-add-col" placeholder="New list (e.g. SF Apartments, Used Cars)" maxlength="40" />
        <button type="button" class="btn-secondary" id="btn-add-col">Add</button>
      </div>
      <div class="chip-list" id="col-chip-list"></div>
    `;
    const colChips = colCard.querySelector('#col-chip-list');
    if (collections.length === 0) {
      colChips.innerHTML = '<span class="sync-meta">No lists yet. Group saved listings by hunt or project.</span>';
    } else {
      collections.forEach((colName) => {
        const count = allItems.filter((i) => i.collection === colName).length;
        const chip = document.createElement('span');
        chip.className = 'manage-chip';
        chip.innerHTML = `<span>${escapeHtml(colName)} (${count})</span><button type="button" title="Delete list">✕</button>`;
        chip.querySelector('button').onclick = async () => {
          const nextCols = state.settings.collections.filter((c) => c !== colName);
          const nextItems = { ...state.items };
          for (const key of Object.keys(nextItems)) {
            if (nextItems[key].collection === colName) {
              nextItems[key] = { ...nextItems[key], collection: '', updatedAt: Date.now() };
            }
          }
          state.items = nextItems;
          state.settings = { ...state.settings, collections: nextCols };
          await chrome.storage.local.set({ items: nextItems, settings: state.settings });
          await refreshState();
          await notifyActiveTab('RULEOUT_REAPPLY');
          renderAll();
        };
        colChips.appendChild(chip);
      });
    }
    const addCollection = async () => {
      const inp = colCard.querySelector('#inp-add-col');
      const val = inp.value.trim();
      if (!val) return;
      if (!state.settings.collections.includes(val)) {
        await saveSettings({
          collections: [...state.settings.collections, val].sort((a, b) => a.localeCompare(b))
        });
      }
      inp.value = '';
      renderAll();
    };
    colCard.querySelector('#btn-add-col').onclick = addCollection;
    colCard.querySelector('#inp-add-col').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addCollection();
    });
    els.listArea.appendChild(colCard);

    // 3. Quick-Note Preset Tags
    const hTags = document.createElement('div');
    hTags.className = 'section-heading';
    hTags.innerHTML = `<span>Quick-Note Tags (${state.settings.presetTags.length})</span><button type="button" class="btn-danger-link" id="btn-reset-tags">Reset defaults</button>`;
    els.listArea.appendChild(hTags);
    hTags.querySelector('#btn-reset-tags').onclick = async () => {
      await saveSettings({ presetTags: DEFAULT_TAGS.slice() });
      renderAll();
      showStatus('Reset quick-note tags to defaults.');
    };

    const tagCard = document.createElement('div');
    tagCard.className = 'manage-card';
    tagCard.innerHTML = `
      <div class="inline-add-row">
        <input type="text" id="inp-add-tag" placeholder="Add quick-note chip (e.g. No parking)" maxlength="36" />
        <button type="button" class="btn-secondary" id="btn-add-tag">Add</button>
      </div>
      <div class="chip-list" id="tag-chip-list"></div>
    `;
    const tagChips = tagCard.querySelector('#tag-chip-list');
    state.settings.presetTags.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'manage-chip';
      chip.innerHTML = `<span>+ ${escapeHtml(tag)}</span><button type="button" title="Remove tag">✕</button>`;
      chip.querySelector('button').onclick = async () => {
        const next = state.settings.presetTags.filter((t) => t !== tag);
        await saveSettings({ presetTags: next.length > 0 ? next : DEFAULT_TAGS.slice() });
        renderAll();
      };
      tagChips.appendChild(chip);
    });
    const addTag = async () => {
      const inp = tagCard.querySelector('#inp-add-tag');
      const val = inp.value.trim();
      if (!val) return;
      if (!state.settings.presetTags.includes(val)) {
        await saveSettings({ presetTags: [...state.settings.presetTags, val] });
      }
      inp.value = '';
      renderAll();
    };
    tagCard.querySelector('#btn-add-tag').onclick = addTag;
    tagCard.querySelector('#inp-add-tag').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addTag();
    });
    els.listArea.appendChild(tagCard);

    // 4. Custom Card Selectors (from Pick Card)
    const customDomains = Object.entries(state.customSelectors).filter(([, sels]) => Array.isArray(sels) && sels.length > 0);
    const hCustom = document.createElement('div');
    hCustom.className = 'section-heading';
    hCustom.textContent = `Custom Picked Selectors (${customDomains.length})`;
    els.listArea.appendChild(hCustom);

    if (customDomains.length === 0) {
      const emptyCustom = document.createElement('div');
      emptyCustom.className = 'empty-state';
      emptyCustom.textContent = 'No custom card selectors saved. Use "Pick Card" on unusual layouts to teach RuleOut.';
      els.listArea.appendChild(emptyCustom);
    } else {
      customDomains.forEach(([dom, sels]) => {
        const row = document.createElement('div');
        row.className = 'site-perm-row';
        row.innerHTML = `
          <div style="min-width:0;flex:1;">
            <div>${escapeHtml(dom)}</div>
            <span class="selector-code">${escapeHtml(sels.join(', '))}</span>
          </div>
          <button type="button" class="btn-danger-link">Reset</button>
        `;
        row.querySelector('button').onclick = async () => {
          const next = { ...state.customSelectors };
          delete next[dom];
          state.customSelectors = next;
          await chrome.storage.local.set({ customSelectors: next });
          await refreshState();
          await notifyActiveTab('RULEOUT_REAPPLY');
          renderAll();
          showStatus(`Reset custom card selector for ${dom}.`);
        };
        els.listArea.appendChild(row);
      });
    }

    // 5. Enabled Websites
    const hSites = document.createElement('div');
    hSites.className = 'section-heading';
    hSites.textContent = `Enabled websites (${state.grantedOrigins.length})`;
    els.listArea.appendChild(hSites);

    if (state.grantedOrigins.length === 0) {
      const emptySites = document.createElement('div');
      emptySites.className = 'empty-state';
      emptySites.textContent = 'No websites enabled yet. Visit a site and click Enable above.';
      els.listArea.appendChild(emptySites);
    } else {
      state.grantedOrigins.forEach((origin) => {
        const row = document.createElement('div');
        row.className = 'site-perm-row';
        row.innerHTML = `<span>${escapeHtml(origin.replace('*://*.', '').replace('/*', ''))}</span><button type="button" class="btn-danger-link">Remove</button>`;
        row.querySelector('button').onclick = async () => {
          await chrome.permissions.remove({ origins: [origin] });
          await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_SCRIPTS' });
          await refreshState();
          renderAll();
        };
        els.listArea.appendChild(row);
      });
    }

    // 6. Storage & Optional Chrome Sync
    const hSync = document.createElement('div');
    hSync.className = 'section-heading';
    hSync.textContent = 'Storage & Chrome Sync';
    els.listArea.appendChild(hSync);

    const kbUsed = (state.localBytesUsed / 1024).toFixed(1);
    const localQuotaMb = 10;
    const pctUsed = Math.min(100, Math.max(1, Math.round((state.localBytesUsed / (localQuotaMb * 1024 * 1024)) * 100)));

    const syncCard = document.createElement('div');
    syncCard.className = 'manage-card';
    syncCard.innerHTML = `
      <div class="sync-meta">Local storage: <strong>${kbUsed} KB</strong> used · ${allItems.length} tracked listings</div>
      <div class="storage-bar-track"><div class="storage-bar-fill" style="width:${pctUsed}%"></div></div>
      <label class="sync-row" style="cursor:pointer;">
        <span>Sync across Chrome profiles</span>
        <input type="checkbox" id="chk-chrome-sync" ${state.settings.syncEnabled ? 'checked' : ''} />
      </label>
      <div class="sync-meta">Optional: syncs settings, lists, custom selectors, and recent items (~90 KB Chrome Sync quota) with your signed-in Chrome account.</div>
      <div class="item-btns" style="margin-top:0;">
        <button type="button" class="btn-mini" id="btn-sync-push">Push to Sync</button>
        <button type="button" class="btn-mini" id="btn-sync-pull">Pull from Sync</button>
      </div>
    `;
    syncCard.querySelector('#chk-chrome-sync').onchange = async (e) => {
      const enabled = e.target.checked;
      await saveSettings({ syncEnabled: enabled });
      if (enabled) {
        const res = await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_PUSH' });
        if (res && res.ok) {
          const note = res.meta && res.meta.truncated
            ? `Chrome Sync on (${res.meta.syncedItems}/${res.meta.totalItems} most recent items fit in sync quota).`
            : `Chrome Sync enabled (${(res.meta && res.meta.syncedItems) || 0} items synced).`;
          showStatus(note);
        } else {
          showStatus(`Sync enabled locally; push failed: ${(res && res.error) || 'unavailable'}`, true);
        }
      } else {
        showStatus('Chrome Sync disabled. Data stays local only.');
      }
    };
    syncCard.querySelector('#btn-sync-push').onclick = async () => {
      const res = await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_PUSH' });
      if (res && res.ok) {
        const msg = res.meta && res.meta.truncated
          ? `Synced ${res.meta.syncedItems} of ${res.meta.totalItems} items (Chrome Sync quota limit).`
          : `Synced ${(res.meta && res.meta.syncedItems) || 0} items to Chrome Sync.`;
        showStatus(msg);
      } else {
        showStatus(`Push failed: ${(res && res.error) || 'Chrome Sync unavailable'}`, true);
      }
    };
    syncCard.querySelector('#btn-sync-pull').onclick = async () => {
      const res = await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_PULL' });
      if (res && res.ok) {
        await refreshState();
        await notifyActiveTab('RULEOUT_REAPPLY');
        renderAll();
        showStatus(res.empty ? 'No synced RuleOut data found yet.' : `Pulled & merged ${res.mergedCount} total items.`);
      } else {
        showStatus(`Pull failed: ${(res && res.error) || 'Chrome Sync unavailable'}`, true);
      }
    };
    els.listArea.appendChild(syncCard);

    if (window.RuleOutSites && typeof window.RuleOutSites.getStats === 'function') {
      const stats = window.RuleOutSites.getStats();
      const catCount = Object.keys(stats.categories || {}).length;
      const summary = document.createElement('div');
      summary.className = 'empty-state';
      summary.style.marginTop = '8px';
      summary.innerHTML = `<strong>Built-in coverage:</strong> ${stats.totalSites} major sites across ${catCount} categories, plus ${stats.totalPlatforms} storefront engines (Shopify, WooCommerce, Magento, BigCommerce, Schema.org) and universal auto-detection.`;
      els.listArea.appendChild(summary);
    }
  }

  function renderListArea() {
    els.listArea.innerHTML = '';
    const allItems = Object.values(state.items);
    const allCollections = getAllCollections();

    if (currentTabKey === 'saved') {
      els.searchWrap.style.display = 'flex';
      const saved = filterItems(allItems.filter((i) => i.saved));
      if (saved.length === 0) {
        els.listArea.innerHTML = `<div class="empty-state"><strong>No saved listings yet.</strong><br/>Enable RuleOut on any shopping, car, apartment, or job site and click <b>Save</b> on listings you want to compare.</div>`;
        return;
      }
      const frag = document.createDocumentFragment();
      saved.forEach((it) => frag.appendChild(renderItemRow(it, 'saved', allCollections)));
      els.listArea.appendChild(frag);
      return;
    }

    if (currentTabKey === 'hidden') {
      els.searchWrap.style.display = 'flex';
      const hidden = filterItems(allItems.filter((i) => i.hidden));
      if (hidden.length === 0) {
        els.listArea.innerHTML = `<div class="empty-state"><strong>No hidden listings yet.</strong><br/>Click <b>Hide</b> on junk listings you never want to click twice.</div>`;
        return;
      }
      const frag = document.createDocumentFragment();
      hidden.forEach((it) => frag.appendChild(renderItemRow(it, 'hidden', allCollections)));
      els.listArea.appendChild(frag);
      return;
    }

    els.searchWrap.style.display = 'flex';
    renderManageTab(allItems, allCollections);
  }

  async function renderAll() {
    renderControls();
    await renderSiteHeader();
    renderListArea();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Event listeners
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      currentTabKey = btn.dataset.tab;
      editingItemKey = null;
      renderListArea();
    });
  });

  els.searchInput.addEventListener('input', renderListArea);
  els.filterDomain.addEventListener('change', renderListArea);
  els.filterCollection.addEventListener('change', renderListArea);

  async function saveSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    await chrome.storage.local.set({ settings: state.settings });
    await notifyActiveTab('RULEOUT_REAPPLY');
  }

  els.selHideMode.addEventListener('change', () => saveSettings({ hideMode: els.selHideMode.value }));
  els.selButtonsMode.addEventListener('change', () => saveSettings({ showButtonsMode: els.selButtonsMode.value }));
  els.chkPeek.addEventListener('change', () => saveSettings({ peekHidden: els.chkPeek.checked }));

  els.btnMarkPage.addEventListener('click', async () => {
    if (!activeTab || !activeTab.url) return;
    const ok = await ensureInjectedOnActiveTab();
    if (ok) {
      await chrome.tabs.sendMessage(activeTab.id, {
        type: 'RULEOUT_OPEN_FOR_URL',
        url: activeTab.url
      });
      window.close();
    }
  });

  els.btnExportCsv.addEventListener('click', () => {
    const csv = Utils.exportItemsToCsv(state.items);
    downloadFile('ruleout-export.csv', csv, 'text/csv;charset=utf-8');
    showStatus('Exported CSV.');
  });

  els.btnExportJson.addEventListener('click', () => {
    const payload = JSON.stringify({
      version: 2,
      exportedAt: new Date().toISOString(),
      items: state.items,
      customSelectors: state.customSelectors,
      settings: state.settings
    }, null, 2);
    downloadFile('ruleout-backup.json', payload, 'application/json');
    showStatus('Downloaded JSON backup.');
  });

  els.inputImportJson.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && parsed.items && typeof parsed.items === 'object') {
        const mergedItems = { ...state.items, ...parsed.items };
        const mergedSelectors = { ...state.customSelectors, ...(parsed.customSelectors || {}) };
        const nextSettings = parsed.settings && typeof parsed.settings === 'object'
          ? {
              ...state.settings,
              ...parsed.settings,
              collections: Array.from(new Set([
                ...(state.settings.collections || []),
                ...((parsed.settings && parsed.settings.collections) || [])
              ]))
            }
          : state.settings;
        await chrome.storage.local.set({
          items: mergedItems,
          customSelectors: mergedSelectors,
          settings: nextSettings
        });
        await refreshState();
        await notifyActiveTab('RULEOUT_REAPPLY');
        renderAll();
        showStatus(`Imported ${Object.keys(parsed.items).length} listings.`);
      } else {
        showStatus('Invalid RuleOut JSON backup file.', true);
      }
    } catch {
      showStatus('Could not parse JSON backup file.', true);
    }
    e.target.value = '';
  });

  // Boot
  (async () => {
    await getActiveTab();
    await refreshState();
    await renderAll();
  })();
})();
