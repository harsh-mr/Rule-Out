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

const rootDir = path.resolve('.');
const extDir = path.join(rootDir, 'extension');
const outDir = path.join(rootDir, 'store', 'assets');
fs.mkdirSync(outDir, { recursive: true });

const demoHtml = fs.readFileSync(path.join(rootDir, 'demo/demo-listings.html'), 'utf8');
const sitesJs = fs.readFileSync(path.join(extDir, 'shared/site-registry.js'), 'utf8');
const utilsJs = fs.readFileSync(path.join(extDir, 'shared/listing-utils.js'), 'utf8');
const contentCss = fs.readFileSync(path.join(extDir, 'content/content.css'), 'utf8');
const contentJs = fs.readFileSync(path.join(extDir, 'content/content.js'), 'utf8');
const icon128Base64 = fs.readFileSync(path.join(extDir, 'icons/icon128.png')).toString('base64');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png'
};

const popupMockScript = `
<script>
(() => {
  const store = {
    items: {
      'cars.com:mazda-cx5-2021': {
        key: 'cars.com:mazda-cx5-2021',
        url: 'https://www.cars.com/vehicledetail/mazda-cx5-2021/',
        domain: 'cars.com',
        title: '2021 Mazda CX-5 Touring AWD — 38k mi',
        price: '$16,950',
        initialPrice: '$18,950',
        collection: 'Used Cars',
        note: 'Top pick; Clean title & dealer service records',
        saved: true,
        hidden: false,
        updatedAt: Date.now()
      },
      'zillow.com:98765432_zpid': {
        key: 'zillow.com:98765432_zpid',
        url: 'https://www.zillow.com/homedetails/98765432_zpid/',
        domain: 'zillow.com',
        title: 'Sunny 2BR/1BA Mission District — In-Unit Laundry',
        price: '$3,150/mo',
        initialPrice: '$3,350/mo',
        collection: 'SF Apartments',
        note: 'Tour booked Sat 11am; ask about bike storage',
        saved: true,
        hidden: false,
        updatedAt: Date.now() - 1000
      },
      'amazon.com:asin:B09V3KXJPB': {
        key: 'amazon.com:asin:B09V3KXJPB',
        url: 'https://www.amazon.com/dp/B09V3KXJPB',
        domain: 'amazon.com',
        title: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
        price: '$298.00',
        initialPrice: '$348.00',
        collection: 'Desk Gear',
        note: 'Lowest price this month',
        saved: true,
        hidden: false,
        updatedAt: Date.now() - 2000
      },
      'cars.com:civic-rebuilt': {
        key: 'cars.com:civic-rebuilt',
        url: 'https://www.cars.com/vehicledetail/civic-rebuilt/',
        domain: 'cars.com',
        title: '2020 Honda Civic EX (Rebuilt Title)',
        price: '$14,900',
        initialPrice: '$14,900',
        collection: 'Used Cars',
        note: 'Salvage title; Hidden dealer fee',
        saved: false,
        hidden: true,
        updatedAt: Date.now() - 3000
      }
    },
    settings: {
      hideMode: 'dim',
      peekHidden: false,
      showButtonsMode: 'hover',
      syncEnabled: true,
      collections: ['Desk Gear', 'SF Apartments', 'Used Cars'],
      presetTags: ['Too expensive', 'Hidden fees', 'Bad location', 'Contacted seller', 'Top pick']
    },
    customSelectors: {}
  };
  const perms = ['*://*.cars.com/*', '*://*.zillow.com/*', '*://*.amazon.com/*'];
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
      sendMessage: async () => ({ ok: true, meta: { syncedItems: 4, totalItems: 4, truncated: false } })
    }
  };
})();
</script>
`;

const popupShowcaseHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1280px;
      height: 800px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at 18% 20%, #1e3a8a 0%, #0f172a 58%, #020617 100%);
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 64px 86px;
      gap: 56px;
    }
    .left {
      flex: 1;
      max-width: 620px;
    }
    .brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.22);
      border: 1px solid rgba(96, 165, 250, 0.35);
      font-size: 14px;
      font-weight: 700;
      color: #bfdbfe;
      margin-bottom: 24px;
    }
    h1 {
      font-size: 48px;
      line-height: 1.1;
      letter-spacing: -0.025em;
      font-weight: 800;
      margin-bottom: 18px;
    }
    .lead {
      font-size: 19px;
      line-height: 1.5;
      color: #cbd5e1;
      margin-bottom: 34px;
    }
    .features {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .feat {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(148, 163, 184, 0.18);
      border-radius: 14px;
      padding: 16px 18px;
    }
    .feat strong {
      display: block;
      font-size: 15px;
      color: #ffffff;
      margin-bottom: 5px;
    }
    .feat span {
      font-size: 13px;
      line-height: 1.4;
      color: #94a3b8;
    }
    .popup-shell {
      width: 414px;
      height: 584px;
      border-radius: 16px;
      overflow: hidden;
      border: 2px solid rgba(148, 163, 184, 0.32);
      box-shadow: 0 32px 72px rgba(0, 0, 0, 0.55);
      background: #f8fafc;
      flex-shrink: 0;
    }
    iframe {
      width: 410px;
      height: 580px;
      border: none;
      display: block;
    }
  </style>
</head>
<body>
  <div class="left">
    <div class="brand-pill">
      <img src="data:image/png;base64,${icon128Base64}" width="22" height="22" alt="" />
      RuleOut for Chrome
    </div>
    <h1>One clean shortlist across every site you search.</h1>
    <p class="lead">Track price drops, group favorites into lists, write sticky notes, and filter out junk listings — all stored privately on your device.</p>
    <div class="features">
      <div class="feat">
        <strong>319+ Sites &amp; 9 Engines</strong>
        <span>Works on Amazon, Zillow, Cars.com, eBay, Indeed, Airbnb, Shopify &amp; more.</span>
      </div>
      <div class="feat">
        <strong>Price-Drop Alerts</strong>
        <span>Snapshots the initial price and flags drops whenever you revisit a listing.</span>
      </div>
      <div class="feat">
        <strong>Privacy-First Opt-In</strong>
        <span>Zero tracking. Enable only on websites you choose, revoke in one click.</span>
      </div>
      <div class="feat">
        <strong>Export &amp; Chrome Sync</strong>
        <span>Download CSV/JSON backups anytime or enable optional Chrome profile sync.</span>
      </div>
    </div>
  </div>
  <div class="popup-shell">
    <iframe src="/popup/popup.html"></iframe>
  </div>
</body>
</html>`;

const promoTileHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 440px;
      height: 280px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%);
      color: #ffffff;
      padding: 26px 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .logo {
      width: 44px;
      height: 44px;
      border-radius: 11px;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
    }
    .brand {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .sub {
      font-size: 12px;
      color: #bfdbfe;
      font-weight: 600;
    }
    .headline {
      font-size: 21px;
      line-height: 1.25;
      font-weight: 800;
      letter-spacing: -0.015em;
      max-width: 370px;
    }
    .pills {
      display: flex;
      gap: 7px;
      flex-wrap: wrap;
    }
    .pill {
      padding: 5px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .p-hide { background: #dc2626; color: #fff; }
    .p-note { background: #fef3c7; color: #78350f; }
    .p-save { background: #2563eb; color: #fff; border: 1px solid rgba(255,255,255,0.28); }
    .p-drop { background: #059669; color: #fff; }
  </style>
</head>
<body>
  <div class="top">
    <img class="logo" src="data:image/png;base64,${icon128Base64}" alt="RuleOut" />
    <div>
      <div class="brand">RuleOut</div>
      <div class="sub">319+ Shopping, Home, Car &amp; Job Sites</div>
    </div>
  </div>
  <div class="headline">Hide junk listings. Keep sticky notes, price drops &amp; one shortlist.</div>
  <div class="pills">
    <span class="pill p-hide">✕ Hide</span>
    <span class="pill p-note">📝 Sticky Notes</span>
    <span class="pill p-save">★ Shortlist</span>
    <span class="pill p-drop">↓ -11% Drop</span>
  </div>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath === '/demo') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(demoHtml);
    return;
  }
  if (reqPath === '/popup-showcase') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(popupShowcaseHtml);
    return;
  }
  if (reqPath === '/promo-tile') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(promoTileHtml);
    return;
  }

  const relPath = reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(extDir, relPath);
  if (!fullPath.startsWith(extDir) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  if (relPath === 'popup/popup.html') {
    const html = fs.readFileSync(fullPath, 'utf8').replace('<head>', `<head>${popupMockScript}`);
    res.end(html);
  } else {
    res.end(fs.readFileSync(fullPath));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

const userDataDir = fs.mkdtempSync('/tmp/ruleout-assets-chrome-');
const chrome = spawn(findChromeBinary(), [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  '--remote-debugging-port=0',
  `--user-data-dir=${userDataDir}`,
  `${baseUrl}/demo`
], { stdio: ['ignore', 'ignore', 'pipe'] });

const cdpPort = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 10000);
  chrome.stderr.on('data', (chunk) => {
    const m = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
    if (m) {
      clearTimeout(timer);
      resolve(m[1]);
    }
  });
});

const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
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
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
}

async function capturePng(filename, width, height) {
  await cdp('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false
  });
  await new Promise((r) => setTimeout(r, 200));
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  const targetPath = path.join(outDir, filename);
  fs.writeFileSync(targetPath, Buffer.from(data, 'base64'));
  console.log(`✓ Generated ${filename} (${width}x${height}) -> ${targetPath}`);
}

try {
  await new Promise((r) => setTimeout(r, 500));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  // Inject RuleOut on demo page with realistic state + price drop + undo toast
  await evalJs(`
    (() => {
      const priceEl = document.querySelector('.card .price');
      if (priceEl) priceEl.textContent = '$16,950';

      const store = {
        items: {},
        settings: {
          hideMode: 'dim',
          peekHidden: false,
          showButtonsMode: 'always',
          collections: ['SF Apartments', 'Used Cars'],
          presetTags: ['Too expensive', 'Hidden fees', 'Bad location', 'Contacted seller', 'Top pick']
        },
        customSelectors: {}
      };
      window.__store = store;
      window.chrome = {
        storage: {
          local: {
            get: async (keys) => {
              const out = {};
              for (const k of keys) out[k] = store[k];
              return out;
            },
            set: async (patch) => Object.assign(store, patch)
          },
          onChanged: { addListener: () => {} }
        },
        runtime: { onMessage: { addListener: () => {} } }
      };
      const style = document.createElement('style');
      style.textContent = ${JSON.stringify(contentCss)};
      document.head.appendChild(style);
    })();
  `);
  await evalJs(sitesJs);
  await evalJs(utilsJs);
  await evalJs(contentJs);
  await new Promise((r) => setTimeout(r, 250));

  // Populate realistic saved + price drop + noted + hidden cards
  await evalJs(`
    (async () => {
      const cards = document.querySelectorAll('.lk-card-host');
      const k0 = cards[0].dataset.lkKey;
      const k2 = cards[2].dataset.lkKey;
      window.__store.items[k0] = {
        key: k0,
        url: cards[0].querySelector('a').href,
        domain: 'local-file',
        title: '2021 Mazda CX-5 Touring AWD',
        price: '$16,950',
        initialPrice: '$18,950',
        collection: 'Used Cars',
        note: 'Top pick; Clean title & service records',
        saved: true,
        hidden: false,
        updatedAt: Date.now()
      };
      window.__store.items[k2] = {
        key: k2,
        url: cards[2].querySelector('a').href,
        domain: 'local-file',
        title: '2019 Toyota RAV4 XLE',
        price: '$23,800',
        initialPrice: '$23,800',
        collection: 'Used Cars',
        note: 'Dealer $1,500 prep fee — negotiate down',
        saved: false,
        hidden: false,
        updatedAt: Date.now() - 500
      };
      await window.__ruleOutRefresh();
      // Click Hide on Card 1 so the live Undo Toast appears cleanly
      cards[1].querySelector('.lk-btn-hide').click();
      await new Promise((r) => setTimeout(r, 150));
    })()
  `);
  await capturePng('screenshot-1-cards.png', 1280, 800);

  // Screenshot 2: Open Shadow DOM Note Modal over listings
  await evalJs(`
    (() => {
      const toast = document.getElementById('lk-undo-toast');
      if (toast) toast.remove();
      document.querySelectorAll('.lk-card-host')[0].querySelector('.lk-btn-note').click();
    })()
  `);
  await new Promise((r) => setTimeout(r, 200));
  await capturePng('screenshot-2-note-modal.png', 1280, 800);

  // Screenshot 3: Popup showcase
  await cdp('Page.navigate', { url: `${baseUrl}/popup-showcase` });
  await new Promise((r) => setTimeout(r, 600));
  await capturePng('screenshot-3-popup.png', 1280, 800);

  // Promo Tile: 440x280
  await cdp('Page.navigate', { url: `${baseUrl}/promo-tile` });
  await new Promise((r) => setTimeout(r, 400));
  await capturePng('promo-tile-small.png', 440, 280);

  console.log('\nAll Chrome Web Store visual assets generated!');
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
    // best-effort cleanup
  }
}
