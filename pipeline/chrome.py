import json
import os
from pathlib import Path

BASE = 'https://habibicraftsco.com'

# Per-file cache keys on the live pages. bag.js is an ES module, so the tag
# is type=module. A deferred classic script cannot load it.
SCRIPT_V = {
    'styles.css': '39',
    'public-config.js': '12',
    'analytics.js': '17',
    'bag.js': '19',
    'checkout.js': '21',
    'spin.js': '11',
    'app.js': '14',
}

# og-share.png is the wordmark and ESTD 2024. Home and shop use this alt too.
SHARE_IMAGE_ALT = 'Habibi Crafts Co wordmark, established 2024'

ORDERS_NOTE = "We're not taking orders yet. You can still add things to your bag."
ORDERS_NOTE_SHORT = "We're not taking orders yet."
OPENING_SOON = 'Opening soon'
COMING_SOON = 'Coming soon'
OPEN_FAQ = 'Yes. Add a piece from the shop to your bag and check out.'
EMAIL_US = (
    '<p class="checkout-note">Want a name on it? '
    '<a href="mailto:habibicraftsco@gmail.com">Email us</a>.</p>'
)
QUESTIONS_EMAIL = (
    '<p class="checkout-note">Questions? '
    '<a href="mailto:habibicraftsco@gmail.com">Email us</a>.</p>'
)
WANT_ONE = (
    '<p class="checkout-note">Want one? '
    '<a href="mailto:habibicraftsco@gmail.com">Email us</a>.</p>'
)


def env_on(name):
    return os.environ.get(name, '').strip().lower() in {'1', 'true', 'yes', 'on'}


def preview_requested():
    if os.environ.get('CF_PAGES_BRANCH', '').strip() == 'main':
        return False
    if env_on('HABIBI_PREVIEW'):
        return True
    if os.environ.get('CF_PAGES', '').strip() == '1':
        return os.environ.get('CF_PAGES_BRANCH', '').strip() != 'main'
    return False


def orders_copy(checkout_on, short=False):
    if checkout_on:
        return ''
    return ORDERS_NOTE_SHORT if short else ORDERS_NOTE


SHOP_REPLACEMENTS = (
    (
        "We're not taking orders yet. When we start, you'll get tracking by email after the carrier scans the package. ",
        "You'll get tracking by email after the carrier scans the package. ",
    ),
    (
        "We're not taking orders yet. You can still add things to your bag.",
        'You can add things to your bag and check out.',
    ),
    (
        'This page will take a card when we start taking orders. It does not collect payment today, and there is no form to submit.',
        'Stripe collects the card, and there is no form on this page.',
    ),
    (
        'Tracking arrives by email when we start taking orders.',
        'Tracking arrives by email after the carrier scans your parcel.',
    ),
    (
        'When we start taking orders, a tracking note will come after the carrier scans your parcel.',
        'A tracking note comes by email after the carrier scans your parcel.',
    ),
    (
        'When we start taking orders, a <a href="tracking.html">tracking note</a> will arrive by email after the carrier scans your package.',
        'A <a href="tracking.html">tracking note</a> arrives by email after the carrier scans your package.',
    ),
    (
        'When we start taking orders, a tracking note will arrive by email after the carrier scans your package.',
        'A tracking note arrives by email after the carrier scans your package.',
    ),
    (
        '<h1>Your bag</h1>\n    <p class="lede">We\'re not taking orders yet.</p>',
        '<h1>Your bag</h1>\n    <p class="lede">Review your bag, then check out.</p>',
    ),
    (
        '<h1>Checkout</h1>\n    <p class="lede">We\'re not taking orders yet.</p>',
        '<h1>Checkout</h1>\n    <p class="lede">Checkout opens from your bag.</p>',
    ),
    (
        'There is nothing to look up today. There are no order numbers and no carrier links yet.',
        'Your email has the tracking link, with the order number and the carrier.',
    ),
    (
        '<button class="button browse-mode" type="button" disabled data-checkout data-bag-checkout aria-disabled="true">Opening soon</button>',
        '<button class="button" type="button" data-checkout data-bag-checkout>Check out</button>',
    ),
)


def open_shop_html(html, page=''):
    for old, new in SHOP_REPLACEMENTS:
        html = html.replace(old, new)
    if page == 'faq.html':
        html = html.replace("We're not taking orders yet.", OPEN_FAQ)
    return html


def close_shop_html(html, page=''):
    """Undo open_shop_html, including after an in-place go-live build."""
    if page == 'faq.html':
        html = html.replace(OPEN_FAQ, "We're not taking orders yet.")
    for old, new in reversed(SHOP_REPLACEMENTS):
        html = html.replace(new, old)
    return html


SHIP_LINE = 'We print it after you order. It usually ships in 2 to 5 days.'

