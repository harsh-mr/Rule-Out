# RuleOut — Universal Hide, Note & Shortlist Chrome Extension

Rule out junk listings, write quick sticky notes (like *"No parking"* or *"Dealer $2k fee"*), and keep one clean shortlist across almost **any** shopping, car, apartment, or job website.

## Why It Works Across Most Websites
1. **Remembers the listing link, not page position:** Unlike generic element-hiders, RuleOut saves each listing's unique URL/ID so if an apartment or car moves to page 3 tomorrow, it stays hidden or keeps your note.
2. **Privacy-first permissions:** RuleOut does **not** ask to read all websites when installed. You click **"Enable on [site]"** only on the websites you actually want to use it on.
3. **Works out of the box + "Pick Card" fallback:** Auto-detects cards on popular sites (Zillow, Apartments.com, Redfin, Cars.com, CarGurus, AutoTrader, Craigslist, eBay, Amazon, Etsy, Indeed, LinkedIn, Airbnb) and repeating grids on most others. On unusual layouts, click **Pick Card** in the popup and click any listing once to teach it that website.

## How to Load It in Chrome (Takes 30 Seconds)
1. Open Chrome and go to `chrome://extensions`.
2. Turn **Developer mode** ON (top-right toggle).
3. Click **Load unpacked** and select the `ruleout/extension` folder.
4. *(Optional)* To test on local HTML files like `demo/demo-listings.html`, click **Details** on RuleOut and turn on **Allow access to file URLs**.

## Project Files
- `extension/manifest.json` — Manifest V3 config
- `extension/shared/listing-utils.js` — Canonical URL/ID normalization, price extraction, CSV exporter
- `extension/content/content.js` & `content.css` — Universal card detection, hover toolbar, Shadow DOM note modal, Pick Card mode, detail-page reminder pill
- `extension/background/service-worker.js` — Dynamic per-domain script registration, right-click menu, badge counter
- `extension/popup/` — Shortlist, Hidden list, Notes & Sites manager, CSV/JSON export & backup
- `demo/demo-listings.html` — Offline demo search page (Used Cars & Apartments + infinite scroll test)
- `tests/run-tests.mjs` — Automated unit tests
