# RuleOut — Universal Hide, Note & Shortlist Chrome Extension

Rule out junk listings, write quick sticky notes (like *"No parking"* or *"Dealer $2k fee"*), and keep one clean shortlist across almost **any** shopping, car, apartment, or job website.

## Why It Works Across Most Websites
1. **Remembers the listing link, not page position:** Unlike generic element-hiders, RuleOut saves each listing's unique URL/ID so if an apartment or car moves to page 3 tomorrow, it stays hidden or keeps your note.
2. **Privacy-first permissions:** RuleOut does **not** ask to read all websites when installed. You click **"Enable on [site]"** only on the websites you actually want to use it on.
3. **Works out of the box on 300+ major sites + 9 storefront engines + "Pick Card" fallback:** Built-in card selectors and canonical ID normalization for **319 major sites across 12 categories**, plus automatic adapters for **Shopify, WooCommerce, Magento, BigCommerce, Salesforce Commerce Cloud, PrestaShop, Wix Stores, Squarespace, and Schema.org** storefronts (covering hundreds of thousands of independent shops). On unusual layouts, click **Pick Card** in the popup and click any listing once to teach it that website.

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

## Project Files
- `extension/manifest.json` — Manifest V3 config
- `extension/shared/site-registry.js` — Declarative registry of 319 major sites across 12 categories + 9 storefront platform adapters
- `extension/shared/listing-utils.js` — Canonical URL/ID normalization, international price extraction, CSV exporter
- `extension/content/content.js` & `content.css` — Universal card detection, hover toolbar, Shadow DOM note modal, Pick Card mode, detail-page reminder pill
- `extension/background/service-worker.js` — Dynamic per-domain script registration, right-click menu, badge counter
- `extension/popup/` — Shortlist, Hidden list, Notes & Sites manager, CSV/JSON export & backup
- `demo/demo-listings.html` — Offline demo search page (Used Cars & Apartments + infinite scroll test)
- `tests/run-tests.mjs` & `tests/browser-smoke.mjs` — Automated unit tests and headless Chromium integration checks
