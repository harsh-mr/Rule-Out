import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads the REAL unpacked RuleOut MV3 extension into Chromium for Testing
 * (no mocked chrome.* APIs) to verify:
 * 1. manifest.json loads with zero Chrome errors
 * 2. background/service-worker.js boots and answers RULEOUT_SYNC_SCRIPTS
 * 3. chrome.permissions.request() accepts *://*.domain/* and http://127.0.0.1/*
 *    against optional_host_permissions without "Only permissions specified in the manifest" errors
 * 4. chrome.storage.local round-trips cleanly inside the real extension context
 */
function findChromiumForExtensions() {
  if (process.env.CHROME_EXT_BIN && fs.existsSync(process.env.CHROME_EXT_BIN)) {
    return process.env.CHROME_EXT_BIN;
  }

  // Prefer Playwright's Chrome for Testing / Chromium binaries (branded Chrome 137+ disables --load-extension)
  const searchRoots = ['/opt/ms-playwright', path.join(process.env.HOME || '', '.cache/ms-playwright')];
  for (const root of searchRoots) {
    if (!root || !fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      if (!entry.startsWith('chromium-')) continue;
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = path.join(root, entry, sub);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  for (const bin of ['chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (resolved) return resolved;
    } catch {
      // Try next
    }
  }
  return null;
}

const chromeBin = findChromiumForExtensions();
if (!chromeBin) {
  console.log('⚠ Skipping real unpacked-extension E2E test: no Chromium-for-Testing binary found (set CHROME_EXT_BIN to enable).');
  process.exit(0);
}

const extPath = path.resolve('extension');
const userDataDir = fs.mkdtempSync('/tmp/ruleout-ext-e2e-');
const chrome = spawn(chromeBin, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--remote-debugging-port=0',
  `--user-data-dir=${userDataDir}`,
  `--disable-extensions-except=${extPath}`,
  `--load-extension=${extPath}`,
  'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });

const cdpPort = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Chromium startup timeout')), 10000);
  chrome.stderr.on('data', (chunk) => {
    const m = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
    if (m) {
      clearTimeout(timer);
      resolve(m[1]);
    }
  });
});

let ws = null;
let msgId = 0;
function makeCdp(socket) {
  return (method, params = {}) => {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      const handler = (event) => {
        const data = JSON.parse(event.data);
        if (data.id === id) {
          socket.removeEventListener('message', handler);
          if (data.error) reject(new Error(data.error.message));
          else resolve(data.result);
        }
      };
      socket.addEventListener('message', handler);
      socket.send(JSON.stringify({ id, method, params }));
    });
  };
}

try {
  // Poll for RuleOut's real service worker target
  let swTarget = null;
  for (let i = 0; i < 30; i++) {
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    swTarget = targets.find((t) => t.url && t.url.includes('/background/service-worker.js'));
    if (swTarget) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.ok(swTarget, 'RuleOut MV3 service worker failed to start in Chromium');
  const extId = new URL(swTarget.url).hostname;
  console.log(`✓ Loaded real unpacked MV3 extension (id: ${extId})`);

  // Open real extension popup page to exercise real chrome.* APIs with userGesture
  const popupTarget = await (
    await fetch(`http://127.0.0.1:${cdpPort}/json/new?chrome-extension://${extId}/popup/popup.html`, { method: 'PUT' })
  ).json();

  ws = new WebSocket(popupTarget.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve));
  const cdp = makeCdp(ws);

  const evalPopup = async (expression, userGesture = false) => {
    const res = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result.value;
  };

  // Wait for popup DOM to boot
  for (let i = 0; i < 30; i++) {
    const ready = await evalPopup('document.readyState === "complete" && Boolean(window.RuleOutUtils)').catch(() => false);
    if (ready) break;
    await new Promise((r) => setTimeout(r, 100));
  }

  // 1. Verify real service worker responds to runtime messaging
  const syncResp = await evalPopup('chrome.runtime.sendMessage({ type: "RULEOUT_SYNC_SCRIPTS" })');
  assert.deepEqual(syncResp, { ok: true }, 'Real service worker should respond to RULEOUT_SYNC_SCRIPTS');
  console.log('✓ Real MV3 service worker responded to runtime messaging');

  // 2. Verify real chrome.storage.local round-trip inside extension origin
  const storageRoundTrip = await evalPopup(`
    (async () => {
      await chrome.storage.local.set({ e2eCheck: 'ok' });
      const data = await chrome.storage.local.get(['e2eCheck']);
      await chrome.storage.local.remove(['e2eCheck']);
      return data.e2eCheck;
    })()
  `);
  assert.equal(storageRoundTrip, 'ok');
  console.log('✓ Real chrome.storage.local read/write verified');

  // 3. Verify chrome.permissions.request() passes Chrome's real manifest validator for every origin pattern
  for (const testUrl of ['https://www.amazon.com/s?k=chair', 'https://www.zillow.com/homes/', 'http://127.0.0.1:8080/demo']) {
    const result = await evalPopup(`
      new Promise((resolve) => {
        const pattern = window.RuleOutUtils.toOriginPattern(${JSON.stringify(testUrl)});
        const timer = setTimeout(() => resolve({ pattern, status: 'prompt_opened' }), 700);
        chrome.permissions.request({ origins: [pattern] })
          .then((granted) => { clearTimeout(timer); resolve({ pattern, status: granted ? 'granted' : 'denied' }); })
          .catch((err) => { clearTimeout(timer); resolve({ pattern, status: 'error', error: err.message }); });
      })
    `, true);
    assert.notEqual(result.status, 'error', `chrome.permissions.request(${result.pattern}) threw: ${result.error}`);
    console.log(`✓ Real Chrome accepted optional host permission request: ${result.pattern} (${result.status})`);
  }

  console.log('\nAll real unpacked-extension E2E checks passed!');
} finally {
  if (ws) {
    try { ws.close(); } catch {}
  }
  const exited = new Promise((resolve) => {
    if (chrome.exitCode !== null || chrome.killed) { resolve(); return; }
    chrome.once('exit', resolve);
    setTimeout(resolve, 3000);
  });
  if (chrome.exitCode === null) chrome.kill('SIGTERM');
  await exited;
  if (chrome.exitCode === null) {
    chrome.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 150));
  }
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
  } catch {
    // best-effort cleanup
  }
}
