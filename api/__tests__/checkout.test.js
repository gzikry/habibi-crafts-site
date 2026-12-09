import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_SLUGS, catalog, encodeCartMetadata, products, resolveLineItem } from '../lib/catalog.js';
import { readConfig } from '../lib/config.js';
import { fulfillPaidSession, handleCheckout, handleHealth, handleWebhook } from '../lib/handlers.js';
import { buildPrintfulItem, buildPrintfulOrderPayload, printfulHeaders } from '../lib/printful.js';
import { encodeStripeCheckoutBody, hmacSha256Hex, shippingRateForSubtotal, verifyStripeSignature } from '../lib/stripe.js';
import { validateCheckoutInput } from '../lib/validator.js';

const LIVE_SYNC_IDS = {
  'ya-aini': 462528261,
  baladi: 462528274,
  'ya-dunia': 462528282,
  jiran: 462528284,
  maamoul: 462532463,
  'knafeh-club': 462540373,
  'khalas-habibi': 462532457,
  'ya-habayeb': 462540352,
  halawa: 476520396,
  'sit-el-kul': 476520375,
  'gather-grow': 476520279,
  'early-light': 476520353,
  'ya-teta': 462532461,
  amoura: 462540363,
  'beit-el-hobb': 462532462,
  'dar-el-hawa': 462540368,
  'habibi-crafts-hat': 473281911,
  'make-something-hat': 473281912,
  'leaf-season-hat': 473281913,
  'dad-est-2027': 495532359,
  'cool-grandma': 495531925,
  'cookie-swap-club': 495531250,
  'yalla-bye': 495531598,
  'teacher-of-tiny-humans': 495532801,
  'babys-first-christmas': 495530909,
  'dog-dad-hat': 501755488,
  'dog-mom-hat': 501755546
};

describe('catalog contract', () => {
  it('wires the live products with external ids and sync product ids', () => {
    assert.deepEqual(Object.keys(products), LIVE_SLUGS);
    assert.equal(catalog.printful_store_id, '18687336');
    for (const slug of LIVE_SLUGS) {
      const product = products[slug];
      assert.equal(product.sync_product_id, LIVE_SYNC_IDS[slug]);
      assert.equal(product.printful_product_id, LIVE_SYNC_IDS[slug]);
      assert.match(product.external_id, /^habibi-(mug|tee|tote|onesie|print|hat)-/);
      assert.ok(product.price > 0);
      assert.ok(product.variants);
      const variant = product.variants[product.default_variant];
      assert.ok(variant.external_variant_id);
      assert.ok(variant.catalog_variant_id);
    }
  });

  it('does not list unpublished fall SKUs', () => {
    const dumped = JSON.stringify(catalog).toLowerCase();
    assert.equal(dumped.includes('sweater weather'), false);
    assert.equal(Object.keys(products).some((slug) => slug.includes('sweater')), false);
  });

  it('resolves tee and onesie sizes', () => {
    const tee = resolveLineItem({ slug: 'khalas-habibi', size: 'L', quantity: 1, price_cents: 2499 });
    assert.equal(tee.external_variant_id, 'habibi-tee-khalas-habibi-natural-l');
    assert.equal(tee.sync_variant_id, 5471960272);
    const onesie = resolveLineItem({ slug: 'ya-teta', size: '3-6m', quantity: 2 });
    assert.equal(onesie.external_variant_id, 'habibi-baby-ya-teta-3-6m');
    assert.equal(onesie.sync_variant_id, 5471960286);
    assert.equal(onesie.quantity, 2);
  });
});

