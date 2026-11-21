import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Sites = require('../extension/shared/site-registry.js');
const Utils = require('../extension/shared/listing-utils.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('strips tracking params while preserving listing identity', () => {
  const a = Utils.normalizeListingUrl('https://example.com/item/123?utm_source=google&fbclid=abc&id=99');
  const b = Utils.normalizeListingUrl('https://www.example.com/item/123/?id=99&ref=share');
  assert.equal(a.key, b.key);
  assert.equal(a.domain, 'example.com');
  assert.equal(a.cleanUrl, 'https://example.com/item/123?id=99');
});

test('canonicalizes Zillow zpid even if address slug or query changes', () => {
  const a = Utils.normalizeListingUrl('https://www.zillow.com/homedetails/123-Main-St/98765432_zpid/?utm_campaign=email');
  const b = Utils.normalizeListingUrl('https://zillow.com/homedetails/other-slug/98765432_zpid/');
  assert.equal(a.key, 'zillow.com:98765432_zpid');
  assert.equal(a.key, b.key);
});

test('canonicalizes Amazon, eBay, FB Marketplace, Cars.com, Indeed, Craigslist', () => {
  assert.equal(
    Utils.normalizeListingUrl('https://www.amazon.com/Some-Product-Title/dp/B09V3KXJPB/ref=sr_1_3?keywords=chair').key,
    'amazon.com:asin:B09V3KXJPB'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.amazon.co.uk/dp/b09v3kxjpb?pd_rd_w=xyz').key,
    'amazon.co.uk:asin:B09V3KXJPB'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.amazon.in/Product-Name/dp/B0B1234567/ref=sr_1_1').key,
    'amazon.in:asin:B0B1234567'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.ebay.com/itm/Cool-Camera/123456789012?hash=itemabc&_trkparms=xyz').key,
    'ebay.com:itm:123456789012'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.facebook.com/marketplace/item/555123456789/?ref=browse_tab').key,
    'facebook.com:mp:555123456789'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.cars.com/vehicledetail/abcd-1234-ef56/?attribution_id=1').key,
    'cars.com:abcd-1234-ef56'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.indeed.com/rc/clk?jk=deadbeef1234&from=serp').key,
    'indeed.com:jk:deadbeef1234'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://sfbay.craigslist.org/sfc/apa/d/san-francisco-sunny-2br/7788990011.html').key,
    'craigslist.org:7788990011'
  );
});

