# RuleOut Launch Playbook — Where to Post & Which Video to Attach

Ready-to-paste posts matched to the exact live demo video for each audience.  
*(Replace `<CHROME_WEB_STORE_URL>` with your live Chrome Web Store or Edge Add-ons install link once approved.)*

---

## 1. Extension Marketplaces (Publish Here First)

| Marketplace | Fee | Upload File | Assets |
|---|---:|---|---|
| **Chrome Web Store** (`chrome.google.com/webstore/devconsole`) | \$5 one-time | `ruleout-v1.0.0.zip` | `store/assets/screenshot-*.png`, `promo-tile-small.png`, `extension/icons/icon128.png` |
| **Microsoft Edge Add-ons** (`partner.microsoft.com/en-us/dashboard/microsoftedge`) | **\$0 free** | `ruleout-v1.0.0.zip` | Same PNGs + `store/STORE_LISTING.md` copy |

- **Public Privacy Policy URL:** `https://github.com/harsh-mr/ruleout-privacy/blob/main/PRIVACY.md`

---

## 2. Video-to-Platform Pairing Guide

| Video File | Site Shown Live | Best Communities to Post It |
|---|---|---|
| `store/assets/ruleout-demo.mp4` / `.gif` | **Airbnb** (San Francisco stays) | **Product Hunt**, **X / Twitter**, **LinkedIn**, `r/chrome_extensions`, `r/SideProject`, `r/travel`, `r/digitalnomad` |
| `store/assets/demo-amazon.mp4` / `.gif` | **Amazon** (wireless headphones) | `r/frugal`, `r/deals`, `r/BuildAPCSales`, `r/chrome_extensions`, **X / Twitter** |
| `store/assets/demo-craigslist-apartments.mp4` / `.gif` | **Craigslist Apartments** (SF rentals) | `r/Apartments`, `r/FirstTimeHomeBuyer`, `r/bayarea`, `r/NYCapartments`, local city subs |
| `store/assets/demo-craigslist-cars.mp4` / `.gif` | **Craigslist Used Cars** (SF autos) | `r/whatcarshouldIBuy`, `r/usedcars`, `r/askcarsales`, `r/Flipping` |

> **Format tip:** Upload **`.mp4`** to **X/Twitter, Reddit (native video post), LinkedIn, and Product Hunt**. Use **`.gif`** in **GitHub READMEs, forums, or comment replies**.

---

## 3. Ready-to-Paste Launch Posts

### A. Reddit — Apartment Hunters (`r/Apartments`, `r/FirstTimeHomeBuyer`, local city subs)
- **Attach:** `store/assets/demo-craigslist-apartments.mp4` *(native video upload)*
- **Title:** `I got tired of clicking the same "no parking / broker fee" rentals twice, so I built a free Chrome extension to hide listings & add sticky notes`
- **Body / First Comment:**
  > When apartment hunting across Craigslist, Zillow, and Apartments.com, I kept clicking the same bad listings over and over every time I changed a filter or went to page 2.
  >
  > I built **RuleOut** (free, local-only, no account needed):
  > - **Hide** junk listings (with instant Undo) — remembers the listing URL/ID even if it moves pages tomorrow
  > - **Sticky notes** right on the listing card (e.g. *"No parking"*, *"Tour Sat 11am"*, *"Broker fee"*)
  > - **Automatic rent-drop alerts** when you revisit a saved listing
  > - **One shortlist popup** with CSV export
  > - **Privacy-first:** doesn't ask to read all websites on install — you only enable it on sites you choose.
  >
  > Chrome Web Store: `<CHROME_WEB_STORE_URL>`  
  > Would love feedback if there's any rental site whose cards aren't detected cleanly!

---

### B. Reddit — Used Car Shoppers (`r/whatcarshouldIBuy`, `r/usedcars`)
- **Attach:** `store/assets/demo-craigslist-cars.mp4`
- **Title:** `Built a free Chrome extension to hide rebuilt-title cars & leave sticky notes ("dealer $2k fee") across Craigslist, Cars.com, CarGurus & AutoTrader`
- **Body / First Comment:**
  > Used-car shopping across multiple tabs got chaotic fast—especially seeing the same salvage-title cars or hidden-fee dealers pop up every day.
  >
  > I built **RuleOut** to keep my search sane:
  > - Hover any car card to **Hide** (with 1-click Undo), add a **Sticky Note**, or **Save** to a `Used Cars` list
  > - Remembers the listing by canonical URL/ID (not page position), so hidden cars stay hidden on tomorrow's search
  > - Snapshots the price and flags **price drops** when you revisit
  > - Works out of the box on Craigslist, Cars.com, CarGurus, AutoTrader, Carvana, CarMax, FB Marketplace + 319 total sites
  > - 100% local storage, zero tracking, opt-in per website.
  >
  > Install free: `<CHROME_WEB_STORE_URL>`