describe('config flags', () => {
  it('defaults checkout and ads off and keeps the Printful store id', () => {
    const config = readConfig({});
    assert.equal(config.checkoutEnabled, false);
    assert.equal(config.adsenseEnabled, false);
    assert.equal(config.printfulConfirmOrders, false);
    assert.equal(config.printfulStoreId, '18687336');
    assert.equal(config.stripeSecretKey, '');
  });

  it('keeps the production origin and fails closed when a preview omits APP_ORIGIN', () => {
    assert.equal(readConfig({}).appOrigin, 'https://habibicraftsco.com');
    assert.equal(
      readConfig({ CF_PAGES_URL: 'https://prod.pages.dev' }).appOrigin,
      'https://habibicraftsco.com'
    );
    const missingPreview = readConfig({ HABIBI_PREVIEW: '1', CF_PAGES_URL: 'https://abc.pages.dev/' });
    assert.equal(missingPreview.appOrigin, '');
    assert.match(missingPreview.configError, /APP_ORIGIN is required/);
    const missingBranch = readConfig({ CF_PAGES_BRANCH: 'preview' });
    assert.equal(missingBranch.appOrigin, '');
    assert.match(missingBranch.configError, /APP_ORIGIN is required/);
    assert.equal(
      readConfig({ HABIBI_PREVIEW: '1', CF_PAGES_BRANCH: 'main' }).appOrigin,
      'https://habibicraftsco.com'
    );
    assert.equal(
      readConfig({ HABIBI_PREVIEW: '1', APP_ORIGIN: 'https://shop.example/' }).appOrigin,
      'https://shop.example'
    );
  });

  it('does not invent publisher ids or Stripe keys', () => {
    const config = readConfig({});
    assert.equal(config.adsensePublisherId, '');
    assert.equal(config.stripePublishableKey, '');
    assert.equal(config.stripeWebhookSecret, '');
    assert.equal(config.printfulApiToken, '');
  });
});

describe('Printful v1 order payload', () => {
  it('uses recipient + external_variant_id and the current /orders endpoint', () => {
    const payload = buildPrintfulOrderPayload({
      items: [
        {
          slug: 'ya-aini',
          name: 'Ya Aini',
          price: 1499,
          quantity: 1,
          external_id: 'habibi-mug-ya-aini',
          external_variant_id: 'habibi-mug-ya-aini'
        }
      ],
      shipping: {
        name: 'Test Buyer',
        address1: '123 Main St',
        city: 'Los Angeles',
        state: 'CA',
        country: 'US',
        postal_code: '90001'
      },
      customer: { name: 'Test Buyer', email: 'buyer@example.com' },
      externalId: 'local-test-1'
    });
    assert.equal(payload.recipient.email, 'buyer@example.com');
    assert.equal(payload.recipient.state_code, 'CA');
    assert.equal(payload.items[0].external_variant_id, 'habibi-mug-ya-aini');
    assert.equal(payload.items[0].retail_price, '14.99');
    assert.equal('recipients' in payload, false);
    assert.equal('product_id' in payload.items[0], false);
    assert.equal('files' in payload.items[0], false);
  });

  it('prefers sync_variant_id when the local pull has filled it in', () => {
    const item = buildPrintfulItem({
      name: 'Ya Aini',
      price: 1499,
      quantity: 1,
      sync_variant_id: 999001,
      external_variant_id: 'habibi-mug-ya-aini'
    });
    assert.equal(item.sync_variant_id, 999001);
    assert.equal('external_variant_id' in item, false);
  });

  it('sends X-PF-Store-Id for account-level tokens', () => {
    const headers = printfulHeaders({ printfulApiToken: 'token', printfulStoreId: '18687336' });
    assert.equal(headers['X-PF-Store-Id'], '18687336');
    assert.match(headers.Authorization, /^Bearer /);
  });
});

