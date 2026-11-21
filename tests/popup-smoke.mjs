import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

function findChromeBinary() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (resolved) return resolved;
    } catch {
      // Try next
    }
  }
  throw new Error('Could not locate a Chrome or Chromium binary. Set CHROME_BIN to override.');
}

const extDir = path.resolve('extension');
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png'
};

const mockInitScript = `
<script>
(() => {
  const store = {
    items: {
      'cars.com:abc-1': {
        key: 'cars.com:abc-1',
        url: 'https://www.cars.com/vehicledetail/abc-1/',
        domain: 'cars.com',
        title: '2021 Mazda CX-5 Touring AWD',
        price: '$16,950',
        initialPrice: '$18,950',
        collection: 'Used Cars',
        note: 'Clean title',
        saved: true,
        hidden: false,
        updatedAt: Date.now()
      },
      'zillow.com:123_zpid': {
        key: 'zillow.com:123_zpid',
        url: 'https://www.zillow.com/homedetails/123_zpid/',
        domain: 'zillow.com',
        title: 'Sunny 2BR Mission District',
        price: '$3,200/mo',
        initialPrice: '$3,200/mo',
        collection: 'SF Apartments',
        note: 'No parking',
        saved: false,
        hidden: true,
        updatedAt: Date.now() - 1000
      }
    },
    settings: {
      hideMode: 'dim',
      peekHidden: false,
      showButtonsMode: 'hover',
      syncEnabled: false,
      collections: ['SF Apartments', 'Used Cars'],
      presetTags: ['Too expensive', 'Top pick']
    },
    customSelectors: {
      'example-classifieds.com': ['article.custom-listing-row']
    }
  };
  const perms = ['*://*.cars.com/*'];
  window.__popupMockStore = store;
  window.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          const out = {};
          for (const k of keys) out[k] = store[k];
          return out;
        },
        set: async (patch) => Object.assign(store, patch),
        getBytesInUse: async () => new Blob([JSON.stringify(store)]).size
      }
    },
    permissions: {
      getAll: async () => ({ origins: [...perms] }),
      contains: async ({ origins }) => origins.every((o) => perms.includes(o)),
      request: async () => true,
      remove: async () => true
    },
    tabs: {
      query: async () => [{ id: 1, url: 'https://www.cars.com/shopping/results/' }],
      sendMessage: async () => ({ ok: true })
    },
    runtime: {
      sendMessage: async (msg) => {
        if (msg.type === 'RULEOUT_SYNC_PUSH') return { ok: true, meta: { syncedItems: Object.keys(store.items).length, totalItems: Object.keys(store.items).length, truncated: false } };
        if (msg.type === 'RULEOUT_SYNC_PULL') return { ok: true, empty: false, mergedCount: Object.keys(store.items).length };
        return { ok: true };
      }
    }
  };
})();
</script>
`;

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const relPath = reqPath === '/' ? 'popup/popup.html' : reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(extDir, relPath);
  if (!fullPath.startsWith(extDir) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  if (relPath === 'popup/popup.html') {
    const html = fs.readFileSync(fullPath, 'utf8').replace('<head>', `<head>${mockInitScript}`);
    res.end(html);
  } else {
    res.end(fs.readFileSync(fullPath));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const popupUrl = `http://127.0.0.1:${port}/popup/popup.html`;

const userDataDir = fs.mkdtempSync('/tmp/ruleout-popup-chrome-');
const chrome = spawn(findChromeBinary(), [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--remote-debugging-port=0',
  `--user-data-dir=${userDataDir}`,
  popupUrl
], { stdio: ['ignore', 'ignore', 'pipe'] });

let stderrBuf = '';
const cdpPort = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`Chrome startup timeout. stderr: ${stderrBuf.slice(-400)}`)), 25000);
  chrome.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
    const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
    if (m) {
      clearTimeout(timer);
      resolve(m[1]);
    }
  });
});

const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
assert.ok(pageTarget);

const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((resolve) => ws.addEventListener('open', resolve));

