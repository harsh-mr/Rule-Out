#!/usr/bin/env python3
"""
Records a crisp ~19-second MP4 & animated GIF product demo of RuleOut
running its real content script, Shadow DOM note modal, Undo toast,
price-drop badge, and popup UI inside real Chromium via Playwright + ffmpeg.

Outputs:
  - store/assets/ruleout-demo.mp4  (1280x800 H.264, universal social/web MP4)
  - store/assets/ruleout-demo.gif  (960x600 palette-optimized GIF)
"""

import base64
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import tempfile
import threading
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
ICON128_B64 = base64.b64encode((EXT_DIR / "icons" / "icon128.png").read_bytes()).decode("ascii")
ICON32_B64 = base64.b64encode((EXT_DIR / "icons" / "icon32.png").read_bytes()).decode("ascii")


def make_apt_svg(bg1: str, bg2: str, accent: str, style_idx: int) -> str:
    """Clean, architectural inline SVG thumbnail for each apartment listing."""
    if style_idx == 0:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <rect x="42" y="34" width="160" height="118" rx="8" fill="#ffffff" fill-opacity="0.88"/>
        <line x1="122" y1="34" x2="122" y2="152" stroke="{bg2}" stroke-width="4" stroke-opacity="0.35"/>
        <line x1="42" y1="93" x2="202" y2="93" stroke="{bg2}" stroke-width="4" stroke-opacity="0.35"/>
        <circle cx="290" cy="70" r="34" fill="#fde68a" fill-opacity="0.85"/>
        <rect x="0" y="168" width="400" height="52" fill="#0f172a" fill-opacity="0.18"/>
        <rect x="236" y="126" width="122" height="56" rx="10" fill="{accent}"/>
        <rect x="248" y="138" width="98" height="22" rx="6" fill="#ffffff" fill-opacity="0.25"/>
        <rect x="52" y="160" width="136" height="16" rx="4" fill="#78350f" fill-opacity="0.55"/>
        """
    elif style_idx == 1:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <rect x="30" y="54" width="105" height="166" fill="#334155" fill-opacity="0.45"/>
        <rect x="148" y="28" width="118" height="192" fill="#1e293b" fill-opacity="0.55"/>
        <rect x="280" y="66" width="95" height="154" fill="#475569" fill-opacity="0.45"/>
        <rect x="168" y="52" width="24" height="28" rx="3" fill="#e2e8f0" fill-opacity="0.55"/>
        <rect x="206" y="52" width="24" height="28" rx="3" fill="#e2e8f0" fill-opacity="0.55"/>
        <rect x="168" y="96" width="24" height="28" rx="3" fill="#fef08a" fill-opacity="0.6"/>
        <rect x="206" y="96" width="24" height="28" rx="3" fill="#e2e8f0" fill-opacity="0.45"/>
        """
    elif style_idx == 2:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <path d="M0 155 Q120 115 240 150 T400 138 L400 220 L0 220 Z" fill="{accent}" fill-opacity="0.32"/>
        <rect x="70" y="48" width="260" height="128" rx="12" fill="#ffffff" fill-opacity="0.88"/>
        <rect x="92" y="70" width="96" height="84" rx="6" fill="{bg1}" fill-opacity="0.45"/>
        <rect x="206" y="70" width="102" height="44" rx="6" fill="{bg2}" fill-opacity="0.35"/>
        <rect x="206" y="126" width="102" height="28" rx="6" fill="{accent}" fill-opacity="0.55"/>
        """
    elif style_idx == 3:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <rect x="28" y="88" width="344" height="132" fill="#1e293b" fill-opacity="0.35"/>
        <rect x="54" y="42" width="292" height="32" rx="4" fill="#cbd5e1" fill-opacity="0.5"/>
        <line x1="54" y1="58" x2="346" y2="58" stroke="#64748b" stroke-width="2"/>
        <rect x="150" y="112" width="100" height="72" rx="6" fill="#0f172a" fill-opacity="0.28"/>
        """
    elif style_idx == 4:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <circle cx="95" cy="64" r="36" fill="#ffffff" fill-opacity="0.45"/>
        <rect x="44" y="96" width="312" height="96" rx="12" fill="#ffffff" fill-opacity="0.85"/>
        <rect x="64" y="114" width="130" height="58" rx="8" fill="{accent}" fill-opacity="0.6"/>
        <rect x="212" y="114" width="124" height="58" rx="8" fill="{bg2}" fill-opacity="0.45"/>
        """
    else:
        inner = f"""
        <rect x="0" y="0" width="400" height="220" fill="url(#g{style_idx})"/>
        <polygon points="40,175 140,70 240,175" fill="#ffffff" fill-opacity="0.35"/>
        <polygon points="150,175 265,52 380,175" fill="#ffffff" fill-opacity="0.45"/>
        <rect x="90" y="118" width="220" height="72" rx="10" fill="#ffffff" fill-opacity="0.9"/>
        <rect x="112" y="136" width="76" height="36" rx="6" fill="{accent}" fill-opacity="0.65"/>
        <rect x="204" y="136" width="84" height="36" rx="6" fill="{bg1}" fill-opacity="0.5"/>
        """
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">
      <defs>
        <linearGradient id="g{style_idx}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="{bg1}"/>
          <stop offset="100%" stop-color="{bg2}"/>
        </linearGradient>
      </defs>
      {inner}
    </svg>"""
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


