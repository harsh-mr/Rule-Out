#!/usr/bin/env python3
"""
Records snappy 2x-speed (~14-15s) interactive MP4 & animated GIF product demos
of RuleOut running live on REAL websites in Chromium via Playwright + ffmpeg:

  1. Amazon Shopping        -> store/assets/demo-amazon.{mp4,gif}
  2. Craigslist Apartments  -> store/assets/demo-craigslist-apartments.{mp4,gif}
  3. Craigslist Used Cars   -> store/assets/demo-craigslist-cars.{mp4,gif}

Usage:
  python3 scripts/record-multi-site-demos.py           # records all 3 sites
  python3 scripts/record-multi-site-demos.py amazon    # records a single site
"""

import base64
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT / "extension"
OUT_DIR = ROOT / "store" / "assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)

SITES_JS = (EXT_DIR / "shared" / "site-registry.js").read_text(encoding="utf-8")
UTILS_JS = (EXT_DIR / "shared" / "listing-utils.js").read_text(encoding="utf-8")
CONTENT_CSS = (EXT_DIR / "content" / "content.css").read_text(encoding="utf-8")
CONTENT_JS = (EXT_DIR / "content" / "content.js").read_text(encoding="utf-8")
POPUP_CSS = (EXT_DIR / "popup" / "popup.css").read_text(encoding="utf-8")
ICON128_B64 = base64.b64encode((EXT_DIR / "icons" / "icon128.png").read_bytes()).decode("ascii")
ICON32_B64 = base64.b64encode((EXT_DIR / "icons" / "icon32.png").read_bytes()).decode("ascii")