let msgId = 0;
function cdp(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    const handler = (event) => {
      const data = JSON.parse(event.data);
      if (data.id === id) {
        ws.removeEventListener('message', handler);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const res = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) {
    const detail = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
    throw new Error(`Popup JS error: ${detail}`);
  }
  return res.result.value;
}

async function waitFor(expression, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const ok = await evalJs(expression);
      if (ok) return true;
    } catch {
      // Page may still be navigating
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

try {
  await waitFor(`
    document.readyState === 'complete' &&
    Boolean(document.getElementById('current-domain')) &&
    document.getElementById('current-domain').textContent !== 'Checking tab...'
  `);

  // 1. Verify saved card displays price drop delta and collection pill
  const initialState = await evalJs(`
    (() => ({
      stats: document.getElementById('stats-line').textContent,
      domain: document.getElementById('current-domain').textContent,
      deltaText: document.querySelector('.price-delta.down')?.textContent || '',
      collectionPill: document.querySelector('.collection-pill')?.textContent || '',
      colFilterVisible: !document.getElementById('filter-collection').hidden
    }))()
  `);
  assert.equal(initialState.stats, '1 saved · 1 hidden');
  assert.match(initialState.domain, /Cars\.com/);
  assert.match(initialState.deltaText, /was \$18,950/);
  assert.equal(initialState.collectionPill, 'Used Cars');
  assert.equal(initialState.colFilterVisible, true);
  console.log('✓ Popup renders saved shortlist with price-drop delta and collection pill');

  // 2. Test inline note & collection editor (no window.prompt!)
  const edited = await evalJs(`
    (async () => {
      document.querySelector('[data-act="edit-note"]').click();
      await new Promise((r) => setTimeout(r, 80));
      const ta = document.querySelector('.edit-note-input');
      ta.value = 'Clean title; Negotiate to $16k';
      document.querySelector('[data-act="save-edit"]').click();
      await new Promise((r) => setTimeout(r, 100));
      return {
        noteUi: document.querySelector('.item-note')?.textContent || '',
        storedNote: window.__popupMockStore.items['cars.com:abc-1'].note
      };
    })()
  `);
  assert.match(edited.noteUi, /Negotiate to \$16k/);
  assert.equal(edited.storedNote, 'Clean title; Negotiate to $16k');
  console.log('✓ Inline popup note editor saves cleanly without native prompt()');

  // 3. Switch to Notes & Sites tab and test custom tag add, custom selector reset, and Chrome Sync push
  const manageChecks = await evalJs(`
    (async () => {
      document.querySelector('.tab[data-tab="manage"]').click();
      await new Promise((r) => setTimeout(r, 100));

      // Add custom quick-note tag
      const tagInput = document.getElementById('inp-add-tag');
      tagInput.value = 'Broker fee';
      document.getElementById('btn-add-tag').click();
      await new Promise((r) => setTimeout(r, 100));

      // Reset custom selector for example-classifieds.com
      const selectorTextBefore = document.querySelector('.selector-code')?.textContent || '';
      const resetBtn = document.querySelector('.selector-code')?.closest('.site-perm-row')?.querySelector('button');
      if (resetBtn) resetBtn.click();
      await new Promise((r) => setTimeout(r, 100));

      // Trigger Sync push
      document.getElementById('btn-sync-push').click();
      await new Promise((r) => setTimeout(r, 100));

      return {
        tags: window.__popupMockStore.settings.presetTags,
        selectorTextBefore,
        selectorsAfter: Object.keys(window.__popupMockStore.customSelectors),
        statusText: document.getElementById('status-banner').textContent
      };
    })()
  `);
  assert.ok(manageChecks.tags.includes('Broker fee'));
  assert.equal(manageChecks.selectorTextBefore, 'article.custom-listing-row');
  assert.deepEqual(manageChecks.selectorsAfter, []);
  assert.match(manageChecks.statusText, /Synced 2 items/);
  console.log('✓ Notes & Sites tab manages custom tags, resets Pick Card selectors, and triggers Chrome Sync');

  console.log('\nAll popup UI checks passed!');
} finally {
  try {
    await cdp('Browser.close');
  } catch {
    // ignore
  }
  try {
    ws.close();
  } catch {
    // ignore
  }
  const exited = new Promise((resolve) => {
    if (chrome.exitCode !== null || chrome.killed) {
      resolve();
      return;
    }
    chrome.once('exit', resolve);
    setTimeout(resolve, 3000);
  });
  if (chrome.exitCode === null) chrome.kill('SIGTERM');
  await exited;
  if (chrome.exitCode === null) {
    chrome.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 150));
  }
  server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
  } catch {
    // Best-effort temp cleanup
  }
}