test('canonicalizes major global e-commerce sites consistently across slug/query changes', () => {
  // Walmart
  const w1 = Utils.normalizeListingUrl('https://www.walmart.com/ip/Apple-AirPods-Pro/1752657021?athbdg=L1102&from=/search');
  const w2 = Utils.normalizeListingUrl('https://www.walmart.com/ip/1752657021');
  assert.equal(w1.key, 'walmart.com:ip:1752657021');
  assert.equal(w1.key, w2.key);

  // Target
  assert.equal(
    Utils.normalizeListingUrl('https://www.target.com/p/dyson-v8-origin/-/A-86875567?preselect=86875567#lnk=sametab').key,
    'target.com:tcin:86875567'
  );

  // Best Buy
  assert.equal(
    Utils.normalizeListingUrl('https://www.bestbuy.com/site/sony-wh1000xm5/6505727.p?skuId=6505727').key,
    'bestbuy.com:sku:6505727'
  );

  // Home Depot & Lowe's
  assert.equal(
    Utils.normalizeListingUrl('https://www.homedepot.com/p/DEWALT-20V-Drill/314003421?source=shoppingads').key,
    'homedepot.com:p:314003421'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.lowes.com/pd/DEWALT-20V-MAX/5001936401').key,
    'lowes.com:pd:5001936401'
  );

  // IKEA & Wayfair
  assert.equal(
    Utils.normalizeListingUrl('https://www.ikea.com/us/en/p/billy-bookcase-white-00263850/').key,
    'ikea.com:art:00263850'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.wayfair.com/furniture/pdp/modern-sofa-w004512345.html').key,
    'wayfair.com:sku:w004512345'
  );

  // Flipkart & Myntra
  assert.equal(
    Utils.normalizeListingUrl('https://www.flipkart.com/apple-iphone-15/p/itm6ac6485515ae4?pid=MOBGTAGPAQNVFZZY&lid=LST123').key,
    'flipkart.com:itm:itm6ac6485515ae4'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.myntra.com/shoes/nike/nike-running-shoes/24567890/buy').key,
    'myntra.com:buy:24567890'
  );

  // AliExpress, Temu, Shopee, Mercado Libre
  assert.equal(
    Utils.normalizeListingUrl('https://www.aliexpress.com/item/1005006123456789.html?spm=a2g0o.search').key,
    'aliexpress.com:item:1005006123456789'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.temu.com/wireless-earbuds-g-601099512345678.html?top_gallery_url=x').key,
    'temu.com:g:601099512345678'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://shopee.sg/Mechanical-Keyboard-i.123456.987654321?sp_atk=abc').key,
    'shopee.sg:item:123456.987654321'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://articulo.mercadolibre.com.mx/MLM-1928374650-auriculares-_JM').key,
    'mercadolibre.com.mx:ml:MLM-1928374650'
  );

  // Fashion, Beauty, Resale, Travel, Real Estate, Auto, Media
  assert.equal(
    Utils.normalizeListingUrl('https://www.nike.com/t/air-force-1-07-mens-shoes/CW2288-111').key,
    'nike.com:style:CW2288-111'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.zara.com/us/en/linen-blend-shirt-p04387410.html').key,
    'zara.com:p:04387410'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.asos.com/us/nike/nike-hoodie/prd/204567891').key,
    'asos.com:prd:204567891'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.sephora.com/product/rare-beauty-blush-P45406132?skuId=2362085').key,
    'sephora.com:P:45406132'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.chewy.com/purina-pro-plan-dog-food/dp/52423').key,
    'chewy.com:dp:52423'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://poshmark.com/listing/Vintage-Levis-501-65f1a2b3c4d5e6f7a8b9c0d1').key,
    'poshmark.com:l:65f1a2b3c4d5e6f7a8b9c0d1'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.mercari.com/us/item/m12345678901/?ref=search_results').key,
    'mercari.com:item:m12345678901'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.airbnb.com/rooms/48291048?adults=2&check_in=2026-06-01').key,
    'airbnb.com:room:48291048'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.redfin.com/CA/San-Francisco/123-Oak-St/home/1234567').key,
    'redfin.com:home:1234567'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.rightmove.co.uk/properties/145678901#/?channel=RES_BUY').key,
    'rightmove.co.uk:p:145678901'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://www.carvana.com/vehicle/3123456').key,
    'carvana.com:v:3123456'
  );
  assert.equal(
    Utils.normalizeListingUrl('https://store.steampowered.com/app/1245620/ELDEN_RING/?snr=1_7_7_151').key,
    'steampowered.com:app:1245620'
  );
});

test('canonicalizes Shopify storefront product URLs across collections', () => {
  const fromCollection = Utils.normalizeListingUrl('https://coolbrandshop.com/collections/summer-sale/products/merino-hoodie?utm_source=ig');
  const direct = Utils.normalizeListingUrl('https://coolbrandshop.com/products/merino-hoodie');
  assert.equal(fromCollection.key, 'coolbrandshop.com/products/merino-hoodie');
  assert.equal(fromCollection.key, direct.key);
});