OVERLAY_CSS = """
#demo-ext-btn {
  position: fixed !important;
  top: 12px !important;
  right: 16px !important;
  z-index: 2147483641 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  border: 1.5px solid #2563eb !important;
  background: rgba(255, 255, 255, 0.96) !important;
  backdrop-filter: blur(8px) !important;
  border-radius: 10px !important;
  padding: 6px 12px 6px 8px !important;
  cursor: pointer !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  font-size: 13px !important;
  font-weight: 800 !important;
  color: #0f172a !important;
  box-shadow: 0 6px 20px rgba(2, 6, 23, 0.25) !important;
  transition: transform 0.14s ease, background 0.14s ease !important;
}
#demo-ext-btn.active {
  background: #dbeafe !important;
  transform: scale(0.96) !important;
}
#demo-ext-badge {
  position: absolute !important;
  top: -6px !important;
  right: -6px !important;
  min-width: 19px !important;
  height: 19px !important;
  padding: 0 5px !important;
  border-radius: 999px !important;
  background: #2563eb !important;
  color: #ffffff !important;
  font-size: 11px !important;
  font-weight: 800 !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
}
#demo-ext-badge.visible { display: inline-flex !important; }

#demo-caption {
  position: fixed !important;
  bottom: 18px !important;
  right: 22px !important;
  z-index: 2147483641 !important;
  background: rgba(15, 23, 42, 0.94) !important;
  color: #ffffff !important;
  border: 1px solid rgba(148, 163, 184, 0.3) !important;
  border-radius: 12px !important;
  padding: 10px 16px !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  font-size: 14px !important;
  font-weight: 700 !important;
  box-shadow: 0 12px 30px rgba(2, 6, 23, 0.38) !important;
  display: flex !important;
  align-items: center !important;
  gap: 10px !important;
  transition: opacity 0.25s ease !important;
}
#demo-caption .step-dot {
  width: 9px !important;
  height: 9px !important;
  border-radius: 50% !important;
  background: #3b82f6 !important;
  box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.3) !important;
  flex-shrink: 0 !important;
}

#demo-popup-panel {
  position: fixed !important;
  top: 56px !important;
  right: 16px !important;
  width: 414px !important;
  height: 584px !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  border: 2px solid #cbd5e1 !important;
  box-shadow: 0 28px 64px rgba(2, 6, 23, 0.48) !important;
  background: #f8fafc !important;
  z-index: 2147483643 !important;
  opacity: 0 !important;
  transform: translateY(-10px) scale(0.98) !important;
  pointer-events: none !important;
  transition: opacity 0.25s ease, transform 0.25s ease !important;
}
#demo-popup-panel.open {
  opacity: 1 !important;
  transform: translateY(0) scale(1) !important;
  pointer-events: auto !important;
}

#demo-endcard {
  position: fixed !important;
  inset: 0 !important;
  z-index: 2147483645 !important;
  background: radial-gradient(circle at 25% 25%, rgba(30, 58, 138, 0.96) 0%, rgba(15, 23, 42, 0.97) 65%, rgba(2, 6, 23, 0.99) 100%) !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: center !important;
  color: #ffffff !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  opacity: 0 !important;
  pointer-events: none !important;
  transition: opacity 0.35s ease !important;
}
#demo-endcard.visible { opacity: 1 !important; }
#demo-endcard img {
  width: 84px !important;
  height: 84px !important;
  border-radius: 20px !important;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45) !important;
  margin-bottom: 20px !important;
}
#demo-endcard h1 {
  margin: 0 0 10px !important;
  font-size: 46px !important;
  font-weight: 800 !important;
  letter-spacing: -0.025em !important;
  color: #ffffff !important;
}
#demo-endcard p {
  margin: 0 0 26px !important;
  font-size: 20px !important;
  color: #cbd5e1 !important;
  max-width: 680px !important;
  line-height: 1.45 !important;
}
#demo-endcard .chips {
  display: flex !important;
  gap: 12px !important;
}
#demo-endcard .chip {
  padding: 9px 16px !important;
  border-radius: 999px !important;
  background: rgba(255, 255, 255, 0.1) !important;
  border: 1px solid rgba(148, 163, 184, 0.28) !important;
  font-size: 14px !important;
  font-weight: 700 !important;
  color: #e2e8f0 !important;
}

#demo-cursor {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 28px !important;
  height: 28px !important;
  z-index: 2147483647 !important;
  pointer-events: none !important;
  transform: translate(640px, 400px);
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.42)) !important;
}
#demo-click-ring {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 34px !important;
  height: 34px !important;
  border-radius: 50% !important;
  border: 3px solid #2563eb !important;
  z-index: 2147483646 !important;
  pointer-events: none !important;
  opacity: 0;
  transform: translate(-100px, -100px) scale(0.4);
}
#demo-click-ring.pulse {
  animation: demoClickPulse 0.36s ease-out forwards !important;
}
@keyframes demoClickPulse {
  0% { opacity: 0.95; transform: translate(var(--cx), var(--cy)) scale(0.45); }
  100% { opacity: 0; transform: translate(var(--cx), var(--cy)) scale(1.45); }
}
"""

