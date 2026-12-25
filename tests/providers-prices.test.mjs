import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import {
  BUILTIN_PRICE_TABLES, quoteAt, priceSnapshotOf,
} from '../pricing.js';
import {
  DEEPSEEK_PRICING_URL, MODELS_DEV_URL,
  parseDeepSeekPricingMarkdown, buildModelsDevTables, createPriceService, shanghaiDate,
} from '../price-sync.js';
import { extraCapability, manualProviders, infoOnlyProviders, manualProviderById } from '../extended-providers.js';
import { apply as applyHost } from '../index.js';

const DEEPSEEK_MD = [
  '| 模型 | 模型 | 模型 | deepseek-flash(1) | deepseek-v4-pro |',
  '| --- | --- | --- | --- | --- |',
  '| 模型版本 | 模型版本 | 模型版本 | DeepSeek-V4.1-Flash-1214 | DeepSeek-V4-Pro-0813 |',
  '| 价格(2) | 百万tokens输入 / （缓存命中） | 空闲时段 | 0.02元 | 0.15元 |',
  '| 价格(2) | 百万tokens输入 / （缓存命中） | 高峰时段 | 0.04元 | 0.30元 |',
  '| 价格(2) | 百万tokens输入 / （缓存未命中） | 空闲时段 | 1元 | 4.5元 |',
  '| 价格(2) | 百万tokens输入 / （缓存未命中） | 高峰时段 | 2元 | 9.0元 |',
  '| 价格(2) | 百万tokens输出 | 空闲时段 | 4元 | 13.5元 |',
  '| 价格(2) | 百万tokens输出 | 高峰时段 | 8元 | 27.0元 |',
  '| 并发限制(3) | 并发限制(3) | 并发限制(3) | 2500 | 500 |',
].join('\n');

const CATALOG = {
  moonshotai: {
    models: {
      'Kimi-K3': { cost: { input: 3, output: 15, cache_read: 0.3, cache_write: 3 } },
      'Broken': { cost: { input: 1 } },
    },
  },
  zai: {
    models: {
      'GLM-5.4': { cost: { input: 1.4, output: 4.4, cache_read: 0.26, cache_write: 0 } },
      'Mystery': { cost: { input: 0, output: 0 } },
    },
  },
  minimax: {
    models: {
      'MiniMax-M4-Highspeed': { cost: { input: 1.6, output: 6.2, cache_read: 0.1, tiers: [{ input: 3, output: 12 }] } },
      'Free-Thing': { cost: { input: 0, output: 0 } },
    },
  },
  'novita-ai': { models: { 'Moonshotai/Kimi-K3': { cost: { input: 3, output: 15, cache_read: 0.3 } } } },
  siliconflow: { models: { 'Moonshotai/Kimi-K3': { cost: { input: 2.7, output: 13.5, cache_read: 0.27 } } } },
  // Deliberately present in the feed but not eligible for overlay:
  deepseek: { models: { 'deepseek-flash': { cost: { input: 0.15, output: 0.6 } } } },
  'minimax-cn': { models: { 'MiniMax-M3': { cost: { input: 0.31, output: 1.2 } } } },
  xiaomi: { models: { 'mimo-v2.6-pro': { cost: { input: 0.4, output: 0.8 } } } },
  openrouter: { models: { 'anything/model': { cost: { input: 1, output: 2 } } } },
};

test('DeepSeek official Markdown parser reads CNY peak and idle prices, models and aliases', () => {
  const table = parseDeepSeekPricingMarkdown(DEEPSEEK_MD, Date.UTC(2026, 11, 24, 18, 0, 0));
  assert.ok(table);
  assert.equal(table.currency, 'CNY');
  assert.equal(table.source, 'deepseek-official');
  assert.equal(table.sourceUrl, DEEPSEEK_PRICING_URL);
  assert.equal(table.asOf, '2026-12-25');
  assert.deepEqual(Object.keys(table.models).sort(), ['deepseek-flash', 'deepseek-v4-pro']);
  assert.deepEqual(table.models['deepseek-flash'], {
    standard: { input: 2, cacheRead: 0.04, cacheWrite: 0, output: 8 },
    offPeak: { input: 1, cacheRead: 0.02, cacheWrite: 0, output: 4 },
  });
  assert.deepEqual(table.models['deepseek-v4-pro'].offPeak, { input: 4.5, cacheRead: 0.15, cacheWrite: 0, output: 13.5 });
  assert.equal(table.aliases['deepseek-v4-flash'], 'deepseek-flash');
  assert.equal(table.aliases['deepseek-v4-flash-vision-exp'], 'deepseek-flash');
  assert.equal(table.models['deepseek-chat'], undefined);
  assert.equal(table.schedule.holidays, true);
  assert.deepEqual(table.schedule.peakWindows, [[9, 12], [14, 18]]);
  const changed = parseDeepSeekPricingMarkdown(DEEPSEEK_MD.replace('| 2元 | 9.0元 |', '| 2.5元 | 10元 |'), Date.UTC(2026, 11, 24));
  assert.equal(changed.models['deepseek-flash'].standard.input, 2.5);
  assert.equal(changed.models['deepseek-v4-pro'].standard.input, 10);
  assert.equal(parseDeepSeekPricingMarkdown('# changed page with no table', Date.now()), null);
  const partial = parseDeepSeekPricingMarkdown(DEEPSEEK_MD.replace('| 8元 | 27.0元 |', '| 8元 | — |'), Date.now());
  assert.ok(partial.models['deepseek-flash']);
  assert.equal(partial.models['deepseek-v4-pro'], undefined);
});

