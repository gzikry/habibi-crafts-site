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
  if (onShop && /^G-[A-Z0-9]+$/.test(measurementId)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId);
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId));
  }

  var publisher = String(cfg.ADSENSE_PUBLISHER_ID || '').trim();
  var adsOn = cfg.ADSENSE_ENABLED === true && /^ca-pub-\d+$/.test(publisher);
  if (!adsOn) return;

  loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(publisher), {
    crossorigin: 'anonymous'
  });
})();