SITE_CONFIGS = {
    "amazon": {
        "out_prefix": "demo-amazon",
        "url": "https://www.amazon.com/s?k=wireless+headphones",
        "site_header": "Amazon (amazon.com)",
        "site_hint": "Built-in E-commerce & Marketplaces support active on Amazon. Hover any listing for Hide / Note / Save.",
        "collection": "Tech Deals",
        "collections": ["Tech Deals", "SF Apartments"],
        "caption_intro": "RuleOut live on Amazon — hover any product",
        "caption_hide": "1. Hide junk or sponsored listings — with instant Undo",
        "caption_note": "2. Add quick sticky notes & shortlist winners",
        "caption_drop": "3. Automatic price-drop alerts when you revisit",
        "caption_popup": "4. One clean shortlist across Amazon & 319+ sites",
        "note_text": "; Great ANC — lowest deal this month",
        "end_chip": "Works on Amazon, Airbnb, Craigslist & 319+ Sites",
        "extra_saved": {
            "key": "airbnb.com:room:1681202052912791908",
            "domain": "airbnb.com",
            "title": "Hotel Zoe Fisherman's Wharf — San Francisco",
            "price": "$126",
            "initialPrice": "$145",
            "collection": "SF Trips",
            "note": "Top pick; Great Wharf location",
        },
    },
    "craigslist-apartments": {
        "out_prefix": "demo-craigslist-apartments",
        "url": "https://sfbay.craigslist.org/search/apa?hasPic=1",
        "site_header": "Craigslist (craigslist.org)",
        "site_hint": "Built-in Resale & Classifieds support active on Craigslist. Hover any listing for Hide / Note / Save.",
        "collection": "SF Apartments",
        "collections": ["SF Apartments", "Used Cars"],
        "caption_intro": "RuleOut live on Craigslist Rentals — hover any apartment",
        "caption_hide": "1. Hide bad or overpriced rentals — with instant Undo",
        "caption_note": "2. Write sticky notes like 'No parking' or 'Tour Sat'",
        "caption_drop": "3. Automatic rent-drop alerts when listings drop price",
        "caption_popup": "4. Compare shortlisted apartments in one clean popup",
        "note_text": "; Bright kitchen — tour booked Sat 11am",
        "end_chip": "Works on Craigslist, Zillow, Apartments.com & 319+ Sites",
        "extra_saved": {
            "key": "zillow.com:98765432_zpid",
            "domain": "zillow.com",
            "title": "Sunny 2BR Mission District · In-Unit Laundry",
            "price": "$3,150/mo",
            "initialPrice": "$3,350/mo",
            "collection": "SF Apartments",
            "note": "Ask about bike storage",
        },
    },
    "craigslist-cars": {
        "out_prefix": "demo-craigslist-cars",
        "url": "https://sfbay.craigslist.org/search/cta?hasPic=1",
        "site_header": "Craigslist (craigslist.org)",
        "site_hint": "Built-in Resale & Classifieds support active on Craigslist. Hover any listing for Hide / Note / Save.",
        "collection": "Used Cars",
        "collections": ["Used Cars", "SF Apartments"],
        "caption_intro": "RuleOut live on Craigslist Cars — hover any vehicle",
        "caption_hide": "1. Hide salvage titles or dealer spam — with instant Undo",
        "caption_note": "2. Leave sticky notes like 'Clean title' or 'Dealer fee'",
        "caption_drop": "3. Track price drops automatically when you revisit",
        "caption_popup": "4. Keep one clean used-car shortlist across sites",
        "note_text": "; Clean title — ask seller for Carfax",
        "end_chip": "Works on Craigslist, Cars.com, AutoTrader & 319+ Sites",
        "extra_saved": {
            "key": "cars.com:mazda-cx5-2021",
            "domain": "cars.com",
            "title": "2021 Mazda CX-5 Touring AWD — 38k mi",
            "price": "$16,950",
            "initialPrice": "$18,950",
            "collection": "Used Cars",
            "note": "One owner; service records verified",
        },
    },
}


def smooth_move(page, x1, y1, x2, y2, steps=16, duration=0.42):
    for i in range(1, steps + 1):
        t = i / steps
        ease = 3 * t * t - 2 * t * t * t
        cx = x1 + (x2 - x1) * ease
        cy = y1 + (y2 - y1) * ease
        page.mouse.move(cx, cy)
        page.evaluate(f"document.getElementById('demo-cursor').style.transform = 'translate({cx:.1f}px, {cy:.1f}px)'")
        time.sleep(duration / steps)


def pulse_click(page, x, y):
    page.evaluate(
        f"""(() => {{
          const r = document.getElementById('demo-click-ring');
          r.classList.remove('pulse');
          r.style.setProperty('--cx', '{x - 17:.1f}px');
          r.style.setProperty('--cy', '{y - 17:.1f}px');
          void r.offsetWidth;
          r.classList.add('pulse');
        }})()"""
    )


def set_caption(page, text):
    page.evaluate(f"document.getElementById('demo-caption-text').textContent = {json.dumps(text)}")