test('unwraps sponsored redirect URLs (Amazon /sspa/click, /gp/slredirect, Walmart /sp/track)', () => {
  const amzOrganic = Utils.normalizeListingUrl('https://www.amazon.com/dp/B09V3KXJPB');
  const amzSspa = Utils.normalizeListingUrl(
    'https://www.amazon.com/sspa/click?ie=UTF8&spc=abc&url=%2FSony-Headphones%2Fdp%2FB09V3KXJPB%2Fref%3Dsr_1_1_sspa'
  );
  const amzSl = Utils.normalizeListingUrl(
    'https://www.amazon.com/gp/slredirect/picassoRedirect.html?ie=UTF8&url=%2Fdp%2FB09V3KXJPB'
  );
  assert.equal(amzSspa.key, amzOrganic.key);
  assert.equal(amzSl.key, amzOrganic.key);

  const wmOrganic = Utils.normalizeListingUrl('https://www.walmart.com/ip/1752657021');
  const wmAd = Utils.normalizeListingUrl(
    'https://www.walmart.com/sp/track?bt=1&rd=https%3A%2F%2Fwww.walmart.com%2Fip%2FApple-AirPods%2F1752657021%3Fathbdg%3DL1100'
  );
  assert.equal(wmAd.key, wmOrganic.key);

  // Non-redirect path with a url param should NOT be unwrapped
  const nonRedirect = Utils.normalizeListingUrl('https://example.com/listing/42?url=https%3A%2F%2Fother.com%2Ffoo');
  assert.equal(nonRedirect.domain, 'example.com');
});

test('site registry covers 300+ unique sites with valid schemas and zero domain duplicates', () => {
  const stats = Sites.getStats();
  assert.ok(stats.totalSites >= 300, `Expected >= 300 sites, got ${stats.totalSites}`);
  assert.ok(stats.totalPlatforms >= 8, `Expected >= 8 storefront platforms, got ${stats.totalPlatforms}`);

  const seenDomains = new Set();
  for (const s of Sites.SITES) {
    assert.ok(s.name && typeof s.name === 'string', 'Site must have a name');
    assert.ok(Sites.CATEGORIES[s.category], `Invalid category "${s.category}" on ${s.name}`);
    assert.ok(Array.isArray(s.domains) && s.domains.length > 0, `${s.name} must define domains`);
    assert.ok(typeof s.cards === 'string' && s.cards.trim().length > 0, `${s.name} must define card selectors`);
    for (const d of s.domains) {
      assert.ok(!seenDomains.has(d), `Duplicate domain pattern "${d}" in ${s.name}`);
      seenDomains.add(d);
    }
    for (const rule of s.rules || []) {
      const valid = rule.path instanceof RegExp
        || Array.isArray(rule.query)
        || rule.hash instanceof RegExp
        || typeof rule.fn === 'function';
      assert.ok(valid, `Invalid rule on ${s.name}`);
    }
  }
});

test('getSiteInfo resolves exact hosts, subdomains, and TLD wildcards without false positives', () => {
  assert.equal(Utils.getSiteInfo('https://www.walmart.com/search?q=tv').name, 'Walmart');
  assert.equal(Utils.getSiteInfo('https://www.amazon.de/s?k=laptop').name, 'Amazon');
  assert.equal(Utils.getSiteInfo('https://oldnavy.gap.com/browse/product.do?pid=123').name, 'Old Navy');
  assert.equal(Utils.getSiteInfo('https://www.gap.com/browse/product.do?pid=123').name, 'Gap');
  assert.equal(Utils.getSiteInfo('https://store.steampowered.com/search/').name, 'Steam');
  assert.equal(Utils.getSiteInfo('https://amazonclone.example.com/item/1'), null);
});

test('toOriginPattern omits ports for localhost and covers subdomains cleanly', () => {
  assert.equal(Utils.getRootDomain('127.0.0.1'), '127.0.0.1');
  assert.equal(Utils.toOriginPattern('http://localhost:8080/demo.html'), 'http://localhost/*');
  assert.equal(Utils.toOriginPattern('http://127.0.0.1:3000/page'), 'http://127.0.0.1/*');
  assert.equal(Utils.toOriginPattern('https://www.cars.com/shopping/'), '*://*.cars.com/*');
  assert.equal(Utils.toOriginPattern('https://sfbay.craigslist.org/'), '*://*.craigslist.org/*');
  assert.equal(Utils.toOriginPattern('https://www.autotrader.co.uk/car-search'), '*://*.autotrader.co.uk/*');
  assert.equal(Utils.toOriginPattern('https://www.rakuten.co.jp/shop/'), '*://*.rakuten.co.jp/*');
});

