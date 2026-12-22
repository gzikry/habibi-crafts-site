# Habibi Crafts Co

Source for habibicraftsco.com, the website of Habibi Crafts Co, a husband-and-wife craft and gift shop in California. The shop makes print-on-demand mugs, tees, tote bags, baby onesies, art prints, stickers and dad hats, with Middle Eastern designs alongside other crafts and gifts. Each piece is made after an order and ships within the US. The only official website is https://habibicraftsco.com.

**Status:** Multi-page storefront deployed from `main`. Google Analytics 4 is on with measurement ID G-JB4HYEKKWY, loaded via analytics.js. Checkout, AdSense, and live ordering remain disabled.

## Public domain

- Custom domain: `https://habibicraftsco.com/`
- GitHub repository: `gzikry/habibi-crafts-site`
- GitHub Pages publishes the `site/` directory from `main` through `.github/workflows/deploy.yml`
- DNS and TLS must be verified separately from a successful Pages deployment

## Storefront

- Responsive home (collections + featured products), shop, collection pages (mugs, tees, totes, onesies, prints, stickers, hats), about, FAQ, shipping, contact, privacy, 404, and product preview pages
- Branded holders for bag (`cart.html`), checkout (`checkout.html`), plus unlinked stubs for order confirmation and tracking
- Shared design system in `site/styles.css`
- Mobile menu and reduced-motion-aware reveal behavior in `site/app.js`
- Checkout stays off: `window.HABIBI_CHECKOUT_ENABLED = false` and `HABIBI_PUBLIC_CONFIG.CHECKOUT_ENABLED = false` in `site/public-config.js`
- Launch prices: mugs $14.99, tees $24.99, totes $31.99, onesies $27.99, prints $23.99, stickers $5.99, dad hats $29.99. Free US shipping on orders $39 and up, $6.99 flat below.
- Current live products use local mockups on the static storefront; checkout still off

## SEO foundation

Each indexable page has a unique title, description, canonical URL, Open Graph/Twitter metadata, and page-specific JSON-LD. Product pages use `OutOfStock` until checkout opens. `site/robots.txt` points to `site/sitemap.xml`, which contains only intended public pages. Root `/favicon.ico` and a 1200×630 share image (`assets/og-share.png`) ship with the storefront.

Live hosting is Porkbun Static Hosting (pixie-sh). Custom 404 wiring, the `www` → apex `https://` Location header, and HTTPS security headers are host-panel steps — see `SEO-TECH-REPORT.md`.

After DNS and HTTPS are stable (George):

1. Add `https://habibicraftsco.com` as a Google Search Console domain/URL-prefix property.
2. Verify ownership using the DNS record Google provides.
3. Submit `https://habibicraftsco.com/sitemap.xml`.
4. Request indexing for the home page and shop page.
5. Add Bing Webmaster Tools and submit the same sitemap.

1. Add `https://habibicraftsco.com` as a Google Search Console domain/URL-prefix property.
2. Verify ownership using the DNS record Google provides.
3. Submit `https://habibicraftsco.com/sitemap.xml`.
4. Request indexing for the home page and shop page.
5. Add Bing Webmaster Tools and submit the same sitemap.

## Analytics and AdSense

Google Analytics 4 is on with measurement ID G-JB4HYEKKWY. `site/public-config.js` holds that id as `GA_MEASUREMENT_ID`. `site/analytics.js` loads `https://www.googletagmanager.com/gtag/js?id=G-JB4HYEKKWY`. AdSense stays off.

### Google Analytics 4

`analytics.js` loads gtag only when `location.hostname` is exactly `habibicraftsco.com` or `www.habibicraftsco.com`. A longer name, a subdomain, or a suffix does not match. On those hosts the script loads by default. Cookie choices, Global Privacy Control, and Do Not Track turn it off. Turning Cookie choices back on loads gtag on that same page. If `localStorage` is blocked, analytics stays available, and Global Privacy Control and Do Not Track are still honored. `window.habibiTrack` pushes nothing while tracking is off. The privacy page describes the cookies and the opt-out.

### Google AdSense

Do not enable AdSense until Google provides the real publisher ID and the privacy/consent requirements are decided. Then set:

```js
adsense: {
  enabled: true,
  client: '' // replace with the exact publisher ID from Google
}
```

Add the exact `ads.txt` line from AdSense at that time. Never publish a placeholder publisher ID. Product pages and useful editorial content should remain the primary experience; ad placements must not block product discovery or mimic navigation.

## Security boundary

This repository is public. Never put Stripe secret keys, Printful tokens, or private credentials in `site/`, client JavaScript, or git. Payment and fulfillment need a server-side or protected serverless integration.

Checkout, ads, and live ordering stay **off**. Production wiring (flags, catalog map, Stripe webhook → Printful v1 orders, Cloudflare Pages Functions on this same repo) is documented in `PRODUCTION.md`. Do not flip `CHECKOUT_ENABLED` or `ADSENSE_ENABLED` until George says so.

## Local QA

```bash
python3 -m http.server 8080 -d site
```

Check `/`, `/shop.html`, collection pages, all product pages, `/about.html`, `/faq.html`, `/shipping.html`, `/contact.html`, `/privacy.html`, `/cart.html`, `/checkout.html`, `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/assets/logo.png`, `/assets/og-share.png`, and an unknown path for the 404 page behavior. Checkout must stay off.
