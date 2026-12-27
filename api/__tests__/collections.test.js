import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = join(root, 'site');

const CURATED = [
  ['cozy-warm-minimalism', 'Warm Minimalism & Coffee Table Goods'],
  ['literary-and-desk', 'Reading Nook & Desk Companions'],
  ['kitchen-and-hosting', 'Kitchen, Tea & Hosting Table'],
  ['stickers-and-caps', 'Stickers & Embroidered Dad Hats'],
];

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function jsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  return blocks.map((match) => JSON.parse(match[1]));
}

describe('curated collections', () => {
  it('publishes an index and four collection pages with structured data', () => {
    const index = read('site/collections/index.html');
    const indexLd = jsonLd(index);
    assert.ok(indexLd.some((node) => node['@type'] === 'CollectionPage'));
    assert.ok(indexLd.some((node) => node['@type'] === 'BreadcrumbList'));
    assert.match(index, /Four groups from the shop/);
    assert.doesNotMatch(index, /data-add-bag/);
    assert.doesNotMatch(index, /Printful/i);
    assert.doesNotMatch(index, /Arabic-inspired|Arabic-only|crescent/i);
    assert.doesNotMatch(index, /CHECKOUT_ENABLED" content="true"|data-checkout-enabled="true"/);

    for (const [slug, title] of CURATED) {
      const html = read(`site/collections/${slug}/index.html`);
      const data = jsonLd(html);
      const page = data.find((node) => node['@type'] === 'CollectionPage');
      const crumbs = data.find((node) => node['@type'] === 'BreadcrumbList');
      assert.ok(page, slug);
      assert.equal(page.name, title);
      assert.equal(page.url, `https://habibicraftsco.com/collections/${slug}/`);
      assert.equal(page.mainEntity['@type'], 'ItemList');
      assert.ok(page.mainEntity.itemListElement.length > 0, slug);
      assert.ok(crumbs, slug);
      assert.equal(crumbs.itemListElement[0].name, 'Home');
      assert.equal(crumbs.itemListElement[1].name, 'Collections');
      assert.equal(crumbs.itemListElement[2].name, title);
      assert.match(html, /<h2 id="in-collection-heading">In the collection<\/h2>/);
      assert.doesNotMatch(html, /<p class="status-line">In the collection<\/p>/);
      assert.match(html, /href="\/product-[a-z0-9-]+\.html"/);
      assert.doesNotMatch(html, /data-add-bag/);
      assert.doesNotMatch(html, /schema\.org\/InStock/);
      assert.doesNotMatch(html, /Printful/i);
      assert.doesNotMatch(html, /Arabic-inspired|Arabic-only/i);
    }
  });

  it('keeps sticker and hat prices on the live cents', () => {
    const caps = read('site/collections/stickers-and-caps/index.html');
    assert.match(caps, /\$5\.99/);
    assert.match(caps, /\$29\.99/);
    assert.doesNotMatch(caps, /\$6(?!\.)/);
    assert.doesNotMatch(caps, /\$30(?!\.)/);
    assert.doesNotMatch(read('site/collections/cozy-warm-minimalism/index.html'), /data-add-bag/);
  });

  it('lists the collection URLs in the sitemap and leaves thin type pages out', () => {
    const sitemap = read('site/sitemap.xml');
    assert.match(sitemap, /<loc>https:\/\/habibicraftsco\.com\/collections\/<\/loc>/);
    for (const [slug] of CURATED) {
      assert.match(sitemap, new RegExp(`<loc>https://habibicraftsco\\.com/collections/${slug}/</loc>`));
    }
    for (const name of ['hoodies.html', 'sweatshirts.html', 'beanies.html', 'coasters.html', 'journals.html', 'aprons.html']) {
      assert.equal(sitemap.includes(name), false, name);
    }
  });

  it('loads a real mockup on every collection card', () => {
    const pages = [
      'site/collections/index.html',
      ...CURATED.map(([slug]) => `site/collections/${slug}/index.html`),
    ];
    for (const rel of pages) {
      const html = read(rel);
      const imgs = [...html.matchAll(/<(?:a class="product-card"|a class="collection-card")[\s\S]*?<img class="mockup" src="([^"]+)"[^>]*>/g)];
      assert.ok(imgs.length > 0, rel);
      for (const match of imgs) {
        const src = match[1];
        assert.match(src, /^\/assets\/mockups\/[a-z0-9-]+\.png\?v=\d+$/, `${rel} ${src}`);
        assert.equal(match[0].includes('loading="lazy"'), false, `${rel} ${src}`);
        assert.match(match[0], /loading="eager"/);
        const file = src.slice(1).split('?')[0];
        assert.equal(existsSync(join(root, 'site', file)), true, file);
      }
    }
  });

  it('filters the shop by live type counts', () => {
    const hidden = new Set([
      'cool-grandma',
      'cookie-swap-club',
      'yalla-bye',
      'babys-first-christmas',
      'dog-dad-hat',
      'dog-mom-hat',
    ]);
    const catalog = JSON.parse(read('site/product-catalog.json')).filter((product) => !hidden.has(product.slug));
    const counts = {};
    for (const product of catalog) counts[product.category] = (counts[product.category] || 0) + 1;
    const shop = read('site/shop.html');
    const pills = [
      ['all', 'All', catalog.length],
      ['mugs', 'Mugs', counts.mugs],
      ['tees', 'Tees', counts.tees],
      ['totes', 'Totes', counts.totes],
      ['baby', 'Onesies', counts.baby],
      ['prints', 'Prints', counts.prints],
      ['stickers', 'Stickers', counts.stickers],
      ['hats', 'Hats', counts.hats],
    ];
    for (const [key, label, count] of pills) {
      assert.match(
        shop,
        new RegExp(`data-filter="${key}"[^>]*>${label} <span class="filter-count">${count}</span>`),
        key,
      );
    }
    assert.doesNotMatch(shop, /data-filter="hoodies"/);
    assert.doesNotMatch(shop, /id="hoodies"/);
    assert.doesNotMatch(shop, /We're working on sweatshirts/);
    assert.match(read('site/index.html'), /href="collections\/cozy-warm-minimalism\/"/);
    assert.match(read('site/public-config.js'), /CHECKOUT_ENABLED:\s*false/);
  });
});
