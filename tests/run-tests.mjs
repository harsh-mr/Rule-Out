import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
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

test('toOriginPattern omits ports for localhost and covers subdomains cleanly', () => {
  assert.equal(Utils.toOriginPattern('http://localhost:8080/demo.html'), 'http://localhost/*');
  assert.equal(Utils.toOriginPattern('http://127.0.0.1:3000/page'), 'http://127.0.0.1/*');
  assert.equal(Utils.toOriginPattern('https://www.cars.com/shopping/'), '*://*.cars.com/*');
  assert.equal(Utils.toOriginPattern('https://sfbay.craigslist.org/'), '*://*.craigslist.org/*');
  assert.equal(Utils.toOriginPattern('https://www.autotrader.co.uk/car-search'), '*://*.autotrader.co.uk/*');
});

test('extractPrice captures clean prices without catching unrelated numbers', () => {
  assert.equal(Utils.extractPrice('2021 Mazda CX-5 $18,950 41,200 mi'), '$18,950');
  assert.equal(Utils.extractPrice('Sunny 2BR • $2,450/mo • 900 sq ft'), '$2,450/mo');
  assert.equal(Utils.extractPrice('No price listed here'), '');
});

test('exportItemsToCsv escapes quotes, commas, and newlines cleanly', () => {
  const csv = Utils.exportItemsToCsv({
    k1: {
      saved: true,
      hidden: false,
      title: '2021 Mazda, "Touring"',
      price: '$18,950',
      note: 'Clean title\nAsk about warranty',
      domain: 'cars.com',
      url: 'https://www.cars.com/vehicledetail/1/',
      updatedAt: 1700000000000
    }
  });
  assert.match(csv, /^Status,Title,Price Snapshot,Note,Domain,URL,Updated At/);
  assert.match(csv, /"2021 Mazda, ""Touring"""/);
  assert.match(csv, /"Clean title\nAsk about warranty"/);
});

test('manifest.json and all referenced extension assets exist and are valid', () => {
  const root = path.resolve('extension');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(root, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(root, manifest.action.default_popup)));
  for (const iconPath of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(root, iconPath)), `Missing icon ${iconPath}`);
  }
});

console.log(`\nAll ${passed} tests passed!`);
