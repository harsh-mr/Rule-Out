importScripts('../shared/site-registry.js', '../shared/listing-utils.js');

const SCRIPT_ID = 'ruleout-universal-script';
const CONTEXT_MENU_ID = 'ruleout-mark-listing';

const DEFAULT_SETTINGS = {
  hideMode: 'dim',
  peekHidden: false,
  showButtonsMode: 'hover',
  syncEnabled: false,
  collections: [],
  presetTags: RuleOutUtils.DEFAULT_PRESET_TAGS
};

let syncPushTimer = null;
let isApplyingSyncPull = false;

async function getAllStorage() {
  const data = await chrome.storage.local.get(['items', 'settings', 'customSelectors']);
  const mergedSettings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
  if (!Array.isArray(mergedSettings.collections)) mergedSettings.collections = [];
  if (!Array.isArray(mergedSettings.presetTags) || mergedSettings.presetTags.length === 0) {
    mergedSettings.presetTags = RuleOutUtils.DEFAULT_PRESET_TAGS.slice();
  }
  return {
    items: data.items || {},
    settings: mergedSettings,
    customSelectors: data.customSelectors || {}
  };
}

async function pushToChromeSync() {
  if (!chrome.storage || !chrome.storage.sync) {
    return { ok: false, error: 'Chrome sync storage is unavailable.' };
  }
  try {
    const state = await getAllStorage();
    const { chunks, meta } = RuleOutUtils.buildSyncChunks(state);
    const existing = await chrome.storage.sync.get(null);
    const staleKeys = Object.keys(existing).filter(
      (k) => k.startsWith(RuleOutUtils.SYNC_CHUNK_PREFIX) && !(k in chunks)
    );
    await chrome.storage.sync.set(chunks);
    if (staleKeys.length > 0) {
      await chrome.storage.sync.remove(staleKeys);
    }
    return { ok: true, meta };
  } catch (err) {
    console.warn('RuleOut: failed pushing to chrome.storage.sync', err);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

async function pullFromChromeSync() {
  if (!chrome.storage || !chrome.storage.sync) {
    return { ok: false, error: 'Chrome sync storage is unavailable.' };
  }
  try {
    const rawSync = await chrome.storage.sync.get(null);
    const parsed = RuleOutUtils.parseSyncChunks(rawSync);
    if (!parsed) {
      return { ok: true, empty: true };
    }
    const local = await getAllStorage();

    // Merge items keeping the newest updatedAt per canonical key
    const mergedItems = { ...local.items };
    for (const [key, remoteItem] of Object.entries(parsed.items || {})) {
      const localItem = mergedItems[key];
      if (!localItem || (remoteItem.updatedAt || 0) > (localItem.updatedAt || 0)) {
        mergedItems[key] = localItem && !remoteItem.image && localItem.image
          ? { ...remoteItem, image: localItem.image }
          : remoteItem;
      }
    }

    const mergedCollections = Array.from(new Set([
      ...(local.settings.collections || []),
      ...((parsed.settings && parsed.settings.collections) || [])
    ]));
    const mergedSelectors = { ...local.customSelectors };
    for (const [dom, sels] of Object.entries(parsed.customSelectors || {})) {
      mergedSelectors[dom] = Array.from(new Set([...(mergedSelectors[dom] || []), ...(sels || [])]));
    }

    const mergedSettings = {
      ...local.settings,
      ...(parsed.settings || {}),
      collections: mergedCollections
    };

    isApplyingSyncPull = true;
    try {
      await chrome.storage.local.set({
        items: mergedItems,
        settings: mergedSettings,
        customSelectors: mergedSelectors
      });
    } finally {
      isApplyingSyncPull = false;
    }

    return { ok: true, meta: parsed.meta, mergedCount: Object.keys(mergedItems).length };
  } catch (err) {
    console.warn('RuleOut: failed pulling from chrome.storage.sync', err);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function scheduleSyncPush() {
  if (syncPushTimer) clearTimeout(syncPushTimer);
  syncPushTimer = setTimeout(async () => {
    const { settings } = await getAllStorage();
    if (settings.syncEnabled) {
      await pushToChromeSync();
    }
  }, 800);
}

async function syncRegisteredContentScripts() {
  try {
    const perms = await chrome.permissions.getAll();
    const origins = (perms.origins || []).filter((o) => o.startsWith('http://') || o.startsWith('https://') || o.startsWith('*://'));

    try {
      await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    } catch {
      // Not registered yet
    }

    if (origins.length > 0) {
      await chrome.scripting.registerContentScripts([
        {
          id: SCRIPT_ID,
          matches: origins,
          js: ['shared/site-registry.js', 'shared/listing-utils.js', 'content/content.js'],
          css: ['content/content.css'],
          runAt: 'document_idle',
          persistAcrossSessions: true
        }
      ]);
    }
  } catch (err) {
    console.warn('RuleOut: failed syncing content scripts', err);
  }
}

async function ensureInjected(tabId) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'RULEOUT_PING' });
    if (res && res.ok) return true;
  } catch {
    // Not yet injected
  }

  try {
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ['content/content.css']
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['shared/site-registry.js', 'shared/listing-utils.js', 'content/content.js']
    });
    return true;
  } catch (err) {
    console.warn('RuleOut: cannot inject into tab', tabId, err);
    return false;
  }
}