THIN_PAGES = (
    ('sweatshirts.html', 'Sweatshirts'),
    ('long-sleeves.html', 'Long sleeves'),
    ('beanies.html', 'Beanies'),
    ('hoodies.html', 'Hoodies'),
    ('youth-tees.html', 'Youth tees'),
    ('coasters.html', 'Coasters'),
    ('journals.html', 'Journals'),
    ('aprons.html', 'Aprons'),
)


def esc(s):
    return (s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
             .replace('"', '&quot;'))


def output_dir(default):
    import sys
    if '--out' in sys.argv:
        return Path(sys.argv[sys.argv.index('--out') + 1])
    return default


def bump_tracker_versions(html):
    for name in ('public-config.js', 'analytics.js'):
        version = SCRIPT_V[name]
        needle = name + '?v='
        start = 0
        while True:
            at = html.find(needle, start)
            if at < 0:
                break
            end = at + len(needle)
            while end < len(html) and html[end].isdigit():
                end += 1
            html = html[:at] + needle + version + html[end:]
            start = at + len(needle) + len(version)
    return html


def tracker_scripts(prefix='', defer_config=False):
    v = SCRIPT_V
    config_attrs = ' defer' if defer_config else ''
    return '\n'.join([
        f'<script{config_attrs} src="{prefix}public-config.js?v={v["public-config.js"]}"></script>',
        f'<script defer src="{prefix}analytics.js?v={v["analytics.js"]}"></script>',
    ])


def scripts(include_spin=True, prefix=''):
    v = SCRIPT_V
    lines = [
        tracker_scripts(prefix),
        f'<script type="module" src="{prefix}bag.js?v={v["bag.js"]}"></script>',
        f'<script defer src="{prefix}checkout.js?v={v["checkout.js"]}"></script>',
    ]
    if include_spin:
        lines.append(f'<script defer src="{prefix}spin.js?v={v["spin.js"]}"></script>')
    lines.append(f'<script defer src="{prefix}app.js?v={v["app.js"]}"></script>')
    return '\n'.join(lines)


def icons():
    return '''<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/assets/logo.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta name="referrer" content="strict-origin-when-cross-origin">'''


def stylesheet(prefix=''):
    return f'<link rel="stylesheet" href="{prefix}styles.css?v={SCRIPT_V["styles.css"]}">'


def json_ld(data, ensure_ascii=True):
    return ('<script type="application/ld+json">'
            + json.dumps(data, separators=(',', ':'), ensure_ascii=ensure_ascii)
            + '</script>')


def nav(home=False, shop=False, collections=False, prefix=''):
    brand = ' aria-current="page"' if home else ''
    summary = ' aria-current="page"' if shop else ''
    collections_current = ' aria-current="page"' if collections else ''
    return f'''<header class="site-header">
  <nav class="nav" aria-label="Primary navigation">
    <a class="brand" href="{prefix}index.html"{brand}><img src="{prefix}assets/logo-nav-white.png" alt="Habibi Crafts Co" width="213" height="93"></a>
    <div class="nav-end">
      <a class="nav-bag" href="{prefix}cart.html" aria-label="Bag"><span class="nav-bag-mark"><svg class="nav-bag-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M6.4 8h11.2l1.1 12.2A1.2 1.2 0 0 1 17.5 21.5H6.5a1.2 1.2 0 0 1-1.2-1.3L6.4 8z"/><path d="M9 8V6.8A3 3 0 0 1 15 6.8V8"/></svg><span class="nav-bag-badge" hidden>0</span></span><span class="nav-bag-label">Bag</span></a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-menu" aria-label="Open menu"><span></span></button>
    </div>
    <div class="nav-links" id="primary-menu">
      <a class="nav-mobile-only" href="{prefix}shop.html">Shop all</a>
      <details class="nav-shop">
        <summary{summary}>Shop</summary>
        <div class="nav-shop-menu">
        <span class="nav-shop-label">In the shop</span>
        <a href="{prefix}shop.html">All</a>
        <a href="{prefix}mugs.html">Mugs</a>
        <a href="{prefix}tees.html">Tees</a>
        <a href="{prefix}totes.html">Totes</a>
        <a href="{prefix}onesies.html">Onesies</a>
        <a href="{prefix}prints.html">Prints</a>
        <a href="{prefix}stickers.html">Stickers</a>
        <a href="{prefix}hats.html">Hats</a>
        <span class="nav-shop-label">Collections</span>
        <a href="{prefix}collections/">All collections</a>
        <a href="{prefix}collections/cozy-warm-minimalism/">Warm minimalism</a>
        <a href="{prefix}collections/literary-and-desk/">Reading nook</a>
        <a href="{prefix}collections/kitchen-and-hosting/">Kitchen and hosting</a>
        <a href="{prefix}collections/stickers-and-caps/">Stickers and hats</a>
        </div>
      </details>
      <a href="{prefix}collections/"{collections_current}>Collections</a>
      <a href="{prefix}about.html">About</a>
      <a href="{prefix}faq.html">FAQ</a>
      <a class="nav-mobile-only" href="{prefix}shipping.html">Shipping</a>
      <a class="nav-mobile-only" href="{prefix}contact.html">Contact</a>
    </div>
  </nav>
</header>'''


