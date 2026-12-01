(function () {
  var cfg = window.HABIBI_PUBLIC_CONFIG || {};

  function loadScript(src, attrs) {
    var script = document.createElement('script');
    script.src = src;
    script.async = true;
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        script.setAttribute(key, attrs[key]);
      });
    }
    document.head.appendChild(script);
    return script;
  }

  window.habibiTrack = function (event, params) {
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', event, params);
  };

  var host = window.location && String(window.location.hostname || '').toLowerCase();
  var onShop = host === 'habibicraftsco.com' || host === 'www.habibicraftsco.com';
  var measurementId = String(cfg.GA_MEASUREMENT_ID || '').trim();
  var validId = /^G-[A-Z0-9]+$/.test(measurementId);
  var nav = window.navigator || {};
  var gpc = nav.globalPrivacyControl === true;
  var dnt = String(nav.doNotTrack || '') === '1';

  function optedOut() {
    try {
      return window.localStorage.getItem('habibi-analytics') === 'optout';
    } catch (err) {
      return false;
    }
  }

  function trackingOn() {
    return onShop && validId && !gpc && !dnt && !optedOut();
  }

  if (trackingOn()) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId);
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId));
  }

  function paintChoices() {
    if (!document.querySelectorAll) return;
    var on = trackingOn();
    var nodes = document.querySelectorAll('[data-cookie-choices]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = on ? 'Analytics on' : 'Analytics off';
      if (nodes[i].setAttribute) nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function clearGaCookies() {
    var names = ['_ga'];
    if (validId) names.push('_ga_' + measurementId.slice(2));
    var expires = 'Thu, 01 Jan 1970 00:00:00 GMT';
    names.forEach(function (name) {
      var base = name + '=; expires=' + expires + '; path=/';
      document.cookie = base;
      if (host) document.cookie = base + '; domain=' + host;
      if (onShop) document.cookie = base + '; domain=.habibicraftsco.com';
    });
  }

  function bindChoices() {
    if (!document.querySelectorAll) return;
    var nodes = document.querySelectorAll('[data-cookie-choices]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].addEventListener('click', function () {
        if (trackingOn()) {
          try {
            window.localStorage.setItem('habibi-analytics', 'optout');
          } catch (err) {}
          if (typeof window.gtag === 'function' && validId) {
            window['ga-disable-' + measurementId] = true;
            clearGaCookies();
          }
        } else if (onShop && validId && !gpc && !dnt) {
          try {
            window.localStorage.removeItem('habibi-analytics');
          } catch (err) {}
        }
        paintChoices();
      });
    }
  }

  bindChoices();
  paintChoices();

  var publisher = String(cfg.ADSENSE_PUBLISHER_ID || '').trim();
  var adsOn = cfg.ADSENSE_ENABLED === true && /^ca-pub-\d+$/.test(publisher);
  if (!adsOn) return;

  loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(publisher), {
    crossorigin: 'anonymous'
  });
})();