---

### C. Reddit — Shopping & Extensions (`r/chrome_extensions`, `r/SideProject`, `r/frugal`)
- **Attach:** `store/assets/demo-amazon.mp4` *(or `store/assets/ruleout-demo.mp4`)*
- **Title:** `I built RuleOut — hide junk listings, leave sticky notes & track price drops across 319+ shopping, travel, home & job sites (privacy-first, no blanket permissions)`
- **Body:**
  > Most element-hider extensions hide by DOM position (so everything breaks on the next page) and ask for "Read all data on all websites" at install.
  >
  > I built **RuleOut** differently:
  > - **Canonical URL & redirect unwrapping:** Unwraps sponsored Amazon/Walmart click redirects and normalizes listing IDs so hidden items & notes stick across pagination and re-searches.
  > - **Built-in support for 319 sites + 9 storefront engines** (Shopify, WooCommerce, Magento, BigCommerce, Schema.org) + a **Pick Card** fallback for any custom layout.
  > - **Instant Undo toast, price-drop badges, custom lists, inline notes, CSV/JSON export, and optional Chrome Sync.**
  > - **Zero analytics, zero backend servers, and `optional_host_permissions` only** — you click *Enable on [site]* only on sites you want.
  >
  > Chrome Web Store: `<CHROME_WEB_STORE_URL>`

---

### D. Product Hunt Launch
- **Tagline (≤ 60 chars):** `Hide junk listings, add sticky notes & shortlist on 319+ sites`
- **Gallery Order:**
  1. `store/assets/ruleout-demo.mp4` *(hero video — live Airbnb 2× demo)*
  2. `store/assets/demo-amazon.mp4` *(live Amazon 2× demo)*
  3. `store/assets/screenshot-3-popup.png`
  4. `store/assets/screenshot-1-cards.png`
  5. `store/assets/screenshot-2-note-modal.png`
- **Maker Comment:**
  > Hey Product Hunt! 👋
  >
  > Whether you're hunting for an Airbnb, an apartment, a used car, or headphones on Amazon, you end up clicking the same rejected listings over and over—and juggling spreadsheets or 40 open tabs for the few good ones.
  >
  > **RuleOut** adds a lightweight `Hide · Note · Save` toolbar directly onto listing cards across 319+ sites (plus Shopify/WooCommerce/Schema.org storefronts and a 1-click *Pick Card* tool for any layout):
  > - Remembers listings by canonical URL/ID (and unwraps sponsored redirects)
  > - Flags automatic price drops when you revisit saved items
  > - Instant Undo toast, custom shortlist lists, CSV/JSON export, and optional Chrome Sync
  > - Privacy-first: zero servers, zero tracking, and opt-in per-site permissions only
  >
  > Would love your feedback—which site should we optimize next?

---

### E. X / Twitter & LinkedIn Short Post
- **Attach:** `store/assets/ruleout-demo.mp4` *(Airbnb 15s)* or `store/assets/demo-amazon.mp4` *(Amazon 15s)*
- **Post:**
  > I got tired of clicking the same bad Airbnb / apartment / Amazon listings twice.
  >
  > So I built **RuleOut** — a free Chrome extension that lets you:
  > - Hide junk listings (stays hidden even if it moves pages)
  > - Stick notes right on cards ("no parking", "dealer $2k fee")
  > - Spot price drops automatically
  > - Keep one clean shortlist across 319+ sites
  >
  > Zero servers. Zero tracking. Opt-in per site only.
  >
  > Try it free: `<CHROME_WEB_STORE_URL>`

---

### F. Hacker News (`Show HN`)
- **Title:** `Show HN: RuleOut – Local-first Chrome extension to hide listings & add sticky notes across 319+ sites`
- **Comment:** Focus on the technical architecture: canonical URL/ID normalization across 319 sites + sponsored redirect unwrapping (`/sspa/click`, `/sp/track`), SPA DOM card recycling detection via `MutationObserver` + `WeakMap`, Shadow DOM isolation, zero npm dependencies, and opt-in `optional_host_permissions`.
