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

  function choiceButton() {
    const listeners = {};
    const el = {
      attrs: {},
      text: 'Analytics',
      id: '',
      setAttribute(key, value) {
        this.attrs[key] = String(value);
      },
      getAttribute(key) {
        return this.attrs[key];
      },
      removeAttribute(key) {
        delete this.attrs[key];
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      click() {
        (listeners.click || []).forEach((fn) => fn());
      }
    };
    Object.defineProperty(el, 'textContent', {
      configurable: true,
      get() {
        return el.text;
      },
      set(value) {
        el.text = String(value);
      }
    });
    return el;
  }

  function runAnalytics(config, hostname, extras = {}) {
    const scripts = [];
    const store = { ...(extras.storage || {}) };
    const jar = Object.entries(extras.cookies || {}).map(([name, value]) => ({
      name,
      value,
      domain: null,
      secure: extras.https === true
    }));
    const cookieWrites = [];
    const buttons = extras.buttons || [];
    const statuses = extras.statuses || [];
    const reasons = extras.reasons || [];
    const context = {
      HABIBI_PUBLIC_CONFIG: config,
      location: { hostname: hostname === undefined ? 'habibicraftsco.com' : hostname },
      navigator: extras.navigator || {},
      localStorage: {
        getItem(key) {
          return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
        },
        setItem(key, value) {
          store[key] = String(value);
        },
        removeItem(key) {
          delete store[key];
        }
      }
    };
    if (extras.doNotTrack !== undefined) context.doNotTrack = extras.doNotTrack;
    const sandbox = vm.createContext(context);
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
      },
      querySelectorAll(selector) {
        if (selector === '[data-cookie-choices]') return buttons;
        if (selector === '[data-cookie-status]') return statuses;
        if (selector === '[data-cookie-reason]') return reasons;
        return [];
      },
      get cookie() {
        return jar.map((item) => `${item.name}=${item.value}`).join('; ');
      },
      set cookie(value) {
        cookieWrites.push(String(value));
        const parts = String(value).split(';').map((part) => part.trim());
        const pair = parts[0].split('=');
        const name = pair[0];
        const domainPart = parts.find((part) => /^domain=/i.test(part));
        const domain = domainPart ? domainPart.slice('domain='.length) : null;
        const secure = parts.some((part) => /^secure$/i.test(part));
        const dead = parts.slice(1).some((part) => /^expires=Thu, 01 Jan 1970/i.test(part));
        if (dead) {
          for (let i = jar.length - 1; i >= 0; i -= 1) {
            if (jar[i].name === name && jar[i].domain === domain && jar[i].secure === secure) {
              jar.splice(i, 1);
            }
          }
        } else {
          jar.push({ name, value: pair.slice(1).join('='), domain, secure });
        }
      }
    };
    vm.runInContext(read('site/analytics.js'), sandbox);
    return { sandbox, scripts, store, jar, cookieWrites, buttons };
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
    for (const host of [
      'localhost',
      'habibi-crafts.pages.dev',
      'evilhabibicraftsco.com',
      'habibicraftsco.com.evil.com',
      'sub.habibicraftsco.com',
      '127.0.0.1'
    ]) {
      const { sandbox, scripts } = runAnalytics(config, host);
      assert.equal(scripts.some((el) => String(el.src).includes('googletagmanager.com')), false, host);
      sandbox.habibiTrack('Signup');
      assert.equal(sandbox.gtag, undefined, host);
    }
  });

  it('GPC, Do Not Track, and a stored opt-out skip gtag', () => {
    const config = {
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: 'G-JB4HYEKKWY'
    };
    const cases = [
      { navigator: { globalPrivacyControl: true } },
      { navigator: { doNotTrack: '1' } },
      { navigator: { doNotTrack: 'yes' } },
      { navigator: { doNotTrack: 'YES' } },
      { navigator: { msDoNotTrack: 'Yes' } },
      { doNotTrack: '1' },
      { doNotTrack: 'yes' },
      { storage: { 'habibi-analytics': 'optout' } }
    ];
    for (const extra of cases) {
      const { sandbox, scripts } = runAnalytics(config, 'habibicraftsco.com', extra);
      assert.equal(scripts.some((el) => String(el.src).includes('googletagmanager.com')), false);
      const before = sandbox.dataLayer ? sandbox.dataLayer.length : 0;
      sandbox.habibiTrack('Signup');
      assert.equal(sandbox.dataLayer ? sandbox.dataLayer.length : 0, before);
      assert.equal(sandbox.gtag, undefined);
    }
  });

  it('cookie choices turns analytics off, disables gtag, and clears the cookies', () => {
    const id = 'G-JB4HYEKKWY';
    const hostOnlyDelete = (line, name, secure) => line.startsWith(`${name}=`)
      && line.includes('path=/')
      && /expires=Thu, 01 Jan 1970/i.test(line)
      && !/domain=/i.test(line)
      && line.includes('Secure') === secure;
    for (const https of [false, true]) {
      const button = choiceButton();
      const status = choiceButton();
      const { sandbox, scripts, store, jar, cookieWrites } = runAnalytics({
        CHECKOUT_ENABLED: false,
        ADSENSE_ENABLED: false,
        ADSENSE_PUBLISHER_ID: '',
        GA_MEASUREMENT_ID: id
      }, 'www.habibicraftsco.com', {
        buttons: [button],
        statuses: [status],
        https,
        cookies: { _ga: 'GA1.1.abc', _ga_JB4HYEKKWY: 'GS1.1.def' }
      });
      const label = https ? 'https' : 'http';
      assert.equal(scripts.some((el) => String(el.src).includes('id=' + id)), true, label);
      assert.equal(button.textContent, 'Analytics', label);
      assert.equal(status.textContent, 'Analytics on', label);
      assert.equal(button.getAttribute('aria-pressed'), 'true', label);
      sandbox.habibiTrack('Signup');
      const eventsBefore = [...sandbox.dataLayer].filter((entry) => entry[0] === 'event').length;
      assert.doesNotThrow(() => button.click(), label);
      assert.equal(store['habibi-analytics'], 'optout', label);
      assert.equal(sandbox['ga-disable-' + id], true, label);
      assert.equal(jar.length, 0, label);
      for (const name of ['_ga', '_ga_JB4HYEKKWY']) {
        assert.equal(cookieWrites.some((line) => hostOnlyDelete(line, name, false)), true, `${label} ${name} plain`);
        assert.equal(cookieWrites.some((line) => hostOnlyDelete(line, name, true)), true, `${label} ${name} secure`);
      }
      assert.equal(cookieWrites.some((line) => line.startsWith('_ga=') && line.includes('domain=.habibicraftsco.com') && line.includes('Secure')), true, label);
      sandbox.habibiTrack('Signup');
      assert.equal([...sandbox.dataLayer].filter((entry) => entry[0] === 'event').length, eventsBefore, label);
      assert.equal(scripts.filter((el) => String(el.src).includes('googletagmanager.com')).length, 1, label);
    }
  });

  it('turning analytics back on clears ga-disable and loads gtag on this page', () => {
    const config = {
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: 'G-JB4HYEKKWY'
    };
    const button = choiceButton();
    const status = choiceButton();
    const first = runAnalytics(config, 'habibicraftsco.com', {
      buttons: [button],
      statuses: [status],
      storage: { 'habibi-analytics': 'optout' }
    });
    first.sandbox['ga-disable-G-JB4HYEKKWY'] = true;
    assert.equal(first.scripts.some((el) => String(el.src).includes('googletagmanager.com')), false);
    assert.equal(status.textContent, 'Analytics off');
    button.click();
    assert.equal(Object.hasOwn(first.store, 'habibi-analytics'), false);
    assert.equal(first.sandbox['ga-disable-G-JB4HYEKKWY'], undefined);
    assert.equal(first.scripts.some((el) => String(el.src).includes('id=G-JB4HYEKKWY')), true);
    assert.equal(status.textContent, 'Analytics on');
    assert.equal(button.textContent, 'Analytics');
    first.sandbox.habibiTrack('Signup');
    assert.equal([...first.sandbox.dataLayer].some((entry) => entry[0] === 'event'), true);
  });

  it('GPC and Do Not Track disable cookie choices and explain why', () => {
    const config = {
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: 'G-JB4HYEKKWY'
    };
    for (const extra of [
      { navigator: { globalPrivacyControl: true } },
      { navigator: { doNotTrack: 'yes' } }
    ]) {
      const button = choiceButton();
      const reason = choiceButton();
      reason.id = 'cookie-choices-reason';
      const { scripts } = runAnalytics(config, 'habibicraftsco.com', {
        ...extra,
        buttons: [button],
        reasons: [reason]
      });
      assert.equal(scripts.some((el) => String(el.src).includes('googletagmanager.com')), false);
      assert.equal(button.disabled, true);
      assert.equal(button.getAttribute('aria-disabled'), 'true');
      assert.equal(button.textContent, 'Analytics');
      assert.equal(button.getAttribute('aria-describedby'), 'cookie-choices-reason');
      assert.equal(reason.textContent, 'Off because your browser asks sites not to track.');
    }
  });

  it('announces the analytics state once, after the first label', () => {
    const config = {
      CHECKOUT_ENABLED: false,
      ADSENSE_ENABLED: false,
      ADSENSE_PUBLISHER_ID: '',
      GA_MEASUREMENT_ID: 'G-JB4HYEKKWY'
    };
    const events = [];
    const first = choiceButton();
    const second = choiceButton();
    const text = Object.getOwnPropertyDescriptor(first, 'textContent');
    Object.defineProperty(first, 'textContent', {
      get() {
        return text.get.call(first);
      },
      set(value) {
        events.push('text:' + value);
        text.set.call(first, value);
      }
    });
    const setAttribute = first.setAttribute.bind(first);
    first.setAttribute = (key, value) => {
      events.push(key + ':' + value);
      setAttribute(key, value);
    };
    runAnalytics(config, 'habibicraftsco.com', { statuses: [first, second] });
    const textAt = events.findIndex((entry) => entry.startsWith('text:Analytics'));
    const liveAt = events.indexOf('aria-live:polite');
    assert.ok(textAt !== -1 && textAt < liveAt);
    assert.equal(first.getAttribute('aria-live'), 'polite');
    assert.equal(second.getAttribute('aria-live'), undefined);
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
    assert.match(page, /You can turn analytics off with Cookie choices/);
    assert.match(page, /If your browser sends Global Privacy Control or Do Not Track, you're never tracked, and Cookie choices stays off and locked/);
    assert.equal((page.match(/aria-live/g) || []).length, 0);
    assert.match(page, /data-cookie-choices/);
    assert.match(read('site/index.html'), /data-cookie-choices/);
    assert.match(read('pipeline/chrome.py'), /data-cookie-choices/);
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
      assert.equal(page.includes('data-cookie-choices'), false, name);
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
