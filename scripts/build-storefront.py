#!/usr/bin/env python3
"""Generate static Habibi Crafts Co pages from the public catalog. No API tokens."""
from __future__ import annotations

# ---------------------------------------------------------------------------
# STOP: this builder does not emit the product angle viewer.
#
# It writes over site/*.html from site/catalog.js and knows nothing about
# site/assets/angles/ or site/spin.js, so running it silently strips the 360
# viewer from every product page and the homepage. The active pipeline is the
# one that owns product-catalog.json:
#
#   pipeline/add-products.sh
#
# If you are here to change generated HTML, change that pipeline instead, or
# delete this guard deliberately once the two builders are reconciled.
# ---------------------------------------------------------------------------
import sys as _sys
if "--force" not in _sys.argv:
    _sys.exit(
        "refusing to run: this builder strips the angle viewer and overwrites "
        "the hand-written pages.\n"
        "Use the catalog pipeline (pipeline/add-products.sh) instead."
    )
# Even with --force, never clobber the hand-maintained prose pages: this
# builder rewrites them without the reviewed copy.
_PROS = {"about.html", "faq.html", "shipping.html", "contact.html",
         "privacy.html", "404.html"}
_orig_write = None


import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"

catalog = json.loads(
    subprocess.check_output(
        [
            "node",
            "-e",
            "const fs=require('fs'); const s=fs.readFileSync('site/catalog.js','utf8').replace('window.HABIBI_CATALOG','globalThis.HABIBI_CATALOG'); eval(s); process.stdout.write(JSON.stringify(globalThis.HABIBI_CATALOG))",
        ],
        cwd=ROOT,
    )
)
PRODUCTS = catalog["products"]
BY_SLUG = {p["slug"]: p for p in PRODUCTS}

def label_for(category: str) -> str:
    labels = sorted({p["priceLabel"] for p in PRODUCTS if p["category"] == category})
    if len(labels) != 1:
        raise SystemExit(f"{category} prices diverged: {labels}")
    return labels[0]


# (category key, heading, price, spec line, collection filename)
GROUPS = [
    ("mugs", "Mugs", label_for("mugs"), "11 oz white glossy.", "mugs.html"),
    ("tees", "Tees", label_for("tees"), "Unisex, S through XL.", "tees.html"),
    ("totes", "Totes", label_for("totes"), "Cotton. One size.", "totes.html"),
    ("baby", "Onesies", label_for("baby"), "White. 3–6m, 6–12m, 12–18m.", "onesies.html"),
    ("prints", "Prints", label_for("prints"), "12 × 16 matte. Frame not included.", "prints.html"),
]

# Live featured pieces only. Intentional mix: mug, tee, tote, print.
FEATURED_SLUGS = (
    "ya-aini",
    "khalas-habibi",
    "halawa",
    "beit-el-hobb",
)

ASSET_V = "shop"
SITEMAP_LASTMOD = "2026-09-18"