test('models.dev tables overlay only USD flat-price providers and normalise model ids', () => {
  const tables = buildModelsDevTables(CATALOG, Date.UTC(2026, 11, 24, 18, 0, 0));
  assert.deepEqual(Object.keys(tables).sort(), ['minimax', 'moonshotai', 'novita', 'siliconflow', 'zai']);
  for (const table of Object.values(tables)) {
    assert.equal(table.currency, 'USD');
    assert.equal(table.source, 'models.dev');
    assert.equal(table.asOf, '2026-12-25');
  }
  assert.deepEqual(tables.moonshotai.models['kimi-k3'], {
    standard: { input: 3, cacheRead: 0.3, cacheWrite: 3, output: 15 },
  });
  assert.equal(tables.moonshotai.models.broken, undefined);
  assert.equal(tables.zai.models.mystery, undefined);
  assert.ok(tables.minimax.models['minimax-m4-highspeed']);
  assert.ok(tables.minimax.models['free-thing']);
  assert.equal(tables.minimax.models['minimax-m4-highspeed'].standard.input, 1.6);
  assert.ok(tables.novita.models['moonshotai/kimi-k3']);
  assert.ok(tables.siliconflow.models['moonshotai/kimi-k3']);
  assert.equal(tables.deepseek, undefined);
  assert.equal(tables['minimax-cn'], undefined);
  assert.equal(tables.xiaomi, undefined);
  assert.equal(tables.openrouter, undefined);
  assert.deepEqual(buildModelsDevTables(null, Date.now()), {});
});

test('live tables overlay built-ins for pricing without mutating the baseline', () => {
  const liveDeepSeek = parseDeepSeekPricingMarkdown(DEEPSEEK_MD.replace('| 2元 | 9.0元 |', '| 2.5元 | 10元 |'), Date.now());
  const liveZai = buildModelsDevTables(CATALOG, Date.now()).zai;
  const tables = { ...BUILTIN_PRICE_TABLES, 'deepseek-account': liveDeepSeek, 'deepseek-official': liveDeepSeek, deepseek: liveDeepSeek, zai: liveZai };
  const peak = Date.UTC(2026, 11, 24, 2, 0, 0);   // Thursday 10:00 Beijing
  const idle = Date.UTC(2026, 11, 24, 12, 30, 0); // Thursday 20:30 Beijing
  const peakQuote = quoteAt('deepseek-flash', peak, 'deepseek-account', undefined, tables);
  assert.equal(peakQuote.input, 2.5);
  assert.equal(peakQuote.window, 'peak');
  assert.equal(peakQuote.currency, 'CNY');
  const idleQuote = quoteAt('deepseek-flash', idle, 'deepseek-account', undefined, tables);
  assert.equal(idleQuote.input, 1);
  assert.equal(idleQuote.output, 4);
  assert.equal(idleQuote.window, 'idle');
  assert.equal(quoteAt('deepseek-v4-pro', idle, 'deepseek-official', undefined, tables).input, 4.5);
  assert.equal(quoteAt('deepseek-chat', idle, 'deepseek-official', undefined, tables).known, false);
  assert.equal(quoteAt('deepseek-v4-flash', idle, 'deepseek-official', undefined, tables).model, 'deepseek-flash');
  assert.equal(quoteAt('glm-5.4', peak, 'zai', undefined, tables).input, 1.4);
  assert.equal(quoteAt('MiniMax-M4-Highspeed', peak, 'minimax', undefined, tables).known, false);
  assert.equal(quoteAt('minimax-m3', peak, 'minimax-cn', undefined, tables).currency, 'CNY');
  assert.equal(priceSnapshotOf('deepseek-official', tables).asOf, shanghaiDate(Date.now()));
  // Baseline table for the same provider is untouched.
  assert.equal(quoteAt('deepseek-flash', peak, 'deepseek-account').input, 2);
  assert.equal(quoteAt('glm-5.4', peak, 'zai').known, false);
});

function tempCacheDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsab-prices-'));
}

function fakeFetch(log, { failModelsDev = false } = {}) {
  return async (url) => {
    log.push(url);
    if (url === DEEPSEEK_PRICING_URL) return new Response(DEEPSEEK_MD, { status: 200 });
    if (url === MODELS_DEV_URL) {
      if (failModelsDev) throw new Error('offline');
      return new Response(JSON.stringify(CATALOG), { status: 200 });
    }
    throw new Error('unexpected url');
  };
}

test('price service refreshes, overlays, stores only public snapshots in cache, and falls back on failures', async () => {
  const cacheDir = tempCacheDir();
  try {
    const now = Date.UTC(2026, 11, 24, 18, 0, 0);
    const log = [];
    const service = createPriceService({ cacheDir, fetchImpl: fakeFetch(log), now: () => now });
    assert.equal(service.tables(), BUILTIN_PRICE_TABLES);
    assert.equal(service.meta('deepseek-account').source, 'builtin');
    const first = await service.refresh();
    assert.equal(first.changed, true);
    assert.equal(first.deepseek, true);
    assert.equal(first.modelsDev, true);
    assert.deepEqual(log.sort(), [DEEPSEEK_PRICING_URL, MODELS_DEV_URL].sort());
    const liveTables = service.tables();
    assert.notEqual(liveTables, BUILTIN_PRICE_TABLES);
    assert.equal(liveTables['deepseek-account'].currency, 'CNY');
    assert.equal(liveTables['deepseek-official'].asOf, '2026-12-25');
    assert.equal(liveTables.zai.models['glm-5.4'].standard.input, 1.4);
    assert.equal(liveTables.moonshotai.models['kimi-k3'].standard.cacheWrite, 3);
    assert.equal(service.meta('deepseek-account').source, 'deepseek-official');
    assert.equal(service.meta('zai').source, 'models.dev');
    assert.equal(service.meta('minimax-cn').source, 'builtin');
    assert.equal(service.meta('openrouter').source, 'builtin');
    const cacheFile = path.join(cacheDir, 'prices-v1.json');
    assert.ok(fs.existsSync(cacheFile));
    const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(saved.version, 1);
    assert.ok(saved.deepseek.models['deepseek-flash']);
    assert.ok(saved.modelsDev.tables.zai);
    assert.equal(saved.modelsDev.tables.deepseek, undefined);
    assert.ok(!fs.readFileSync(cacheFile, 'utf8').toLowerCase().includes('apikey'));

    // Still fresh: a plain refresh does no network I/O.
    const before = log.length;
    const skipped = await service.refresh();
    assert.equal(skipped.skipped, true);
    assert.equal(log.length, before);

    // A fresh instance loads the disk cache immediately, even when offline.
    let failures = 0;
    const offline = createPriceService({ cacheDir, fetchImpl: async () => { failures += 1; throw new Error('offline'); }, now: () => now + 1000 });
    assert.equal(offline.meta('deepseek-account').source, 'deepseek-official');
    assert.equal(offline.tables().zai.models['glm-5.4'].standard.input, 1.4);
    const after = await offline.refresh({ force: true });
    assert.equal(after.changed, false);
    assert.equal(failures, 2);
    assert.equal(offline.tables()['deepseek-account'].models['deepseek-flash'].standard.input, 2);
    assert.equal(offline.meta('zai').source, 'models.dev');
    offline.dispose();
    service.dispose();
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('price service keeps built-ins when offline and backs off failed retries', async () => {
  const cacheDir = tempCacheDir();
  try {
    let now = Date.UTC(2026, 11, 24, 18, 0, 0);
    let calls = 0;
    const service = createPriceService({
      cacheDir, now: () => now,
      fetchImpl: async () => { calls += 1; throw new Error('offline'); },
    });
    const result = await service.refresh();
    assert.equal(result.changed, false);
    assert.equal(calls, 2);
    assert.equal(service.tables(), BUILTIN_PRICE_TABLES);
    assert.equal(service.meta('zai').source, 'builtin');
    assert.equal((await service.refresh()).skipped, true);
    assert.equal(calls, 2);
    now += 6 * 60 * 1000;
    await service.refresh();
    assert.equal(calls, 4);
    service.dispose();
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('manual provider catalog exposes balance kinds, primary credential refs, and honest info-only rows', () => {
  const zh = manualProviders('zh');
  const en = manualProviders('en');
  assert.equal(zh.length, 20);
  assert.equal(en.length, 20);
  const step = manualProviderById('stepfun');
  assert.equal(step.primaryRef, 'STEPFUN_API_KEY');
  assert.equal(step.configurable, true);
  assert.equal(step.model, '__account__');
  assert.equal(manualProviderById('tokenbank').configurable, false);
  assert.equal(manualProviderById('unknown'), null);
  assert.equal(zh.find((p) => p.id === 'mimo-token-plan').kind, 'usage');
  assert.equal(zh.find((p) => p.id === 'zai').kind, 'balance');
  assert.match(zh.find((p) => p.id === 'stepfun').name, /StepFun/);
  assert.match(en.find((p) => p.id === 'dashscope').name, /experimental/i);
  const extra = extraCapability('stepfun');
  assert.equal(extra.kind, 'balance');
  assert.ok(extra.refs.includes('STEPFUN_API_KEY'));
  assert.equal(extraCapability('unknown'), null);
  const info = infoOnlyProviders('zh');
  assert.ok(info.length >= 15);
  assert.ok(info.some((item) => item.id === 'openai'));
  assert.ok(info.some((item) => item.id === 'siliconflow-cn'));
});

function mockResponse() {
  return {
    status: 0, headers: null, raw: '', headersSent: false,
    writeHead(status, headers) { this.status = status; this.headers = headers; this.headersSent = true; },
    end(text = '') { this.raw = text; },
    json() { return JSON.parse(this.raw); },
  };
}

function mockRequest(method, url, body, headers = {}) {
  const baseHeaders = { host: '127.0.0.1:4381', ...headers };
  if (body !== undefined) baseHeaders['content-type'] = baseHeaders['content-type'] || 'application/json';
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  req.method = method;
  req.url = url;
  req.headers = baseHeaders;
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

test('Host directory and credential routes validate input, save only allowed refs, and never echo keys', async () => {
  const routes = new Map();
  const disposers = [];
  const values = {
    DEEPSEEK_API_KEY: 'ds-key-example',
    MOONSHOTAI_CN_API_KEY: 'ms-key-example',
    MINIMAX_CN_API_KEY: 'mm-key-example',
  };
  const credentials = {
    async resolve(ref) { return Object.prototype.hasOwnProperty.call(values, ref) ? { value: values[ref] } : null; },
    async set(ref, value) { values[ref] = value; },
    async readRecord(key) { return key === 'dsh-tokenbank/identity' ? { payload: { sessionToken: 'portal-session-example' } } : null; },
  };
  let priceStarted = 0;
  let priceDisposed = 0;
  const priceCalls = [];
  const fakePrices = {
    tables: () => BUILTIN_PRICE_TABLES,
    meta: () => ({ source: 'builtin', sourceUrl: null, fetchedAt: 0 }),
    ensureFresh(options) { priceCalls.push(options); },
    start() { priceStarted += 1; },
    dispose() { priceDisposed += 1; },
  };
  const ctx = {
    webServer: { host: '127.0.0.1', register(route) { routes.set(route.path, route); return () => {}; } },
    effect(fn) { const disposer = fn(); if (typeof disposer === 'function') disposers.push(disposer); },
    credentials,
    deepseekAccount: { async getState() { return { status: 'credential-stored' }; } },
    llm: { listProviders: () => [] },
    logger: { warn() {} },
  };
  applyHost(ctx, { priceService: fakePrices });
  assert.equal(priceStarted, 1);
  assert.ok(routes.has('/api/account-balance/providers'));
  assert.ok(routes.has('/api/account-balance/credential'));
  assert.ok(routes.has('/api/account-balance/summary'));
  const providersRoute = routes.get('/api/account-balance/providers');
  const credentialRoute = routes.get('/api/account-balance/credential');

  async function getProviders() {
    const res = mockResponse();
    await providersRoute.handler(mockRequest('GET', '/api/account-balance/providers?locale=zh'), res);
    return res;
  }
  let res = await getProviders();
  assert.equal(res.status, 200);
  let body = res.json();
  assert.equal(body.ok, true);
  assert.equal(body.providers.length, 20);
  assert.deepEqual(body.providers.filter((p) => p.configured).map((p) => p.id).sort(), ['deepseek-account', 'deepseek-official', 'minimax-cn', 'moonshotai-cn', 'tokenbank']);
  assert.equal(body.providers.find((p) => p.id === 'stepfun').configured, false);
  assert.ok(body.infoOnly.some((item) => item.id === 'openai'));
  assert.ok(!res.raw.includes('ds-key-example'));

  const secret = 'sk-test-only-in-memory-1234567890';
  res = mockResponse();
  await credentialRoute.handler(mockRequest('POST', '/api/account-balance/credential', { id: 'stepfun', key: secret }), res);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json(), { ok: true, id: 'stepfun', configured: true });
  assert.equal(values.STEPFUN_API_KEY, secret);
  assert.ok(!res.raw.includes(secret));
  res = await getProviders();
  assert.equal(res.json().providers.find((p) => p.id === 'stepfun').configured, true);

  const previous = values.STEPFUN_API_KEY;
  for (const [badBody, expectedError] of [
    [{ id: 'stepfun', key: 'bad key' }, 'invalid-key'],
    [{ id: 'stepfun', key: 'short' }, 'invalid-key'],
    [{ id: 'stepfun', key: 'x'.repeat(4097) }, 'invalid-key'],
    [{ id: 'unknown-provider', key: 'valid-looking-key-123' }, 'invalid-provider'],
    [{ id: 'tokenbank', key: 'valid-looking-key-123' }, 'invalid-provider'],
  ]) {
    res = mockResponse();
    await credentialRoute.handler(mockRequest('POST', '/api/account-balance/credential', badBody), res);
    assert.equal(res.status, 400);
    assert.equal(res.json().error, expectedError);
  }
  assert.equal(values.STEPFUN_API_KEY, previous);

  res = mockResponse();
  await credentialRoute.handler(mockRequest('POST', '/api/account-balance/credential', { id: 'stepfun', key: secret }, { 'content-type': 'text/plain' }), res);
  assert.equal(res.status, 415);
  res = mockResponse();
  await credentialRoute.handler(mockRequest('POST', '/api/account-balance/credential', { id: 'stepfun', key: secret }, { origin: 'https://evil.example' }), res);
  assert.equal(res.status, 403);
  res = mockResponse();
  await credentialRoute.handler(mockRequest('GET', '/api/account-balance/credential'), res);
  assert.equal(res.status, 405);
  assert.equal(values.STEPFUN_API_KEY, previous);
  for (const dispose of disposers) dispose();
  assert.equal(priceDisposed, 1);
});

test('Host summary route reports pricing source metadata from the injected price service', async () => {
  const routes = new Map();
  let summaryRoute = null;
  const fakePrices = {
    tables: () => BUILTIN_PRICE_TABLES,
    meta: (providerId) => providerId === 'deepseek-account'
      ? { source: 'deepseek-official', sourceUrl: DEEPSEEK_PRICING_URL, fetchedAt: 12345 }
      : { source: 'builtin', sourceUrl: null, fetchedAt: 0 },
    ensureFresh() {},
    start() {},
    dispose() {},
  };
  const ctx = {
    webServer: { host: '127.0.0.1', register(route) { routes.set(route.path, route); if (route.path === '/api/account-balance/summary') summaryRoute = route; return () => {}; } },
    effect(fn) { fn(); },
    credentials: { async resolve() { return null; } },
    deepseekAccount: {
      async getState() { return { status: 'credential-stored' }; },
      async getBalance() {
        return { status: 'ready', value: [{ currency: 'CNY', balance: '10.00' }], bonusWallets: [] };
      },
    },
    llm: { listProviders: () => [] },
  };
  applyHost(ctx, { priceService: fakePrices });
  const res = mockResponse();
  await summaryRoute.handler(mockRequest('GET', '/api/account-balance/summary?locale=zh&provider=deepseek-account&model=deepseek-flash'), res);
  assert.equal(res.status, 200, res.raw);
  const body = res.json();
  assert.equal(body.ok, true);
  assert.equal(body.provider.canonicalId, 'deepseek-account');
  assert.equal(body.status, 'ready');
  assert.equal(body.pricing.known, true);
  assert.equal(body.pricing.source, 'deepseek-official');
  assert.equal(body.pricing.syncedAt, 12345);
  assert.equal(typeof body.pricing.input, 'number');
});