describe('Stripe helpers', () => {
  it('encodes Checkout Sessions as form fields, not JSON blobs', () => {
    const body = encodeStripeCheckoutBody({
      lineItems: [{ slug: 'ya-aini', name: 'Ya Aini', price: 1499, quantity: 1, size: 'default' }],
      successUrl: 'https://habibicraftsco.com/?checkout=success',
      cancelUrl: 'https://habibicraftsco.com/?checkout=cancelled',
      customerEmail: 'buyer@example.com',
      idempotencyKey: 'abc',
      metadata: { cart: '[]' }
    });
    assert.equal(body.get('mode'), 'payment');
    assert.equal(body.get('line_items[0][price_data][unit_amount]'), '1499');
    assert.equal(body.get('shipping_address_collection[allowed_countries][0]'), 'US');
    assert.equal(body.has('line_items'), false);
    assert.equal(body.get('customer_email'), 'buyer@example.com');
    assert.equal(body.get('payment_intent_data[receipt_email]'), 'buyer@example.com');
    assert.equal(body.get('payment_method_types[0]'), 'card');
  });

  it('restricts Checkout to cards', () => {
    const body = encodeStripeCheckoutBody({
      lineItems: [{ slug: 'ya-aini', name: 'Ya Aini', price: 1499, quantity: 1, size: 'default' }],
      successUrl: 'https://habibicraftsco.com/?checkout=success',
      cancelUrl: 'https://habibicraftsco.com/?checkout=cancelled'
    });
    assert.equal(body.get('payment_method_types[0]'), 'card');
    assert.equal([...body.keys()].filter((key) => key.startsWith('payment_method_types')).length, 1);
  });

  it('encodes standard shipping at 3899 cents and free shipping at 3900', () => {
    const cases = [
      [3899, '699', 'Standard US shipping'],
      [3900, '0', 'Free US shipping']
    ];
    for (const [subtotal, amount, name] of cases) {
      const body = encodeStripeCheckoutBody({
        lineItems: [{ slug: 'ya-aini', name: 'Ya Aini', price: subtotal, quantity: 1, size: 'default' }],
        successUrl: 'https://habibicraftsco.com/?checkout=success',
        cancelUrl: 'https://habibicraftsco.com/?checkout=cancelled',
        shipping: shippingRateForSubtotal(subtotal)
      });
      assert.equal(body.get('shipping_options[0][shipping_rate_data][type]'), 'fixed_amount');
      assert.equal(body.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), amount);
      assert.equal(body.get('shipping_options[0][shipping_rate_data][fixed_amount][currency]'), 'usd');
      assert.equal(body.get('shipping_options[0][shipping_rate_data][display_name]'), name);
    }
  });

  it('accepts a valid Stripe-Signature and rejects a bad one', async () => {
    const secret = 'whsec_test';
    const raw = '{"type":"checkout.session.completed"}';
    const timestamp = 1_700_000_000;
    const v1 = await hmacSha256Hex(secret, `${timestamp}.${raw}`);
    const good = await verifyStripeSignature(raw, `t=${timestamp},v1=${v1}`, secret, timestamp);
    assert.equal(good.ok, true);
    const bad = await verifyStripeSignature(raw, `t=${timestamp},v1=deadbeef`, secret, timestamp);
    assert.equal(bad.ok, false);
  });
});