LISTINGS = [
    {
        "slug": "mission-sunny-2br-88412",
        "price": "$3,150/mo",
        "title": "Sunny 2BR/1BA Mission District · In-Unit Laundry",
        "meta": "2 bd · 1 ba · 960 sqft · Valencia Corridor",
        "tag": "Price drop",
        "img": make_apt_svg("#bfdbfe", "#60a5fa", "#1d4ed8", 0),
    },
    {
        "slug": "tenderloin-walkup-44109",
        "price": "$2,950/mo",
        "title": "2BR Walk-Up · Street Parking Only · Broker Fee",
        "meta": "2 bd · 1 ba · 740 sqft · 4th Floor No Elevator",
        "tag": "Reposted 3x",
        "img": make_apt_svg("#cbd5e1", "#64748b", "#334155", 1),
    },
    {
        "slug": "noe-valley-garden-99104",
        "price": "$3,420/mo",
        "title": "Noe Valley Garden 2BR · Private Deck & Storage",
        "meta": "2 bd · 1.5 ba · 1,040 sqft · Quiet Street",
        "tag": "New today",
        "img": make_apt_svg("#bbf7d0", "#34d399", "#059669", 2),
    },
    {
        "slug": "basement-unit-no-laundry-55201",
        "price": "$2,890/mo",
        "title": "Lower-Level 2BR · No Laundry · Cash Deposit Only",
        "meta": "2 bd · 1 ba · 690 sqft · Utility Surcharge $250/mo",
        "tag": "Sponsored",
        "img": make_apt_svg("#e2e8f0", "#94a3b8", "#475569", 3),
    },
    {
        "slug": "hayes-valley-loft-77310",
        "price": "$3,290/mo",
        "title": "Bright Hayes Valley Loft · Dishwasher & Bike Room",
        "meta": "2 bd · 1 ba · 910 sqft · 3 min to Transit",
        "tag": "Open house",
        "img": make_apt_svg("#fde68a", "#f59e0b", "#d97706", 4),
    },
    {
        "slug": "inner-sunset-parkview-66208",
        "price": "$3,350/mo",
        "title": "Inner Sunset 2BR near Golden Gate Park · Garage",
        "meta": "2 bd · 1 ba · 995 sqft · Includes 1 Parking Spot",
        "tag": "Verified",
        "img": make_apt_svg("#ddd6fe", "#8b5cf6", "#6d28d9", 5),
    },
]


