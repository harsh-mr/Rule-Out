(function () {
  'use strict';

  const Utils = window.RuleOutUtils;

  let activeTab = null;
  let currentTabKey = 'saved';
  let state = {
    items: {},
    settings: { hideMode: 'dim', peekHidden: false, showButtonsMode: 'hover' },
    customSelectors: {},
    grantedOrigins: []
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
    listArea: document.getElementById('list-area'),
    btnMarkPage: document.getElementById('btn-mark-page'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnExportJson: document.getElementById('btn-export-json'),
    inputImportJson: document.getElementById('input-import-json')
  };

  async function refreshState() {
    const data = await chrome.storage.local.get(['items', 'settings', 'customSelectors']);
    const perms = await chrome.permissions.getAll();
    state.items = data.items || {};
    state.settings = Object.assign(
      { hideMode: 'dim', peekHidden: false, showButtonsMode: 'hover' },
      data.settings || {}
    );
    state.customSelectors = data.customSelectors || {};
    state.grantedOrigins = (perms.origins || []).filter((o) => o.startsWith('http') || o.startsWith('*://'));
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
        await chrome.permissions.remove({ origins: [pattern] });
        await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_SCRIPTS' });
        await refreshState();
        await renderAll();
      };
    } else {
      els.siteActions.innerHTML = `<button type="button" class="btn-primary" id="btn-enable-site">Enable on ${escapeHtml(domain)}</button>`;
      els.siteHint.textContent = siteInfo
        ? `Built-in ${siteInfo.categoryLabel} support ready for ${siteInfo.name}. Enable to activate on this site.`
        : 'Privacy-first: RuleOut only runs on websites you explicitly enable.';

      document.getElementById('btn-enable-site').onclick = async () => {
        const granted = await chrome.permissions.request({ origins: [pattern] });
        if (granted) {
          await chrome.runtime.sendMessage({ type: 'RULEOUT_SYNC_SCRIPTS' });
          await ensureInjectedOnActiveTab();
          await refreshState();
          await renderAll();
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
    const prevVal = els.filterDomain.value;
    const domains = Array.from(new Set(allItems.map((i) => i.domain).filter(Boolean))).sort();
    els.filterDomain.innerHTML = '<option value="">All sites</option>' +
      domains.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    if (domains.includes(prevVal)) els.filterDomain.value = prevVal;
  }

  function filterItems(list) {
    const q = (els.searchInput.value || '').trim().toLowerCase();
    const dom = els.filterDomain.value;
    return list
      .filter((it) => {
        if (dom && it.domain !== dom) return false;
        if (!q) return true;
        return (
          (it.title || '').toLowerCase().includes(q) ||
          (it.note || '').toLowerCase().includes(q) ||
          (it.price || '').toLowerCase().includes(q) ||
          (it.domain || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  function renderItemRow(item, mode) {
    const div = document.createElement('div');
    div.className = 'item-card';

    const thumbHtml = item.image
      ? `<img class="item-thumb" src="${escapeHtml(item.image)}" alt="" />`
      : '';

    const priceHtml = item.price ? `<span class="price-tag">${escapeHtml(item.price)}</span>` : '';
    const noteHtml = item.note ? `<div class="item-note">📝 ${escapeHtml(item.note)}</div>` : '';

    div.innerHTML = `
      ${thumbHtml}
      <div class="item-body">
        <a class="item-title" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || item.url)}</a>
        <div class="item-meta">
          <span>${escapeHtml(item.domain)}</span>
          ${priceHtml}
          ${item.hidden && mode !== 'hidden' ? '<span>· Hidden</span>' : ''}
          ${item.saved && mode !== 'saved' ? '<span>· ★ Saved</span>' : ''}
        </div>
        ${noteHtml}
        <div class="item-btns">
          ${item.hidden ? `<button type="button" class="btn-mini" data-act="unhide">Unhide</button>` : `<button type="button" class="btn-mini" data-act="hide">Hide</button>`}
          ${item.saved ? `<button type="button" class="btn-mini" data-act="unsave">Unstar</button>` : `<button type="button" class="btn-mini" data-act="save">Save ★</button>`}
          <button type="button" class="btn-mini" data-act="edit-note">${item.note ? 'Edit note' : 'Add note'}</button>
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
    div.querySelector('[data-act="edit-note"]').onclick = async () => {
      const next = prompt(`Note for "${item.title}":`, item.note || '');
      if (next === null) return;
      await mutateItem(item.key, { note: next.trim() });
    };
    div.querySelector('[data-act="delete"]').onclick = async () => {
      const items = { ...state.items };
      delete items[item.key];
      state.items = items;
      await chrome.storage.local.set({ items });
      await notifyActiveTab('RULEOUT_REAPPLY');
      renderAll();
    };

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
    await notifyActiveTab('RULEOUT_REAPPLY');
    renderAll();
  }

  function renderListArea() {
    els.listArea.innerHTML = '';
    const allItems = Object.values(state.items);

    if (currentTabKey === 'saved') {
      els.searchWrap.style.display = 'flex';
      const saved = filterItems(allItems.filter((i) => i.saved));
      if (saved.length === 0) {
        els.listArea.innerHTML = `<div class="empty-state"><strong>No saved listings yet.</strong><br/>Enable RuleOut on any shopping, car, apartment, or job site and click <b>Save</b> on listings you want to compare.</div>`;
        return;
      }
      saved.forEach((it) => els.listArea.appendChild(renderItemRow(it, 'saved')));
      return;
    }

    if (currentTabKey === 'hidden') {
      els.searchWrap.style.display = 'flex';
      const hidden = filterItems(allItems.filter((i) => i.hidden));
      if (hidden.length === 0) {
        els.listArea.innerHTML = `<div class="empty-state"><strong>No hidden listings yet.</strong><br/>Click <b>Hide</b> on junk listings you never want to click twice.</div>`;
        return;
      }
      hidden.forEach((it) => els.listArea.appendChild(renderItemRow(it, 'hidden')));
      return;
    }

    // Notes & Sites tab
    els.searchWrap.style.display = 'flex';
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
      noted.forEach((it) => els.listArea.appendChild(renderItemRow(it, 'notes')));
    }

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

    if (window.RuleOutSites && typeof window.RuleOutSites.getStats === 'function') {
      const stats = window.RuleOutSites.getStats();
      const catCount = Object.keys(stats.categories || {}).length;
      const summary = document.createElement('div');
      summary.className = 'empty-state';
      summary.style.marginTop = '10px';
      summary.innerHTML = `<strong>Built-in coverage:</strong> ${stats.totalSites} major sites across ${catCount} categories, plus ${stats.totalPlatforms} storefront engines (Shopify, WooCommerce, Magento, BigCommerce, Schema.org) and universal auto-detection.`;
      els.listArea.appendChild(summary);
    }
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
      renderListArea();
    });
  });

  els.searchInput.addEventListener('input', renderListArea);
  els.filterDomain.addEventListener('change', renderListArea);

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
  });

  els.btnExportJson.addEventListener('click', () => {
    const payload = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      items: state.items,
      customSelectors: state.customSelectors
    }, null, 2);
    downloadFile('ruleout-backup.json', payload, 'application/json');
  });

  els.inputImportJson.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && parsed.items && typeof parsed.items === 'object') {
        const mergedItems = { ...state.items, ...parsed.items };
        const mergedSelectors = { ...state.customSelectors, ...(parsed.customSelectors || {}) };
        await chrome.storage.local.set({ items: mergedItems, customSelectors: mergedSelectors });
        await refreshState();
        await notifyActiveTab('RULEOUT_REAPPLY');
        renderAll();
      }
    } catch {
      alert('Invalid RuleOut JSON backup file.');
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