def esc(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def json_ld(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def group_for(category: str):
    return next(g for g in GROUPS if g[0] == category)


def page_head(
    title,
    description,
    canonical,
    extra_meta="",
    extra_ld=None,
    og_image="https://habibicraftsco.com/assets/og-share.png",
    og_image_alt="Habibi Crafts Co wordmark, established 2024",
    og_w="1200",
    og_h="630",
):
    ld = extra_ld or []
    ld_tags = "\n".join(f'<script type="application/ld+json">{json_ld(item)}</script>' for item in ld)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#7d2e21">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="canonical" href="{esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Habibi Crafts Co">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
<meta property="og:image" content="{esc(og_image)}">
<meta property="og:image:width" content="{esc(og_w)}">
<meta property="og:image:height" content="{esc(og_h)}">
<meta property="og:locale" content="en_US">
<meta property="og:image:alt" content="{esc(og_image_alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(description)}">
<meta name="twitter:image" content="{esc(og_image)}">
<meta name="twitter:image:alt" content="{esc(og_image_alt)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/assets/logo.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="stylesheet" href="styles.css?v={ASSET_V}">
{extra_meta}{ld_tags}
<script src="public-config.js"></script>
<script defer src="analytics.js"></script>
<script defer src="checkout.js"></script>
<script defer src="app.js"></script>
</head>"""


def nav(current: str, prefix: str = "") -> str:
    def link(href, label, key):
        cur = ' aria-current="page"' if current == key else ""
        return f'<a href="{prefix}{href}"{cur}>{label}</a>'

    brand_cur = ' aria-current="page"' if current == "home" else ""
    return f"""<header class="site-header">
  <nav class="nav" aria-label="Primary navigation">
    <a class="brand" href="{prefix}index.html"{brand_cur}><img src="{prefix}assets/logo-nav-white.png" alt="Habibi Crafts Co" width="213" height="93"></a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-menu" aria-label="Open menu"><span></span></button>
    <div class="nav-links" id="primary-menu">
      {link("shop.html", "Shop", "shop")}
      {link("about.html", "About", "about")}
      {link("faq.html", "FAQ", "faq")}
    </div>
  </nav>
</header>"""


def footer(prefix: str = "") -> str:
    # LOCKED George 2026-09-02 — do not rewrite without YES.
    kind_links = "\n        ".join(f'<a href="{prefix}{page}">{title}</a>' for _, title, _, _, page in GROUPS)
    return f"""<footer class="site-footer">
  <div class="footer-grid">
    <div>
      <a class="footer-brand" href="{prefix}index.html"><img src="{prefix}assets/logo-nav-white.png" alt="Habibi Crafts Co" width="213" height="93"></a>
      <p class="footer-copy">Our small business. All kinds of crafts.</p>
    </div>
    <div>
      <div class="footer-title">Shop</div>
      <div class="footer-links">
        <a href="{prefix}shop.html">Shop</a>
        {kind_links}
      </div>
    </div>
    <div>
      <div class="footer-title">Info</div>
      <div class="footer-links">
        <a href="{prefix}about.html">About</a>
        <a href="{prefix}faq.html">FAQ</a>
        <a href="{prefix}shipping.html">Shipping</a>
        <a href="{prefix}privacy.html">Privacy</a>
        <a href="{prefix}contact.html">Contact</a>
      </div>
    </div>
  </div>
  <div class="footer-bottom"><span>© 2026 Habibi Crafts Co</span><span>California</span></div>
</footer>"""


def kind_bar(current: str) -> str:
    items = [("all", "All", "shop.html")] + [(key, title, page) for key, title, _, _, page in GROUPS]
    links = []
    for key, label, href in items:
        cur = ' aria-current="page"' if current == key else ""
        links.append(f'<a class="filter-button" href="{esc(href)}"{cur}>{esc(label)}</a>')
    return f'<nav class="filter-bar" aria-label="Shop by collection">{"".join(links)}</nav>'


def mockup_src(p) -> str:
    """Local PNG under site/assets/mockups/. Rebuilds must keep using these files, not a live CDN."""
    return p.get("image") or f"assets/mockups/{p['slug']}.png"


def mockup_img(p, *, alt: str, lazy: bool = False) -> str:
    loading = ' loading="lazy"' if lazy else ""
    return (
        f'<img class="mockup" src="{esc(mockup_src(p))}?v={ASSET_V}" alt="{esc(alt)}" '
        f'width="800" height="800"{loading} decoding="async">'
    )


def product_card(p, *, show_type: bool = False):
    type_html = f'\n    <div class="product-type">{esc(p["kind"])}</div>' if show_type else ""
    return f"""<a class="product-card reveal" href="product-{esc(p['slug'])}.html" data-category="{esc(p['category'])}">
  <div class="product-media">{mockup_img(p, alt=p["name"], lazy=True)}</div>
  <div class="product-copy">{type_html}
    <div class="product-row"><h3>{esc(p['name'])}</h3><span class="price">{esc(p['priceLabel'])}</span></div>
  </div>
</a>"""


def policy_bar(current: str) -> str:
    items = (
        ("faq", "FAQ", "faq.html"),
        ("shipping", "Shipping", "shipping.html"),
        ("privacy", "Privacy", "privacy.html"),
        ("contact", "Contact", "contact.html"),
    )
    links = []
    for key, label, href in items:
        cur = ' aria-current="page"' if current == key else ""
        links.append(f'<a href="{esc(href)}"{cur}>{esc(label)}</a>')
    return f'<nav class="policy-bar" aria-label="Shop information">{"".join(links)}</nav>'


def kind_card(key, title, page):
    preview = next(p for p in PRODUCTS if p["category"] == key)
    return f"""<a class="kind-card reveal" href="{esc(page)}" data-kind="{esc(key)}">
  <div class="kind-card-media">{mockup_img(preview, alt=title, lazy=True)}</div>
  <div class="kind-card-copy">
    <h3>{esc(title)}</h3>
  </div>
</a>"""


def catalog_section(key, title, price, blurb, page, *, heading_id: str, link_to_collection: bool):
    items = [p for p in PRODUCTS if p["category"] == key]
    cards = "\n".join(product_card(p) for p in items)
    grid_cls = "product-grid two" if len(items) < 3 else "product-grid"
    link = f'\n      <a class="text-link" href="{esc(page)}">Shop {esc(title.lower())}</a>' if link_to_collection else ""
    return f"""<section class="section tight shop-section" id="{esc(heading_id)}" aria-labelledby="{esc(heading_id)}-heading">
  <div class="shell">
    <div class="section-head">
      <div>
        <h2 id="{esc(heading_id)}-heading">{esc(title)}</h2>
        <p>{esc(blurb)}</p>
      </div>{link}
    </div>
    <div class="{grid_cls}">{cards}</div>
  </div>
</section>"""


def item_list_ld(url: str, name: str, products):
    return {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": name,
        "url": url,
        "mainEntity": {
            "@type": "ItemList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": i + 1,
                    "url": f"https://habibicraftsco.com/product-{p['slug']}.html",
                    "name": p["name"],
                }
                for i, p in enumerate(products)
            ],
        },
    }


def wrap(head, current, main, prefix=""):
    return f"""{head}
<body>
<a class="skip-link" href="#main">Skip to content</a>
{nav(current, prefix)}
<main id="main">
{main}
</main>
{footer(prefix)}
</body>
</html>
"""


def write(name: str, html: str):
    # Prose pages are hand-maintained and carry reviewed copy; this builder
    # would replace them with generated text. Skip them even under --force.
    if name in _PROS:
        print("skipped (hand-written, not generated)", name)
        return
    path = SITE / name
    path.write_text(html)
    print("wrote", path.relative_to(ROOT))


# --- index ---
home_kinds = "\n".join(kind_card(key, title, page) for key, title, _, _, page in GROUPS)
home_featured = "\n".join(product_card(BY_SLUG[slug]) for slug in FEATURED_SLUGS)

home_ld = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": ["Store", "Organization"],
            "@id": "https://habibicraftsco.com/#store",
            "name": "Habibi Crafts Co",
            "url": "https://habibicraftsco.com/",
            "logo": "https://habibicraftsco.com/assets/logo.png",
            "image": "https://habibicraftsco.com/assets/og-share.png",
            "description": "A husband-and-wife shop in California. Mugs, tees, totes, onesies, and prints, made after you order them.",
            "address": {"@type": "PostalAddress", "addressRegion": "CA", "addressCountry": "US"},
            "areaServed": {"@type": "Country", "name": "US"},
        },
        {
            "@type": "WebSite",
            "@id": "https://habibicraftsco.com/#website",
            "url": "https://habibicraftsco.com/",
            "name": "Habibi Crafts Co",
            "publisher": {"@id": "https://habibicraftsco.com/#store"},
            "inLanguage": "en-US",
        },
    ],
}

# LOCKED George 2026-09-02 — do not rewrite without YES.
write(
    "index.html",
    wrap(
        page_head(
            "Habibi Crafts Co",
            "Our small business. We make all kinds of crafts. Printed after you order.",
            "https://habibicraftsco.com/",
            extra_ld=[home_ld],
            og_image_alt="Habibi Crafts Co wordmark, established 2024",
        ),
        "home",
        f"""  <section class="shop-intro">
    <div class="shell">
      <div class="eyebrow">Habibi Crafts Co · California</div>
      <h1>Our small business</h1>
      <p class="lede">We make all kinds of crafts. Gifts for weddings, bachelor and bachelorette parties, and whoever you’re shopping for.</p>
    </div>
  </section>
  <section class="section tight" id="shop-by-collection" aria-labelledby="shop-by-collection-heading">
    <div class="shell">
      <div class="section-head">
        <h2 id="shop-by-collection-heading">Shop by collection</h2>
        <a class="text-link" href="shop.html">See everything</a>
      </div>
      <div class="kind-grid">{home_kinds}</div>
    </div>
  </section>
  <section class="section tight" id="from-the-shop" aria-labelledby="from-the-shop-heading">
    <div class="shell">
      <div class="section-head">
        <h2 id="from-the-shop-heading">From the shop</h2>
        <a class="text-link" href="shop.html">See everything</a>
      </div>
      <div class="product-grid featured">{home_featured}</div>
    </div>
  </section>
  <section class="section tight" id="shop-note"><div class="shell shop-note reveal">
    <p>This is our small business. We design the pieces. They’re printed after you order.</p>
    <a class="text-link" href="about.html">About</a>
  </div></section>""",
    ),
)

# --- shop ---
shop_sections = "\n".join(
    catalog_section(key, title, price, blurb, page, heading_id=key, link_to_collection=True)
    for key, title, price, blurb, page in GROUPS
)

write(
    "shop.html",
    wrap(
        page_head(
            "Shop | Habibi Crafts Co",
            "Mugs, tees, totes, onesies, and prints. We’ll keep adding.",
            "https://habibicraftsco.com/shop.html",
            extra_ld=[item_list_ld("https://habibicraftsco.com/shop.html", "Shop Habibi Crafts Co", PRODUCTS)],
            og_image_alt="Habibi Crafts Co wordmark, established 2024",
        ),
        "shop",
        f"""  <section class="catalog-head"><div class="shell">
    <h1>The shop</h1>
    <p class="lede">We’ll keep adding.</p>
    {kind_bar("all")}
  </div></section>
{shop_sections}""",
    ),
)

# --- collection pages ---
for key, title, price, blurb, page in GROUPS:
    items = [p for p in PRODUCTS if p["category"] == key]
    cards = "\n".join(product_card(p) for p in items)
    grid_cls = "product-grid two" if len(items) < 3 else "product-grid"
    write(
        page,
        wrap(
            page_head(
                f"{title} | Habibi Crafts Co",
                f"{blurb} {price}.",
                f"https://habibicraftsco.com/{page}",
                extra_ld=[item_list_ld(f"https://habibicraftsco.com/{page}", f"{title} — Habibi Crafts Co", items)],
                og_image=f"https://habibicraftsco.com/{mockup_src(items[0])}",
                og_image_alt=items[0]["name"],
                og_w="800",
                og_h="800",
            ),
            "shop",
            f"""  <section class="catalog-head"><div class="shell">
    <h1>{esc(title)}</h1>
    <p class="lede">{esc(blurb)} {esc(price)}.</p>
    {kind_bar(key)}
  </div></section>
  <section class="section tight"><div class="shell">
    <div class="{grid_cls}">{cards}</div>
  </div></section>""",
        ),
    )

# --- product pages ---
for p in PRODUCTS:
    siblings = [x for x in PRODUCTS if x["category"] == p["category"] and x["slug"] != p["slug"]]
    related = "\n".join(product_card(x) for x in siblings)
    related_h2 = {
        "mugs": "More mugs",
        "tees": "More tees",
        "totes": "More totes",
        "baby": "More onesies",
        "prints": "More prints",
    }[p["category"]]
    related_grid = "product-grid two" if len(siblings) < 3 else "product-grid"
    key, crumb_label, _, _, collection_page = group_for(p["category"])
    extra = ""
    if p["category"] == "tees":
        extra = '<p class="size-line">S · M · L · XL</p>'
    elif p["category"] == "baby":
        extra = '<p class="size-line">3–6 months · 6–12 months · 12–18 months</p>'
    elif p["category"] == "totes":
        extra = '<p class="size-line">One size · cotton</p>'
    elif p["category"] == "prints":
        extra = '<p class="size-line">12 × 16 inches · matte paper · no frame</p>'
    elif p["category"] == "mugs":
        extra = '<p class="size-line">11 oz · white glossy</p>'

    product_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Product",
                "@id": f"https://habibicraftsco.com/product-{p['slug']}.html#product",
                "name": p["name"],
                "description": p["blurb"],
                "image": f"https://habibicraftsco.com/{mockup_src(p)}",
                "brand": {"@type": "Brand", "name": "Habibi Crafts Co"},
                "url": f"https://habibicraftsco.com/product-{p['slug']}.html",
                "sku": p["slug"],
                "seller": {
                    "@type": "Organization",
                    "@id": "https://habibicraftsco.com/#store",
                    "name": "Habibi Crafts Co",
                    "url": "https://habibicraftsco.com/",
                },
                "offers": {
                    "@type": "Offer",
                    "url": f"https://habibicraftsco.com/product-{p['slug']}.html",
                    "priceCurrency": "USD",
                    "price": f"{p['price']:.2f}",
                    "availability": "https://schema.org/OutOfStock",
                    "itemCondition": "https://schema.org/NewCondition",
                },
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://habibicraftsco.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Shop", "item": "https://habibicraftsco.com/shop.html"},
                    {
                        "@type": "ListItem",
                        "position": 3,
                        "name": crumb_label,
                        "item": f"https://habibicraftsco.com/{collection_page}",
                    },
                    {
                        "@type": "ListItem",
                        "position": 4,
                        "name": p["name"],
                        "item": f"https://habibicraftsco.com/product-{p['slug']}.html",
                    },
                ],
            },
        ],
    }

    write(
        f"product-{p['slug']}.html",
        wrap(
            page_head(
                f"{p['name']} | Habibi Crafts Co",
                p["blurb"],
                f"https://habibicraftsco.com/product-{p['slug']}.html",
                extra_ld=[product_ld],
                og_image=f"https://habibicraftsco.com/{mockup_src(p)}",
                og_image_alt=p["name"],
                og_w="800",
                og_h="800",
            ).replace('property="og:type" content="website"', 'property="og:type" content="product"'),
            "shop",
            f"""  <div class="shell product-page">
    <div class="product-gallery" data-kind="{esc(p['category'])}">{mockup_img(p, alt=p["name"])}</div>
    <div class="product-meta">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / <a href="shop.html">Shop</a> / <a href="{esc(collection_page)}">{esc(crumb_label)}</a></nav>
      <h1>{esc(p['name'])}</h1>
      <div class="product-price">{esc(p['priceLabel'])}</div>
      {extra}
      <div class="actions"><button class="button" type="button" disabled data-checkout data-product-slug="{esc(p['slug'])}" aria-disabled="true">Notify me</button></div>
    </div>
  </div>
  <section class="section tight"><div class="shell">
    <div class="section-head"><h2>{esc(related_h2)}</h2><a class="text-link" href="{esc(collection_page)}">Shop {esc(crumb_label.lower())}</a></div>
    <div class="{related_grid}">{related}</div>
  </div></section>""",
        ),
    )

# --- about ---
# LOCKED George 2026-09-02 — do not rewrite without YES.
# Hand-written site/about.html is also in _PROS so this builder cannot wipe it.
write(
    "about.html",
    wrap(
        page_head(
            "About | Habibi Crafts Co",
            "Our small business. We make all kinds of crafts. Printed after you order.",
            "https://habibicraftsco.com/about.html",
            og_image_alt="Habibi Crafts Co — mugs, tees, totes, onesies, and prints",
            extra_ld=[
                {
                    "@context": "https://schema.org",
                    "@type": "AboutPage",
                    "name": "About — Habibi Crafts Co",
                    "url": "https://habibicraftsco.com/about.html",
                    "about": {"@id": "https://habibicraftsco.com/#store"},
                    "inLanguage": "en-US",
                }
            ],
        ),
        "about",
        """  <!-- LOCKED George 2026-09-02 — do not rewrite without YES. -->
  <section class="policy-head"><div class="shell">
    <h1>About</h1>
    <p class="lede">Our small business.</p>
  </div></section>
  <article class="editorial shell">
    <p>We’re a husband and wife. This is our small business.</p>
    <p>We make all kinds of crafts — gifts for weddings, bachelor and bachelorette parties, and everyday.</p>
    <p>What’s in the shop now is just the start. More as we add it.</p>
    <p>We design the pieces. They’re printed after you order.</p>
    <p>Thanks for supporting our small business.</p>
  </article>""",
    ),
)

# --- faq ---
faqs = [
    ("What is Habibi Crafts Co?", "A husband-and-wife shop."),
    ("What do you sell?", "Mugs, tees, totes, onesies, and prints. We’ll keep adding."),
    ("Can I order?", "Not yet. Checkout isn’t open."),
    ("How are the pieces made?", "We design them. Once checkout opens, each piece prints after you order."),
    ("What size is the mug?", "11 oz, white glossy."),
    ("What sizes are the tees?", "Unisex S, M, L, and XL."),
    ("What about the onesies?", "White. 3–6 months, 6–12 months, and 12–18 months."),
    ("What about the totes?", "Cotton. One size."),
    ("Are the prints framed?", "No. 12 × 16 inches, matte paper. Frame not included."),
    ("How much are they?", f"Mugs {label_for('mugs')}. Tees {label_for('tees')}. Totes {label_for('totes')}. Onesies {label_for('baby')}. Prints {label_for('prints')}."),
    ("How does shipping work?", "Free US shipping on orders $39 and up. $6.99 flat below that. Checkout isn’t open yet."),
    ("How do I reach you?", "We haven’t posted a public email or phone yet. When we do, it will be on the contact page."),
]
faq_html = "".join(
    f'<details class="faq-item"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in faqs
)
faq_ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs
    ],
}
write(
    "faq.html",
    wrap(
        page_head(
            "FAQ | Habibi Crafts Co",
            "Sizes, checkout, and how pieces are made.",
            "https://habibicraftsco.com/faq.html",
            extra_ld=[faq_ld],
        ),
        "faq",
        f"""  <section class="policy-head"><div class="shell">
    <h1>FAQ</h1>
    <p class="lede">Sizes, checkout, and how pieces are made.</p>
    {policy_bar("faq")}
  </div></section>
  <section class="section tight"><div class="shell faq-list">{faq_html}</div></section>""",
    ),
)

# --- shipping ---
write(
    "shipping.html",
    wrap(
        page_head(
            "Shipping | Habibi Crafts Co",
            "Checkout isn’t open yet. When we start taking orders, pieces print after you order, then they ship.",
            "https://habibicraftsco.com/shipping.html",
            extra_ld=[
                {
                    "@context": "https://schema.org",
                    "@type": "WebPage",
                    "name": "Shipping — Habibi Crafts Co",
                    "url": "https://habibicraftsco.com/shipping.html",
                    "isPartOf": {"@id": "https://habibicraftsco.com/#website"},
                }
            ],
        ),
        "",
        f"""  <article class="legal-shell">
    <h1>Shipping</h1>
    <p class="legal-updated">Last updated September 3, 2026</p>
    {policy_bar("shipping")}
    <h2>Orders</h2>
    <p>We are not taking orders yet. Checkout is closed.</p>
    <h2>When we open</h2>
    <p>Pieces will print after you order, then they will ship. We will post timing, rates, and where we ship when checkout opens. We do not have those details yet.</p>
    <h2>Returns</h2>
    <p>We will publish a return policy when we start taking orders.</p>
  </article>""",
    ),
)

# --- contact ---
write(
    "contact.html",
    wrap(
        page_head(
            "Contact | Habibi Crafts Co",
            "We’re a husband-and-wife shop. We haven’t posted a public way to reach us yet.",
            "https://habibicraftsco.com/contact.html",
            extra_ld=[
                {
                    "@context": "https://schema.org",
                    "@type": "ContactPage",
                    "name": "Contact — Habibi Crafts Co",
                    "url": "https://habibicraftsco.com/contact.html",
                    "about": {"@id": "https://habibicraftsco.com/#store"},
                    "inLanguage": "en-US",
                }
            ],
        ),
        "",
        f"""  <section class="policy-head"><div class="shell">
    <h1>Contact</h1>
    <p class="lede">We’re a husband-and-wife shop.</p>
    {policy_bar("contact")}
  </div></section>
  <article class="editorial shell">
    <p>We haven’t posted a public email, phone, or address yet. When we have a way to reach us, it will be here.</p>
    <p>For sizes and how pieces are made, see the <a class="text-link" href="faq.html">FAQ</a>.</p>
  </article>""",
    ),
)

# --- privacy ---
write(
    "privacy.html",
    wrap(
        page_head(
            "Privacy | Habibi Crafts Co",
            "A short note on this shop site. Checkout is not open. We do not collect payment information.",
            "https://habibicraftsco.com/privacy.html",
            extra_ld=[
                {
                    "@context": "https://schema.org",
                    "@type": "WebPage",
                    "name": "Privacy — Habibi Crafts Co",
                    "url": "https://habibicraftsco.com/privacy.html",
                    "isPartOf": {"@id": "https://habibicraftsco.com/#website"},
                }
            ],
        ),
        "",
        f"""  <article class="legal-shell">
    <h1>Privacy</h1>
    <p class="legal-updated">Last updated September 3, 2026</p>
    {policy_bar("privacy")}
    <h2>This site</h2>
    <p>This is a static shop site on GitHub Pages. The host may log visits the way any web host does.</p>
    <h2>Orders</h2>
    <p>Checkout is not open. We are not collecting payment details, accounts, or customer lists.</p>
    <h2>Analytics</h2>
    <p>We use Google Analytics 4 to understand how the site is used. It sets first-party cookies named _ga and _ga_JB4HYEKKWY, which last up to two years unless you clear them. You can turn analytics off with Cookie choices. If your browser sends Global Privacy Control or Do Not Track, you're never tracked, and Cookie choices stays off and locked. Google keeps the analytics data for the retention period set in our Google Analytics account.</p>
    <h2>Ads and lists</h2>
    <p>There are no ads on this site. We do not sell lists. We do not have a customer list to sell.</p>
    <h2>Changes</h2>
    <p>We will update this page if checkout, ads, or how we measure traffic changes.</p>
  </article>""",
    ),
)

# --- 404 uses root-absolute paths ---
four_head = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#7d2e21">
<title>Page not found | Habibi Crafts Co</title>
<link rel="icon" type="image/png" href="/assets/logo.png">
<link rel="apple-touch-icon" href="/assets/logo.png">
<link rel="stylesheet" href="/styles.css?v={ASSET_V}">
<script defer src="/app.js"></script>
</head>"""
write(
    "404.html",
    wrap(
        four_head,
        "",
        """  <section class="catalog-head"><div class="shell">
    <h1>This page isn’t here.</h1>
    <p class="lede">It may have moved. The shop is still on this site.</p>
    <div class="actions"><a class="button" href="/">Go home</a><a class="button secondary" href="/shop.html">Shop</a></div>
  </div></section>""",
        prefix="/",
    ),
)

# --- sitemap ---
urls = [
    ("https://habibicraftsco.com/", "1.0", "weekly"),
    ("https://habibicraftsco.com/shop.html", "0.9", "weekly"),
]
for _, _, _, _, page in GROUPS:
    urls.append((f"https://habibicraftsco.com/{page}", "0.85", "weekly"))
urls.extend(
    [
        ("https://habibicraftsco.com/about.html", "0.7", "monthly"),
        ("https://habibicraftsco.com/faq.html", "0.6", "monthly"),
        ("https://habibicraftsco.com/shipping.html", "0.5", "monthly"),
        ("https://habibicraftsco.com/contact.html", "0.5", "monthly"),
        ("https://habibicraftsco.com/privacy.html", "0.3", "yearly"),
    ]
)
for p in PRODUCTS:
    urls.append((f"https://habibicraftsco.com/product-{p['slug']}.html", "0.8", "weekly"))
body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for loc, pri, freq in urls:
    body.append(
        f"  <url><loc>{loc}</loc><lastmod>{SITEMAP_LASTMOD}</lastmod><changefreq>{freq}</changefreq><priority>{pri}</priority></url>"
    )
body.append("</urlset>")
(SITE / "sitemap.xml").write_text("\n".join(body) + "\n")
print("wrote site/sitemap.xml")
