import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APPAREL = new Set(['tees', 'hats', 'baby']);
const AWAITING_PHOTO = [
  'babys-first-christmas',
  'cookie-swap-club',
  'cool-grandma',
  'dog-dad-hat',
  'dog-mom-hat',
  'yalla-bye',
];
const LISTING_PAGES = [
  'site/shop.html',
  'site/index.html',
  'site/tees.html',
  'site/hats.html',
  'site/onesies.html',
  'site/collections/index.html',
  'site/collections/cozy-warm-minimalism/index.html',
  'site/collections/literary-and-desk/index.html',
  'site/collections/kitchen-and-hosting/index.html',
  'site/collections/stickers-and-caps/index.html',
];
const ON_MODEL_V = '2';
const ON_MODEL_V_OVERRIDE = {
  'habibi-crafts-hat': '5',
  'leaf-season-hat': '3',
  'make-something-hat': '3',
  'khalas-habibi': '3',
  'ya-habayeb': '3',
  'warm-embrace': '4',
  'garden-gate': '3',
  'amoura': '3',
  'ya-teta': '3',
};
const PHRASE = {
  tees: 'tee, worn',
  hats: 'hat, worn',
  baby: 'onesie, worn',
};
const CARD_PAGE = {
  tees: 'tees.html',
  hats: 'hats.html',
  baby: 'onesies.html',
  totes: 'totes.html',
};

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function esc(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function heroSrc(html) {
  const spin = html.match(/data-spin-image[^>]*\ssrc="([^"]+)"/);
  if (spin) return spin[1];
  const gallery = html.match(/class="product-gallery"[^>]*>\s*<img[^>]*\ssrc="([^"]+)"/);
  assert.ok(gallery, 'product page has a hero image');
  return gallery[1];
}

function cardSrc(html, slug) {
  const card = html.match(new RegExp(`href="product-${slug}\\.html"[\\s\\S]*?<img[^>]*\\ssrc="([^"]+)"`));
  assert.ok(card, `card for ${slug}`);
  return card[1];
}

const catalog = JSON.parse(read('site/product-catalog.json'));
const shop = read('site/shop.html');
const home = read('site/index.html');
const sitemap = read('site/sitemap.xml');

function isClosedNoindexUnlisted(product) {
  if (product.purchasable !== false || product.closed_purchasable !== false) return false;
  const html = read(`site/product-${product.slug}.html`);
  if (!/name="robots" content="[^"]*noindex/.test(html)) return false;
  return !sitemap.includes(`/product-${product.slug}.html`);
}

const MOCKUP_ONLY = new Set(
  catalog
    .filter((product) => APPAREL.has(product.category) && isClosedNoindexUnlisted(product))
    .map((product) => product.slug)
);

