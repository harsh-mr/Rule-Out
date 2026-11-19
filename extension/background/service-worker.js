importScripts('../shared/site-registry.js', '../shared/listing-utils.js');

const SCRIPT_ID = 'ruleout-universal-script';
const CONTEXT_MENU_ID = 'ruleout-mark-listing';

async function getAllStorage() {
  const data = await chrome.storage.local.get(['items', 'settings', 'customSelectors']);
  return {
    items: data.items || {},
    settings: Object.assign({ hideMode: 'dim', peekHidden: false, showButtonsMode: 'hover' }, data.settings || {}),
    customSelectors: data.customSelectors || {}
  };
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
  await refreshActiveTabBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  setupContextMenu();
  await syncRegisteredContentScripts();
});

chrome.permissions.onAdded.addListener(syncRegisteredContentScripts);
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
  if (area === 'local' && changes.items) {
    await refreshActiveTabBadge();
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

  return false;
});