test('extractPrice captures US and international prices without catching unrelated numbers', () => {
  assert.equal(Utils.extractPrice('2021 Mazda CX-5 $18,950 41,200 mi'), '$18,950');
  assert.equal(Utils.extractPrice('Sunny 2BR • $2,450/mo • 900 sq ft'), '$2,450/mo');
  assert.equal(Utils.extractPrice('iPhone 15 Pro ₹1,24,999 Free Delivery'), '₹1,24,999');
  assert.equal(Utils.extractPrice('Laptop Dell XPS 1.299,99 € inkl. MwSt'), '1.299,99 €');
  assert.equal(Utils.extractPrice('Sony Headphones £249.99'), '£249.99');
  assert.equal(Utils.extractPrice('Nintendo Switch ¥37,980'), '¥37,980');
  assert.equal(Utils.extractPrice('Tênis Nike R$ 499,90 em 10x'), 'R$ 499,90');
  assert.equal(Utils.extractPrice('Winter Coat CA$199.95'), 'CA$199.95');
  assert.equal(Utils.extractPrice('Coffee Maker 299 zł'), '299 zł');
  assert.equal(Utils.extractPrice('No price listed here 2024 model 42000 miles'), '');
});

test('exportItemsToCsv escapes quotes, commas, and newlines cleanly', () => {
  const csv = Utils.exportItemsToCsv({
    k1: {
      saved: true,
      hidden: false,
      title: '2021 Mazda, "Touring"',
      price: '$17,500',
      initialPrice: '$18,950',
      collection: 'Used Cars',
      note: 'Clean title\nAsk about warranty',
      domain: 'cars.com',
      url: 'https://www.cars.com/vehicledetail/1/',
      updatedAt: 1700000000000
    }
  });
  assert.match(csv, /^Status,Title,Price Snapshot,Note,Domain,URL,Updated At,Collection,Initial Price/);
  assert.match(csv, /"2021 Mazda, ""Touring"""/);
  assert.match(csv, /"Clean title\nAsk about warranty"/);
  assert.match(csv, /Used Cars/);
  assert.match(csv, /\$18,950/);
});

test('parsePriceAmount and comparePrices detect drops and increases across international formats', () => {
  const drop = Utils.comparePrices('$18,950', '$17,055');
  assert.equal(drop.changed, true);
  assert.equal(drop.direction, 'down');
  assert.equal(drop.diff, -1895);
  assert.equal(drop.percent, 10);

  const rise = Utils.comparePrices('$2,400/mo', '$2,640/month');
  assert.equal(rise.direction, 'up');
  assert.equal(rise.percent, 10);

  const euDrop = Utils.comparePrices('1.299,99 €', '1.169,99 €');
  assert.equal(euDrop.direction, 'down');
  assert.equal(euDrop.percent, 10);

  const inDrop = Utils.comparePrices('₹1,24,999', '₹99,999');
  assert.equal(inDrop.direction, 'down');
  assert.equal(inDrop.percent, 20);

  const brRise = Utils.comparePrices('R$ 499,90', 'R$ 549,90');
  assert.equal(brRise.direction, 'up');

  assert.equal(Utils.comparePrices('$1,200', '$1,200.00'), null);
  assert.equal(Utils.comparePrices('$18,950', '$18,950'), null);
});

