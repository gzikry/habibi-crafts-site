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

  var host = window.location && String(window.location.hostname || '').toLowerCase();
  var onShop = host === 'habibicraftsco.com' || host === 'www.habibicraftsco.com';
  var measurementId = String(cfg.GA_MEASUREMENT_ID || '').trim();
  var validId = /^G-[A-Z0-9]+$/.test(measurementId);
  var nav = window.navigator || {};
  var gpc = nav.globalPrivacyControl === true;

  function trackSignal(value) {
    var text = String(value == null ? '' : value).toLowerCase();
    return text === '1' || text === 'yes';
  }

  var dnt = trackSignal(nav.doNotTrack) || trackSignal(window.doNotTrack) || trackSignal(nav.msDoNotTrack);

  window.habibiTrack = function (event, params) {
    if (!trackingOn() || typeof window.gtag !== 'function') return;
    window.gtag('event', event, params);
  };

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

  function loadGtag() {
    if (!validId || typeof window.gtag === 'function') return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId);
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId));
  }

  if (trackingOn()) loadGtag();

  function paintChoices() {
    if (!document.querySelectorAll) return;
    var on = trackingOn();
    var locked = gpc || dnt;
    var nodes = document.querySelectorAll('[data-cookie-choices]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = 'Analytics';
      nodes[i].disabled = locked;
      if (nodes[i].setAttribute) {
        nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
        nodes[i].setAttribute('aria-disabled', locked ? 'true' : 'false');
      }
    }
    var statuses = document.querySelectorAll('[data-cookie-status]');
    for (var s = 0; s < statuses.length; s++) {
      statuses[s].textContent = on ? 'Analytics on' : 'Analytics off';
    }
    var reasons = document.querySelectorAll('[data-cookie-reason]');
    for (var r = 0; r < reasons.length; r++) {
      reasons[r].textContent = locked ? 'Off because your browser asks sites not to track.' : '';
      if (nodes[r] && nodes[r].setAttribute) {
        if (locked && reasons[r].id) nodes[r].setAttribute('aria-describedby', reasons[r].id);
        else if (nodes[r].removeAttribute) nodes[r].removeAttribute('aria-describedby');
      }
    }
  }

  function clearGaCookies() {
    var names = ['_ga'];
    if (validId) names.push('_ga_' + measurementId.slice(2));
    var expires = 'Thu, 01 Jan 1970 00:00:00 GMT';
    names.forEach(function (name) {
      var stem = name + '=; expires=' + expires + '; path=/';
      document.cookie = stem;
      document.cookie = stem + '; Secure';
      [host ? '; domain=' + host : '', onShop ? '; domain=.habibicraftsco.com' : ''].forEach(function (scope) {
        if (!scope) return;
        document.cookie = stem + scope;
        document.cookie = stem + scope + '; Secure';
      });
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
          delete window['ga-disable-' + measurementId];
          loadGtag();
        }
        paintChoices();
      });
    }
  }

  bindChoices();
  paintChoices();
  if (document.querySelectorAll) {
    var live = document.querySelectorAll('[data-cookie-status]');
    if (live.length && live[0].setAttribute) live[0].setAttribute('aria-live', 'polite');
  }

  var publisher = String(cfg.ADSENSE_PUBLISHER_ID || '').trim();
  var adsOn = cfg.ADSENSE_ENABLED === true && /^ca-pub-\d+$/.test(publisher);
  if (!adsOn) return;

  loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(publisher), {
    crossorigin: 'anonymous'
  });
})();
