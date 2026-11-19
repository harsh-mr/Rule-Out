import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const rootDir = path.resolve('.');
const demoHtml = fs.readFileSync(path.join(rootDir, 'demo/demo-listings.html'), 'utf8');
const sitesJs = fs.readFileSync(path.join(rootDir, 'extension/shared/site-registry.js'), 'utf8');
const utilsJs = fs.readFileSync(path.join(rootDir, 'extension/shared/listing-utils.js'), 'utf8');
const contentCss = fs.readFileSync(path.join(rootDir, 'extension/content/content.css'), 'utf8');
const contentJs = fs.readFileSync(path.join(rootDir, 'extension/content/content.js'), 'utf8');

// 1. Serve demo-listings.html on an ephemeral local HTTP port
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(demoHtml);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const demoUrl = `http://127.0.0.1:${port}/search`;

// 2. Launch headless Chromium with remote debugging
const userDataDir = fs.mkdtempSync('/tmp/ruleout-chrome-');
const chrome = spawn('google-chrome', [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--remote-debugging-port=0',
  `--user-data-dir=${userDataDir}`,
  demoUrl
], { stdio: ['ignore', 'ignore', 'pipe'] });

let wsUrl = '';
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 10000);
  chrome.stderr.on('data', (chunk) => {
    const m = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      clearTimeout(timer);
      resolve();
    }
  });
});

// Find target page WebSocket URL
const portMatch = fs.readFileSync(path.join(userDataDir, 'DevToolsActivePort'), 'utf8').trim().split('\n');
const cdpPort = portMatch[0];
const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
assert.ok(pageTarget, 'Expected a page target');
wsUrl = pageTarget.webSocketDebuggerUrl;

const ws = new WebSocket(wsUrl);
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
    throw new Error(`Page JS error: ${res.exceptionDetails.text}`);
  }
  return res.result.value;
}