describe('apparel PDPs show an on-model photo second', () => {
  for (const product of catalog) {
    if (!APPAREL.has(product.category)) continue;
    if (MOCKUP_ONLY.has(product.slug)) {
      it(`${product.slug} stays on the mockup until there is a worn photo`, () => {
        assert.equal(existsSync(join(root, `site/assets/on-model/${product.slug}.jpg`)), false);
        assert.doesNotMatch(read(`site/product-${product.slug}.html`), /shot-photo/);
        assert.doesNotMatch(read(`site/product-${product.slug}.html`), /Printful/i);
      });
    } else {
    it(`${product.slug} has an on-model shot after the product image`, () => {
      const file = `site/assets/on-model/${product.slug}.jpg`;
      assert.equal(existsSync(join(root, file)), true, file);
      assert.equal(existsSync(join(root, `site/assets/on-model/${product.slug}.png`)), false);
      const html = read(`site/product-${product.slug}.html`);
      const hero = heroSrc(html);
      const photo = html.match(/<img class="shot-photo" src="([^"]+)" alt="([^"]+)" width="800" height="800" loading="lazy" decoding="async">/);
      assert.ok(photo, 'on-model image');
      assert.equal(html.indexOf(hero) < html.indexOf(photo[0]), true);
      assert.doesNotMatch(hero, /on-model/);
      const version = ON_MODEL_V_OVERRIDE[product.slug] ?? ON_MODEL_V;
      assert.equal(photo[1], `assets/on-model/${product.slug}.jpg?v=${version}`);
      assert.equal(photo[2], esc(`${product.name} ${PHRASE[product.category]}`));
      assert.doesNotMatch(photo[2], /Printful/i);
      assert.match(html, /<fieldset class="shot-switch">\s*<legend class="sr-only">Product photos<\/legend>/);
    });
    }

    if (!MOCKUP_ONLY.has(product.slug)) {
    it(`${product.slug} cards keep the transparent product shot`, () => {
      for (const page of ['site/shop.html', `site/${CARD_PAGE[product.category]}`]) {
        const src = cardSrc(page === 'site/shop.html' ? shop : read(page), product.slug);
        assert.match(src, new RegExp(`assets/mockups/${product.slug}\\.png`));
        assert.doesNotMatch(src, /on-model/);
      }
    });
    }
  }

  it('exempts only closed noindex wearables that are out of the sitemap and the grids', () => {
    assert.deepEqual([...MOCKUP_ONLY].sort(), AWAITING_PHOTO);
    for (const slug of MOCKUP_ONLY) {
      const product = catalog.find((entry) => entry.slug === slug);
      assert.equal(isClosedNoindexUnlisted(product), true, slug);
      assert.match(read(`site/product-${slug}.html`), /name="robots" content="noindex/);
      assert.equal(sitemap.includes(`/product-${slug}.html`), false, slug);
      for (const page of LISTING_PAGES) {
        assert.equal(read(page).includes(`product-${slug}.html`), false, `${slug} on ${page}`);
      }
    }
    for (const product of catalog) {
      if (!APPAREL.has(product.category) || MOCKUP_ONLY.has(product.slug)) continue;
      assert.equal(isClosedNoindexUnlisted(product), false, product.slug);
      assert.equal(sitemap.includes(`/product-${product.slug}.html`), true, product.slug);
    }
  });

  it('home grid and hero do not use an on-model photo', () => {
    assert.doesNotMatch(home, /assets\/on-model\//);
  });

  it('mugs, prints, and stickers have no on-model shot', () => {
    for (const product of catalog) {
      if (APPAREL.has(product.category) || product.category === 'totes') continue;
      assert.doesNotMatch(read(`site/product-${product.slug}.html`), /assets\/on-model\//);
    }
  });
});

describe('tote PDPs show only the product shot', () => {
  const toteSlugs = catalog.filter((product) => product.category === 'totes').map((product) => product.slug);

  for (const product of catalog) {
    if (product.category !== 'totes') continue;

    it(`${product.slug} has no on-model photo`, () => {
      const html = read(`site/product-${product.slug}.html`);
      assert.equal(html.includes('assets/on-model/'), false);
      assert.equal(html.includes('shot-switch'), false);
      assert.equal(html.includes('shot-photo'), false);
      assert.equal(existsSync(join(root, `site/assets/on-model/${product.slug}.jpg`)), false);
    });

    it(`${product.slug} cards keep the transparent product shot`, () => {
      for (const page of ['site/shop.html', `site/${CARD_PAGE[product.category]}`]) {
        const src = cardSrc(page === 'site/shop.html' ? shop : read(page), product.slug);
        assert.match(src, new RegExp(`assets/mockups/${product.slug}\\.png`));
        assert.doesNotMatch(src, /on-model/);
      }
    });
  }

  it('on-model directory has no tote files', () => {
    const names = readdirSync(join(root, 'site/assets/on-model'));
    for (const slug of toteSlugs) {
      assert.equal(names.includes(`${slug}.jpg`), false, slug);
    }
  });
});
