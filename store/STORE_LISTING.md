# Chrome Web Store Listing & Submission Kit

Use this document to fill out the Chrome Web Store Developer Dashboard for **RuleOut**.

---

## 1. Store Listing Copy

### Name
`RuleOut — Hide Listings, Notes & Shortlist`

### Short Summary (≤ 132 characters)
`Rule out junk listings, write sticky notes, track price drops, and keep one shortlist across 319+ shopping, car, home & job sites.` *(130 chars)*

### Category
`Shopping` (or `Productivity`)

### Detailed Description
Stop clicking the same bad apartment, salvage-title car, or overpriced product twice.

**RuleOut** lets you **Hide** junk listings, attach quick **Sticky Notes** (*"No parking"*, *"Dealer $2k fee"*, *"Great layout"*), track **Price Drops**, and build one clean **Shortlist** across almost any shopping, real estate, car, travel, or job website.

**Why RuleOut works where generic element-hiders fail:**
- **Remembers the listing link, not page position:** RuleOut normalizes each listing's canonical URL/ID and unwraps sponsored tracking redirects. If a car or apartment moves to page 3 tomorrow, it stays hidden and keeps your note.
- **Automatic price-drop tracking:** Snapshots the price when you save or note a listing, and highlights drops or increases (`↓ $18,950 → $16,950 (-11%)`) whenever you revisit it on search results or detail pages.
- **Instant Undo Toast:** Accidentally hit Hide in collapse mode? One click on **Undo** brings the listing right back.
- **Organize by Lists & Custom Tags:** Group shortlisted items into custom lists (e.g., *SF Apartments*, *Used Cars*) and customize your quick-note chips.
- **Built-in support for 319+ major sites + 9 storefront engines:** Works out of the box across Amazon, Zillow, Apartments.com, eBay, Walmart, Target, Cars.com, CarGurus, AutoTrader, Craigslist, Facebook Marketplace, Indeed, LinkedIn Jobs, Airbnb, Booking.com, plus Shopify, WooCommerce, Magento, BigCommerce, and Schema.org storefronts. On unusual layouts, click **Pick Card** once to teach RuleOut that site.
- **Privacy-first by design:** Zero analytics, zero servers, and **no "Read all websites" permission on install**. You click **Enable on [site]** only on the websites you actually want to use it on.
- **Export & Optional Chrome Sync:** Export your shortlist and notes to CSV or JSON anytime, or turn on optional Chrome Sync to keep your lists in sync across your own Chrome devices.

---

## 2. Single Purpose Description (Privacy Tab)
`RuleOut enables users to hide unwanted listings, attach personal sticky notes, track price changes, and maintain a shortlisted comparison list on websites the user explicitly enables.`

---

## 3. Permission Justifications (Privacy Tab)

| Permission | Justification for Chrome Web Store Reviewer |
|---|---|
| `storage` | Stores the user's hidden/shortlisted listings, personal notes, price snapshots, custom lists, display preferences, and Pick Card selectors locally (`chrome.storage.local`), plus optional user-enabled cross-device sync via `chrome.storage.sync`. |
| `activeTab` | Allows RuleOut to inspect the active tab's URL in the popup, inject controls when the user clicks **+ Note URL** or **Pick Card**, and handle the right-click context menu action without requiring blanket host permissions. |
| `scripting` | Dynamically registers and injects RuleOut's content script and stylesheet only on websites the user has explicitly enabled via `optional_host_permissions`, and injects on demand for user-initiated actions. |
| `contextMenus` | Adds a single right-click menu item ("RuleOut: Hide / Note / Save this listing") on links and pages so users can mark any listing even on non-card layouts. |
| `optional_host_permissions` (`https://*/*`, `http://*/*`) | Used strictly on an opt-in, per-domain basis when the user clicks **Enable on [site]** in the popup. No website is accessed automatically on install, and any enabled site can be revoked with one click. |

### Remote Code
- **Are you using remote code?** `No` — all scripts (`site-registry.js`, `listing-utils.js`, `content.js`, `popup.js`, `service-worker.js`) are bundled inside the extension package.

### Data Usage Disclosures
- **Does RuleOut collect or transmit user data?** `No` (check none of the data collection boxes, and check the three certification boxes confirming no data sale/transfer/unrelated use).
- **Privacy Policy URL:** `https://github.com/harsh-mr/Rule-Out/blob/main/PRIVACY.md` *(must be publicly reachable without login — make the repository public after merging to `main`, or host `PRIVACY.md` on GitHub Pages / a public Gist).*

---

## 4. Visual Assets (`store/assets/`)
Generated reproducibly via `npm run generate:assets`:
- `store/assets/screenshot-1-cards.png` — `1280×800` (Hover toolbar, dimmed hidden listing + Undo toast, saved listing + price-drop badge + sticky note)
- `store/assets/screenshot-2-note-modal.png` — `1280×800` (Shadow DOM note modal with quick-note chips & list picker)
- `store/assets/screenshot-3-popup.png` — `1280×800` (RuleOut popup shortlist, price-drop delta, list filter, and feature summary)
- `store/assets/promo-tile-small.png` — `440×280` (Chrome Web Store small promotional tile)

---

## 5. Pre-Submission & Release Checklist
1. Run full verification suite: `npm run test:all`
2. Build clean store zip: `npm run build:zip` → produces `dist/ruleout-v1.0.0.zip`
3. Verify unpacked install in Chrome (`chrome://extensions` → Developer mode → Load unpacked → `extension/`) on 5+ real sites (Amazon, Zillow, Cars.com, eBay, Indeed).
4. Upload `dist/ruleout-v1.0.0.zip` to the Chrome Web Store Developer Dashboard.
5. Attach screenshots & small promo tile from `store/assets/`.
6. Paste the listing copy, Single Purpose, Permission Justifications, and Privacy Policy URL above.
7. Tag & publish GitHub Release `v1.0.0` attaching `dist/ruleout-v1.0.0.zip`.
