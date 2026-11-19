(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RuleOutSites = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORIES = {
    ecommerce: 'E-commerce & Marketplaces',
    electronics: 'Electronics & Tech',
    home: 'Home, Furniture & Hardware',
    fashion: 'Fashion, Apparel & Sneakers',
    beauty: 'Beauty, Pets & Grocery',
    outdoor: 'Sports, Outdoors & Hobby',
    resale: 'Resale & Classifieds',
    realestate: 'Real Estate & Rentals',
    travel: 'Travel & Stays',
    automotive: 'Cars, Bikes & Boats',
    jobs: 'Jobs & Careers',
    media: 'Books, Games & Tickets'
  };

  // Reusable CSS card selector presets for common storefront layouts
  const SEL = {
    productGrid: '[data-testid*="product" i], [data-component*="product" i], article[class*="product" i], li[class*="product" i], div[class*="product-card" i], div[class*="ProductCard" i]',
    listingGrid: '[data-testid*="listing" i], article[class*="listing" i], li[class*="listing" i], div[class*="listing-card" i]',
    jobGrid: '[data-testid*="job" i], article[class*="job" i], li[class*="job" i], div[class*="job-card" i]',
    vehicleGrid: '[data-testid*="vehicle" i], article[class*="vehicle" i], div[class*="vehicle-card" i], div[class*="listing-card" i]',
    propertyGrid: '[data-testid*="property" i], article[class*="property" i], div[class*="property-card" i], article[class*="listing" i]',
    hotelGrid: '[data-testid*="property-card" i], [data-testid*="hotel" i], article[class*="hotel" i], div[class*="property-card" i]'
  };

  /**
   * Compact site profile constructor.
   * rules: array of:
   *   - { path: RegExp, prefix?: string, upper?: boolean, lower?: boolean, clean?: (origin, id, pathname, m) => string }
   *   - { query: string[], prefix?: string, upper?: boolean, lower?: boolean, clean?: (origin, id, pathname, u) => string }
   *   - { hash: RegExp, prefix?: string, upper?: boolean, lower?: boolean, clean?: (origin, id, pathname, m) => string }
   *   - { fn: (urlObj, rootDomain, host, pathname) => ({ key, cleanUrl } | null) }
   */
  function site(name, category, domains, cards, rules) {
    return {
      name,
      category,
      domains: Array.isArray(domains) ? domains : [domains],
      cards: cards || '',
      rules: rules || []
    };
  }

  const SITES = [
    // =========================================================================
    // 1. E-COMMERCE & GENERAL MARKETPLACES
    // =========================================================================
    site('Amazon', 'ecommerce', ['amazon.*'],
      '[data-component-type="s-search-result"], [data-asin]:not([data-asin=""])[class*="s-result-item"], .a-carousel-card',
      [{
        path: /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Z0-9]{10})/i,
        prefix: 'asin',
        upper: true,
        clean: (origin, id) => `${origin}/dp/${id}`
      }]
    ),
    site('Walmart', 'ecommerce', ['walmart.com', 'walmart.ca'],
      '[data-item-id], [data-testid="list-view"] > div, div[role="group"][data-item-id]',
      [{
        path: /\/ip\/(?:[^/]+\/)?(\d{5,15})/i,
        prefix: 'ip',
        clean: (origin, id) => `${origin}/ip/${id}`
      }]
    ),
    site('Target', 'ecommerce', ['target.com'],
      '[data-test="@web/site-top-of-funnel/ProductCardWrapper"], [data-test="product-grid"] > div, [data-test*="ProductCard"]',
      [{
        path: /\/-\/A-(\d{6,12})/i,
        prefix: 'tcin',
        clean: (origin, id) => `${origin}/p/-/A-${id}`
      }]
    ),
    site('Costco', 'ecommerce', ['costco.com', 'costco.ca', 'costco.co.uk'],
      '.product-tile-set, .product, [automation-id="productTile"], [data-testid*="ProductTile"]',
      [{ path: /\.product\.(\d{5,12})\.html/i, prefix: 'item' }, { path: /\/p\/(\d{5,12})/i, prefix: 'item' }]
    ),
    site("Sam's Club", 'ecommerce', ['samsclub.com'],
      '.sc-pc-medium-desktop-card, [class*="ProductCard"], li[class*="product"]',
      [{ path: /\/p\/[^/]+\/(prod\d+|P\d+)/i, prefix: 'prod' }]
    ),
    site('eBay', 'ecommerce', ['ebay.*'],
      'li.s-item, li.s-card, .srp-results > li',
      [{
        path: /\/itm\/(?:[^/]+\/)?(\d{8,16})/,
        prefix: 'itm',
        clean: (origin, id) => `${origin}/itm/${id}`
      }]
    ),
    site('Etsy', 'ecommerce', ['etsy.com'],
      '[data-listing-id], .v2-listing-card, .wt-list-unstyled > li.wt-grid__item-xs-6',
      [{
        path: /\/listing\/(\d+)/,
        clean: (_origin, id) => `https://www.etsy.com/listing/${id}/`
      }]
    ),
    site('AliExpress', 'ecommerce', ['aliexpress.com', 'aliexpress.us'],
      '[class*="search-item-card-wrapper"], .product-snippet, a[href*="/item/"]',
      [{
        path: /\/item\/(\d{8,20})\.html/i,
        prefix: 'item',
        clean: (origin, id) => `${origin}/item/${id}.html`
      }]
    ),
    site('Temu', 'ecommerce', ['temu.com'],
      '[data-testid*="goods"], [class*="autoFitList"] > div, [class*="goods-item"]',
      [{ path: /-g-(\d{8,20})\.html/i, prefix: 'g' }, { query: ['goods_id'], prefix: 'g' }]
    ),
    site('Alibaba', 'ecommerce', ['alibaba.com'],
      '.organic-list-offer-outter, .fy23-search-card, .search-card-e-wrapper',
      [{ path: /_(\d{10,20})\.html/i, prefix: 'offer' }]
    ),
    site('DHgate', 'ecommerce', ['dhgate.com'],
      '.gallery-item, .search-item, [class*="product-item"]',
      [{ path: /\/(\d{6,14})\.html/i, prefix: 'item' }]
    ),
    site('Rakuten', 'ecommerce', ['rakuten.co.jp', 'rakuten.com', 'rakuten.fr'],
      '.searchresultitem, .dui-card, [class*="product-item"]',
      [{ path: /\/offer\/buy\/(\d+)/i, prefix: 'offer' }, { path: /\/([^/]+\/\d{4,})\/?$/i, prefix: 'item' }]
    ),
    site('Flipkart', 'ecommerce', ['flipkart.com'],
      '[data-id], ._1AtVbE div[data-id], .cPHDOP > div',
      [{
        path: /\/p\/(itm[a-z0-9]+)/i,
        prefix: 'itm',
        lower: true
      }, { query: ['pid'], prefix: 'pid', upper: true }]
    ),
    site('Myntra', 'ecommerce', ['myntra.com'],
      'li.product-base, .results-base > li',
      [{ path: /\/(\d{6,12})\/buy/i, prefix: 'buy' }]
    ),
    site('Ajio', 'ecommerce', ['ajio.com'],
      '.item.rilrtl-products-list__item, [class*="product-card"]',
      [{ path: /\/p\/([a-z0-9_-]{6,})/i, prefix: 'p', lower: true }]
    ),
    site('Meesho', 'ecommerce', ['meesho.com'],
      '[class*="ProductList__GridCol"], [class*="ProductCard"]',
      [{ path: /\/p\/([a-z0-9]+)/i, prefix: 'p', lower: true }]
    ),
    site('Nykaa', 'ecommerce', ['nykaa.com', 'nykaafashion.com'],
      '.productWrapper, [class*="ProductCard"], .css-d5z3ro',
      [{ path: /\/p\/(\d{4,12})/i, prefix: 'p' }]
    ),
    site('JioMart', 'ecommerce', ['jiomart.com'],
      'li.ais-InfiniteHits-item, .plp-card-wrapper',
      [{ path: /\/p\/[^/]+\/[^/]+\/(\d{6,14})/i, prefix: 'p' }]
    ),
    site('Snapdeal', 'ecommerce', ['snapdeal.com'],
      '.product-tuple-listing, [class*="product-tuple"]',
      [{ path: /\/product\/[^/]+\/(\d{8,16})/i, prefix: 'p' }]
    ),
    site('Tata CLiQ', 'ecommerce', ['tatacliq.com'],
      '[class*="ProductModule__base"], [class*="ProductCard"]',
      [{ path: /\/p-([a-z0-9]+)/i, prefix: 'p', lower: true }]
    ),
    site('Mercado Libre', 'ecommerce', ['mercadolibre.*', 'mercadolivre.*'],
      'li.ui-search-layout__item, .poly-card, .andes-card',
      [{
        path: /\/(ML[A-Z]-?\d{6,14})/i,
        prefix: 'ml',
        upper: true,
        clean: (origin, id) => `${origin}/${id}`
      }, { path: /\/p\/(ML[A-Z]\d{6,14})/i, prefix: 'ml', upper: true }]
    ),
    site('Shopee', 'ecommerce', ['shopee.*'],
      'li.shopee-search-item-result__item, [data-sqe="item"]',
      [{ path: /-i\.(\d+\.\d+)/i, prefix: 'item' }, { path: /\/product\/(\d+\/\d+)/i, prefix: 'item' }]
    ),
    site('Lazada', 'ecommerce', ['lazada.*'],
      '[data-qa-locator="product-item"], [data-tracking="product-card"]',
      [{ path: /-i(\d{6,14})(?:-s\d+)?\.html/i, prefix: 'i' }]
    ),
    site('Tokopedia', 'ecommerce', ['tokopedia.com'],
      '[data-testid="master-product-card"], [data-testid="divProductWrapper"]',
      [{ path: /^\/(?!p\/|search|discovery|find\/)([^/]+\/[^/?]+)$/i }]
    ),
    site('Coupang', 'ecommerce', ['coupang.com'],
      'li.search-product, li.baby-product',
      [{ path: /\/vp\/products\/(\d+)/i, prefix: 'vp' }]
    ),
    site('JD.com', 'ecommerce', ['jd.com'],
      'li.gl-item, .j-sku-item',
      [{ path: /\/(\d{5,16})\.html/i, prefix: 'sku' }]
    ),
    site('Argos', 'ecommerce', ['argos.co.uk'],
      '[data-test="component-product-card"], .ProductCardstyles__Wrapper',
      [{ path: /\/product\/(\d{5,10})/i, prefix: 'p' }]
    ),
    site('John Lewis', 'ecommerce', ['johnlewis.com'],
      '[data-test="product-card"], article[class*="product-card"]',
      [{ path: /\/p(\d{6,12})/i, prefix: 'p' }]
    ),
    site('Very', 'ecommerce', ['very.co.uk'],
      'li.product, [data-testid="product-card"]',
      [{ path: /\/(\d{8,14})\.prd/i, prefix: 'prd' }]
    ),
    site('Otto', 'ecommerce', ['otto.de'],
      'article.product, [data-qa="ftfind-product-tile"]',
      [{ path: /\/p\/[^/]+-([A-Z0-9]{8,14})\/?/i, prefix: 'p', upper: true }]
    ),
    site('Bol.com', 'ecommerce', ['bol.com'],
      'li.product-item--row, [data-test="product-item"]',
      [{ path: /\/p\/[^/]+\/(\d{10,20})/i, prefix: 'p' }]
    ),
    site('Coolblue', 'ecommerce', ['coolblue.nl', 'coolblue.be', 'coolblue.de'],
      '.product-card, [class*="product-grid"] > div',
      [{ path: /\/product\/(\d{4,10})/i, prefix: 'p' }]
    ),
    site('Allegro', 'ecommerce', ['allegro.pl', 'allegro.cz'],
      'article[data-analytics-view-custom-index0], article[data-role="offer"]',
      [{ path: /-(\d{8,14})(?:\?|$)/i, prefix: 'offer' }]
    ),
    site('Cdiscount', 'ecommerce', ['cdiscount.com'],
      'li[data-sku], .prdtBloc',
      [{ path: /\/f-\d+-([a-z0-9]+)\.html/i, prefix: 'sku', lower: true }]
    ),
    site('Fnac', 'ecommerce', ['fnac.com'],
      '.Article-item, .Article-itemGroup',
      [{ path: /\/a(\d{6,12})\//i, prefix: 'a' }]
    ),
    site('Darty', 'ecommerce', ['darty.com'],
      '.product_detail, [class*="product-card"]',
      [{ path: /\/(\d{6,12})\.html/i, prefix: 'p' }]
    ),
    site('El Corte Inglés', 'ecommerce', ['elcorteingles.es'],
      'li.products_list-item, [data-product-id]',
      [{ path: /\/([A-Z]\d{8,12})-/i, prefix: 'p', upper: true }]
    ),
    site('Noon', 'ecommerce', ['noon.com'],
      '[data-qa="product-name"], .productContainer, [class*="productBox"]',
      [{ path: /\/(N\d{8,12}[A-Z]?)\/p/i, prefix: 'sku', upper: true }]
    ),
    site('Takealot', 'ecommerce', ['takealot.com'],
      '.product-card, [class*="search-product"]',
      [{ path: /\/PLID(\d+)/i, prefix: 'plid' }]
    ),
    site('Kogan', 'ecommerce', ['kogan.com'],
      '[class*="product-item"], [data-testid="product-card"]',
      [{ path: /\/buy\/([^/]+)/i, prefix: 'buy', lower: true }]
    ),
    site('Big W', 'ecommerce', ['bigw.com.au'],
      '.ProductTile, [data-testid="product-tile"]',
      [{ path: /\/p\/(\d{4,10})/i, prefix: 'p' }]
    ),
    site('Canadian Tire', 'ecommerce', ['canadiantire.ca'],
      'li.nl-product__content, [data-testid="product-grids"] > li',
      [{ path: /-(\d{7}p)\.html/i, prefix: 'p', lower: true }]
    ),
    site("Kohl's", 'ecommerce', ['kohls.com'],
      'li.products_grid, .product-tile',
      [{ path: /\/product\/prd-(\d+)/i, prefix: 'prd' }]
    ),
    site("Macy's", 'ecommerce', ['macys.com'],
      'li.productThumbnailItem, .productThumbnail',
      [{ query: ['ID', 'id'], prefix: 'id' }]
    ),
    site("Bloomingdale's", 'ecommerce', ['bloomingdales.com'],
      'li.productThumbnailItem, .productThumbnail',
      [{ query: ['ID', 'id'], prefix: 'id' }]
    ),
    site('Nordstrom', 'ecommerce', ['nordstrom.com', 'nordstromrack.com'],
      'article[class*="product"], [data-element="product-module"]',
      [{ path: /\/s\/[^/]+\/(\d{5,12})/i, prefix: 's' }, { path: /\/s\/(\d{5,12})/i, prefix: 's' }]
    ),
    site('JCPenney', 'ecommerce', ['jcpenney.com'],
      'li[data-automation-id*="product"], [data-automation-id="product-card"]',
      [{ path: /\/p\/[^/]+\/(ppr\d+)/i, prefix: 'ppr', lower: true }]
    ),
    site('Saks Fifth Avenue', 'ecommerce', ['saksfifthavenue.com', 'saksoff5th.com'],
      '.product-tile, [data-pid]',
      [{ path: /\/(\d{10,16})\.html/i, prefix: 'p' }]
    ),
    site('Neiman Marcus', 'ecommerce', ['neimanmarcus.com'],
      '.product-thumbnail, [class*="product-card"]',
      [{ path: /\/(prod\d+)/i, prefix: 'prod', lower: true }]
    ),
    site("Dillard's", 'ecommerce', ['dillards.com'],
      '.result-tile, .product-tile',
      [{ path: /\/(\d{6,12})$/i, prefix: 'p' }]
    ),
    site('QVC', 'ecommerce', ['qvc.com'],
      '.plp-product-card, .product-tile',
      [{ path: /\.product\.([A-Z]\d{5,8})\.html/i, prefix: 'p', upper: true }]
    ),
    site('HSN', 'ecommerce', ['hsn.com'],
      'li.item, .product-card',
      [{ path: /\/products\/[^/]+\/(\d{6,10})/i, prefix: 'p' }]
    ),
    site('Woot', 'ecommerce', ['woot.com'],
      '.offer, [class*="offer-card"]',
      [{ path: /\/offers\/([^/?]+)/i, prefix: 'offer', lower: true }]
    ),
    site('Wish', 'ecommerce', ['wish.com'],
      '[data-testid="product-card"], [class*="ProductTile"]',
      [{ path: /\/product\/([a-f0-9]{20,28})/i, prefix: 'p', lower: true }]
    ),

    // =========================================================================
    // 2. ELECTRONICS & TECH
    // =========================================================================
    site('Best Buy', 'electronics', ['bestbuy.com', 'bestbuy.ca'],
      'li.sku-item, li.product-list-item, [data-sku-id], .x-productListItem',
      [{
        path: /\/(\d{6,10})\.p/i,
        prefix: 'sku'
      }, {
        path: /\/product\/[^/]+\/(\d{6,12})/i,
        prefix: 'sku'
      }, { query: ['skuId'], prefix: 'sku' }]
    ),
    site('Newegg', 'electronics', ['newegg.com', 'newegg.ca'],
      '.item-cell, .item-container',
      [{
        path: /\/p\/([A-Z0-9-]{8,24})/i,
        prefix: 'p',
        upper: true
      }, { query: ['Item', 'item'], prefix: 'p', upper: true }]
    ),
    site('B&H Photo Video', 'electronics', ['bhphotovideo.com'],
      '[data-selenium="miniProductPage"], [data-selenium="productCard"]',
      [{ path: /\/c\/product\/(\d+-[A-Z0-9]+)/i, prefix: 'p', upper: true }]
    ),
    site('Micro Center', 'electronics', ['microcenter.com'],
      'li.product_wrapper, .product_wrapper',
      [{ path: /\/product\/(\d{5,10})\//i, prefix: 'p' }]
    ),
    site('Adorama', 'electronics', ['adorama.com'],
      '.item, [data-sku], .product-tile',
      [{ path: /\/([a-z0-9]+)\.html/i, prefix: 'sku', lower: true }]
    ),
    site('Crutchfield', 'electronics', ['crutchfield.com'],
      '.product-item, .search-item',
      [{ path: /\/p_([A-Z0-9]+)\//i, prefix: 'p', upper: true }]
    ),
    site('Monoprice', 'electronics', ['monoprice.com'],
      '.product-card, .product-tile',
      [{ path: /\/product\?p_id=(\d+)/i, prefix: 'p' }, { query: ['p_id'], prefix: 'p' }]
    ),
    site('Apple Store', 'electronics', ['apple.com'],
      '.rf-producttile, .as-producttile, .rf-hcard',
      [{ path: /\/shop\/buy-[^/]+\/([^/?]+)/i, prefix: 'buy', lower: true }, { path: /\/shop\/product\/([A-Z0-9/]+)/i, prefix: 'p', upper: true }]
    ),
    site('Samsung', 'electronics', ['samsung.com'],
      '.pd03-product-card, [class*="product-card"]',
      [{ path: /\/((?=[A-Z0-9-]*\d)[A-Z0-9-]{6,24})\/?$/i, prefix: 'model', upper: true }]
    ),
    site('Dell', 'electronics', ['dell.com'],
      'article.stack-system, .ps-show-hide, [data-testid*="product"]',
      [{ path: /\/spd\/([^/]+)/i, prefix: 'spd', lower: true }]
    ),
    site('Lenovo', 'electronics', ['lenovo.com'],
      '.product_item, li.product_item, .card-item',
      [{ path: /\/p\/([A-Z0-9]+)/i, prefix: 'p', upper: true }]
    ),
    site('HP', 'electronics', ['hp.com'],
      '.product-tile, [class*="ProductTile"]',
      [{ path: /\/pdp\/([^/?]+)/i, prefix: 'pdp', lower: true }]
    ),
    site('Currys', 'electronics', ['currys.co.uk'],
      '[data-component="product-list-item"], .product-tile',
      [{ path: /-(\d{7,10})\.html/i, prefix: 'p' }]
    ),
    site('MediaMarkt', 'electronics', ['mediamarkt.*'],
      '[data-test="mms-product-card"], article[data-test*="product"]',
      [{ path: /-(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('Saturn', 'electronics', ['saturn.de'],
      '[data-test="mms-product-card"], article[data-test*="product"]',
      [{ path: /-(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('JB Hi-Fi', 'electronics', ['jbhifi.com.au'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Harvey Norman', 'electronics', ['harveynorman.com.au', 'harveynorman.co.nz'],
      '.product-item, .product-tile',
      [{ path: /\/([^/]+)\.html$/i, prefix: 'p', lower: true }]
    ),
    site('Officeworks', 'electronics', ['officeworks.com.au'],
      '[data-testid="product-tile"], .ProductTile',
      [{ path: /-([a-z0-9]{6,14})$/i, prefix: 'sku', lower: true }]
    ),
    site('Croma', 'electronics', ['croma.com'],
      'li.product-item, .cp-product',
      [{ path: /\/p\/(\d{5,10})/i, prefix: 'p' }]
    ),
    site('Reliance Digital', 'electronics', ['reliancedigital.in'],
      'li.grid, .sp.grid',
      [{ path: /\/p\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('Back Market', 'electronics', ['backmarket.com', 'backmarket.co.uk', 'backmarket.fr', 'backmarket.de'],
      '[data-qa="productCard"], [data-test="product-thumb"]',
      [{ path: /\/p\/[^/]+\/([a-f0-9-]{8,})/i, prefix: 'p', lower: true }]
    ),
    site('Swappa', 'electronics', ['swappa.com'],
      '.listing_preview, .card_product',
      [{ path: /\/listing\/view\/([A-Z0-9]+)/i, prefix: 'l', upper: true }]
    ),
    site('PCPartPicker', 'electronics', ['pcpartpicker.com'],
      'tr.tr__product, .product-row',
      [{ path: /\/product\/([a-z0-9]+)/i, prefix: 'p', lower: true }]
    ),

    // =========================================================================
    // 3. HOME, FURNITURE & HARDWARE
    // =========================================================================
    site('Home Depot', 'home', ['homedepot.com', 'homedepot.ca'],
      '[data-testid="product-pod"], .browse-search__pod, .product-pod',
      [{
        path: /\/p\/(?:[^/]+\/)?(\d{7,12})/i,
        prefix: 'p',
        clean: (origin, id) => `${origin}/p/${id}`
      }, { path: /\/product\/[^/]+\/(\d{7,12})/i, prefix: 'p' }]
    ),
    site("Lowe's", 'home', ['lowes.com'],
      '[data-selector="splp-prd-lst-tile"], .tile_group, [data-itemid]',
      [{
        path: /\/pd\/[^/]+\/(\d{6,14})/i,
        prefix: 'pd',
        clean: (origin, id) => `${origin}/pd/${id}`
      }]
    ),
    site('Menards', 'home', ['menards.com'],
      '.search-item, .product-card',
      [{ path: /\/p-(\d{8,20})-/i, prefix: 'p' }]
    ),
    site('Ace Hardware', 'home', ['acehardware.com'],
      '.mz-productlist-item, .product-tile',
      [{ path: /\/(\d{5,10})$/i, prefix: 'p' }]
    ),
    site('Harbor Freight', 'home', ['harborfreight.com'],
      'li[class*="grid__item"], .product-tile',
      [{ path: /-(\d{5,7})\.html/i, prefix: 'p' }]
    ),
    site('Tractor Supply', 'home', ['tractorsupply.com'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /-(\d{6,10})$/i, prefix: 'p' }]
    ),
    site('IKEA', 'home', ['ikea.com'],
      '.plp-fragment-wrapper, .pip-product-compact, [data-testid="plp-product-card"]',
      [{
        path: /-([s]?\d{8})\/?$/i,
        prefix: 'art',
        lower: true
      }]
    ),
    site('Wayfair', 'home', ['wayfair.com', 'wayfair.co.uk', 'wayfair.ca', 'wayfair.de'],
      '[data-hb-id="ProductCard"], [data-testid="ProductCard"], .ProductCard',
      [{
        path: /-([a-z0-9]{6,12})\.html/i,
        prefix: 'sku',
        lower: true
      }]
    ),
    site('Bed Bath & Beyond / Overstock', 'home', ['bedbathandbeyond.com', 'overstock.com'],
      '[data-testid="product-card"], .product-card',
      [{ path: /\/(\d{6,12})\/product\.html/i, prefix: 'p' }]
    ),
    site('Crate & Barrel', 'home', ['crateandbarrel.com'],
      'li.product-card, .product-card-container',
      [{ path: /\/s(\d{5,8})$/i, prefix: 's' }]
    ),
    site('CB2', 'home', ['cb2.com'],
      'li.product-card, .product-card-container',
      [{ path: /\/s(\d{5,8})$/i, prefix: 's' }]
    ),
    site('West Elm', 'home', ['westelm.com'],
      '.product-cell, .grid-item',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Pottery Barn', 'home', ['potterybarn.com', 'potterybarnkids.com'],
      '.product-cell, .grid-item',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Williams Sonoma', 'home', ['williams-sonoma.com'],
      '.product-cell, .grid-item',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('RH (Restoration Hardware)', 'home', ['rh.com'],
      '[data-testid="product-card"], .product-card',
      [{ query: ['productId'], prefix: 'p' }]
    ),
    site('Ashley Furniture', 'home', ['ashleyfurniture.com'],
      '.product-tile, li.grid-tile',
      [{ path: /\/([A-Z0-9-]+)\.html/i, prefix: 'sku', upper: true }]
    ),
    site('Rooms To Go', 'home', ['roomstogo.com'],
      '[data-testid="product-card"], .product-tile',
      [{ path: /\/(\d{6,10})$/i, prefix: 'p' }]
    ),
    site('Article', 'home', ['article.com'],
      '[data-testid="product-card"], .product-tile',
      [{ path: /\/product\/(\d+)\//i, prefix: 'p' }]
    ),
    site('Castlery', 'home', ['castlery.com'],
      '[data-testid="product-card"], .product-card',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('B&Q', 'home', ['diy.com'],
      '[data-test-id="product-panel"], li[data-test-id="product"]',
      [{ path: /\/(\d{8,14})_BQ\.prd/i, prefix: 'prd' }]
    ),
    site('Screwfix', 'home', ['screwfix.com'],
      '[data-qaid="product-card"], .product-card',
      [{ path: /\/([a-z0-9]{5,7})$/i, prefix: 'sku', lower: true }]
    ),
    site('Bunnings', 'home', ['bunnings.com.au', 'bunnings.co.nz'],
      'article[data-locator="search-product-tile"], .search-product-tile',
      [{ path: /_p(\d{6,10})$/i, prefix: 'p' }]
    ),
    site('Leroy Merlin', 'home', ['leroymerlin.*'],
      'article.l-product-card, .mc-product-card',
      [{ path: /-(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('The Container Store', 'home', ['containerstore.com'],
      '.product-card, [class*="ProductCard"]',
      [{ query: ['productId'], prefix: 'p' }]
    ),
    site('World Market', 'home', ['worldmarket.com'],
      '.product-tile, [data-pid]',
      [{ path: /-(\d{5,8})\.html/i, prefix: 'p' }]
    ),
    site('Build.com', 'home', ['build.com'],
      '[data-testid="product-tile"], .product-tile',
      [{ path: /\/s(\d{5,10})/i, prefix: 's' }]
    ),

    // =========================================================================
    // 4. FASHION, APPAREL & SNEAKERS
    // =========================================================================
    site('Nike', 'fashion', ['nike.com'],
      '.product-card, [data-testid="product-card"]',
      [{ path: /\/t\/[^/]+\/([A-Z0-9-]{6,15})/i, prefix: 'style', upper: true }]
    ),
    site('Adidas', 'fashion', ['adidas.*'],
      '.grid-item, [data-auto-id="glass-product-card"], .plp-grid___1hGbS > div',
      [{ path: /\/([A-Z0-9]{6,10})\.html/i, prefix: 'sku', upper: true }]
    ),
    site('Puma', 'fashion', ['puma.com'],
      'li[data-test-id="product-list-item"], .product-tile',
      [{ path: /\/pd\/[^/]+\/(\d{6,10})/i, prefix: 'pd' }]
    ),
    site('New Balance', 'fashion', ['newbalance.com'],
      '.pgptiles .tile, .product-tile',
      [{ path: /\/([A-Z0-9-]+)\.html/i, prefix: 'sku', upper: true }]
    ),
    site('ASICS', 'fashion', ['asics.com'],
      'li.grid-tile, .product-tile',
      [{ path: /-([0-9A-Z-]+)\.html/i, prefix: 'sku', upper: true }]
    ),
    site('Under Armour', 'fashion', ['underarmour.com'],
      '.ProductTile, [data-testid="product-tile"]',
      [{ path: /\/(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('Lululemon', 'fashion', ['lululemon.com', 'lululemon.co.uk', 'lululemon.com.au'],
      '.product-tile, [data-testid="product-tile"]',
      [{ path: /\/_\/(prod\d+)/i, prefix: 'prod', lower: true }]
    ),
    site('Alo Yoga', 'fashion', ['aloyoga.com'],
      '.PlpTile, .product-card',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Gymshark', 'fashion', ['gymshark.com'],
      'article[class*="product-card"], [data-locator-id*="productCard"]',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Zara', 'fashion', ['zara.com'],
      'li.product-grid-product, .product-grid-product',
      [{ path: /-p(\d{6,12})\.html/i, prefix: 'p' }]
    ),
    site('H&M', 'fashion', ['hm.com'],
      'li.product-item, article.hm-product-item, [data-articlecode]',
      [{ path: /productpage\.(\d{8,14})\.html/i, prefix: 'art' }]
    ),
    site('Uniqlo', 'fashion', ['uniqlo.com'],
      '.product-tile, [data-test="product-card"]',
      [{ path: /\/products\/([A-Z0-9-]+)/i, prefix: 'p', upper: true }]
    ),
    site('ASOS', 'fashion', ['asos.com'],
      'article[data-auto-id="productTile"], section[data-auto-id="productList"] article',
      [{ path: /\/prd\/(\d{6,12})/i, prefix: 'prd' }]
    ),
    site('SHEIN', 'fashion', ['shein.*'],
      'section.product-card, .S-product-item',
      [{ path: /-p-(\d{6,14})\.html/i, prefix: 'p' }]
    ),
    site('Zalando', 'fashion', ['zalando.*'],
      'article[class*="z5x6ht"], article[data-testid*="product"]',
      [{ path: /-([a-z0-9]{9}-[a-z0-9]{3})\.html/i, prefix: 'sku', lower: true }]
    ),
    site('Farfetch', 'fashion', ['farfetch.com'],
      '[data-component="ProductCard"], li[data-testid="productCard"]',
      [{ path: /-item-(\d{6,12})\.aspx/i, prefix: 'item' }]
    ),
    site('SSENSE', 'fashion', ['ssense.com'],
      '.plp-products__product-tile, [data-test="product-tile"]',
      [{ path: /\/(\d{6,10})$/i, prefix: 'p' }]
    ),
    site('NET-A-PORTER', 'fashion', ['net-a-porter.com', 'mrporter.com'],
      '.ProductItem24, [itemtype*="schema.org/Product"]',
      [{ path: /\/(\d{10,20})$/i, prefix: 'p' }]
    ),
    site('Revolve', 'fashion', ['revolve.com'],
      'li.products-grid__item, .plp_image_wrap',
      [{ path: /\/dp\/([A-Z0-9-]+)\//i, prefix: 'dp', upper: true }]
    ),
    site('Shopbop', 'fashion', ['shopbop.com'],
      'li.product, .product-card',
      [{ path: /\/vp\/v=1\/(\d+)\.htm/i, prefix: 'p' }]
    ),
    site('Old Navy', 'fashion', ['oldnavy.gap.com'],
      '.product-card, .category-page-item',
      [{ query: ['pid'], prefix: 'pid' }]
    ),
    site('Banana Republic', 'fashion', ['bananarepublic.gap.com'],
      '.product-card, .category-page-item',
      [{ query: ['pid'], prefix: 'pid' }]
    ),
    site('Athleta', 'fashion', ['athleta.gap.com'],
      '.product-card, .category-page-item',
      [{ query: ['pid'], prefix: 'pid' }]
    ),
    site('Gap', 'fashion', ['gap.com', 'gapcanada.ca', 'gap.co.uk'],
      '.product-card, .category-page-item',
      [{ query: ['pid'], prefix: 'pid' }]
    ),
    site('J.Crew', 'fashion', ['jcrew.com'],
      '.product-tile, [data-qaid="pdpProductTile"]',
      [{ path: /\/p\/[^/]+\/([A-Z0-9]{5,10})/i, prefix: 'p', upper: true }]
    ),
    site('Madewell', 'fashion', ['madewell.com'],
      '.product-tile, li.grid-tile',
      [{ path: /\/([A-Z0-9]{5,10})\.html/i, prefix: 'p', upper: true }]
    ),
    site('Abercrombie & Fitch', 'fashion', ['abercrombie.com'],
      'li[data-testid="catalog-product-card"], .product-card',
      [{ path: /\/p\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Hollister', 'fashion', ['hollisterco.com'],
      'li[data-testid="catalog-product-card"], .product-card',
      [{ path: /\/p\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Urban Outfitters', 'fashion', ['urbanoutfitters.com'],
      '.c-pwa-product-tile, .o-pwa-product-tile',
      [{ path: /\/shop\/([^/?]+)/i, prefix: 'shop', lower: true }]
    ),
    site('Anthropologie', 'fashion', ['anthropologie.com'],
      '.c-pwa-product-tile, .o-pwa-product-tile',
      [{ path: /\/shop\/([^/?]+)/i, prefix: 'shop', lower: true }]
    ),
    site('Free People', 'fashion', ['freepeople.com'],
      '.c-pwa-product-tile, .o-pwa-product-tile',
      [{ path: /\/shop\/([^/?]+)/i, prefix: 'shop', lower: true }]
    ),
    site('American Eagle', 'fashion', ['ae.com'],
      '.product-tile, [data-test="product-tile"]',
      [{ path: /\/p\/[^/]+\/([0-9_]{6,14})/i, prefix: 'p' }]
    ),
    site('Mango', 'fashion', ['mango.com'],
      'li[data-testid="plp.product"], .product-item',
      [{ path: /_(\d{7,10})\.html/i, prefix: 'p' }]
    ),
    site('COS', 'fashion', ['cos.com'],
      '.o-product, [data-testid="product-card"]',
      [{ path: /\.(\d{8,14})\.html/i, prefix: 'p' }]
    ),
    site('Everlane', 'fashion', ['everlane.com'],
      '.product-card, [data-testid="product-card"]',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Aritzia', 'fashion', ['aritzia.com'],
      'li.ar-product-grid__item, .product-tile',
      [{ path: /\/(\d{5,9})\.html/i, prefix: 'p' }]
    ),
    site('Reformation', 'fashion', ['thereformation.com'],
      '.product-tile, [data-pid]',
      [{ path: /\/(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site("Levi's", 'fashion', ['levi.com'],
      '.product-cell, .product-tile',
      [{ path: /\/p\/([A-Z0-9]+)/i, prefix: 'p', upper: true }]
    ),
    site('Ralph Lauren', 'fashion', ['ralphlauren.com', 'ralphlauren.co.uk'],
      'li.grid-tile, .product-tile',
      [{ path: /\/(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('Zappos', 'fashion', ['zappos.com'],
      'article[data-style-id], article[itemtype*="schema.org/Product"]',
      [{ path: /\/product\/(\d+)/i, prefix: 'p' }]
    ),
    site('Foot Locker', 'fashion', ['footlocker.com', 'footlocker.ca', 'footlocker.co.uk'],
      'li.product-container, .ProductCard',
      [{ path: /\/([A-Z0-9]+)\.html/i, prefix: 'sku', upper: true }]
    ),
    site('Finish Line / JD Sports', 'fashion', ['finishline.com', 'jdsports.com', 'jdsports.co.uk'],
      '.product-card, li.productListItem',
      [{ path: /\/(prod\d+)/i, prefix: 'prod', lower: true }, { path: /\/(\d{6,12})\/?$/i, prefix: 'p' }]
    ),
    site('DSW', 'fashion', ['dsw.com'],
      '.product-tile, [data-testid="product-tile"]',
      [{ path: /\/product\/[^/]+\/(\d{5,10})/i, prefix: 'p' }]
    ),
    site('StockX', 'fashion', ['stockx.com'],
      '[data-testid="ProductTile"], .tile',
      [{ path: /^\/([a-z0-9]+-[a-z0-9-]+)$/i, prefix: 'slug', lower: true }]
    ),
    site('GOAT', 'fashion', ['goat.com'],
      '[data-qa="grid_cell_product"], .GridCellLink',
      [{ path: /\/(?:sneakers|apparel|bags|accessories)\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Boohoo / PrettyLittleThing', 'fashion', ['boohoo.com', 'prettylittlething.com'],
      '.product-tile, article[data-product-id]',
      [{ path: /\/([A-Z0-9]+)\.html/i, prefix: 'sku', upper: true }]
    ),
    site('Fashion Nova', 'fashion', ['fashionnova.com'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Crocs', 'fashion', ['crocs.com'],
      '.ok-card, .product-tile',
      [{ path: /\/(\d{5,8})\.html/i, prefix: 'p' }]
    ),
    site('Coach', 'fashion', ['coach.com', 'coachoutlet.com'],
      '.product-tile, [data-pid]',
      [{ path: /\/([A-Z0-9]+)\.html/i, prefix: 'sku', upper: true }]
    ),

    // =========================================================================
    // 5. BEAUTY, PETS, HEALTH & GROCERY
    // =========================================================================
    site('Sephora', 'beauty', ['sephora.com', 'sephora.ca', 'sephora.co.uk'],
      '[data-comp="ProductTile "], [data-comp="ProductTile"], .css-foh208, a[href*="/product/"]',
      [{ path: /-P(\d{5,10})/i, prefix: 'P' }]
    ),
    site('Ulta Beauty', 'beauty', ['ulta.com'],
      '.ProductCard, li[class*="ProductListingResults__productCard"]',
      [{ path: /\/(pimprod\d+|xlsImpprod\d+)/i, prefix: 'p', lower: true }]
    ),
    site('Dermstore', 'beauty', ['dermstore.com', 'lookfantastic.com'],
      '.productListProducts_product, .productBlock',
      [{ path: /\/(\d{7,12})\.html/i, prefix: 'p' }]
    ),
    site('Bath & Body Works', 'beauty', ['bathandbodyworks.com'],
      'li.grid-tile, .product-tile',
      [{ path: /\/(\d{7,12})\.html/i, prefix: 'p' }]
    ),
    site('Chewy', 'beauty', ['chewy.com'],
      'article.kib-product-card, .product-holder, [data-testid="product-card"]',
      [{ path: /\/dp\/(\d{5,12})/i, prefix: 'dp' }]
    ),
    site('Petco', 'beauty', ['petco.com'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /\/shop\/en\/petcostore\/product\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('PetSmart', 'beauty', ['petsmart.com'],
      'li.grid-tile, .product-tile',
      [{ path: /-(\d{5,10})\.html/i, prefix: 'p' }]
    ),
    site('iHerb', 'beauty', ['iherb.com'],
      '.product-cell-container, .product-inner',
      [{ path: /\/pr\/[^/]+\/(\d{4,10})/i, prefix: 'pr' }]
    ),
    site('CVS', 'beauty', ['cvs.com'],
      '.product-card, [data-testid="product-tile"]',
      [{ path: /-prodid-(\d+)/i, prefix: 'prod' }]
    ),
    site('Walgreens', 'beauty', ['walgreens.com'],
      '.card__product, li.item',
      [{ path: /ID=(prod\d+)/i, prefix: 'prod', lower: true }]
    ),
    site('Boots', 'beauty', ['boots.com'],
      '.estore_product_container, .oct-teaser',
      [{ path: /-(\d{7,10})$/i, prefix: 'p' }]
    ),
    site('Instacart', 'beauty', ['instacart.com'],
      '[data-testid="item-card"], li[class*="ItemCard"]',
      [{ path: /\/products\/(\d+)/i, prefix: 'p' }]
    ),
    site('Kroger', 'beauty', ['kroger.com'],
      '.ProductCard, [data-testid="auto-grid-cell"]',
      [{ path: /\/p\/[^/]+\/(\d{10,16})/i, prefix: 'upc' }]
    ),
    site('Safeway / Albertsons', 'beauty', ['safeway.com', 'albertsons.com'],
      'product-item-v2, .product-card',
      [{ path: /\.(\d{8,14})\.html/i, prefix: 'p' }]
    ),
    site('Whole Foods Market', 'beauty', ['wholefoodsmarket.com'],
      '[data-testid="product-tile"], .w-pie--product-tile',
      [{ path: /-([a-z0-9]{10})$/i, prefix: 'asin', upper: true }]
    ),
    site('Tesco', 'beauty', ['tesco.com'],
      'li.product-list--list-item, [data-auto="product-tile"]',
      [{ path: /\/products\/(\d{7,12})/i, prefix: 'p' }]
    ),
    site("Sainsbury's", 'beauty', ['sainsburys.co.uk'],
      'li.pt-grid-item, article.pt',
      [{ path: /\/product\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Woolworths', 'beauty', ['woolworths.com.au'],
      'wc-product-tile, .product-tile-v2',
      [{ path: /\/productdetails\/(\d{4,10})/i, prefix: 'p' }]
    ),
    site('Coles', 'beauty', ['coles.com.au'],
      'section[data-testid="product-tile"], .product-tile',
      [{ path: /-(\d{5,10})$/i, prefix: 'p' }]
    ),
    site('BigBasket', 'beauty', ['bigbasket.com'],
      'li[class*="PaginateItems"], [class*="SKUDeck"]',
      [{ path: /\/pd\/(\d{6,10})\//i, prefix: 'pd' }]
    ),

    // =========================================================================
    // 6. SPORTS, OUTDOORS, MUSIC & HOBBY
    // =========================================================================
    site('REI', 'outdoor', ['rei.com'],
      'li[data-ui="product-card"], .search-results > ul > li',
      [{ path: /\/product\/(\d{5,8})\//i, prefix: 'p' }]
    ),
    site("Dick's Sporting Goods", 'outdoor', ['dickssportinggoods.com'],
      '.dsg-flex-product-card, [data-testid="product-card"]',
      [{ path: /\/p\/[^/]+\/([a-z0-9]{8,24})/i, prefix: 'p', lower: true }]
    ),
    site('Backcountry', 'outdoor', ['backcountry.com', 'steepandcheap.com'],
      '[data-id="productListingItems"] > div, .product-card',
      [{ path: /^\/(?!Store|rc\/|sc\/)([a-z0-9]+-[a-z0-9-]+)$/i, prefix: 'p', lower: true }]
    ),
    site('Bass Pro Shops / Cabela\'s', 'outdoor', ['basspro.com', 'cabelas.com'],
      '.product-tile, [class*="styles_ResultItem"]',
      [{ path: /\/shop\/en\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Academy Sports', 'outdoor', ['academy.com'],
      '[data-auid*="product-card"], .product-card',
      [{ path: /\/p\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Decathlon', 'outdoor', ['decathlon.*'],
      '.dpb-product-model-card, .product-block-top-main, [class*="product-card"]',
      [{ path: /\/R-p-(\d+)/i, prefix: 'rp' }, { path: /\/_\/R-p-(\d+)/i, prefix: 'rp' }]
    ),
    site('Patagonia', 'outdoor', ['patagonia.com'],
      '.product-tile, [data-pid]',
      [{ path: /\/(\d{5,8})\.html/i, prefix: 'p' }]
    ),
    site('The North Face', 'outdoor', ['thenorthface.com'],
      '.product-block, [data-testid="product-card"]',
      [{ path: /-p([a-z0-9]+)$/i, prefix: 'p', lower: true }]
    ),
    site('Sweetwater', 'outdoor', ['sweetwater.com'],
      '.product-card, [data-testid="product-card"]',
      [{ path: /\/store\/detail\/([^/]+)/i, prefix: 'sku' }]
    ),
    site('Guitar Center', 'outdoor', ['guitarcenter.com', 'musiciansfriend.com'],
      '.product-card, .plp-product-grid > div',
      [{ path: /-(\d{10,16})\.gc/i, prefix: 'gc' }]
    ),
    site('Reverb', 'outdoor', ['reverb.com'],
      'li.sortable-tile, .grid-card, .csp-square-card',
      [{ path: /\/item\/(\d{6,12})-/i, prefix: 'item' }]
    ),
    site('Thomann', 'outdoor', ['thomann.de', 'thomannmusic.com'],
      '.product, .fx-product-list-entry',
      [{ path: /\/([^/]+)\.htm$/i, prefix: 'p', lower: true }]
    ),
    site('Michaels', 'outdoor', ['michaels.com'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /\/(\d{7,12})\.html/i, prefix: 'p' }]
    ),
    site('LEGO', 'outdoor', ['lego.com'],
      'li[data-test="product-item"], article[data-test="product-leaf"]',
      [{ path: /-(\d{4,7})$/i, prefix: 'set' }]
    ),
    site('Fanatics', 'outdoor', ['fanatics.com'],
      '.product-card, .column .product-card-container',
      [{ path: /\/p-(\d{6,12})/i, prefix: 'p' }]
    ),

    // =========================================================================
    // 7. RESALE, SECONDHAND & CLASSIFIEDS
    // =========================================================================
    site('Craigslist', 'resale', ['craigslist.org'],
      'li.cl-search-result, .result-row, .gallery-card',
      [{ path: /\/(\d{7,14})\.html$/ }]
    ),
    site('Facebook Marketplace', 'resale', ['facebook.com'],
      'div[data-testid="marketplace_feed_item"], a[href*="/marketplace/item/"]',
      [{
        path: /\/marketplace\/item\/(\d+)/,
        prefix: 'mp',
        clean: (_origin, id) => `https://www.facebook.com/marketplace/item/${id}/`
      }]
    ),
    site('OfferUp', 'resale', ['offerup.com'],
      'a[href*="/item/detail/"], [data-testid="item-card"]',
      [{ path: /\/item\/detail\/([a-z0-9-]+)/i, prefix: 'item', lower: true }]
    ),
    site('Mercari', 'resale', ['mercari.com'],
      '[data-testid="ItemContainer"], li[data-testid="item-cell"], a[href*="/item/"]',
      [{ path: /\/item\/(m\d+)/i, prefix: 'item', lower: true }]
    ),
    site('Poshmark', 'resale', ['poshmark.com', 'poshmark.ca', 'poshmark.com.au'],
      '.tile, .card--small, [data-et-name="listing"]',
      [{ path: /\/listing\/[^/]+-([a-f0-9]{20,28})$/i, prefix: 'l', lower: true }]
    ),
    site('Depop', 'resale', ['depop.com'],
      'li[class*="ProductCard"], [data-testid="product__card"]',
      [{ path: /\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Grailed', 'resale', ['grailed.com'],
      '.feed-item, [class*="UserItem_"]',
      [{ path: /\/listings\/(\d+)/i, prefix: 'l' }]
    ),
    site('Vinted', 'resale', ['vinted.*'],
      '.feed-grid__item, [data-testid="grid-item"]',
      [{ path: /\/items\/(\d+)/i, prefix: 'item' }]
    ),
    site('ThredUp', 'resale', ['thredup.com'],
      '.grid-item, [data-testid="product-card"]',
      [{ path: /\/product\/[^/]+\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('The RealReal', 'resale', ['therealreal.com'],
      '.product-card, .plp-product-card',
      [{ path: /\/products\/[^/]+\/[^/]+\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Vestiaire Collective', 'resale', ['vestiairecollective.com'],
      'li[class*="product-card"], .product-card',
      [{ path: /-(\d{6,10})\.shtml/i, prefix: 'p' }]
    ),
    site('Chairish', 'resale', ['chairish.com'],
      '.product-card, .listing-card',
      [{ path: /\/product\/(\d+)\//i, prefix: 'p' }]
    ),
    site('1stDibs', 'resale', ['1stdibs.com'],
      '[data-tn="pdp-item"], [data-tn="search-result-item"]',
      [{ path: /\/id-([a-z0-9_]+)\//i, prefix: 'id', lower: true }]
    ),
    site('Gumtree', 'resale', ['gumtree.com', 'gumtree.com.au'],
      'article.listing-maxi, a.user-ad-row-new-design, [data-q="search-result"]',
      [{ path: /\/(\d{8,14})$/i, prefix: 'ad' }]
    ),
    site('Kijiji', 'resale', ['kijiji.ca'],
      'li[data-testid^="listing-card"], .search-item, [data-listing-id]',
      [{ path: /\/(\d{8,14})$/i, prefix: 'ad' }]
    ),
    site('OLX', 'resale', ['olx.*'],
      '[data-cy="l-card"], li[data-aut-id="itemBox"]',
      [{ path: /(?:-|iid-)(\d{7,14})(?:\.html)?$/i, prefix: 'ad' }, { path: /-ID([A-Za-z0-9]+)\.html/i, prefix: 'ad' }]
    ),
    site('Kleinanzeigen', 'resale', ['kleinanzeigen.de'],
      'article.aditem, li.ad-listitem',
      [{ path: /\/(\d{8,14})-\d+-\d+/i, prefix: 'ad' }]
    ),
    site('Leboncoin', 'resale', ['leboncoin.fr'],
      '[data-qa-id="aditem_container"], article[data-test-id="ad"]',
      [{ path: /\/(\d{8,14})$/i, prefix: 'ad' }]
    ),
    site('Wallapop', 'resale', ['wallapop.com'],
      '.ItemCardList__item, a[href*="/item/"]',
      [{ path: /\/item\/[^/]+-(\d{7,12})$/i, prefix: 'item' }]
    ),
    site('Marktplaats', 'resale', ['marktplaats.nl'],
      'li.hz-Listing, .mp-Listing',
      [{ path: /\/([am]\d{8,12})-/i, prefix: 'ad', lower: true }]
    ),
    site('Carousell', 'resale', ['carousell.sg', 'carousell.com', 'carousell.com.hk', 'carousell.com.my', 'carousell.ph'],
      '[data-testid^="listing-card"], .D_pw',
      [{ path: /-(\d{8,14})\/?$/i, prefix: 'l' }]
    ),
    site('Trade Me', 'resale', ['trademe.co.nz'],
      'tm-search-card-switcher, .o-card',
      [{ path: /\/listing\/(\d{8,14})/i, prefix: 'l' }]
    ),
    site('Nextdoor', 'resale', ['nextdoor.com'],
      '[data-testid="for-sale-item"], .fsf-item-card',
      [{ path: /\/for_sale_and_free\/([a-f0-9-]+)/i, prefix: 'item', lower: true }]
    ),

    // =========================================================================
    // 8. REAL ESTATE & RENTALS
    // =========================================================================
    site('Zillow', 'realestate', ['zillow.com'],
      'article[data-test="property-card"], ul[class*="photo-cards"] > li > div > article, li[class*="ListItem"]',
      [{
        fn: (urlObj, rootDomain, _host, pathname) => {
          const m = pathname.match(/\/(\d+_zpid)/i) || urlObj.search.match(/zpid=(\d+)/i);
          if (!m) return null;
          const zpid = m[1].toLowerCase().endsWith('_zpid') ? m[1].toLowerCase() : `${m[1]}_zpid`;
          return { key: `${rootDomain}:${zpid}`, cleanUrl: `${urlObj.origin}${pathname}` };
        }
      }]
    ),
    site('Apartments.com', 'realestate', ['apartments.com'],
      'article.placard, li.mortar-wrapper',
      [{
        fn: (urlObj, rootDomain, _host, pathname) => {
          const m = pathname.match(/\/([a-z0-9-]+)\/([a-z0-9]{6,10})$/i);
          if (!m) return null;
          return { key: `${rootDomain}:${m[2].toLowerCase()}`, cleanUrl: `${urlObj.origin}${pathname}/` };
        }
      }]
    ),
    site('Redfin', 'realestate', ['redfin.com'],
      '.HomeCardContainer, [data-rf-test-id="home-card"], .MapHomeCardReact',
      [{ path: /\/home\/(\d{5,12})/i, prefix: 'home' }]
    ),
    site('Realtor.com', 'realestate', ['realtor.com'],
      '[data-testid="rdc-property-card"], .BasePropertyCard',
      [{ path: /_M(\d{8,14})/i, prefix: 'M' }]
    ),
    site('Trulia', 'realestate', ['trulia.com'],
      '[data-testid="home-card-sale"], [data-testid="home-card-rent"], li[data-testid^="srp-home-card"]',
      [{ path: /--(\d{6,14})$/i, prefix: 'home' }, { path: /\/p\/[^/]+\/[^/]+\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Homes.com', 'realestate', ['homes.com'],
      'li.placard-container, article.for-sale-content-container',
      [{ path: /\/property\/[^/]+\/([a-z0-9]+)/i, prefix: 'p', lower: true }]
    ),
    site('StreetEasy', 'realestate', ['streeteasy.com'],
      'li.searchCardList--listItem, .listingCard',
      [{ path: /\/(?:building|rental|sale)\/([^/?]+)/i, prefix: 'l', lower: true }]
    ),
    site('HotPads', 'realestate', ['hotpads.com'],
      'li.ListingWrapper, .ListingCard',
      [{ path: /\/([^/]+)\/pad/i, prefix: 'pad', lower: true }]
    ),
    site('Zumper', 'realestate', ['zumper.com'],
      '[data-testid="listing-card"], .ListingCard',
      [{ path: /\/(?:apartments-for-rent|apartment-buildings)\/(\d+)/i, prefix: 'l' }]
    ),
    site('PadMapper', 'realestate', ['padmapper.com'],
      '.ListItem_listItem, [data-testid="listing-card"]',
      [{ path: /\/(?:apartments|buildings)\/(\d+|p\d+)/i, prefix: 'l', lower: true }]
    ),
    site('Rent.com / Apartment Guide', 'realestate', ['rent.com', 'apartmentguide.com'],
      '[data-tid="property-card"], article[data-testid*="listing"]',
      [{ path: /-(\d{6,12})$/i, prefix: 'p' }]
    ),
    site('Compass', 'realestate', ['compass.com'],
      '.uc-listingCard, [data-tn="listingCard"]',
      [{ path: /\/listing\/[^/]+\/(\d{10,22})/i, prefix: 'l' }]
    ),
    site('LoopNet', 'realestate', ['loopnet.com'],
      'article.placard, .placard-pseudo',
      [{ path: /\/Listing\/[^/]+\/(\d{6,12})/i, prefix: 'l' }]
    ),
    site('Rightmove', 'realestate', ['rightmove.co.uk'],
      '.l-searchResult, .propertyCard, [data-test^="propertyCard"]',
      [{ path: /\/properties\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('Zoopla', 'realestate', ['zoopla.co.uk'],
      '[data-testid="regular-listings"] > div, [id^="listing_"]',
      [{ path: /\/details\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('OnTheMarket', 'realestate', ['onthemarket.com'],
      'li.otm-PropertyCard, .property-result',
      [{ path: /\/details\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('SpareRoom', 'realestate', ['spareroom.co.uk', 'spareroom.com'],
      'li.listing-result, article.panel-listing-result',
      [{ query: ['flatshare_id'], prefix: 'id' }, { path: /\/(\d{6,10})$/i, prefix: 'id' }]
    ),
    site('Idealista', 'realestate', ['idealista.com', 'idealista.it', 'idealista.pt'],
      'article.item, .items-container > article',
      [{ path: /\/(?:inmueble|immobile|imovel)\/(\d{6,12})/i, prefix: 'p' }]
    ),
    site('ImmobilienScout24', 'realestate', ['immobilienscout24.de'],
      'li.result-list__listing, article[data-obid]',
      [{ path: /\/expose\/(\d{6,12})/i, prefix: 'exp' }]
    ),
    site('SeLoger', 'realestate', ['seloger.com'],
      '[data-testid="sl.explore.card-container"], [data-test="sl.card"]',
      [{ path: /\/(\d{6,12})\.htm/i, prefix: 'p' }]
    ),
    site('Funda', 'realestate', ['funda.nl'],
      '[data-test-id="search-result-item"], .search-result',
      [{ path: /-(\d{6,10})\/?$/i, prefix: 'p' }]
    ),
    site('Realestate.com.au', 'realestate', ['realestate.com.au'],
      'article.residential-card, [data-testid="ResidentialCard"]',
      [{ path: /-(\d{7,12})$/i, prefix: 'p' }]
    ),
    site('Domain', 'realestate', ['domain.com.au'],
      'li[data-testid^="listing-"], [data-testid="listing-card-wrapper"]',
      [{ path: /-(\d{8,14})$/i, prefix: 'p' }]
    ),
    site('Realtor.ca', 'realestate', ['realtor.ca'],
      '.listingCard, .cardCon',
      [{ path: /\/real-estate\/(\d{6,12})\//i, prefix: 'p' }]
    ),
    site('HouseSigma', 'realestate', ['housesigma.com'],
      '.pc-listing-card, .listing-card',
      [{ path: /\/listing\/([a-z0-9]+)/i, prefix: 'l', lower: true }]
    ),
    site('MagicBricks', 'realestate', ['magicbricks.com'],
      '.mb-srp__card, .mb-srp__list',
      [{ query: ['id'], prefix: 'id' }]
    ),
    site('99acres', 'realestate', ['99acres.com'],
      '.tupleNew__tupleWrap, .srpTuple__tupleDetails',
      [{ path: /-spid-([A-Z0-9]+)/i, prefix: 'spid', upper: true }]
    ),
    site('Housing.com', 'realestate', ['housing.com'],
      'article[data-testid="card-container"], [class*="listing-card"]',
      [{ path: /\/(\d{6,12})-/i, prefix: 'p' }]
    ),
    site('NoBroker', 'realestate', ['nobroker.in'],
      'article[id], .nb__2_XSE',
      [{ path: /\/([a-f0-9]{24,36})\/detail/i, prefix: 'p', lower: true }]
    ),
    site('PropertyGuru', 'realestate', ['propertyguru.com.sg', 'propertyguru.com.my'],
      '.listing-card, [data-listing-id]',
      [{ path: /-(\d{6,12})$/i, prefix: 'p' }]
    ),
    site('Bayut', 'realestate', ['bayut.com'],
      'li[role="article"], article[class*="property"]',
      [{ path: /\/details-(\d{6,12})\.html/i, prefix: 'p' }]
    ),

    // =========================================================================
    // 9. TRAVEL, HOTELS & VACATION RENTALS
    // =========================================================================
    site('Airbnb', 'travel', ['airbnb.*'],
      '[itemprop="itemListElement"], [data-testid="card-container"]',
      [{
        path: /\/rooms\/(\d{5,22})/i,
        prefix: 'room',
        clean: (origin, id) => `${origin}/rooms/${id}`
      }]
    ),
    site('Vrbo', 'travel', ['vrbo.com'],
      '[data-stid="lodging-card-responsive"], .HitCollection > div',
      [{ path: /\/(\d{5,12})(?:ha|vb)?(?:\?|$)/i, prefix: 'p' }, { path: /\/p(\d{5,12})/i, prefix: 'p' }]
    ),
    site('Booking.com', 'travel', ['booking.com'],
      '[data-testid="property-card"], .sr_property_block',
      [{ path: /\/hotel\/([a-z]{2}\/[^.?]+)\.html/i, prefix: 'hotel', lower: true }]
    ),
    site('Expedia', 'travel', ['expedia.*'],
      '[data-stid="lodging-card-responsive"], [data-stid="property-listing"]',
      [{ path: /\.h(\d{4,12})\.Hotel-Information/i, prefix: 'h' }]
    ),
    site('Hotels.com', 'travel', ['hotels.com'],
      '[data-stid="lodging-card-responsive"], [data-stid="property-listing"]',
      [{ path: /\/ho(\d{4,12})\//i, prefix: 'ho' }, { path: /\.h(\d{4,12})\.Hotel-Information/i, prefix: 'h' }]
    ),
    site('Agoda', 'travel', ['agoda.com'],
      'li[data-selenium="hotel-item"], .PropertyCard',
      [{ path: /\/([^/]+)\/hotel\/[^/]+\.html/i, prefix: 'hotel', lower: true }]
    ),
    site('TripAdvisor', 'travel', ['tripadvisor.*'],
      '[data-automation="hotel-card"], .listing, [data-test-target="hotels-list"] > div',
      [{ path: /-d(\d{4,12})-/i, prefix: 'd' }]
    ),
    site('Kayak', 'travel', ['kayak.*'],
      '.nrc6, .Base-Results-HorizonResult',
      [{ path: /-h(\d{4,12})/i, prefix: 'h' }]
    ),
    site('Priceline', 'travel', ['priceline.com'],
      '[data-testid="hotel-card"], .hotel-card',
      [{ path: /\/(\d{6,12})$/i, prefix: 'h' }]
    ),
    site('Trip.com', 'travel', ['trip.com'],
      '.list-card-wrapper, .hotel-card',
      [{ path: /\/hotel-detail-(\d+)/i, prefix: 'h' }, { query: ['hotelId'], prefix: 'h' }]
    ),
    site('Hostelworld', 'travel', ['hostelworld.com'],
      '.property-card, [data-testid="property-card"]',
      [{ path: /\/(\d{4,10})$/i, prefix: 'p' }]
    ),
    site('Turo', 'travel', ['turo.com'],
      '[data-testid="SearchResultCard"], .searchResult',
      [{ path: /\/(\d{5,10})$/i, prefix: 'car' }]
    ),

    // =========================================================================
    // 10. AUTOMOTIVE, MOTORCYCLES, RVS & BOATS
    // =========================================================================
    site('Cars.com', 'automotive', ['cars.com'],
      '.vehicle-card, spark-card.vehicle-card',
      [{
        path: /\/vehicledetail\/([a-f0-9-]+)/i,
        lower: true,
        clean: (origin, id) => `${origin}/vehicledetail/${id}/`
      }]
    ),
    site('CarGurus', 'automotive', ['cargurus.com', 'cargurus.ca', 'cargurus.co.uk'],
      '[data-cg-ft="car-blade"], [data-testid="srp-tile"], .car-blade',
      [{
        fn: (urlObj, rootDomain, _host, pathname) => {
          const cgHash = urlObj.hash.match(/listing=(\d+)/);
          const cgParam = urlObj.searchParams.get('listingId') || urlObj.searchParams.get('inventoryListing');
          const cgPath = pathname.match(/\/(?:Cars|details)\/.*?-(\d{6,})/i) || pathname.match(/\/listing\/(\d+)/i);
          const id = (cgHash && cgHash[1]) || cgParam || (cgPath && cgPath[1]);
          if (!id) return null;
          return {
            key: `${rootDomain}:${id}`,
            cleanUrl: `${urlObj.origin}${pathname}${cgHash ? `#listing=${id}` : ''}`
          };
        }
      }]
    ),
    site('AutoTrader', 'automotive', ['autotrader.com', 'autotrader.co.uk', 'autotrader.ca'],
      '[data-cmp="inventoryListing"], .inventory-listing, li.search-page__result, .result-item',
      [{
        fn: (urlObj, rootDomain, _host, pathname) => {
          const atId = urlObj.searchParams.get('listingId')
            || (pathname.match(/\/vehicledetails\/(\d+)/i) || [])[1]
            || (pathname.match(/\/car-details\/(\d+)/i) || [])[1]
            || (pathname.match(/\/a\/[^/]+\/[^/]+\/[^/]+\/(\d+_\d+)/i) || [])[1];
          if (!atId) return null;
          const cleanUrl = rootDomain === 'autotrader.com'
            ? `${urlObj.origin}/cars-for-sale/vehicledetails.xhtml?listingId=${encodeURIComponent(atId)}`
            : `${urlObj.origin}${pathname}`;
          return { key: `${rootDomain}:${atId}`, cleanUrl };
        }
      }]
    ),
    site('Carvana', 'automotive', ['carvana.com'],
      '[data-qa="result-tile"], .result-tile',
      [{ path: /\/vehicle\/(\d{6,12})/i, prefix: 'v' }]
    ),
    site('CarMax', 'automotive', ['carmax.com'],
      'article.car-tile, .scct--car-tile',
      [{ path: /\/car\/(\d{6,10})/i, prefix: 'car' }]
    ),
    site('TrueCar', 'automotive', ['truecar.com'],
      '[data-test="allVehicleListings"] > li, [data-test="usedListing"]',
      [{ path: /\/listing\/([A-HJ-NPR-Z0-9]{17})\//i, prefix: 'vin', upper: true }]
    ),
    site('Edmunds', 'automotive', ['edmunds.com'],
      'li.d-flex.mb-0_75, .usurp-inventory-card',
      [{ path: /\/vin\/([A-HJ-NPR-Z0-9]{17})/i, prefix: 'vin', upper: true }]
    ),
    site('Kelley Blue Book', 'automotive', ['kbb.com'],
      '[data-cmp="inventoryListing"], .inventory-listing',
      [{ query: ['listingId'], prefix: 'l' }]
    ),
    site('Cars & Bids', 'automotive', ['carsandbids.com'],
      'li.auction-item, .auction-item',
      [{ path: /\/auctions\/([a-z0-9]+)\//i, prefix: 'auc', lower: true }]
    ),
    site('Bring a Trailer', 'automotive', ['bringatrailer.com'],
      'a.listing-card, .auctions-item-container',
      [{ path: /\/listing\/([^/?]+)/i, prefix: 'l', lower: true }]
    ),
    site('Hemmings', 'automotive', ['hemmings.com'],
      '.listing-card, [data-testid="classified-card"]',
      [{ path: /\/(\d{6,10})\.html/i, prefix: 'l' }]
    ),
    site('Copart', 'automotive', ['copart.com'],
      'tr[role="row"], .search-result-row',
      [{ path: /\/lot\/(\d{6,12})/i, prefix: 'lot' }]
    ),
    site('Cycle Trader', 'automotive', ['cycletrader.com'],
      '.search-card, .listing-card',
      [{ path: /-(\d{8,14})$/i, prefix: 'l' }]
    ),
    site('RV Trader', 'automotive', ['rvtrader.com'],
      '.search-card, .listing-card',
      [{ path: /-(\d{8,14})$/i, prefix: 'l' }]
    ),
    site('Boat Trader', 'automotive', ['boattrader.com'],
      'li.boat-listing, .boat-card',
      [{ path: /-(\d{6,12})\/?$/i, prefix: 'l' }]
    ),
    site('Mobile.de', 'automotive', ['mobile.de'],
      '.cBox-body--resultitem, article[data-testid="result-listing"]',
      [{ query: ['id'], prefix: 'id' }]
    ),
    site('AutoScout24', 'automotive', ['autoscout24.*'],
      'article.cldt-summary-full-item, article[data-guid]',
      [{ path: /-([a-f0-9-]{36})$/i, prefix: 'id', lower: true }]
    ),
    site('Carsales', 'automotive', ['carsales.com.au'],
      '.listing-item, [data-webm-make]',
      [{ path: /\/(SSE-AD-\d+|OAG-AD-\d+)/i, prefix: 'ad', upper: true }]
    ),
    site('CarDekho / CarWale', 'automotive', ['cardekho.com', 'carwale.com'],
      '.gsc_col-xs-12.gsc_col-sm-6, .o-cpnuEd',
      [{ path: /-(\d{5,10})\.htm/i, prefix: 'car' }]
    ),
    site('Cars24 / Spinny', 'automotive', ['cars24.com', 'spinny.com'],
      '[class*="CarCard"], .styles__carCard',
      [{ path: /-(\d{7,12})\/?$/i, prefix: 'car' }]
    ),
    site('AutoZone', 'automotive', ['autozone.com'],
      '[data-testid="product-tile"], li[class*="shelf-item"]',
      [{ path: /\/(\d{5,10})_0_0/i, prefix: 'sku' }]
    ),
    site('Tire Rack', 'automotive', ['tirerack.com'],
      '.tire-card, .product-tile',
      [{ query: ['partnum'], prefix: 'pn' }]
    ),
    site('RevZilla', 'automotive', ['revzilla.com'],
      '.product-tile, .product-index-results__item',
      [{ path: /\/motorcycle\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),

    // =========================================================================
    // 11. JOBS & CAREERS
    // =========================================================================
    site('Indeed', 'jobs', ['indeed.*'],
      '.job_seen_beacon, li.css-5lfssm, .resultContent',
      [{
        query: ['jk', 'vjk'],
        prefix: 'jk',
        clean: (origin, id) => `${origin}/viewjob?jk=${encodeURIComponent(id)}`
      }]
    ),
    site('LinkedIn Jobs', 'jobs', ['linkedin.com'],
      '.jobs-search-results__list-item, li[data-occludable-job-id], .base-card',
      [{
        path: /\/jobs\/view\/(\d+)/,
        prefix: 'job',
        clean: (_origin, id) => `https://www.linkedin.com/jobs/view/${id}/`
      }, {
        query: ['currentJobId'],
        prefix: 'job',
        clean: (_origin, id) => `https://www.linkedin.com/jobs/view/${id}/`
      }]
    ),
    site('Glassdoor', 'jobs', ['glassdoor.*'],
      'li[data-test="jobListing"], .JobsList_jobListItem__wjTHv',
      [{ query: ['jobListingId', 'jl'], prefix: 'jl' }, { path: /JL(\d{7,14})\.htm/i, prefix: 'jl' }]
    ),
    site('ZipRecruiter', 'jobs', ['ziprecruiter.com', 'ziprecruiter.co.uk'],
      'article.job_result, [data-testid="job-card"]',
      [{ query: ['jid', 'lk'], prefix: 'jid' }]
    ),
    site('Monster', 'jobs', ['monster.com', 'monster.co.uk'],
      'article[data-testid="svx_jobCard"], .job-cardstyle__JobCardComponent',
      [{ path: /--([a-f0-9-]{20,40})$/i, prefix: 'job', lower: true }]
    ),
    site('Dice', 'jobs', ['dice.com'],
      'dhi-search-card, [data-cy="card"]',
      [{ path: /\/job-detail\/([a-f0-9-]+)/i, prefix: 'job', lower: true }]
    ),
    site('SimplyHired', 'jobs', ['simplyhired.com'],
      'li[data-testid="searchSerpJob"], article.SerpJob',
      [{ path: /\/job\/([a-zA-Z0-9_-]{8,})/i, prefix: 'job' }]
    ),
    site('Wellfound', 'jobs', ['wellfound.com'],
      '[data-test="JobSearchResult"], .styles_jobListing',
      [{ path: /\/jobs\/(\d+)/i, prefix: 'job' }, { query: ['job_listing_id'], prefix: 'job' }]
    ),
    site('Built In', 'jobs', ['builtin.com'],
      '[data-id="job-card"], .job-bounded-responsive',
      [{ path: /\/job\/[^/]+\/(\d{5,10})/i, prefix: 'job' }]
    ),
    site('Greenhouse Boards', 'jobs', ['boards.greenhouse.io', 'job-boards.greenhouse.io'],
      '.opening, tr.job-post',
      [{ path: /\/jobs\/(\d+)/i, prefix: 'job' }]
    ),
    site('Lever Jobs', 'jobs', ['jobs.lever.co'],
      '.posting',
      [{ path: /\/([a-f0-9-]{36})$/i, prefix: 'job', lower: true }]
    ),
    site('Naukri', 'jobs', ['naukri.com'],
      '.srp-jobtuple-wrapper, article.jobTuple',
      [{ path: /-(\d{10,16})$/i, prefix: 'job' }]
    ),
    site('Seek', 'jobs', ['seek.com.au', 'seek.co.nz'],
      'article[data-testid="job-card"], article[data-card-type="JobCard"]',
      [{ path: /\/job\/(\d{6,12})/i, prefix: 'job' }]
    ),
    site('Reed', 'jobs', ['reed.co.uk'],
      'article[data-qa="job-card"], article.job-result-card',
      [{ path: /\/(\d{6,10})$/i, prefix: 'job' }]
    ),
    site('Totaljobs', 'jobs', ['totaljobs.com'],
      'article[data-testid="job-item"], .job',
      [{ path: /-job(\d{6,12})/i, prefix: 'job' }]
    ),
    site('StepStone', 'jobs', ['stepstone.de', 'stepstone.at'],
      'article[data-testid="job-item"]',
      [{ path: /--(\d{6,12})-inline\.html/i, prefix: 'job' }]
    ),
    site('RemoteOK', 'jobs', ['remoteok.com'],
      'tr.job',
      [{ path: /-(\d{5,10})$/i, prefix: 'job' }]
    ),
    site('We Work Remotely', 'jobs', ['weworkremotely.com'],
      'section.jobs li:not(.view-all)',
      [{ path: /\/remote-jobs\/([^/?]+)/i, prefix: 'job', lower: true }]
    ),
    site('Upwork', 'jobs', ['upwork.com'],
      'article[data-test="JobTile"], section.air3-card-section',
      [{ path: /\/jobs\/[^/]*_(~[a-z0-9]+)/i, prefix: 'job', lower: true }]
    ),
    site('Fiverr', 'jobs', ['fiverr.com'],
      '.gig-card-layout, .basic-gig-card',
      [{ path: /^\/(?!categories\/|search\/|gigs\/)([^/]+\/[^/?]+)$/i, prefix: 'gig', lower: true }]
    ),

    // =========================================================================
    // 12. BOOKS, GAMES, TICKETS & COLLECTIBLES
    // =========================================================================
    site('Steam', 'media', ['store.steampowered.com'],
      'a.search_result_row, .tab_item, .salepreviewwidgets_SaleItemBrowserRow',
      [{
        fn: (_urlObj, _rootDomain, _host, pathname) => {
          const m = pathname.match(/\/(app|sub|bundle)\/(\d+)/i);
          if (!m) return null;
          const kind = m[1].toLowerCase();
          return { key: `steampowered.com:${kind}:${m[2]}`, cleanUrl: `https://store.steampowered.com/${kind}/${m[2]}/` };
        }
      }]
    ),
    site('GOG', 'media', ['gog.com'],
      'product-tile, .product-tile',
      [{ path: /\/game\/([^/?]+)/i, prefix: 'game', lower: true }]
    ),
    site('Epic Games Store', 'media', ['store.epicgames.com'],
      'li[class*="css-"] [data-testid="offer-card"], [data-component="BrowseGrid"] li',
      [{ path: /\/p\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Humble Bundle', 'media', ['humblebundle.com'],
      '.entity-block-container, .js-tile',
      [{ path: /\/store\/([^/?]+)/i, prefix: 'store', lower: true }]
    ),
    site('GameStop', 'media', ['gamestop.com'],
      '.product-grid-tile-wrapper, .product-tile',
      [{ path: /\/(\d{6,10})\.html/i, prefix: 'p' }]
    ),
    site('Nintendo Store', 'media', ['nintendo.com'],
      '[class*="BasicTilestyles"], .product-tile',
      [{ path: /\/store\/products\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('PlayStation Store', 'media', ['store.playstation.com'],
      'li[class*="psw-l-w-1"], .ems-sdk-product-tile',
      [{ path: /\/(?:product|concept)\/([^/?]+)/i, prefix: 'p' }]
    ),
    site('Barnes & Noble', 'media', ['barnesandnoble.com'],
      '.product-shelf-tile, .product-info-view',
      [{ query: ['ean'], prefix: 'ean' }, { path: /\/(\d{10,13})$/i, prefix: 'ean' }]
    ),
    site('Bookshop.org', 'media', ['bookshop.org'],
      '.booklist-book, .product-card',
      [{ path: /\/(\d{10,13})$/i, prefix: 'isbn' }]
    ),
    site('Waterstones', 'media', ['waterstones.com'],
      '.book-preview, .search-result-tab',
      [{ path: /\/(\d{10,13})$/i, prefix: 'isbn' }]
    ),
    site('Indigo', 'media', ['indigo.ca'],
      '.product-tile, [data-testid="product-card"]',
      [{ path: /\/(\d{10,13})\.html/i, prefix: 'isbn' }]
    ),
    site('AbeBooks', 'media', ['abebooks.com', 'abebooks.co.uk'],
      'li[data-cy="listing-item"], .result-item',
      [{ path: /\/(\d{8,14})\/bd/i, prefix: 'bd' }]
    ),
    site('ThriftBooks', 'media', ['thriftbooks.com'],
      '.AllEditionsItem-tile, .SearchResultListItem',
      [{ path: /\/w\/[^/]+\/(\d+)\//i, prefix: 'w' }]
    ),
    site('Goodreads', 'media', ['goodreads.com'],
      'tr[itemtype*="schema.org/Book"], .bookalike',
      [{ path: /\/book\/show\/(\d+)/i, prefix: 'book' }]
    ),
    site('Discogs', 'media', ['discogs.com'],
      '.card, tr.shortcut_navigable',
      [{ path: /\/(release|master|sell\/item)\/(\d+)/i, prefix: 'item' }]
    ),
    site('TCGplayer', 'media', ['tcgplayer.com'],
      '.search-result, .product-card',
      [{ path: /\/product\/(\d+)/i, prefix: 'p' }]
    ),
    site('Cardmarket', 'media', ['cardmarket.com'],
      '.table-body .row, .product-row',
      [{ path: /\/Products\/[^/]+\/[^/]+\/([^/?]+)/i, prefix: 'p', lower: true }]
    ),
    site('Ticketmaster', 'media', ['ticketmaster.*', 'livenation.com'],
      'li[data-testid="eventListItem"], .event-tile',
      [{ path: /\/event\/([A-Z0-9]{10,24})/i, prefix: 'ev', upper: true }]
    ),
    site('StubHub', 'media', ['stubhub.com'],
      '[data-testid="event-card"], .EventItem',
      [{ path: /\/event\/(\d+)/i, prefix: 'ev' }]
    ),
    site('SeatGeek', 'media', ['seatgeek.com'],
      '[data-testid="event-item"], .EventRow',
      [{ path: /\/(\d{6,12})$/i, prefix: 'ev' }]
    ),
    site('Vivid Seats', 'media', ['vividseats.com'],
      '[data-testid="production-listing"], .event-row',
      [{ path: /\/production\/(\d+)/i, prefix: 'ev' }]
    ),
    site('Eventbrite', 'media', ['eventbrite.com', 'eventbrite.co.uk'],
      '.discover-search-desktop-card, .eds-event-card-content',
      [{ path: /-(\d{9,15})$/i, prefix: 'ev' }]
    ),
    site('Envato / ThemeForest', 'media', ['themeforest.net', 'codecanyon.net'],
      '.shared-item_cards-card_component__root, li.item-card',
      [{ path: /\/(\d{6,10})$/i, prefix: 'item' }]
    )
  ];

  // ===========================================================================
  // PLATFORM ADAPTERS (cover 100,000+ independent e-commerce & listing stores)
  // ===========================================================================
  const PLATFORM_ADAPTERS = [
    {
      id: 'shopify',
      name: 'Shopify Storefronts',
      cards: [
        '.product-card',
        '.product-card-wrapper',
        '.card-wrapper.product-card-wrapper',
        '.grid-product',
        '.product-grid-item',
        'product-card',
        '.boost-pfs-filter-product-item',
        '.spf-product-card'
      ].join(', '),
      normalize(urlObj, rootDomain, host, pathname) {
        // Canonicalize /collections/<collection>/products/<handle> -> /products/<handle>
        const m = pathname.match(/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/collections\/[^/]+\/products\/([^/?#]+)/i);
        if (m) {
          const handle = m[1].toLowerCase();
          return {
            key: `${host}/products/${handle}`,
            cleanUrl: `${urlObj.origin}/products/${handle}`,
            domain: rootDomain,
            host
          };
        }
        return null;
      }
    },
    {
      id: 'woocommerce',
      name: 'WooCommerce Storefronts',
      cards: 'ul.products > li.product, .wc-block-grid__product, li.type-product'
    },
    {
      id: 'magento',
      name: 'Magento / Adobe Commerce',
      cards: 'ol.products > li.product-item, .product-items > .product-item'
    },
    {
      id: 'bigcommerce',
      name: 'BigCommerce',
      cards: 'ul.productGrid > li.product, article.card[data-entity-id]'
    },
    {
      id: 'sfcc',
      name: 'Salesforce Commerce Cloud',
      cards: '.product-tile[data-pid], .grid-tile .product-tile'
    },
    {
      id: 'prestashop',
      name: 'PrestaShop',
      cards: 'article.product-miniature, .js-product-miniature'
    },
    {
      id: 'wix',
      name: 'Wix Stores',
      cards: '[data-hook="product-list-grid-item"], li[data-hook="product-item-root"]'
    },
    {
      id: 'squarespace',
      name: 'Squarespace Commerce',
      cards: '.grid-item.hentry, .ProductList-item'
    },
    {
      id: 'schema_org',
      name: 'Schema.org Structured Listings',
      cards: [
        '[itemtype*="schema.org/Product"]',
        '[itemtype*="schema.org/JobPosting"]',
        '[itemtype*="schema.org/Vehicle"]',
        '[itemtype*="schema.org/RealEstateListing"]',
        '[itemtype*="schema.org/Accommodation"]'
      ].join(', ')
    }
  ];

  // Build O(1) lookup indexes
  const EXACT_MAP = new Map();
  const WILDCARD_MAP = new Map();

  for (const s of SITES) {
    for (const d of s.domains) {
      const clean = d.toLowerCase();
      if (clean.endsWith('.*')) {
        const prefix = clean.slice(0, -2);
        WILDCARD_MAP.set(prefix, s);
      } else {
        EXACT_MAP.set(clean, s);
      }
    }
  }

  function findSiteProfile(hostname, rootDomain) {
    const cleanHost = String(hostname || '').toLowerCase().replace(/^www\./, '');
    const cleanRoot = String(rootDomain || '').toLowerCase().replace(/^www\./, '');

    if (cleanHost && EXACT_MAP.has(cleanHost)) {
      return EXACT_MAP.get(cleanHost);
    }
    if (cleanRoot && EXACT_MAP.has(cleanRoot)) {
      return EXACT_MAP.get(cleanRoot);
    }
    if (cleanRoot) {
      const firstLabel = cleanRoot.split('.')[0];
      if (firstLabel && WILDCARD_MAP.has(firstLabel)) {
        return WILDCARD_MAP.get(firstLabel);
      }
    }
    return null;
  }

  function applyRule(rule, urlObj, rootDomain, host, pathname) {
    if (!rule) return null;

    if (typeof rule.fn === 'function') {
      const res = rule.fn(urlObj, rootDomain, host, pathname);
      if (res && res.key) {
        return {
          key: res.key,
          cleanUrl: res.cleanUrl || `${urlObj.origin}${pathname}`,
          domain: rootDomain,
          host
        };
      }
      return null;
    }

    let rawId = null;
    let matchObj = null;

    if (rule.path) {
      matchObj = pathname.match(rule.path);
      if (matchObj) {
        // Use last captured group if multiple, or group 1
        rawId = matchObj.length > 2 ? matchObj.slice(1).filter(Boolean).join(':') : matchObj[1];
      }
    } else if (rule.query) {
      for (const qKey of rule.query) {
        const val = urlObj.searchParams.get(qKey);
        if (val) {
          rawId = val;
          break;
        }
      }
    } else if (rule.hash) {
      matchObj = urlObj.hash.match(rule.hash);
      if (matchObj && matchObj[1]) {
        rawId = matchObj[1];
      }
    }

    if (!rawId) return null;
    let id = String(rawId).trim();
    if (!id) return null;
    if (rule.upper) id = id.toUpperCase();
    if (rule.lower) id = id.toLowerCase();

    const key = rule.prefix ? `${rootDomain}:${rule.prefix}:${id}` : `${rootDomain}:${id}`;
    const cleanUrl = typeof rule.clean === 'function'
      ? rule.clean(urlObj.origin, id, pathname, matchObj || urlObj)
      : `${urlObj.origin}${pathname}`;

    return {
      key,
      cleanUrl,
      domain: rootDomain,
      host
    };
  }

  function normalizeWithSite(urlObj, rootDomain, host, pathname) {
    const profile = findSiteProfile(host, rootDomain);
    if (profile && profile.rules && profile.rules.length > 0) {
      for (const rule of profile.rules) {
        const matched = applyRule(rule, urlObj, rootDomain, host, pathname);
        if (matched) {
          matched.siteName = profile.name;
          matched.category = profile.category;
          return matched;
        }
      }
    }

    // Try platform-level URL normalizers (e.g. Shopify /collections/.../products/<handle>)
    for (const adapter of PLATFORM_ADAPTERS) {
      if (typeof adapter.normalize === 'function') {
        const matched = adapter.normalize(urlObj, rootDomain, host, pathname);
        if (matched) {
          matched.platform = adapter.id;
          return matched;
        }
      }
    }

    return null;
  }

  function getCardSelectorsForDomain(hostname, rootDomain) {
    const siteProfile = findSiteProfile(hostname, rootDomain);
    const platformSelectors = PLATFORM_ADAPTERS.map((p) => p.cards).filter(Boolean);
    return {
      site: siteProfile,
      siteSelector: (siteProfile && siteProfile.cards) || '',
      platformSelectors
    };
  }

  function getStats() {
    const byCategory = {};
    let totalDomains = 0;
    for (const s of SITES) {
      byCategory[s.category] = (byCategory[s.category] || 0) + 1;
      totalDomains += s.domains.length;
    }
    return {
      totalSites: SITES.length,
      totalDomains,
      totalPlatforms: PLATFORM_ADAPTERS.length,
      categories: CATEGORIES,
      byCategory
    };
  }

  return {
    CATEGORIES,
    SEL,
    SITES,
    PLATFORM_ADAPTERS,
    findSiteProfile,
    normalizeWithSite,
    getCardSelectorsForDomain,
    getStats
  };
});
