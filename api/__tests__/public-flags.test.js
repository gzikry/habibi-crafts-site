import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('public flags stay off and invent no secrets', () => {
  it('public-config defaults checkout and ads off with an empty publisher id', () => {
    const source = read('site/public-config.js');
    assert.match(source, /CHECKOUT_ENABLED:\s*false/);
    assert.match(source, /HABIBI_CHECKOUT_ENABLED\s*=\s*false/);
    assert.match(source, /ADSENSE_ENABLED:\s*false/);
    assert.match(source, /ADSENSE_PUBLISHER_ID:\s*''/);
    assert.doesNotMatch(source, /ca-pub-\d/);
    assert.doesNotMatch(source, /sk_live_|sk_test_|pk_live_|whsec_/);
  });

  it('ads.txt is a comment placeholder without a publisher id', () => {
    const ads = read('site/ads.txt');
    assert.match(ads, /placeholder/i);
    assert.doesNotMatch(ads, /pub-\d{10,}/);
    assert.doesNotMatch(ads, /ca-pub-\d/);
  });

  it('analytics.js only loads AdSense when both the flag and publisher id are set', () => {
    const source = read('site/analytics.js');
    assert.match(source, /ADSENSE_ENABLED/);
    assert.match(source, /ADSENSE_PUBLISHER_ID/);
    assert.match(source, /pagead2\.googlesyndication\.com/);
    assert.doesNotMatch(source, /ca-pub-\d{10,}/);
  });

  it('.env.example lists every production variable and commits no secrets', () => {
    const example = read('.env.example');
    for (const key of [
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'STRIPE_PUBLISHABLE_KEY',
      'PRINTFUL_API_TOKEN',
      'PRINTFUL_STORE_ID=18687336',
      'ADSENSE_PUBLISHER_ID',
      'CHECKOUT_ENABLED=false',
      'ADSENSE_ENABLED=false'
    ]) {
      assert.match(example, new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
    assert.doesNotMatch(example, /sk_live_|pk_live_|whsec_[A-Za-z0-9]|ca-pub-\d/);
  });

  it('customer-facing html does not name Printful', () => {
    const privacy = read('site/privacy.html');
    const faq = read('site/faq.html');
    const index = read('site/index.html');
    assert.doesNotMatch(privacy, /Printful/i);
    assert.doesNotMatch(faq, /Printful/i);
    assert.doesNotMatch(index, /Printful/i);
    assert.match(index, /made after you order/i);
  });

  it('product structured data stays OutOfStock while checkout is off', () => {
    const htmlFiles = readdirSync(join(root, 'site')).filter((name) => name.endsWith('.html'));
    for (const name of htmlFiles) {
      const page = read(`site/${name}`);
      assert.doesNotMatch(page, /schema\.org\/InStock/, name);
      if (name.startsWith('product-')) {
        assert.match(page, /schema\.org\/OutOfStock/, name);
      }
    }
  });

  it('analytics.js injects the standard Plausible script for this domain', () => {
    const scripts = [];
    const sandbox = vm.createContext({
      HABIBI_PUBLIC_CONFIG: {
        CHECKOUT_ENABLED: false,
        ADSENSE_ENABLED: false,
        ADSENSE_PUBLISHER_ID: ''
      }
    });
    sandbox.window = sandbox;
    sandbox.document = {
      createElement() {
        const el = {
          setAttribute(key, value) {
            el[key] = value;
          }
        };
        return el;
      },
      head: {
        appendChild(el) {
          scripts.push(el);
        }
      }
    };
    vm.runInContext(read('site/analytics.js'), sandbox);

    const tracker = scripts.find((el) => String(el.src).includes('plausible.io'));
    assert.ok(tracker);
    assert.equal(tracker.src, 'https://plausible.io/js/script.js');
    assert.equal(tracker['data-domain'], 'habibicraftsco.com');
    assert.equal(scripts.some((el) => String(el.src).includes('/js/pa-')), false);
    assert.equal(scripts.some((el) => String(el.src).includes('googlesyndication')), false);
    assert.equal(typeof sandbox.plausible, 'function');
    sandbox.plausible('Signup');
    assert.equal(sandbox.plausible.q.length, 1);
    assert.equal(sandbox.plausible.q[0][0], 'Signup');
  });

  it('every html page loads deferred analytics.js', () => {
    const files = readdirSync(join(root, 'site'), { recursive: true })
      .map((name) => String(name))
      .filter((name) => name.endsWith('.html'));
    for (const name of ['404.html', 'baby.html', 'aprons.html']) {
      assert.equal(files.includes(name), true, name);
    }
    for (const name of files) {
      const page = read(`site/${name}`);
      assert.match(page, /<script defer src="(?:\.\.\/|\/)?analytics\.js\?v=\d+"><\/script>/, name);
      const refreshAt = page.indexOf('http-equiv="refresh"');
      if (refreshAt !== -1) {
        assert.match(page, /http-equiv="refresh" content="0;/, name);
        assert.ok(refreshAt < page.indexOf('analytics.js'), name);
      }
    }
  });

  it('redirect stubs replace location before analytics.js', () => {
    const stubs = [
      'aprons.html',
      'beanies.html',
      'coasters.html',
      'hoodies.html',
      'journals.html',
      'long-sleeves.html',
      'sweatshirts.html',
      'youth-tees.html',
      'baby.html'
    ];
    for (const name of stubs) {
      const page = read(`site/${name}`);
      const replaceAt = page.indexOf('<script>location.replace(');
      const analyticsAt = page.indexOf('analytics.js');
      assert.ok(replaceAt !== -1, name);
      assert.ok(analyticsAt !== -1, name);
      assert.ok(replaceAt < analyticsAt, name);
    }
  });

  it('homepage JSON-LD names this shop', () => {
    const page = read('site/index.html');
    assert.match(page, /"@type":\["OnlineStore","Organization"\]/);
    assert.match(page, /"@id":"https:\/\/habibicraftsco\.com\/#store"/);
    assert.match(page, /"slogan":"All kinds of crafts\."/);
    assert.match(page, /"disambiguatingDescription":/);
    assert.match(page, /"email":"habibicraftsco@gmail\.com"/);
    assert.doesNotMatch(page, /"sameAs"|"foundingDate"|"founder"|"legalName"|"contactPoint"/);
  });
});
