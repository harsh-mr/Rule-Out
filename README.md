# RuleOut — Universal Hide, Note & Shortlist Chrome Extension

Rule out junk listings, write quick sticky notes (like *"No parking"* or *"Dealer $2k fee"*), track price drops automatically, and keep organized shortlists across almost **any** shopping, car, apartment, or job website.

![RuleOut Chrome Extension Demo](demo/ruleout-demo.gif)

## Key Features
1. **Remembers the listing link, not page position:** Unlike generic element-hiders, RuleOut normalizes each listing's canonical URL/ID and unwraps sponsored redirects—so if an apartment or car moves to page 3 tomorrow, it stays hidden, keeps your note, and surfaces a floating reminder pill on product detail pages.
2. **Automatic price-drop tracking:** Snapshots the initial price when you save or note a listing and displays live price-change badges (`↓ $18,950 → $16,950 (-11%)`) on search cards, detail pages (using primary-price detection to ignore sponsored ads and strikethrough prices), and inside the popup whenever prices move.
3. **Flexible hide modes & instant Undo toast:** Switch between **Dim** and **Collapse** modes (with a **Peek hidden** toggle and **Hover** vs. **Always** toolbar visibility), or click **Undo** on the floating toast to restore an accidentally hidden listing immediately.
4. **Lists, quick-note tags, context menu & inline popup editor:** Group shortlisted items into custom lists (*SF Apartments*, *Used Cars*), customize your quick-note chips, mark any link or page via the right-click context menu (*"RuleOut: Hide / Note / Save this listing"*) or **+ Note URL**, edit notes inline without native prompts, and reset any Pick Card custom selector per site.
5. **Privacy-first permissions & optional Chrome Sync:** RuleOut does **not** ask to read all websites when installed—you click **"Enable on [site]"** only on websites you choose. Data stays local by default (`chrome.storage.local`), with optional chunked Chrome Sync (`chrome.storage.sync`) and one-click CSV/JSON export & backup. See [PRIVACY.md](PRIVACY.md).
6. **Works out of the box on 319+ major sites + 9 storefront engines + "Pick Card" fallback:** Built-in card selectors and canonical ID normalization for **319 major sites across 12 categories**, plus automatic adapters for **Shopify, WooCommerce, Magento, BigCommerce, Salesforce Commerce Cloud, PrestaShop, Wix Stores, Squarespace, and Schema.org** storefronts (covering hundreds of thousands of independent shops). Lightweight per-card caching and optimistic updates keep scrolling and clicks responsive.

## Built-In Site Coverage (319 Sites + 9 Storefront Engines)
| Category | Built-In Sites | Examples |
|---|---:|---|
| E-commerce & Marketplaces | 54 | Amazon (`amazon.*`), Walmart, Target, Costco, eBay (`ebay.*`), Etsy, AliExpress, Temu, Flipkart, Myntra, Mercado Libre, Shopee, Lazada, Rakuten, Coupang, Otto, Bol.com, Allegro, Macy's, Nordstrom, Kohl's |
| Fashion, Apparel & Sneakers | 49 | Nike, Adidas, Zara, H&M, Uniqlo, ASOS, SHEIN, Zalando, Lululemon, Farfetch, SSENSE, Gap/Old Navy, J.Crew, Urban Outfitters, Zappos, Foot Locker, StockX, GOAT |
| Real Estate & Rentals | 31 | Zillow, Apartments.com, Redfin, Realtor.com, Trulia, StreetEasy, Zumper, Rightmove, Zoopla, Idealista, ImmobilienScout24, Realestate.com.au, Realtor.ca, MagicBricks, 99acres |
| Home, Furniture & Hardware | 26 | Home Depot, Lowe's, IKEA, Wayfair, Crate & Barrel, West Elm, Pottery Barn, Menards, Harbor Freight, B&Q, Screwfix, Bunnings, Leroy Merlin |
| Electronics & Tech | 23 | Best Buy, Newegg, B&H Photo, Micro Center, Apple, Samsung, Dell, Lenovo, Currys, MediaMarkt, JB Hi-Fi, Croma, Back Market, Swappa |
| Resale & Classifieds | 23 | Craigslist, Facebook Marketplace, OfferUp, Mercari, Poshmark, Depop, Grailed, Vinted, ThredUp, The RealReal, Gumtree, Kijiji, OLX, Kleinanzeigen, Leboncoin, Carousell |
| Cars, Bikes & Boats | 23 | Cars.com, CarGurus, AutoTrader, Carvana, CarMax, TrueCar, Edmunds, Bring a Trailer, Cars & Bids, Mobile.de, AutoScout24, Carsales, Cycle/RV/Boat Trader |
| Books, Games & Tickets | 23 | Steam, GOG, Epic Games, GameStop, Nintendo, PlayStation, Barnes & Noble, Bookshop.org, AbeBooks, Discogs, TCGplayer, Ticketmaster, StubHub, SeatGeek |
| Beauty, Pets & Grocery | 20 | Sephora, Ulta, Chewy, Petco, PetSmart, iHerb, CVS, Walgreens, Boots, Instacart, Kroger, Tesco, Woolworths, Coles, BigBasket |
| Jobs & Careers | 20 | Indeed, LinkedIn Jobs, Glassdoor, ZipRecruiter, Monster, Dice, Wellfound, Greenhouse, Lever, Naukri, Seek, Reed, StepStone, RemoteOK, Upwork |
| Sports, Outdoors & Hobby | 15 | REI, Dick's Sporting Goods, Backcountry, Bass Pro/Cabela's, Decathlon, Patagonia, Sweetwater, Guitar Center, Reverb, Michaels, LEGO |
| Travel & Stays | 12 | Airbnb, Vrbo, Booking.com, Expedia, Hotels.com, Agoda, TripAdvisor, Kayak, Priceline, Trip.com, Hostelworld, Turo |