describe('HTTP handlers', () => {
  it('health reports checkout and ads off by default', async () => {
    const response = await handleHealth(new Request('https://example.com/api/health', { method: 'GET' }), {});
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.checkout_enabled, false);
    assert.equal(body.adsense_enabled, false);
  });

  it('returns JSON 500 when a preview has no APP_ORIGIN', async () => {
    const response = await handleHealth(
      new Request('https://example.com/api/health', { method: 'GET' }),
      { HABIBI_PREVIEW: '1', CF_PAGES_URL: 'https://abc.pages.dev' }
    );
    assert.equal(response.status, 500);
    const body = await response.json();
    assert.equal(body.error, 'app_origin_required');
    assert.match(body.message, /APP_ORIGIN is required/);
  });

  it('rejects checkout while CHECKOUT_ENABLED is false', async () => {
    const response = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'ya-aini', quantity: 1, price_cents: 1499 }],
          contact_email: 'buyer@example.com',
          idempotency_key: 'abc',
          total_amount_cents: 1499
        })
      }),
      { STRIPE_SECRET_KEY: 'sk_test_x', CHECKOUT_ENABLED: 'false' }
    );
    assert.equal(response.status, 403);
    const body = await response.json();
    assert.equal(body.checkout_enabled, false);
  });

  it('does not call Stripe when checkout is disabled', async () => {
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return new Response('nope', { status: 500 });
    };
    await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'ya-aini', quantity: 1, price_cents: 1499 }],
          contact_email: 'buyer@example.com',
          idempotency_key: 'abc'
        })
      }),
      { STRIPE_SECRET_KEY: 'sk_test_x' },
      fetchImpl
    );
    assert.equal(called, false);
  });

  it('creates a Checkout Session only when checkout is enabled (mocked Stripe)', async () => {
    const fetchImpl = async (url, init) => {
      assert.match(String(url), /checkout\/sessions/);
      assert.equal(init.headers.Authorization, 'Bearer sk_test_x');
      assert.match(init.body.toString(), /line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=1499/);
      assert.match(init.body.toString(), /shipping_options%5B0%5D%5Bshipping_rate_data%5D%5Bfixed_amount%5D%5Bamount%5D=699/);
      assert.match(init.body.toString(), /display_name%5D=Standard\+US\+shipping/);
      return new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const response = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'ya-aini', quantity: 1, price_cents: 1499 }],
          contact_email: 'buyer@example.com',
          idempotency_key: 'abc',
          total_amount_cents: 1499
        })
      }),
      { STRIPE_SECRET_KEY: 'sk_test_x', CHECKOUT_ENABLED: 'true', APP_ORIGIN: 'https://habibicraftsco.com' },
      fetchImpl
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.checkout_url, 'https://checkout.stripe.com/c/pay/cs_test_1');
  });

  it('creates a session without customer_email when contact_email is omitted', async () => {
    let posted = '';
    const fetchImpl = async (_url, init) => {
      posted = init.body.toString();
      return new Response(JSON.stringify({ id: 'cs_test_email', url: 'https://checkout.stripe.com/c/pay/cs_test_email' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const response = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'ya-aini', quantity: 1, price_cents: 1499 }],
          idempotency_key: 'no-email',
          total_amount_cents: 1499
        })
      }),
      { STRIPE_SECRET_KEY: 'sk_test_x', CHECKOUT_ENABLED: 'true', APP_ORIGIN: 'https://habibicraftsco.com' },
      fetchImpl
    );
    assert.equal(response.status, 200);
    const params = new URLSearchParams(posted);
    assert.equal(params.has('customer_email'), false);
    assert.equal(params.has('payment_intent_data[receipt_email]'), false);
    assert.equal(params.get('success_url'), 'https://habibicraftsco.com/?checkout=success&session_id={CHECKOUT_SESSION_ID}');
    assert.equal(params.get('cancel_url'), 'https://habibicraftsco.com/cart.html?checkout=cancelled');
  });

  it('checks out several lines from the server catalog and rejects one tampered price', async () => {
    let posted = '';
    const fetchImpl = async (_url, init) => {
      posted = init.body.toString();
      return new Response(JSON.stringify({ id: 'cs_test_bag', url: 'https://checkout.stripe.com/c/pay/cs_test_bag' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const env = { STRIPE_SECRET_KEY: 'sk_test_x', CHECKOUT_ENABLED: 'true', APP_ORIGIN: 'https://habibicraftsco.com' };
    const ok = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [
            { slug: 'ya-aini', quantity: 1, price_cents: 1499 },
            { slug: 'halawa', quantity: 1, size: 'default', price_cents: 3199 }
          ],
          contact_email: 'buyer@example.com',
          idempotency_key: 'bag-1',
          total_amount_cents: 4698
        })
      }),
      env,
      fetchImpl
    );
    assert.equal(ok.status, 200);
    const params = new URLSearchParams(posted);
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '1499');
    assert.equal(params.get('line_items[1][price_data][unit_amount]'), '3199');
    assert.equal(params.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0');
    assert.equal(params.get('shipping_options[0][shipping_rate_data][display_name]'), 'Free US shipping');
    assert.match(params.get('metadata[cart]'), /ya-aini/);
    assert.match(params.get('metadata[cart]'), /halawa/);
    assert.equal(params.get('customer_email'), 'buyer@example.com');
    assert.equal(params.get('payment_intent_data[receipt_email]'), 'buyer@example.com');

    let called = false;
    const tampered = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [
            { slug: 'ya-aini', quantity: 1, price_cents: 1499 },
            { slug: 'halawa', quantity: 1, price_cents: 1 }
          ],
          contact_email: 'buyer@example.com',
          idempotency_key: 'bag-2',
          total_amount_cents: 1500
        })
      }),
      env,
      async () => {
        called = true;
        return new Response('nope', { status: 500 });
      }
    );
    assert.equal(tampered.status, 409);
    const tamperedBody = await tampered.json();
    assert.match(tamperedBody.error, /price mismatch halawa/);
    assert.equal(called, false);
  });

  it('rejects an unknown slug and a quantity above 20', async () => {
    const env = { STRIPE_SECRET_KEY: 'sk_test_x', CHECKOUT_ENABLED: 'true', APP_ORIGIN: 'https://habibicraftsco.com' };
    const unknown = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'craft-club-sticker', quantity: 1, price_cents: 599 }],
          contact_email: 'buyer@example.com',
          idempotency_key: 'sticker'
        })
      }),
      env,
      async () => new Response('nope', { status: 500 })
    );
    assert.equal(unknown.status, 400);
    const unknownBody = await unknown.json();
    assert.match(unknownBody.error, /unknown product/);

    const qty = await handleCheckout(
      new Request('https://example.com/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ slug: 'ya-aini', quantity: 21, price_cents: 1499 }],
          contact_email: 'buyer@example.com',
          idempotency_key: 'qty'
        })
      }),
      env,
      async () => new Response('nope', { status: 500 })
    );
    assert.equal(qty.status, 400);
    const qtyBody = await qty.json();
    assert.match(qtyBody.error, /invalid quantity/);
  });

  it('rejects webhooks without a valid signature and never hits Printful', async () => {
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return new Response('{}', { status: 200 });
    };
    const response = await handleWebhook(
      new Request('https://example.com/api/webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=nope' },
        body: JSON.stringify({ type: 'checkout.session.completed', data: { object: {} } })
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_test', PRINTFUL_API_TOKEN: 'pf_x', CHECKOUT_ENABLED: 'true' },
      fetchImpl
    );
    assert.equal(response.status, 400);
    assert.equal(called, false);
  });

  it('does not submit a Printful order when checkout is still disabled', async () => {
    const secret = 'whsec_test';
    const payload = JSON.stringify({
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test', payment_status: 'paid', metadata: { cart: '[]' } } }
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const v1 = await hmacSha256Hex(secret, `${timestamp}.${payload}`);
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return new Response('{}', { status: 200 });
    };
    const response = await handleWebhook(
      new Request('https://example.com/api/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${timestamp},v1=${v1}` },
        body: payload
      }),
      { STRIPE_WEBHOOK_SECRET: secret, PRINTFUL_API_TOKEN: 'pf_x', CHECKOUT_ENABLED: 'false' },
      fetchImpl
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.reason, 'checkout_disabled');
    assert.equal(called, false);
  });

  it('after a verified paid session, posts to Printful v1 /orders (mocked)', async () => {
    const session = {
      id: 'cs_test_paid',
      payment_status: 'paid',
      metadata: {
        idempotency_key: 'order-1',
        cart: encodeCartMetadata([{ slug: 'ya-aini', quantity: 1, size: 'default' }])
      },
      customer_details: { name: 'Ada', email: 'ada@example.com' },
      shipping_details: {
        name: 'Ada',
        address: { line1: '1 Test Ave', city: 'LA', state: 'CA', country: 'US', postal_code: '90001' }
      }
    };
    const fetchImpl = async (url, init) => {
      const target = String(url);
      assert.match(target, /https:\/\/api\.printful\.com\/orders/);
      assert.match(target, /confirm=false/);
      assert.equal(init.headers['X-PF-Store-Id'], '18687336');
      const body = JSON.parse(init.body);
      assert.equal(body.recipient.address1, '1 Test Ave');
      assert.equal(body.items[0].sync_variant_id, 5471949732);
      assert.equal('external_variant_id' in body.items[0], false);
      return new Response(JSON.stringify({ result: { id: 77 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const result = await fulfillPaidSession(
      session,
      readConfig({
        PRINTFUL_API_TOKEN: 'pf_x',
        PRINTFUL_STORE_ID: '18687336',
        PRINTFUL_CONFIRM_ORDERS: 'false'
      }),
      fetchImpl
    );
    assert.equal(result.result.id, 77);
  });

  it('fulfills a paid held slug and warns instead of refusing it', async () => {
    const warnings = [];
    const original = console.warn;
    console.warn = (...args) => warnings.push(args.join(' '));
    const session = {
      id: 'cs_test_hat',
      payment_status: 'paid',
      metadata: {
        idempotency_key: 'order-hat',
        cart: encodeCartMetadata([{ slug: 'habibi-crafts-hat', quantity: 1, size: 'default' }])
      },
      customer_details: { name: 'Ada', email: 'ada@example.com' },
      shipping_details: {
        name: 'Ada',
        address: { line1: '1 Test Ave', city: 'LA', state: 'CA', country: 'US', postal_code: '90001' }
      }
    };
    try {
      const result = await fulfillPaidSession(
        session,
        readConfig({
          PRINTFUL_API_TOKEN: 'pf_x',
          PRINTFUL_STORE_ID: '18687336',
          PRINTFUL_CONFIRM_ORDERS: 'false'
        }),
        async (_url, init) => {
          const body = JSON.parse(init.body);
          assert.equal(body.items[0].sync_variant_id, 5506375453);
          return new Response(JSON.stringify({ result: { id: 88 } }), {
            status: 200,
            headers: { 'content-type': 'application/json' }
          });
        }
      );
      assert.equal(result.result.id, 88);
      assert.match(warnings.join('\n'), /fulfilling held slug habibi-crafts-hat/);
    } finally {
      console.warn = original;
    }
  });
});

describe('checkout validator', () => {
  it('requires items and an idempotency key, and lets Stripe collect a missing email', () => {
    const missing = validateCheckoutInput({});
    assert.ok(missing.includes('items are required'));
    assert.ok(missing.includes('idempotency_key is required'));
    assert.equal(missing.includes('valid contact_email is required'), false);

    const omitted = validateCheckoutInput({
      items: [{ slug: 'ya-aini', quantity: 1 }],
      idempotency_key: 'abc'
    });
    assert.deepEqual(omitted, []);

    const empty = validateCheckoutInput({
      items: [{ slug: 'ya-aini', quantity: 1 }],
      idempotency_key: 'abc',
      contact_email: ''
    });
    assert.ok(empty.includes('valid contact_email is required'));

    const malformed = validateCheckoutInput({
      items: [{ slug: 'ya-aini', quantity: 1 }],
      idempotency_key: 'abc',
      contact_email: 'not-an-email'
    });
    assert.ok(malformed.includes('valid contact_email is required'));

    const padded = {
      items: [{ slug: 'ya-aini', quantity: 1 }],
      idempotency_key: 'abc',
      contact_email: '  buyer@example.com  '
    };
    assert.deepEqual(validateCheckoutInput(padded), []);
    assert.equal(padded.contact_email, 'buyer@example.com');

    const blank = validateCheckoutInput({
      items: [{ slug: 'ya-aini', quantity: 1 }],
      idempotency_key: 'abc',
      contact_email: '   '
    });
    assert.ok(blank.includes('valid contact_email is required'));
  });
});