def build_demo_page_html() -> str:
    cards_html = []
    for idx, item in enumerate(LISTINGS):
        cards_html.append(f"""
        <article class="listing-card" data-ruleout-card="1" data-idx="{idx}">
          <div class="thumb-wrap">
            <img src="{item['img']}" alt="" />
            <span class="site-pill">{item['tag']}</span>
          </div>
          <div class="card-body">
            <div class="price">{item['price']}</div>
            <h3 class="title"><a href="/homedetails/{item['slug']}/?utm_source=search&amp;pos={idx+1}">{item['title']}</a></h3>
            <div class="sub">{item['meta']}</div>
          </div>
        </article>
        """)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>HomeFind — San Francisco 2BR Apartments</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      width: 1280px;
      height: 800px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
    }}

    /* Chrome-like browser top bar */
    .browser-bar {{
      height: 46px;
      background: #e2e8f0;
      border-bottom: 1px solid #cbd5e1;
      display: flex;
      align-items: center;
      padding: 0 14px;
      gap: 12px;
      position: relative;
      z-index: 100;
    }}
    .traffic {{
      display: flex;
      gap: 7px;
    }}
    .dot {{ width: 11px; height: 11px; border-radius: 50%; }}
    .dot.r {{ background: #ef4444; }}
    .dot.y {{ background: #f59e0b; }}
    .dot.g {{ background: #22c55e; }}

    .omnibox {{
      flex: 1;
      max-width: 780px;
      height: 30px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      display: flex;
      align-items: center;
      padding: 0 14px;
      font-size: 12.5px;
      color: #475569;
      gap: 8px;
    }}
    .omnibox strong {{ color: #0f172a; font-weight: 600; }}

    .ext-toolbar {{
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 10px;
    }}
    #demo-ext-btn {{
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid #93c5fd;
      background: #ffffff;
      border-radius: 9px;
      padding: 4px 10px 4px 6px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
      box-shadow: 0 2px 6px rgba(37, 99, 235, 0.16);
      transition: transform 0.12s ease, background 0.12s ease;
    }}
    #demo-ext-btn.active {{
      background: #dbeafe;
      transform: scale(0.97);
    }}
    #demo-ext-badge {{
      position: absolute;
      top: -5px;
      right: -5px;
      min-width: 17px;
      height: 17px;
      padding: 0 4px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      font-size: 10px;
      font-weight: 800;
      display: none;
      align-items: center;
      justify-content: center;
    }}
    #demo-ext-badge.visible {{ display: inline-flex; }}

    /* Marketplace header */
    .site-header {{
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      padding: 12px 34px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }}
    .site-logo {{
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0f172a;
    }}
    .site-logo .mark {{
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: #0f172a;
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
    }}
    .filters {{
      display: flex;
      gap: 8px;
    }}
    .filter-pill {{
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 600;
    }}
    .filter-pill.dark {{
      background: #0f172a;
      color: #ffffff;
      border-color: #0f172a;
    }}

    /* Listings Grid */
    .content-wrap {{
      padding: 18px 34px 20px;
    }}
    .results-row {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      font-size: 13px;
      color: #475569;
    }}
    .results-row strong {{ color: #0f172a; }}
    .grid {{
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 18px;
    }}
    .listing-card {{
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 3px 12px rgba(15, 23, 42, 0.05);
      display: flex;
      flex-direction: column;
    }}
    .thumb-wrap {{
      position: relative;
      height: 158px;
      overflow: hidden;
      background: #e2e8f0;
    }}
    .thumb-wrap img {{
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }}
    .site-pill {{
      position: absolute;
      bottom: 8px;
      left: 10px;
      background: rgba(15, 23, 42, 0.72);
      color: #f8fafc;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }}
    .card-body {{
      padding: 12px 14px 44px;
    }}
    .price {{
      font-size: 19px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 4px;
    }}
    .title {{
      margin: 0 0 5px;
      font-size: 14px;
      line-height: 1.3;
      font-weight: 700;
    }}
    .title a {{
      color: #1e40af;
      text-decoration: none;
    }}
    .sub {{
      font-size: 12px;
      color: #64748b;
    }}

    /* Narration pill at bottom-right */
    #demo-caption {{
      position: fixed;
      bottom: 18px;
      right: 22px;
      z-index: 2147483640;
      background: rgba(15, 23, 42, 0.94);
      color: #ffffff;
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 12px;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 700;
      box-shadow: 0 12px 28px rgba(2, 6, 23, 0.35);
      display: flex;
      align-items: center;
      gap: 10px;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }}
    #demo-caption .step-dot {{
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #3b82f6;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.28);
      flex-shrink: 0;
    }}

    /* Popup dropdown container */
    #demo-popup-panel {{
      position: fixed;
      top: 52px;
      right: 16px;
      width: 414px;
      height: 584px;
      border-radius: 14px;
      overflow: hidden;
      border: 2px solid #cbd5e1;
      box-shadow: 0 28px 64px rgba(2, 6, 23, 0.42);
      background: #f8fafc;
      z-index: 2147483642;
      opacity: 0;
      transform: translateY(-10px) scale(0.98);
      pointer-events: none;
      transition: opacity 0.24s ease, transform 0.24s ease;
    }}
    #demo-popup-panel.open {{
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
    }}
    #demo-popup-panel iframe {{
      width: 410px;
      height: 580px;
      border: none;
      display: block;
    }}

    /* End Card */
    #demo-endcard {{
      position: fixed;
      inset: 0;
      z-index: 2147483644;
      background: radial-gradient(circle at 25% 25%, rgba(30, 58, 138, 0.96) 0%, rgba(15, 23, 42, 0.97) 65%, rgba(2, 6, 23, 0.99) 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      color: #ffffff;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.35s ease;
    }}
    #demo-endcard.visible {{
      opacity: 1;
    }}
    #demo-endcard img {{
      width: 84px;
      height: 84px;
      border-radius: 20px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
      margin-bottom: 20px;
    }}
    #demo-endcard h1 {{
      margin: 0 0 10px;
      font-size: 46px;
      font-weight: 800;
      letter-spacing: -0.025em;
    }}
    #demo-endcard p {{
      margin: 0 0 26px;
      font-size: 20px;
      color: #cbd5e1;
      max-width: 680px;
      line-height: 1.45;
    }}
    #demo-endcard .chips {{
      display: flex;
      gap: 12px;
    }}
    #demo-endcard .chip {{
      padding: 9px 16px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(148, 163, 184, 0.28);
      font-size: 14px;
      font-weight: 700;
      color: #e2e8f0;
    }}

    /* Visible animated mouse cursor */
    #demo-cursor {{
      position: fixed;
      top: 0;
      left: 0;
      width: 28px;
      height: 28px;
      z-index: 2147483647;
      pointer-events: none;
      transform: translate(640px, 400px);
      filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.38));
    }}
    #demo-click-ring {{
      position: fixed;
      top: 0;
      left: 0;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 3px solid #2563eb;
      z-index: 2147483646;
      pointer-events: none;
      opacity: 0;
      transform: translate(-100px, -100px) scale(0.4);
    }}
    #demo-click-ring.pulse {{
      animation: clickPulse 0.36s ease-out forwards;
    }}
    @keyframes clickPulse {{
      0% {{ opacity: 0.95; transform: translate(var(--cx), var(--cy)) scale(0.45); }}
      100% {{ opacity: 0; transform: translate(var(--cx), var(--cy)) scale(1.45); }}
    }}
  </style>