## How to Load It in Chrome (Takes 30 Seconds)
1. Open Chrome and go to `chrome://extensions`.
2. Turn **Developer mode** ON (top-right toggle).
3. Click **Load unpacked** and select the `extension` folder.
4. *(Optional)* To test on local HTML files like `demo/demo-listings.html`, click **Details** on RuleOut and turn on **Allow access to file URLs**.

## Development, Testing & Packaging
Zero npm dependencies—everything runs directly on Node.js 20+ and Chromium:

```bash
npm run test             # Unit tests (URL normalization, price comparison, sync chunking, CSV, manifest)
npm run test:browser     # Headless Chromium content-script & SPA integration checks
npm run test:popup       # Headless Chromium popup UI checks
npm run test:e2e         # Real unpacked MV3 extension E2E checks (via Chrome for Testing)
npm run test:all         # Run full test suite
npm run build:zip        # Package extension/ into dist/ruleout-v1.0.0.zip
npm run generate:assets  # Regenerate Chrome Web Store screenshots & promo tile in store/assets/
```

> On macOS, set `CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` for `test:browser` / `test:popup` (or `generate:assets`), and `CHROME_EXT_BIN=<path-to-Chrome-for-Testing>` to run `test:e2e` locally.

## Project Files
- `extension/manifest.json` — Manifest V3 config
- `extension/shared/site-registry.js` — Declarative registry of 319 major sites across 12 categories + 9 storefront platform adapters
- `extension/shared/listing-utils.js` — Canonical URL/ID normalization, price extraction & change comparison, chunked Chrome Sync helpers, CSV exporter
- `extension/content/content.js` & `content.css` — Universal card detection, hover toolbar, price-change badges, Undo toast, Shadow DOM note modal with lists, Pick Card mode, detail-page reminder pill
- `extension/background/service-worker.js` — Dynamic per-domain script registration, right-click menu, badge counter, optional Chrome Sync
- `extension/popup/` — Shortlist & Hidden manager, inline note/list editor, custom tags, custom selector reset, storage readout, Chrome Sync, CSV/JSON export & backup
- `demo/demo-listings.html` & `demo/ruleout-demo.gif` — Offline demo search page (Used Cars & Apartments + infinite scroll test) and README walkthrough GIF
- `tests/run-tests.mjs`, `tests/browser-smoke.mjs`, `tests/popup-smoke.mjs`, `tests/extension-e2e.mjs` — Automated unit, headless Chromium integration, and real unpacked-extension E2E tests
- `scripts/package-extension.mjs` & `scripts/generate-store-assets.mjs` — Zip packager and Chrome Web Store asset generator
- `store/STORE_LISTING.md` & `store/assets/` — Chrome Web Store submission copy, permission justifications, screenshots, and promo tile
- `PRIVACY.md` & `LICENSE` — Privacy Policy and MIT License
