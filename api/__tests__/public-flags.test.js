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

  function runAnalytics(config, hostname) {
    const scripts = [];
    const sandbox = vm.createContext({
      HABIBI_PUBLIC_CONFIG: config,
      location: { hostname: hostname === undefined ? 'habibicraftsco.com' : hostname }
    });
    sandbox.window = sandbox;
    sandbox.document = {
      createElement() {
        const el = { async: false };
        el.setAttribute = (key, value) => {
          el[key] = value;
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
    return { sandbox, scripts };
  }

  it('analytics.js loads Google Analytics 4 for the public measurement id', () => {
    const id = 'G-JB4HYEKKWY';
    const config = read('site/public-config.js');
    assert.match(config, new RegExp(`GA_MEASUREMENT_ID:\\s*'${id}'`));
    const { sandbox, scripts } = runAnalytics({
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: id
    });
    const tracker = scripts.find((el) => String(el.src).includes('googletagmanager.com/gtag/js'));
    assert.ok(tracker);
    assert.equal(tracker.src, `https://www.googletagmanager.com/gtag/js?id=${id}`);
    assert.equal(tracker.async, true);
    assert.equal(scripts.some((el) => String(el.src).includes('googlesyndication')), false);
    const configured = [...sandbox.dataLayer].some((entry) => entry[0] === 'config' && entry[1] === id);
    assert.equal(configured, true);
    sandbox.habibiTrack('Signup', { method: 'test' });
    const events = [...sandbox.dataLayer].filter((entry) => entry[0] === 'event');
    assert.equal(events.length, 1);
    assert.equal(events[0][1], 'Signup');
    assert.equal(events[0][2].method, 'test');
  });

  it('analytics.js skips Google Analytics when the measurement id is missing or invalid', () => {
    const ids = ['', 'UA-123', 'G-abc', 'G-', 'G-ABC"><script>alert(1)</script>'];
    for (const id of ids) {
      assert.doesNotThrow(() => {
        const { sandbox, scripts } = runAnalytics({
          ADSENSE_ENABLED: false,
          ADSENSE_PUBLISHER_ID: '',
          GA_MEASUREMENT_ID: id
        }, 'habibicraftsco.com');
        assert.equal(scripts.some((el) => String(el.src).includes('googletagmanager.com')), false, JSON.stringify(id));
        sandbox.habibiTrack('Signup', { q: id });
        assert.equal(sandbox.gtag, undefined, JSON.stringify(id));
      }, JSON.stringify(id));
    }
  });

  it('analytics.js loads Google Analytics only on the live shop host', () => {
    const config = {
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: 'G-JB4HYEKKWY'
    };
    for (const host of ['habibicraftsco.com', 'www.habibicraftsco.com']) {
      const { sandbox, scripts } = runAnalytics(config, host);
      assert.equal(scripts.some((el) => String(el.src).includes('id=G-JB4HYEKKWY')), true, host);
      sandbox.habibiTrack('Signup');
      assert.equal([...sandbox.dataLayer].some((entry) => entry[0] === 'event'), true, host);
    }
    for (const host of ['localhost', 'habibi-crafts.pages.dev']) {
      const { sandbox, scripts } = runAnalytics(config, host);
      assert.equal(scripts.some((el) => String(el.src).includes('googletagmanager.com')), false, host);
      sandbox.habibiTrack('Signup');
      assert.equal(sandbox.gtag, undefined, host);
    }
  });

  it('site files do not mention plausible', () => {
    const files = readdirSync(join(root, 'site'), { recursive: true })
      .map((name) => String(name))
      .filter((name) => /\.(html|js|txt|xml|json|css)$/.test(name));
    for (const name of files) {
      assert.equal(read(`site/${name}`).toLowerCase().includes('plausible'), false, name);
    }
  });

  it('privacy page describes Google Analytics 4', () => {
    const page = read('site/privacy.html');
    assert.match(page, /Google Analytics 4/);
    assert.match(page, /_ga and _ga_JB4HYEKKWY/);
    assert.match(page, /which last up to two years unless you clear them/);
    assert.match(page, /retention period set in our Google Analytics account/);
    assert.match(page, /https:\/\/policies\.google\.com\/privacy/);
    assert.match(page, /https:\/\/policies\.google\.com\/technologies\/partner-sites/);
    assert.match(page, /https:\/\/tools\.google\.com\/dlpage\/gaoptout/);
    assert.match(page, /Google Analytics 4 sets the first-party cookies named above/);
    assert.equal(page.toLowerCase().includes('plausible'), false);
    assert.doesNotMatch(page, /no cookies|cookie-free|sets none for analytics/i);
    assert.doesNotMatch(page, /analytics data for two years|stored for two years|keeps the analytics data for two years/i);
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
