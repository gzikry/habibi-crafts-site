import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('storefront UI and usability', () => {
  it('keeps mobile product thumbnails in a row under the photo', () => {
    const css = read('site/styles.css');
    const galleryMobile = css.match(/@media\(max-width:900px\)\{\s*\.product-page\{[\s\S]*?\n\}/);
    assert.ok(galleryMobile, 'product gallery mobile rules');
    assert.match(galleryMobile[0], /\.shot-switch\{[^}]*position:static/);
    assert.doesNotMatch(galleryMobile[0], /\.shot-switch\{[^}]*position:absolute/);
    assert.match(galleryMobile[0], /\.shot-thumb\{[^}]*min-width:44px/);
    assert.match(galleryMobile[0], /\.shot-thumb\{[^}]*min-height:44px/);
    assert.match(galleryMobile[0], /flex-direction:row/);
    assert.match(galleryMobile[0], /justify-content:flex-start/);
    assert.doesNotMatch(css, /\.product-media-col:has\(\.spin-controls\) \.shot-switch\{bottom:/);
    const tee = read('site/product-khalas-habibi.html');
    assert.match(tee, /<fieldset class="shot-switch">/);
    assert.match(tee, /alt="Khalas Habibi"/);
    assert.match(tee, /alt="Khalas Habibi tee, worn"/);
  });

  it('drops the repeated collection card line and keeps the section heading', () => {
    const pages = [
      'site/collections/cozy-warm-minimalism/index.html',
      'site/collections/literary-and-desk/index.html',
      'site/collections/kitchen-and-hosting/index.html',
      'site/collections/stickers-and-caps/index.html',
    ];
    for (const rel of pages) {
      const html = read(rel);
      assert.match(html, /<h2 id="in-collection-heading">In the collection<\/h2>/, rel);
      assert.doesNotMatch(html, /<p class="status-line">In the collection<\/p>/, rel);
      assert.match(html, /<div class="product-type">/, rel);
      assert.match(html, /<span class="price">/, rel);
    }
    assert.match(read('site/collections/index.html'), /in the collection/);
  });

  it('uses Totes and Hats on shop filter chips', () => {
    const shop = read('site/shop.html');
    assert.match(shop, /data-filter="totes"[^>]*>Totes <span class="filter-count">/);
    assert.match(shop, /data-filter="hats"[^>]*>Hats <span class="filter-count">/);
    assert.doesNotMatch(shop, /Tote Bags/);
    assert.doesNotMatch(shop, /Embroidered Hats/);
    assert.match(shop, /href="totes.html"/);
    assert.match(shop, /href="hats.html"/);
  });
});