async function updateBadgeForTab(tab) {
  if (!tab || !tab.id || !tab.url) return;
  try {
    const info = RuleOutUtils.normalizeListingUrl(tab.url);
    if (!info || !info.domain) {
      await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
      return;
    }
    const { items } = await getAllStorage();
    const count = Object.values(items).filter((it) => it.domain === info.domain).length;
    await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#2563eb' });
    await chrome.action.setBadgeText({ tabId: tab.id, text: count > 0 ? String(count) : '' });
  } catch {
    // Ignore restricted chrome:// tabs
  }
}

async function refreshActiveTabBadge() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) await updateBadgeForTab(tab);
}

function setupContextMenu() {
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: CONTEXT_MENU_ID,
        title: 'RuleOut: Hide / Note / Save this listing',
        contexts: ['link', 'page']
      });
    });
  } catch (err) {
    console.warn('RuleOut: context menu error', err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  setupContextMenu();
  await syncRegisteredContentScripts();
  const { settings } = await getAllStorage();
  if (settings.syncEnabled) {
    await pullFromChromeSync();
  }
  await refreshActiveTabBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  setupContextMenu();
  await syncRegisteredContentScripts();
  const { settings } = await getAllStorage();
  if (settings.syncEnabled) {
    await pullFromChromeSync();
  }
});

chrome.permissions.onAdded.addListener(async (added) => {
  await syncRegisteredContentScripts();
  const addedOrigins = (added && Array.isArray(added.origins)) ? added.origins : [];
  if (addedOrigins.length === 0) return;

  try {
    const matchingTabs = await chrome.tabs.query({ url: addedOrigins });
    for (const tab of matchingTabs) {
      if (tab && tab.id) {
        const injected = await ensureInjected(tab.id);
        if (injected) {
          chrome.tabs.sendMessage(tab.id, { type: 'RULEOUT_REAPPLY' }).catch(() => {});
        }
        await updateBadgeForTab(tab);
      }
    }
  } catch (err) {
    console.warn('RuleOut: failed injecting into newly permitted tabs', err);
  }
});

chrome.permissions.onRemoved.addListener(syncRegisteredContentScripts);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab || !tab.id) return;
  const injected = await ensureInjected(tab.id);
  if (!injected) return;
  const targetUrl = info.linkUrl || info.pageUrl || tab.url;
  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: 'RULEOUT_OPEN_FOR_URL',
      url: targetUrl
    });
  } catch (err) {
    console.warn('RuleOut: failed sending context action', err);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateBadgeForTab(tab);
  } catch {
    // Tab closed
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if ((changeInfo.status === 'complete' || changeInfo.url) && tab && tab.url) {
    await updateBadgeForTab(tab);
    // Ensure script runs even on freshly granted origins or SPA pushState navigations
    const pattern = RuleOutUtils.toOriginPattern(tab.url);
    if (pattern) {
      try {
        const hasPerm = await chrome.permissions.contains({ origins: [pattern] });
        if (hasPerm) {
          const injected = await ensureInjected(tabId);
          if (injected && changeInfo.url) {
            chrome.tabs.sendMessage(tabId, { type: 'RULEOUT_REAPPLY' }).catch(() => {});
          }
        }
      } catch {
        // Ignore
      }
    }
  }
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local') {
    if (changes.items) {
      await refreshActiveTabBadge();
    }
    if (!isApplyingSyncPull && (changes.items || changes.settings || changes.customSelectors)) {
      scheduleSyncPush();
    }
  } else if (area === 'sync' && changes[RuleOutUtils.SYNC_META_KEY]) {
    const { settings } = await getAllStorage();
    if (settings.syncEnabled) {
      await pullFromChromeSync();
    }
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === 'RULEOUT_SYNC_SCRIPTS') {
    syncRegisteredContentScripts().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'RULEOUT_ENSURE_INJECTED' && msg.tabId) {
    ensureInjected(msg.tabId).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'RULEOUT_SYNC_PUSH') {
    pushToChromeSync().then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'RULEOUT_SYNC_PULL') {
    pullFromChromeSync().then((res) => sendResponse(res));
    return true;
  }

  return false;
});