</head>
<body>
  <div class="browser-bar">
    <div class="traffic">
      <span class="dot r"></span><span class="dot y"></span><span class="dot g"></span>
    </div>
    <div class="omnibox">
      <span>🔒</span>
      <span><strong>homefind.com</strong>/san-francisco/apartments/2-bedrooms</span>
    </div>
    <div class="ext-toolbar">
      <button id="demo-ext-btn" type="button">
        <img src="data:image/png;base64,{ICON32_B64}" width="18" height="18" alt="" />
        <span>RuleOut</span>
        <span id="demo-ext-badge">0</span>
      </button>
    </div>
  </div>

  <div class="site-header">
    <div class="site-logo">
      <span class="mark">H</span>
      <span>HomeFind</span>
    </div>
    <div class="filters">
      <span class="filter-pill dark">San Francisco, CA</span>
      <span class="filter-pill">2+ Beds</span>
      <span class="filter-pill">Under $3,500/mo</span>
      <span class="filter-pill">Sort: Recommended</span>
    </div>
  </div>

  <div class="content-wrap">
    <div class="results-row">
      <div><strong>San Francisco 2BR Rentals</strong> · Showing 6 matching listings</div>
      <div>RuleOut active on <strong>homefind.com</strong></div>
    </div>
    <div class="grid" id="listings-grid">
      {''.join(cards_html)}
    </div>
  </div>

  <div id="demo-caption"><span class="step-dot"></span><span id="demo-caption-text">Tired of clicking the same bad listings twice?</span></div>

  <div id="demo-popup-panel">
    <iframe id="demo-popup-iframe" src="about:blank"></iframe>
  </div>

  <div id="demo-endcard">
    <img src="data:image/png;base64,{ICON128_B64}" alt="RuleOut" />
    <h1>RuleOut for Chrome</h1>
    <p>Hide junk listings, write quick sticky notes, track price drops, and keep one clean shortlist across 319+ sites.</p>
    <div class="chips">
      <span class="chip">319+ Sites &amp; 9 Engines</span>
      <span class="chip">Instant Undo &amp; Price Drops</span>
      <span class="chip">100% Local &amp; Opt-In Privacy</span>
    </div>
  </div>

  <div id="demo-click-ring"></div>
  <svg id="demo-cursor" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 2.5L22.5 14.2L14.2 15.8L17.8 24L14.6 25.4L11 17.2L5.5 22.5V2.5Z" fill="#0f172a" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
  </svg>