def center_of(locator):
    box = locator.bounding_box()
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def record_site(site_key: str, cfg: dict):
    tmp_dir = Path(tempfile.mkdtemp(prefix=f"ruleout-{site_key}-"))
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
            )
            context = browser.new_context(
                viewport={"width": 1280, "height": 800},
                record_video_dir=str(tmp_dir),
                record_video_size={"width": 1280, "height": 800},
            )
            record_start = time.monotonic()
            page = context.new_page()

            page.goto(cfg["url"], wait_until="domcontentloaded", timeout=25000)
            page.wait_for_timeout(3500)

            # On Amazon, dismiss the top-right "Sign in" flyout and scroll slightly so 2 full product cards sit in frame
            if site_key == "amazon":
                page.mouse.move(10, 10)
                page.evaluate("""(() => {
                  const pop = document.getElementById('nav-signin-tooltip');
                  if (pop) pop.style.display = 'none';
                  window.scrollTo(0, 110);
                })()""")
                page.wait_for_timeout(400)

            # Inject real RuleOut scripts + demo overlay
            boot_js = f"""
            (() => {{
              const store = {{
                items: {{}},
                settings: {{
                  hideMode: 'dim',
                  peekHidden: false,
                  showButtonsMode: 'hover',
                  syncEnabled: true,
                  collections: {json.dumps(cfg['collections'])},
                  presetTags: ['Too expensive', 'Hidden fees', 'Bad location', 'Contacted seller', 'Top pick']
                }},
                customSelectors: {{}}
              }};
              window.__ruleOutDemoStore = store;
              window.__ruleOutPopupCss = {json.dumps(POPUP_CSS)};
              window.__ruleOutIcon32 = "data:image/png;base64,{ICON32_B64}";
              const listeners = [];
              function syncBadge() {{
                const n = Object.keys(store.items || {{}}).length;
                const badge = document.getElementById('demo-ext-badge');
                if (badge) {{
                  badge.textContent = String(n);
                  badge.classList.toggle('visible', n > 0);
                }}
              }}
              window.chrome = {{
                storage: {{
                  local: {{
                    get: async (keys) => {{
                      const out = {{}};
                      for (const k of keys) out[k] = store[k];
                      return out;
                    }},
                    set: async (patch) => {{
                      Object.assign(store, patch);
                      syncBadge();
                      listeners.forEach((fn) => fn({{ items: {{ newValue: store.items }} }}, 'local'));
                    }}
                  }},
                  onChanged: {{ addListener: (fn) => listeners.push(fn) }}
                }},
                runtime: {{ onMessage: {{ addListener: () => {{}} }} }}
              }};

              const st = document.createElement('style');
              st.textContent = {json.dumps(CONTENT_CSS + "\n" + OVERLAY_CSS)};
              document.head.appendChild(st);

              const overlay = document.createElement('div');
              overlay.id = 'lk-demo-overlay-root';
              overlay.innerHTML = `
                <button id="demo-ext-btn" type="button">
                  <img src="data:image/png;base64,{ICON32_B64}" width="18" height="18" alt="" />
                  <span>RuleOut</span>
                  <span id="demo-ext-badge">0</span>
                </button>
                <div id="demo-caption"><span class="step-dot"></span><span id="demo-caption-text">{cfg['caption_intro']}</span></div>
                <div id="demo-popup-panel"></div>
                <div id="demo-endcard">
                  <img src="data:image/png;base64,{ICON128_B64}" alt="RuleOut" />
                  <h1>RuleOut for Chrome</h1>
                  <p>Hide junk listings, write quick sticky notes, track price drops, and keep one clean shortlist across 319+ sites.</p>
                  <div class="chips">
                    <span class="chip">{cfg['end_chip']}</span>
                    <span class="chip">Instant Undo &amp; Price Drops</span>
                    <span class="chip">100% Local &amp; Opt-In Privacy</span>
                  </div>
                </div>
                <div id="demo-click-ring"></div>
                <svg id="demo-cursor" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M4 2.5L22.5 14.2L14.2 15.8L17.8 24L14.6 25.4L11 17.2L5.5 22.5V2.5Z" fill="#0f172a" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
                </svg>
              `;
              document.body.appendChild(overlay);
            }})();
            """
            page.evaluate(boot_js)
            page.evaluate(SITES_JS)
            page.evaluate(UTILS_JS)
            page.evaluate(CONTENT_JS)
            page.wait_for_timeout(1100)

            # Pick first two visible cards with valid bounding boxes inside the viewport
            visible_indices = page.evaluate("""(() => {
              const hosts = Array.from(document.querySelectorAll('.lk-card-host'));
              const out = [];
              for (let i = 0; i < hosts.length; i++) {
                const r = hosts[i].getBoundingClientRect();
                if (r.width >= 200 && r.height >= 140 && r.top >= 40 && r.top < 680 && r.left >= 0) {
                  out.push(i);
                }
                if (out.length >= 2) break;
              }
              return out;
            })()""")
            if len(visible_indices) < 2:
                raise RuntimeError(f"{site_key}: expected >= 2 visible detected cards, found {visible_indices}")
            idx0, idx1 = visible_indices[0], visible_indices[1]
            total_cards = page.locator(".lk-card-host").count()
            print(f"✓ [{site_key}] RuleOut auto-detected {total_cards} live cards (using #{idx0} & #{idx1})")

            trim_start_sec = max(0.0, time.monotonic() - record_start - 0.1)

            cur_x, cur_y = 640.0, 400.0
            page.evaluate("document.getElementById('demo-cursor').style.transform = 'translate(640px, 400px)'")
            time.sleep(1.0)

            # Scene 1: Hover 2nd card -> Hide -> dims + Undo toast!
            set_caption(page, cfg["caption_hide"])
            card1 = page.locator(".lk-card-host").nth(idx1)
            c1x, c1y = center_of(card1)
            smooth_move(page, cur_x, cur_y, c1x, min(c1y, 460), steps=18, duration=0.45)
            cur_x, cur_y = c1x, min(c1y, 460)
            time.sleep(0.4)

            hide1 = card1.locator(":scope > .lk-toolbar .lk-btn-hide")
            hx, hy = center_of(hide1)
            smooth_move(page, cur_x, cur_y, hx, hy, steps=12, duration=0.32)
            cur_x, cur_y = hx, hy
            pulse_click(page, hx, hy)
            hide1.click()
            time.sleep(1.7)

            # Scene 2: Hover 1st card -> Note -> Shadow DOM modal -> tag + note + list + save!
            set_caption(page, cfg["caption_note"])
            card0 = page.locator(".lk-card-host").nth(idx0)
            c0x, c0y = center_of(card0)
            smooth_move(page, cur_x, cur_y, c0x, min(c0y, 420), steps=18, duration=0.45)
            cur_x, cur_y = c0x, min(c0y, 420)
            time.sleep(0.3)

            note0 = card0.locator(":scope > .lk-toolbar .lk-btn-note")
            nx, ny = center_of(note0)
            smooth_move(page, cur_x, cur_y, nx, ny, steps=12, duration=0.32)
            cur_x, cur_y = nx, ny
            pulse_click(page, nx, ny)
            note0.click()
            time.sleep(0.5)

            chip_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('.chip[data-tag="Top pick"]').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, chip_box["x"], chip_box["y"], steps=14, duration=0.36)
            cur_x, cur_y = chip_box["x"], chip_box["y"]
            pulse_click(page, cur_x, cur_y)
            page.evaluate("document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('.chip[data-tag=\"Top pick\"]').click()")
            time.sleep(0.3)

            ta_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('textarea').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, ta_box["x"], ta_box["y"], steps=10, duration=0.25)
            cur_x, cur_y = ta_box["x"], ta_box["y"]
            for ch in cfg["note_text"]:
                page.evaluate(
                    f"""(() => {{
                      const ta = document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('textarea');
                      ta.value += {json.dumps(ch)};
                    }})()"""
                )
                time.sleep(0.028)

            page.evaluate(f"""(() => {{
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              s.querySelector('.sel-collection').value = {json.dumps(cfg['collection'])};
              s.querySelector('.chk-save').checked = true;
            }})()""")
            time.sleep(0.32)

            save_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('.btn-save').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, save_box["x"], save_box["y"], steps=12, duration=0.32)
            cur_x, cur_y = save_box["x"], save_box["y"]
            pulse_click(page, cur_x, cur_y)
            page.evaluate("document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('.btn-save').click()")
            time.sleep(0.4)

            # Scene 3: Simulate revisiting after a 14% price drop!
            set_caption(page, cfg["caption_drop"])
            page.evaluate(f"""(async () => {{
              const key0 = document.querySelectorAll('.lk-card-host')[{idx0}].dataset.lkKey;
              const it = window.__ruleOutDemoStore.items[key0];
              if (it && it.price) {{
                const parsed = window.RuleOutUtils.parsePriceAmount(it.price);
                if (parsed && parsed.amount > 0) {{
                  const higher = Math.round(parsed.amount * 1.16);
                  const fmt = higher.toLocaleString('en-US');
                  it.initialPrice = `${{parsed.currency || '$'}}${{fmt}}${{parsed.suffix ? '/' + parsed.suffix : ''}}`;
                }}
              }}
              await window.__ruleOutRefresh();
            }})()""")
            time.sleep(2.1)

            # Scene 4: Click top-right RuleOut button to show Shadow DOM Popup!
            set_caption(page, cfg["caption_popup"])
            ext_btn = page.locator("#demo-ext-btn")
            ex, ey = center_of(ext_btn)
            smooth_move(page, cur_x, cur_y, ex, ey, steps=18, duration=0.45)
            cur_x, cur_y = ex, ey
            pulse_click(page, ex, ey)
            page.evaluate(f"""(() => {{
              document.getElementById('demo-ext-btn').classList.add('active');
              const panel = document.getElementById('demo-popup-panel');
              const shadow = panel.shadowRoot || panel.attachShadow({{ mode: 'open' }});
              const items = Object.values(window.__ruleOutDemoStore.items);
              const savedItems = items.filter((i) => i.saved);
              const hiddenItems = items.filter((i) => i.hidden);
              savedItems.push({json.dumps(cfg['extra_saved'])});
              const esc = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
              const cardsHtml = savedItems.map((it) => {{
                const cmp = it.initialPrice && it.price ? window.RuleOutUtils.comparePrices(it.initialPrice, it.price) : null;
                const delta = cmp && cmp.changed && cmp.direction === 'down'
                  ? `<span class="price-delta down">↓ was ${{esc(cmp.initialPrice)}} (-${{cmp.percent}}%)</span>`
                  : '';
                const thumb = it.image ? `<img class="item-thumb" src="${{esc(it.image)}}" alt="" />` : '';
                const col = it.collection ? `<span class="collection-pill">${{esc(it.collection)}}</span>` : '';
                const note = it.note ? `<div class="item-note">📝 ${{esc(it.note)}}</div>` : '';
                return `
                  <div class="item-card">
                    ${{thumb}}
                    <div class="item-body">
                      <a class="item-title" href="#">${{esc(it.title)}}</a>
                      <div class="item-meta">
                        <span>${{esc(it.domain)}}</span>
                        ${{it.price ? `<span class="price-tag">${{esc(it.price)}}</span>` : ''}}
                        ${{delta}}
                        ${{col}}
                      </div>
                      ${{note}}
                      <div class="item-btns">
                        <button class="btn-mini">Hide</button>
                        <button class="btn-mini">Unstar</button>
                        <button class="btn-mini">Edit note</button>
                        <button class="btn-mini">Remove</button>
                      </div>
                    </div>
                  </div>`;
              }}).join('');

              shadow.innerHTML = `
                <style>
                  ${{window.__ruleOutPopupCss}}
                  .popup-root {{
                    width: 410px;
                    height: 580px;
                    display: flex;
                    flex-direction: column;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                    background: #f8fafc;
                    color: #0f172a;
                    font-size: 13px;
                  }}
                </style>
                <div class="popup-root">
                  <header class="top-bar">
                    <div class="brand">
                      <img src="${{window.__ruleOutIcon32}}" width="22" height="22" alt="RuleOut" />
                      <div>
                        <div class="brand-name">RuleOut</div>
                        <div class="brand-sub">${{savedItems.length}} saved · ${{hiddenItems.length}} hidden</div>
                      </div>
                    </div>
                    <button type="button" class="btn-ghost">+ Note URL</button>
                  </header>
                  <section class="site-card">
                    <div class="site-row">
                      <div>
                        <div class="site-label">Current website</div>
                        <div class="site-domain">{cfg['site_header']}</div>
                      </div>
                      <div class="site-actions">
                        <button type="button" class="btn-secondary">Pick Card</button>
                        <button type="button" class="btn-danger-link">Disable</button>
                      </div>
                    </div>
                    <div class="site-hint">{cfg['site_hint']}</div>
                  </section>
                  <section class="controls-bar">
                    <label class="ctrl-item"><span>Hidden:</span><select><option>Dim &amp; badge</option></select></label>
                    <label class="ctrl-item"><span>Buttons:</span><select><option>On hover</option></select></label>
                    <label class="ctrl-toggle"><input type="checkbox" /><span>Peek</span></label>
                  </section>
                  <nav class="tabs">
                    <button type="button" class="tab active">Saved <span class="badge">${{savedItems.length}}</span></button>
                    <button type="button" class="tab">Hidden <span class="badge">${{hiddenItems.length}}</span></button>
                    <button type="button" class="tab">Notes &amp; Sites</button>
                  </nav>
                  <div class="search-wrap">
                    <input type="search" placeholder="Search title, note, price, list..." />
                    <select><option>All sites</option></select>
                    <select><option>All lists</option></select>
                  </div>
                  <main class="list-area">${{cardsHtml}}</main>
                  <footer class="footer-bar">
                    <button type="button" class="btn-small">Export CSV</button>
                    <button type="button" class="btn-small">Backup JSON</button>
                    <button type="button" class="btn-small">Import JSON</button>
                  </footer>
                </div>
              `;
              panel.classList.add('open');
            }})()""")
            time.sleep(3.2)

            # Scene 5: End Card
            page.evaluate("""(() => {
              document.getElementById('demo-caption').style.opacity = '0';
              document.getElementById('demo-cursor').style.opacity = '0';
              document.getElementById('demo-endcard').classList.add('visible');
            })()""")
            time.sleep(2.2)

            video_path = Path(page.video.path())
            context.close()
            browser.close()

        mp4_out = OUT_DIR / f"{cfg['out_prefix']}.mp4"
        gif_out = OUT_DIR / f"{cfg['out_prefix']}.gif"
        palette_png = tmp_dir / "palette.png"

        # 2x speed snappy MP4 (~13-15s)
        subprocess.run(
            [
                "ffmpeg", "-y", "-ss", f"{trim_start_sec:.2f}", "-i", str(video_path),
                "-filter:v", "setpts=0.5*PTS",
                "-c:v", "libx264", "-preset", "slow", "-crf", "20",
                "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart",
                str(mp4_out),
            ],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        # Two-pass palette-optimized GIF (960x600 @ 14fps)
        vf_base = "fps=14,scale=960:-1:flags=lanczos"
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(mp4_out), "-vf", f"{vf_base},palettegen=stats_mode=diff", str(palette_png)],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(mp4_out), "-i", str(palette_png),
                "-lavfi", f"{vf_base}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3",
                str(gif_out),
            ],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        # Extract QA frame showing live cards + popup
        qa_dir = OUT_DIR / ".demo-qa"
        qa_dir.mkdir(exist_ok=True)
        dur = float(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp4_out)],
            text=True,
        ).strip())
        subprocess.run(
            ["ffmpeg", "-y", "-ss", f"{max(1.0, dur - 2.6):.2f}", "-i", str(mp4_out), "-frames:v", "1", str(qa_dir / f"{site_key}-popup.png")],
            check=False, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )

        mp4_kb = mp4_out.stat().st_size / 1024
        gif_kb = gif_out.stat().st_size / 1024
        print(f"✓ [{site_key}] {mp4_out.name} ({dur:.1f}s, {mp4_kb:.0f} KB) | {gif_out.name} ({gif_kb:.0f} KB)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def main():
    requested = sys.argv[1:] or list(SITE_CONFIGS.keys())
    for key in requested:
        if key not in SITE_CONFIGS:
            raise SystemExit(f"Unknown site '{key}'. Choose from: {', '.join(SITE_CONFIGS.keys())}")
        record_site(key, SITE_CONFIGS[key])


if __name__ == "__main__":
    main()