try {
  // Wait for demo cards to render
  await new Promise((r) => setTimeout(r, 400));

  // Helper to inject mocked chrome.storage.local + RuleOut scripts (with optional persisted store)
  async function injectRuleOut(initialStore) {
    const bootCode = `
      (() => {
        const store = ${JSON.stringify(initialStore || { items: {}, settings: { hideMode: 'dim', peekHidden: false, showButtonsMode: 'hover' }, customSelectors: {} })};
        window.__ruleOutMockStore = store;
        const listeners = [];
        window.chrome = {
          storage: {
            local: {
              get: async (keys) => {
                const out = {};
                for (const k of keys) out[k] = store[k];
                return out;
              },
              set: async (patch) => {
                Object.assign(store, patch);
                listeners.forEach((fn) => fn({ items: { newValue: store.items } }, 'local'));
              }
            },
            onChanged: { addListener: (fn) => listeners.push(fn) }
          },
          runtime: { onMessage: { addListener: () => {} } }
        };
        const style = document.createElement('style');
        style.textContent = ${JSON.stringify(contentCss)};
        document.head.appendChild(style);
      })();
    `;
    await evalJs(bootCode);
    await evalJs(sitesJs);
    await evalJs(utilsJs);
    await evalJs(contentJs);
    await new Promise((r) => setTimeout(r, 150));
  }

  await injectRuleOut();

  // Verify every single built-in site & platform CSS selector parses cleanly in Chromium
  const selectorReport = await evalJs(`
    (() => {
      const invalid = [];
      for (const s of window.RuleOutSites.SITES) {
        try {
          document.querySelectorAll(s.cards);
        } catch (err) {
          invalid.push({ name: s.name, selector: s.cards, error: String(err) });
        }
      }
      for (const p of window.RuleOutSites.PLATFORM_ADAPTERS) {
        try {
          document.querySelectorAll(p.cards);
        } catch (err) {
          invalid.push({ name: p.name, selector: p.cards, error: String(err) });
        }
      }
      return {
        totalSites: window.RuleOutSites.SITES.length,
        totalPlatforms: window.RuleOutSites.PLATFORM_ADAPTERS.length,
        invalid
      };
    })()
  `);
  assert.deepEqual(selectorReport.invalid, [], `Invalid CSS selectors: ${JSON.stringify(selectorReport.invalid)}`);
  console.log(`✓ Validated CSS selectors in Chromium for all ${selectorReport.totalSites} sites + ${selectorReport.totalPlatforms} platforms`);

  const cardCount = await evalJs('document.querySelectorAll(".lk-card-host").length');
  assert.equal(cardCount, 4, 'Should auto-detect all 4 initial listing cards');
  console.log(`✓ Auto-detected ${cardCount} listing cards on demo page`);

  // Click Hide on the 2nd card (Rebuilt Title Civic)
  await evalJs('document.querySelectorAll(".lk-card-host")[1].querySelector(".lk-btn-hide").click()');
  await new Promise((r) => setTimeout(r, 120));
  const isDimmed = await evalJs('document.querySelectorAll(".lk-card-host")[1].classList.contains("lk-card-dimmed")');
  assert.equal(isDimmed, true, 'Hidden card should receive lk-card-dimmed class');
  console.log('✓ Hide button dims listing card and updates toolbar');

  // Click Save on the 1st card
  await evalJs('document.querySelectorAll(".lk-card-host")[0].querySelector(".lk-btn-save").click()');
  await new Promise((r) => setTimeout(r, 120));
  const saveText = await evalJs('document.querySelectorAll(".lk-card-host")[0].querySelector(".lk-btn-save").textContent');
  assert.equal(saveText, 'Saved ★');
  console.log('✓ Save button shortlists listing card');

  // Open Note modal on 1st card, click a preset chip, and save
  await evalJs('document.querySelectorAll(".lk-card-host")[0].querySelector(".lk-btn-note").click()');
  await new Promise((r) => setTimeout(r, 100));
  const noteBadgeText = await evalJs(`
    (async () => {
      const host = document.querySelector('#lk-modal-backdrop > div');
      const shadow = host.shadowRoot;
      shadow.querySelector('.chip[data-tag="Top pick"]').click();
      shadow.querySelector('.btn-save').click();
      await new Promise((r) => setTimeout(r, 150));
      return document.querySelectorAll('.lk-card-host')[0].querySelector('.lk-note-text').textContent;
    })()
  `);
  assert.match(noteBadgeText, /Top pick/);
  console.log(`✓ Shadow DOM note modal saved note: "${noteBadgeText}"`);

  // Test infinite scroll / Load More MutationObserver
  await evalJs('document.getElementById("btn-load-more").click()');
  await new Promise((r) => setTimeout(r, 400));
  const newCount = await evalJs('document.querySelectorAll(".lk-card-host").length');
  assert.equal(newCount, 5, 'MutationObserver should attach controls to newly appended card');
  console.log(`✓ MutationObserver detected dynamically loaded card (total: ${newCount})`);

  // Test React/Next.js in-place DOM card recycling (href changed without replacing card element)
  const recycleResult = await evalJs(`
    (async () => {
      const card0 = document.querySelectorAll('.lk-card-host')[0];
      const origKey = card0.dataset.lkKey;
      const anchor = card0.querySelector('a[href]');
      const origHref = anchor.getAttribute('href');

      // Mutate href in-place to a brand-new listing (simulating SPA re-search reusing DOM node)
      anchor.setAttribute('href', '/listing/recycled-item-999?utm_source=research');
      await new Promise((r) => setTimeout(r, 380));

      const afterSwapKey = card0.dataset.lkKey;
      const afterSwapSaveBtn = card0.querySelector('.lk-btn-save').textContent;

      // Click Hide on the recycled card — must hide the NEW key, NOT origKey!
      card0.querySelector('.lk-btn-hide').click();
      await new Promise((r) => setTimeout(r, 150));

      const newIsHidden = Boolean(window.__ruleOutMockStore.items[afterSwapKey]?.hidden);
      const origStillNotHidden = !window.__ruleOutMockStore.items[origKey]?.hidden;

      // Restore original href to keep persisted state clean for reload check
      anchor.setAttribute('href', origHref);
      await new Promise((r) => setTimeout(r, 380));

      return { origKey, afterSwapKey, afterSwapSaveBtn, newIsHidden, origStillNotHidden };
    })()
  `);
  assert.notEqual(recycleResult.afterSwapKey, recycleResult.origKey, 'Recycled card should update its canonical key');
  assert.equal(recycleResult.afterSwapSaveBtn, 'Save', 'Recycled card should clear previous listing Save state');
  assert.equal(recycleResult.newIsHidden, true, 'Hide click on recycled card must hide the new listing');
  assert.equal(recycleResult.origStillNotHidden, true, 'Hide click on recycled card must NOT mutate previous listing');
  console.log('✓ In-place DOM card recycling updates state and click handlers cleanly');

  // Test SPA pushState navigation to a saved listing detail URL triggers detail pill
  const spaPillText = await evalJs(`
    (async () => {
      const savedUrl = document.querySelectorAll('.lk-card-host')[0].querySelector('a[href]').getAttribute('href');
      history.pushState({}, '', savedUrl);
      // Simulate SPA updating page content after pushState
      const marker = document.createElement('div');
      marker.textContent = 'Detail view loaded';
      document.body.appendChild(marker);
      await new Promise((r) => setTimeout(r, 350));
      const pill = document.getElementById('lk-detail-pill');
      return pill ? pill.textContent : '';
    })()
  `);
  assert.match(spaPillText, /Shortlisted/);
  assert.match(spaPillText, /Top pick/);
  console.log('✓ SPA pushState navigation automatically renders detail reminder pill');

  // Test full page refresh / re-search with different query params using persisted storage
  const persistedStore = await evalJs('window.__ruleOutMockStore');
  await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/search?q=honda&page=3&sort=price&utm_source=again` });
  await new Promise((r) => setTimeout(r, 450));
  await injectRuleOut(persistedStore);

  const afterReload = await evalJs(`
    (() => {
      const cards = document.querySelectorAll('.lk-card-host');
      return {
        count: cards.length,
        card0Save: cards[0]?.querySelector('.lk-btn-save')?.textContent,
        card0Note: cards[0]?.querySelector('.lk-note-text')?.textContent,
        card1Dimmed: cards[1]?.classList.contains('lk-card-dimmed')
      };
    })()
  `);
  assert.equal(afterReload.count, 4);
  assert.equal(afterReload.card0Save, 'Saved ★');
  assert.match(afterReload.card0Note, /Top pick/);
  assert.equal(afterReload.card1Dimmed, true);
  console.log('✓ Hidden, Saved, and Note states persist cleanly across full page reload & new search query');

  console.log('\nAll browser integration checks passed!');
} finally {
  ws.close();
  chrome.kill('SIGKILL');
  server.close();
  fs.rmSync(userDataDir, { recursive: true, force: true });
}