</body>
</html>"""


POPUP_BRIDGE_SCRIPT = """
<script>
(() => {
  const store = window.parent.__ruleOutDemoStore || {
    items: {},
    settings: { hideMode: 'collapse', peekHidden: false, showButtonsMode: 'hover', syncEnabled: true, collections: ['SF Apartments'], presetTags: ['Too expensive', 'Hidden fees', 'Bad location', 'Contacted seller', 'Top pick'] },
    customSelectors: {}
  };
  const perms = ['*://*.zillow.com/*', '*://*.cars.com/*', '*://*.amazon.com/*'];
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
      contains: async () => true,
      request: async () => true,
      remove: async () => true
    },
    tabs: {
      query: async () => [{ id: 1, url: 'https://www.zillow.com/san-francisco-ca/rentals/' }],
      sendMessage: async () => ({ ok: true })
    },
    runtime: {
      sendMessage: async () => ({ ok: true, meta: { syncedItems: Object.keys(store.items).length, totalItems: Object.keys(store.items).length, truncated: false } })
    }
  };
})();
</script>
"""


class DemoHandler(http.server.BaseHTTPRequestHandler):
    demo_html = build_demo_page_html().encode("utf-8")

    def log_message(self, format, *args):
        pass

    def do_GET(self):
        req_path = self.path.split("?")[0]
        if req_path in ("/", "/demo"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(self.demo_html)
            return

        rel = req_path.lstrip("/")
        target = (EXT_DIR / rel).resolve()
        if not str(target).startswith(str(EXT_DIR.resolve())) or not target.exists():
            self.send_response(404)
            self.end_headers()
            return

        ext = target.suffix.lower()
        mime = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".png": "image/png",
        }.get(ext, "application/octet-stream")

        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.end_headers()
        if rel == "popup/popup.html":
            html = target.read_text(encoding="utf-8").replace("<head>", f"<head>{POPUP_BRIDGE_SCRIPT}")
            self.wfile.write(html.encode("utf-8"))
        else:
            self.wfile.write(target.read_bytes())


def smooth_move(page, x1, y1, x2, y2, steps=18, duration=0.45):
    for i in range(1, steps + 1):
        t = i / steps
        # Ease in-out cubic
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


def main():
    server = socketserver.TCPServer(("127.0.0.1", 0), DemoHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    tmp_dir = Path(tempfile.mkdtemp(prefix="ruleout-video-"))
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            context = browser.new_context(
                viewport={"width": 1280, "height": 800},
                record_video_dir=str(tmp_dir),
                record_video_size={"width": 1280, "height": 800},
            )
            page = context.new_page()
            page.goto(f"http://127.0.0.1:{port}/demo", wait_until="networkidle")

            # Inject mock chrome.storage + real RuleOut scripts
            boot_js = f"""
            (() => {{
              const store = {{
                items: {{}},
                settings: {{
                  hideMode: 'dim',
                  peekHidden: false,
                  showButtonsMode: 'hover',
                  syncEnabled: true,
                  collections: ['SF Apartments', 'Used Cars'],
                  presetTags: ['Too expensive', 'Hidden fees', 'Bad location', 'Contacted seller', 'Top pick']
                }},
                customSelectors: {{}}
              }};
              window.__ruleOutDemoStore = store;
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
              const style = document.createElement('style');
              style.textContent = {json.dumps(CONTENT_CSS)};
              document.head.appendChild(style);
            }})();
            """
            page.evaluate(boot_js)
            page.evaluate(SITES_JS)
            page.evaluate(UTILS_JS)
            page.evaluate(CONTENT_JS)
            time.sleep(0.5)

            # Pre-seed Card 0 with an earlier initialPrice ($3,350/mo) only once saved so price-drop shines!
            cur_x, cur_y = 640.0, 400.0
            page.evaluate("document.getElementById('demo-cursor').style.transform = 'translate(640px, 400px)'")

            # Scene 1: Brief intro on messy search page
            time.sleep(1.2)

            # Hover Card 1 (Tenderloin walk-up w/ broker fee)
            card1 = page.locator(".lk-card-host").nth(1)
            c1x, c1y = center_of(card1)
            smooth_move(page, cur_x, cur_y, c1x, c1y - 40, steps=20, duration=0.55)
            cur_x, cur_y = c1x, c1y - 40
            time.sleep(0.45)

            # Move to Hide button on Card 1 and click
            set_caption(page, "1. Hide junk listings — with instant Undo")
            hide1 = card1.locator(".lk-btn-hide")
            hx, hy = center_of(hide1)
            smooth_move(page, cur_x, cur_y, hx, hy, steps=14, duration=0.35)
            cur_x, cur_y = hx, hy
            pulse_click(page, hx, hy)
            hide1.click()
            time.sleep(1.8)

            # Scene 2: Move to Card 0 (Sunny Mission 2BR) -> click Note
            set_caption(page, "2. Add sticky notes & group into lists")
            card0 = page.locator(".lk-card-host").nth(0)
            c0x, c0y = center_of(card0)
            smooth_move(page, cur_x, cur_y, c0x, c0y - 30, steps=20, duration=0.5)
            cur_x, cur_y = c0x, c0y - 30
            time.sleep(0.3)

            note0 = card0.locator(".lk-btn-note")
            nx, ny = center_of(note0)
            smooth_move(page, cur_x, cur_y, nx, ny, steps=14, duration=0.35)
            cur_x, cur_y = nx, ny
            pulse_click(page, nx, ny)
            note0.click()
            time.sleep(0.55)

            # Interact with real Shadow DOM Note Modal
            chip_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('.chip[data-tag="Top pick"]').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, chip_box["x"], chip_box["y"], steps=16, duration=0.4)
            cur_x, cur_y = chip_box["x"], chip_box["y"]
            pulse_click(page, cur_x, cur_y)
            page.evaluate("document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('.chip[data-tag=\"Top pick\"]').click()")
            time.sleep(0.35)

            # Type natural note text inside Shadow DOM textarea
            ta_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('textarea').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, ta_box["x"], ta_box["y"], steps=12, duration=0.3)
            cur_x, cur_y = ta_box["x"], ta_box["y"]
            extra_text = "; Tour Sat 11am — ask about bike storage"
            for ch in extra_text:
                page.evaluate(
                    f"""(() => {{
                      const ta = document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('textarea');
                      ta.value += {json.dumps(ch)};
                    }})()"""
                )
                time.sleep(0.032)

            # Select SF Apartments list & Shortlist checkbox
            page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              s.querySelector('.sel-collection').value = 'SF Apartments';
              s.querySelector('.chk-save').checked = true;
            })()""")
            time.sleep(0.35)

            save_box = page.evaluate("""(() => {
              const s = document.querySelector('#lk-modal-backdrop > div').shadowRoot;
              const r = s.querySelector('.btn-save').getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            smooth_move(page, cur_x, cur_y, save_box["x"], save_box["y"], steps=14, duration=0.35)
            cur_x, cur_y = save_box["x"], save_box["y"]
            pulse_click(page, cur_x, cur_y)
            page.evaluate("document.querySelector('#lk-modal-backdrop > div').shadowRoot.querySelector('.btn-save').click()")
            time.sleep(0.35)

            # Simulate revisiting after a price drop ($3,350/mo -> $3,150/mo) so the green price-drop badge lights up!
            page.evaluate("""(async () => {
              const key0 = document.querySelectorAll('.lk-card-host')[0].dataset.lkKey;
              if (window.__ruleOutDemoStore.items[key0]) {
                window.__ruleOutDemoStore.items[key0].initialPrice = '$3,350/mo';
                window.__ruleOutDemoStore.items[key0].domain = 'zillow.com';
              }
              await window.__ruleOutRefresh();
            })()""")
            time.sleep(1.5)

            # Scene 3: Hide Card 3 (Lower-level no laundry) and switch to Collapse mode
            set_caption(page, "3. Collapse junk away & keep only winners")
            card3 = page.locator(".lk-card-host").nth(3)
            c3x, c3y = center_of(card3)
            smooth_move(page, cur_x, cur_y, c3x, c3y - 30, steps=18, duration=0.45)
            cur_x, cur_y = c3x, c3y - 30
            hide3 = card3.locator(".lk-btn-hide")
            h3x, h3y = center_of(hide3)
            smooth_move(page, cur_x, cur_y, h3x, h3y, steps=12, duration=0.3)
            cur_x, cur_y = h3x, h3y
            pulse_click(page, h3x, h3y)
            hide3.click()
            time.sleep(0.75)

            # Switch to Collapse mode so both hidden listings cleanly vanish!
            page.evaluate("""(async () => {
              window.__ruleOutDemoStore.settings.hideMode = 'collapse';
              await window.__ruleOutRefresh();
            })()""")
            time.sleep(1.5)

            # Scene 4: Click the RuleOut toolbar icon to open the REAL popup!
            set_caption(page, "4. One clean shortlist with price-drop alerts")
            # Normalize demo domains for crisp display in popup & add one cross-site shortlisted car
            page.evaluate("""(() => {
              for (const it of Object.values(window.__ruleOutDemoStore.items)) {
                it.domain = 'zillow.com';
              }
              window.__ruleOutDemoStore.items['cars.com:mazda-cx5-2021'] = {
                key: 'cars.com:mazda-cx5-2021',
                url: 'https://www.cars.com/vehicledetail/mazda-cx5-2021/',
                domain: 'cars.com',
                title: '2021 Mazda CX-5 Touring AWD — 38k mi',
                price: '$16,950',
                initialPrice: '$18,950',
                collection: 'Used Cars',
                note: 'Clean title & dealer service records',
                saved: true,
                hidden: false,
                updatedAt: Date.now() - 500
              };
            })()""")

            ext_btn = page.locator("#demo-ext-btn")
            ex, ey = center_of(ext_btn)
            smooth_move(page, cur_x, cur_y, ex, ey, steps=20, duration=0.55)
            cur_x, cur_y = ex, ey
            pulse_click(page, ex, ey)
            page.evaluate("""(() => {
              document.getElementById('demo-ext-btn').classList.add('active');
              const frame = document.getElementById('demo-popup-iframe');
              frame.src = '/popup/popup.html';
              document.getElementById('demo-popup-panel').classList.add('open');
            })()""")
            time.sleep(2.8)

            # Scene 5: Clean End Card
            page.evaluate("""(() => {
              document.getElementById('demo-caption').style.opacity = '0';
              document.getElementById('demo-cursor').style.opacity = '0';
              document.getElementById('demo-endcard').classList.add('visible');
            })()""")
            time.sleep(2.3)

            video_path = Path(page.video.path())
            context.close()
            browser.close()

        # Convert Playwright's .webm -> studio MP4 (H.264) & palette-optimized GIF
        mp4_out = OUT_DIR / "ruleout-demo.mp4"
        gif_out = OUT_DIR / "ruleout-demo.gif"
        palette_png = tmp_dir / "palette.png"

        # Trim initial ~0.4s blank load frame if any, encode crisp 30fps H.264 MP4
        subprocess.run(
            [
                "ffmpeg", "-y", "-ss", "0.35", "-i", str(video_path),
                "-c:v", "libx264", "-preset", "slow", "-crf", "20",
                "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart",
                str(mp4_out),
            ],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        # Two-pass high-quality GIF (960x600 @ 12fps — crisp text & compact file size)
        vf_base = "fps=12,scale=960:-1:flags=lanczos"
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

        # Also extract 4 preview keyframes into tmp_dir for visual QA if requested
        qa_dir = OUT_DIR / ".demo-qa"
        qa_dir.mkdir(exist_ok=True)
        for sec, label in [(3.5, "s1-hide"), (9.0, "s2-note"), (13.0, "s3-collapse"), (15.5, "s4-popup"), (18.2, "s5-end")]:
            subprocess.run(
                ["ffmpeg", "-y", "-ss", str(sec), "-i", str(mp4_out), "-frames:v", "1", str(qa_dir / f"{label}.png")],
                check=False,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )

        mp4_kb = mp4_out.stat().st_size / 1024
        gif_kb = gif_out.stat().st_size / 1024
        dur = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp4_out)],
            text=True,
        ).strip()
        print(f"✓ Recorded {mp4_out.name} ({float(dur):.1f}s, {mp4_kb:.0f} KB) -> {mp4_out}")
        print(f"✓ Generated {gif_out.name} ({gif_kb:.0f} KB) -> {gif_out}")
    finally:
        server.shutdown()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