test('parsePriceAmount, comparePrices, and formatStructuredPrice normalize ISO currency codes to symbols', () => {
  assert.equal(Utils.comparePrices('₹69,999', 'INR 69999'), null);
  const inrDrop = Utils.comparePrices('₹69,999', 'INR 59,999');
  assert.equal(inrDrop.changed, true);
  assert.equal(inrDrop.direction, 'down');
  assert.equal(inrDrop.percent, 14);

  assert.equal(Utils.comparePrices('USD 100', '$100'), null);
  const eurDrop = Utils.comparePrices('EUR 200', '180 €');
  assert.equal(eurDrop.changed, true);
  assert.equal(eurDrop.direction, 'down');

  assert.equal(Utils.formatStructuredPrice(69999, 'INR'), '₹69,999');
  assert.equal(Utils.formatStructuredPrice(1299.99, 'USD'), '$1,299.99');
  assert.equal(Utils.formatStructuredPrice(249, 'EUR'), '€249');
  assert.equal(Utils.formatStructuredPrice(0, 'USD'), '');
});

test('buildSyncChunks and parseSyncChunks round-trip cleanly and respect quota limits', () => {
  const sample = {
    settings: { hideMode: 'collapse', syncEnabled: true, collections: ['Cars', 'Apts'], presetTags: ['Top pick'] },
    customSelectors: { 'example.com': ['div.listing-card'] },
    items: {}
  };
  for (let i = 0; i < 40; i++) {
    sample.items[`example.com/item/${i}`] = {
      key: `example.com/item/${i}`,
      url: `https://example.com/item/${i}`,
      domain: 'example.com',
      title: `Listing #${i} with a moderately descriptive title for testing chunking`,
      price: `$${1000 + i * 25}`,
      initialPrice: `$${1100 + i * 25}`,
      note: `Quick note ${i}`,
      collection: i % 2 === 0 ? 'Cars' : 'Apts',
      saved: true,
      hidden: false,
      updatedAt: 1700000000000 + i * 1000
    };
  }

  const { chunks, meta } = Utils.buildSyncChunks(sample, { maxChunkBytes: 2500, maxTotalBytes: 90000 });
  assert.equal(meta.truncated, false);
  assert.equal(meta.syncedItems, 40);
  assert.ok(meta.count >= 2, 'Expected multiple sync chunks under 2.5KB chunk limit');

  const restored = Utils.parseSyncChunks(chunks);
  assert.ok(restored);
  assert.deepEqual(restored.settings.collections, ['Cars', 'Apts']);
  assert.deepEqual(restored.customSelectors, sample.customSelectors);
  assert.equal(Object.keys(restored.items).length, 40);

  // Verify graceful truncation keeps newest items when quota is tight
  const tight = Utils.buildSyncChunks(sample, { maxChunkBytes: 1500, maxTotalBytes: 2200 });
  assert.equal(tight.meta.truncated, true);
  assert.ok(tight.meta.syncedItems > 0 && tight.meta.syncedItems < 40);
  const tightRestored = Utils.parseSyncChunks(tight.chunks);
  assert.ok(tightRestored.items['example.com/item/39'], 'Newest item must be preserved when truncating');
});

test('manifest.json and all referenced extension assets exist and are valid', () => {
  const root = path.resolve('extension');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.length <= 75, `Manifest name exceeds 75 chars (${manifest.name.length})`);
  assert.ok(manifest.short_name.length <= 12, `Manifest short_name exceeds 12 chars (${manifest.short_name.length})`);
  assert.ok(manifest.description.length <= 132, `Manifest description exceeds 132 chars (${manifest.description.length})`);
  assert.ok(
    Array.isArray(manifest.optional_host_permissions) && manifest.optional_host_permissions.includes('*://*/*'),
    'optional_host_permissions must include *://*/* so Chrome allows requesting *://*.domain/* origin patterns'
  );
  assert.ok(fs.existsSync(path.join(root, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(root, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(root, 'shared/site-registry.js')));
  assert.ok(fs.existsSync(path.join(root, 'shared/listing-utils.js')));
  for (const iconPath of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(root, iconPath)), `Missing icon ${iconPath}`);
  }
});

console.log(`\nAll ${passed} tests passed!`);