def trust(prefix=''):
    preview = '\n      <li>Preview</li>' if preview_requested() else ''
    return f'''<div class="trust-strip" role="note">
  <div class="shell">
    <ul class="trust-chips">
      <li>Made to order</li>
      <li>Ships in the US</li>{preview}
    </ul>
  </div>
</div>'''


def footer(prefix=''):
    return f'''<footer class="site-footer">
  <div class="footer-grid">
    <div>
      <a class="footer-brand" href="{prefix}index.html"><img src="{prefix}assets/logo-nav-white.png" alt="Habibi Crafts Co" width="213" height="93"></a>
      <p class="footer-copy">All kinds of crafts.</p>
      <p class="footer-about">Habibi Crafts Co is a husband-and-wife craft and gift shop in California. Each piece is made after you order and ships within the US.</p>
      <p class="footer-note">Our only website is habibicraftsco.com. We\'re not affiliated with other businesses that have similar names.</p>
    </div>
    <div>
      <div class="footer-title">Shop</div>
      <div class="footer-links">
        <a href="{prefix}shop.html">All</a>
        <a href="{prefix}mugs.html">Mugs</a>
        <a href="{prefix}tees.html">Tees</a>
        <a href="{prefix}totes.html">Totes</a>
        <a href="{prefix}onesies.html">Onesies</a>
        <a href="{prefix}prints.html">Prints</a>
        <a href="{prefix}stickers.html">Stickers</a>
        <a href="{prefix}hats.html">Hats</a>
        <a href="{prefix}collections/">Collections</a>
      </div>
    </div>
    <div>
      <div class="footer-title">Info</div>
      <div class="footer-links">
        <a href="{prefix}about.html">About</a>
        <a href="{prefix}faq.html">FAQ</a>
        <a href="{prefix}shipping.html">Shipping</a>
        <a href="{prefix}privacy.html">Privacy</a>
        <span class="cookie-choices-wrap">
          <button type="button" class="cookie-choices" id="cookie-choices" data-cookie-choices aria-pressed="true">Analytics</button>
          <span class="cookie-choices-status" data-cookie-status>Analytics on</span>
          <span class="cookie-choices-reason" id="cookie-choices-reason" data-cookie-reason></span>
        </span>
        <a href="{prefix}contact.html">Contact</a>
        <a href="mailto:habibicraftsco@gmail.com">Email</a>
      </div>
    </div>
  </div>
  <div class="footer-bottom"><span>&copy; 2026 Habibi Crafts Co</span><span>California</span></div>
</footer>'''


# key, visible label, category-page href, count key, shop-page hash
FILTER_PILLS = (
    ('all', 'All', 'shop.html', 'all', '#main'),
    ('mugs', 'Mugs', 'mugs.html', 'mugs', '#mugs'),
    ('tees', 'Tees', 'tees.html', 'tees', '#tees'),
    ('totes', 'Tote Bags', 'totes.html', 'totes', '#totes'),
    ('baby', 'Onesies', 'onesies.html', 'baby', '#baby'),
    ('prints', 'Prints', 'prints.html', 'prints', '#prints'),
    ('stickers', 'Stickers', 'stickers.html', 'stickers', '#stickers'),
    ('hats', 'Embroidered Hats', 'hats.html', 'hats', '#hats'),
)


def filter_bars(current, counts, on_shop=False):
    bits = []
    for key, label, href, count_key, shop_href in FILTER_PILLS:
        count = counts[count_key]
        if key != 'all' and count < 1:
            continue
        link = shop_href if on_shop else href
        cur = ''
        pressed = ''
        if on_shop and key == 'all':
            cur = ' aria-current="page"'
            pressed = ' aria-pressed="true"'
        elif on_shop:
            pressed = ' aria-pressed="false"'
        elif href == current:
            cur = ' aria-current="page"'
        described = f'{label}, {count} in the collection'
        bits.append(
            f'<a class="filter-button" href="{link}" data-filter="{key}" '
            f'aria-label="{esc(described)}"{cur}{pressed}>'
            f'{esc(label)} <span class="filter-count">{count}</span></a>'
        )
    return (
        '<nav class="filter-bar" aria-label="Shop by collection" data-catalog-filters>'
        + ''.join(bits) + '</nav>'
    )


def page_open(head_html, home=False, shop=False, collections=False, prefix=''):
    return '\n'.join([
        head_html,
        '<body>',
        '<a class="skip-link" href="#main">Skip to content</a>',
        nav(home=home, shop=shop, collections=collections, prefix=prefix),
        trust(prefix),
    ])


def page_close(main_html, blank_before_footer=False, prefix=''):
    gap = '\n\n' if blank_before_footer else '\n'
    return main_html + '\n</main>' + gap + footer(prefix) + '\n</body>\n</html>\n'
