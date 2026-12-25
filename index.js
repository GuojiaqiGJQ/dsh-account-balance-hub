// Account balance — Host half.
// Resolves the currently selected model/provider, reads only the matching
// provider account, and returns a normalized snapshot to the browser. Secrets
// never leave the Host: they are resolved per request through DSH credentials
// and only sent in authorization headers to the provider's own API.
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountCapabilityOf, makeAccountReader } from './accounts.js';
import { createPriceService } from './price-sync.js';
import {
  extraCapability,
  infoOnlyProviders,
  isExtraProvider,
  manualProviderById,
  manualProviders,
  readExtraProvider,
} from './extended-providers.js';
import {
  DEFAULT_MODEL,
  HOLIDAY_TABLE_THROUGH_YEAR,
  hasHolidayCoverage,
  isDeepSeekScheduleModel,
  isPeak,
  nextChange,
  priceSnapshotOf,
  quoteAt,
} from './pricing.js';

export const inject = ['agentDefaultModel', 'credentials', 'deepseekAccount', 'llm', 'webServer'];

const ROUTE_PATH = '/api/account-balance/summary';
const BALANCE_CACHE_OK_MS = 15000;
const BALANCE_CACHE_ERROR_MS = 8000;
const BALANCE_CACHE_MAX_AGE_MS = 120000;
const DEEPSEEK_PUBLIC_URL = 'https://api.deepseek.com';

// DSH provider routes can differ from the vendor ids used by the account table.
const PROVIDER_ALIASES = {
  'moonshotai-cn': 'moonshotai',
  'moonshot-cn': 'moonshotai',
  moonshot: 'moonshotai',
  'kimi-cn': 'moonshotai',
  kimi: 'moonshotai',
  zhipu: 'zai',
  zhipuai: 'zai',
  bigmodel: 'zai',
  'zhipu-cn': 'zai',
};

const EXTRA_REFS = {
  'moonshotai-cn': ['MOONSHOT_CN_API_KEY', 'MOONSHOTAI_CN_API_KEY'],
  moonshotai: ['MOONSHOTAI_API_KEY', 'MOONSHOT_API_KEY'],
  zhipu: ['ZHIPU_API_KEY', 'ZHIPUAI_API_KEY', 'BIGMODEL_API_KEY'],
  zai: ['ZAI_API_KEY', 'ZHIPU_API_KEY', 'ZHIPUAI_API_KEY', 'BIGMODEL_API_KEY', 'ZAI_CODING_CN_API_KEY'],
  openrouter: ['OPENROUTER_API_KEY'],
  mimo: ['MIMO_API_KEY'],
  minimax: ['MINIMAX_API_KEY'],
  'minimax-cn': ['MINIMAX_CN_API_KEY', 'MINIMAX_API_KEY'],
};

const TOKENBANK_REFS = ['TOKENBANK_API_KEY', 'TOKENBANK_CN_API_KEY'];

function isLocalHost(req, bindHost) {
  const raw = req.headers.host;
  if (typeof raw !== 'string' || raw === '') return false;
  let host = raw.trim().toLowerCase();
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    if (end === -1) return false;
    host = host.slice(1, end);
  } else {
    const idx = host.lastIndexOf(':');
    if (idx !== -1 && host.indexOf(':') === idx) host = host.slice(0, idx);
  }
  if (host === 'localhost' || host === '::1' || host === '::ffff:127.0.0.1') return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  const bind = typeof bindHost === 'string' ? bindHost.trim().toLowerCase().replace(/^\[|\]$/g, '') : '';
  return bind !== '' && host === bind;
}

// Same local-only boundary as the DSH API fence: a loopback Host, no
// cross-site marker, and an Origin (when present) matching Host. This stops a
// random web page or a DNS-rebinding hostname from reading the balance.
function isTrustedRequest(req, bindHost) {
  if (!isLocalHost(req, bindHost)) return false;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== '') {
    try {
      if (new URL(origin).host.toLowerCase() !== String(req.headers.host).toLowerCase()) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function sendJson(res, status, body) {
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

function readQuery(req) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    return url.searchParams;
  } catch {
    return new URLSearchParams();
  }
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '';
}

function readJsonBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let received = 0;
    let finished = false;
    const fail = (code) => {
      if (finished) return;
      finished = true;
      chunks.length = 0;
      try { req.resume(); } catch {}
      reject(Object.assign(new Error(code), { code }));
    };
    req.on('data', (chunk) => {
      if (finished) return;
      received += chunk.length;
      if (received > limit) return fail('too-large');
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('bad-json'), { code: 'bad-json' }));
      }
    });
    req.on('error', () => fail('read-failed'));
  });
}

function metadataFromQuery(query) {
  const locale = cleanText(query.get('locale'), 35) || 'en-US';
  const version = cleanText(query.get('version'), 32) || '0.4.0-alpha.1';
  const rawTz = Number(query.get('tz'));
  const timezoneOffsetSeconds = Number.isFinite(rawTz) && Math.abs(rawTz) <= 86400 ? Math.trunc(rawTz) : 0;
  return { version, locale, timezoneOffsetSeconds };
}

function readSelection(ctx, query) {
  // The Web client knows the model selected in THIS window/session. Prefer
  // that over the global default: two tabs or a Desktop + Web pair can have
  // different per-session models while sharing the same Host default.
  const chosenProvider = cleanText(query.get('provider'), 128).toLowerCase();
  const chosenModel = cleanText(query.get('model'), 200);
  if (chosenProvider !== '' && chosenModel !== '') {
    return { provider: chosenProvider, model: chosenModel };
  }
  try {
    const selection = ctx.agentDefaultModel.currentSelection();
    return {
      provider: selection && typeof selection.provider === 'string' ? selection.provider.trim() : '',
      model: selection && typeof selection.model === 'string' && selection.model.trim() !== '' ? selection.model.trim() : DEFAULT_MODEL,
    };
  } catch {
    return { provider: '', model: DEFAULT_MODEL };
  }
}

function capabilityFor(providerId) {
  const id = String(providerId || '').trim().toLowerCase();
  const lookup = PROVIDER_ALIASES[id] || id;
  const base = accountCapabilityOf(lookup);
  if (!base) return extraCapability(id);
  // A China-region Moonshot key should be sent only to the China endpoint.
  if (base.id === 'moonshotai' && (id === 'moonshotai-cn' || id === 'moonshot-cn' || id === 'kimi-cn')) {
    return {
      ...base,
      hosts: (base.hosts || []).filter((host) => typeof host.host === 'string' && host.host.includes('moonshot.cn')),
    };
  }
  return base;
}

function friendlyProviderName(providerId, entry, ctx) {
  if (entry && typeof entry.displayName === 'string' && entry.displayName !== '') return entry.displayName;
  try {
    const found = typeof ctx.llm?.listProviders === 'function'
      ? ctx.llm.listProviders().find((item) => item && item.id === providerId)
      : null;
    if (found && typeof found.name === 'string' && found.name.trim() !== '') return found.name.trim();
  } catch {}
  if (providerId === 'tokenbank') return 'TokenBank';
  return providerId || 'LLM';
}

function credentialRefs(providerId, entry, canonicalId) {
  const derived = String(providerId).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_API_KEY';
  const refs = [derived, ...(EXTRA_REFS[providerId] || []), ...(EXTRA_REFS[canonicalId] || []), ...((entry && entry.refs) || [])];
  if (canonicalId === 'openai-codex') refs.push('DSH_USAGE_CODEX_OAUTH_TOKEN', 'DSH_USAGE_CODEX_ACCOUNT_ID');
  if (canonicalId === 'anthropic') refs.push('DSH_USAGE_CLAUDE_OAUTH_TOKEN');
  return Array.from(new Set(refs.filter((ref) => typeof ref === 'string' && ref !== '')));
}

function usableSecret(value) {
  return typeof value === 'string' && value.trim() !== '' && /^[\x21-\x7e]+$/.test(value.trim());
}

async function resolveCredential(ctx, refs) {
  for (const ref of refs) {
    let hit;
    try {
      hit = await ctx.credentials.resolve(ref);
    } catch {
      continue;
    }
    if (!hit || typeof hit.value !== 'string' || hit.value.trim() === '') continue;
    if (!usableSecret(hit.value)) return { ok: false, code: 'bad-key', hint: ref };
    return { ok: true, value: hit.value.trim(), ref };
  }
  return { ok: false, code: 'no-key', hint: refs[0] || null };
}

function fingerprint(secret) {
  return createHash('sha256').update(secret).digest('hex').slice(0, 20);
}

// ---- exact decimal helpers for the official account wallets ---------------
const DECIMAL_RE = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;
const ZERO = { units: 0n, scale: 0 };

function parseDecimal(raw) {
  if (typeof raw !== 'string') return null;
  const match = DECIMAL_RE.exec(raw.trim());
  if (!match) return null;
  const exponent = Number(match[5] || 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 400) return null;
  const digits = (match[2] || '') + (match[3] !== undefined ? match[3] : (match[4] || ''));
  let units = BigInt(digits === '' ? '0' : digits);
  if (match[1] === '-') units = -units;
  let scale = (match[3] !== undefined ? match[3] : (match[4] || '')).length - exponent;
  if (scale < 0) {
    units *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { units, scale };
}

function addDecimal(a, b) {
  const scale = Math.max(a.scale, b.scale);
  let left = a.units;
  let right = b.units;
  if (a.scale < scale) left *= 10n ** BigInt(scale - a.scale);
  if (b.scale < scale) right *= 10n ** BigInt(scale - b.scale);
  return { units: left + right, scale };
}

function decimalToString(decimal) {
  const negative = decimal.units < 0n;
  const digits = (negative ? -decimal.units : decimal.units).toString();
  if (decimal.scale === 0) return (negative ? '-' : '') + digits;
  const padded = digits.padStart(decimal.scale + 1, '0');
  const integer = padded.slice(0, -decimal.scale);
  const fraction = padded.slice(-decimal.scale).replace(/0+$/, '');
  return (negative ? '-' : '') + integer + (fraction === '' ? '' : '.' + fraction);
}

function currencyRank(currency) {
  return currency === 'CNY' ? 0 : currency === 'USD' ? 1 : 2;
}

function normalizeAccountOutcome(outcome) {
  if (outcome === null) return { ok: false, code: 'signed-out', hint: null };
  if (!outcome || outcome.status !== 'ready') return { ok: false, code: 'service', hint: null };
  const groups = new Map();
  const group = (currency) => {
    let found = groups.get(currency);
    if (!found) {
      found = { currency, recharge: ZERO, bonus: ZERO };
      groups.set(currency, found);
    }
    return found;
  };
  const add = (wallets, field) => {
    if (!Array.isArray(wallets)) return;
    for (const wallet of wallets) {
      if (!wallet || typeof wallet.currency !== 'string') continue;
      const currency = wallet.currency.toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) continue;
      const value = parseDecimal(wallet.balance);
      if (!value) continue;
      const item = group(currency);
      item[field] = addDecimal(item[field], value);
    }
  };
  add(outcome.value, 'recharge');
  add(outcome.bonusWallets, 'bonus');
  const wallets = Array.from(groups.values())
    .map((item) => {
      const total = addDecimal(item.recharge, item.bonus);
      return {
        currency: item.currency,
        total: decimalToString(total),
        recharge: decimalToString(item.recharge),
        bonus: decimalToString(item.bonus),
      };
    })
    .sort((a, b) => currencyRank(a.currency) - currencyRank(b.currency) || a.currency.localeCompare(b.currency));
  return {
    ok: true,
    kind: 'balance',
    balance: {
      isAvailable: true,
      wallets: wallets.length > 0 ? wallets : [{ currency: 'CNY', total: '0', recharge: '0', bonus: '0' }],
    },
  };
}

function normalizeReaderResult(result) {
  if (!result || !result.ok) return { ok: false, code: result && typeof result.code === 'string' ? result.code : 'shape' };
  if (result.usage && Array.isArray(result.usage.windows) && result.usage.windows.length > 0) {
    return { ok: true, kind: 'usage', usage: { plan: result.usage.plan ?? null, windows: result.usage.windows } };
  }
  const total = result.balance && Number(result.balance.total);
  if (Number.isFinite(total)) {
    return {
      ok: true,
      kind: 'balance',
      balance: {
        isAvailable: result.balance.isAvailable !== false,
        wallets: [{
          currency: typeof result.balance.currency === 'string' && /^[A-Z]{3}$/.test(result.balance.currency.toUpperCase())
            ? result.balance.currency.toUpperCase()
            : 'CNY',
          total: String(total),
          recharge: null,
          bonus: null,
        }],
      },
    };
  }
  return { ok: false, code: result.usage ? 'empty' : 'shape' };
}

function deepseekEndpoint() {
  const base = typeof process.env.DEEPSEEK_BASE_URL === 'string' && process.env.DEEPSEEK_BASE_URL.trim() !== ''
    ? process.env.DEEPSEEK_BASE_URL.trim()
    : DEEPSEEK_PUBLIC_URL;
  return base.replace(/\/+$/, '') + '/user/balance';
}

function percentValue(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.min(100, raw));
  if (typeof raw !== 'string') return null;
  const value = Number(raw.trim().replace(/%$/, ''));
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
}

function epochMs(raw) {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num > 1e11) return Math.trunc(num);
  if (num > 1e8) return Math.trunc(num * 1000);
  return null;
}

// MiniMax M Plan's current usage endpoint reports USED percentages (the older
// remains endpoint in the vendored adapter reports remaining percentages).
async function readMiniMaxWallet(providerId, secret) {
  const origin = providerId === 'minimax' ? 'https://api.minimax.io' : 'https://api.minimax.cn';
  try {
    const response = await fetch(origin + '/account/query_balance', {
      headers: { Authorization: 'Bearer ' + secret, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    let body = null;
    try { body = await response.json(); } catch {}
    if (response.status === 401 || response.status === 403) return { ok: false, code: 'unauthorized' };
    if (!response.ok || !body || typeof body !== 'object') return { ok: false, code: 'shape' };
    if (body.base_resp && typeof body.base_resp.status_code === 'number' && body.base_resp.status_code !== 0) {
      const code = body.base_resp.status_code;
      if (code === 1004 || code === 2049) return { ok: false, code: 'unauthorized' };
      return { ok: false, code: 'shape' };
    }
    const raw = body.available_amount;
    const available = typeof raw === 'number' ? raw : (typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
    if (!Number.isFinite(available)) return { ok: false, code: 'empty' };
    return {
      ok: true,
      kind: 'balance',
      balance: {
        isAvailable: true,
        wallets: [{
          currency: providerId === 'minimax' ? 'USD' : 'CNY',
          total: String(available),
          recharge: null,
          bonus: null,
        }],
      },
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { ok: false, code: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
  }
}

async function readMiniMaxMPlan(providerId, secret) {
  const origin = providerId === 'minimax' ? 'https://api.minimax.io' : 'https://api.minimax.cn';
  try {
    const response = await fetch(origin + '/backend/account/token_plan/remains_percent', {
      headers: { Authorization: 'Bearer ' + secret, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    let body = null;
    try { body = await response.json(); } catch {}
    if (response.status === 401 || response.status === 403) return { ok: false, code: 'noPlan' };
    if (!response.ok || !body || typeof body !== 'object') return { ok: false, code: 'shape' };
    const rows = Array.isArray(body.model_remains) ? body.model_remains : [];
    const best = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const candidates = [
        ['5h', percentValue(row.current_interval_used_percent), epochMs(row.end_time)],
        ['7d', percentValue(row.current_weekly_used_percent), epochMs(row.weekly_end_time)],
      ];
      for (const [key, percent, resetsAt] of candidates) {
        if (percent === null) continue;
        const seen = best.get(key);
        if (!seen || percent > seen.percent) best.set(key, { key, percent, resetsAt });
      }
    }
    const windows = ['5h', '7d'].map((key) => best.get(key)).filter(Boolean);
    if (windows.length === 0) return { ok: false, code: 'noPlan' };
    return { ok: true, kind: 'usage', usage: { plan: 'M Plan', windows } };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { ok: false, code: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
  }
}

// TokenBank's OpenAI-compatible gateway key does not expose wallet balance.
// If the separate dsh-tokenbank plugin has a signed-in portal session, read its
// existing credential record in the Host and query the portal's /me endpoint.
// The session token stays on the Host and is never returned to the browser.
async function readTokenBank(ctx) {
  let record;
  try {
    record = await ctx.credentials.readRecord('dsh-tokenbank/identity');
  } catch {
    record = undefined;
  }
  const sessionToken = record && record.payload && typeof record.payload.sessionToken === 'string'
    ? record.payload.sessionToken.trim()
    : '';
  if (sessionToken === '') return { ok: false, code: 'account-required', hint: null };
  try {
    const response = await fetch('https://bank.skillpie.cn/api/portal/me', {
      headers: { Cookie: 'tb_portal_session=' + sessionToken, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 401 || response.status === 403) return { ok: false, code: 'account-required', hint: null };
    let body = null;
    try { body = await response.json(); } catch {}
    if (!response.ok || !body || (typeof body.code === 'number' && body.code !== 0)) return { ok: false, code: 'shape' };
    const nano = body.data && body.data.account ? body.data.account.balance_nano_usd : undefined;
    if (typeof nano !== 'number' || !Number.isFinite(nano)) return { ok: false, code: 'shape' };
    return {
      ok: true,
      kind: 'balance',
      balance: { isAvailable: true, wallets: [{ currency: 'USD', total: String(nano / 1e9), recharge: null, bonus: null }] },
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { ok: false, code: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
  }
}

export function apply(ctx, options = {}) {
  const bindHost = typeof ctx.webServer?.host === 'string' ? ctx.webServer.host : '';
  const reader = makeAccountReader({ deepseekUrl: deepseekEndpoint(), timeoutMs: 15000 });
  const cache = new Map();
  const inFlight = new Map();
  const profileDir = typeof process.env.DSH_PROFILE_DIR === 'string' && process.env.DSH_PROFILE_DIR.trim() !== ''
    ? process.env.DSH_PROFILE_DIR : null;
  const injectedPrices = options && typeof options.priceService === 'object' && options.priceService
    && typeof options.priceService.tables === 'function' ? options.priceService : null;
  const priceService = injectedPrices || createPriceService({
    cacheDir: profileDir ? join(profileDir, 'cache', 'account-balance') : join(tmpdir(), 'dsh-account-balance'),
  });
  if (typeof priceService.start === 'function') priceService.start();
  ctx.effect(() => () => { if (typeof priceService.dispose === 'function') priceService.dispose(); }, 'account-balance: price sync');

  function pruneCache(now) {
    for (const [key, record] of cache) {
      if (now - record.at >= BALANCE_CACHE_MAX_AGE_MS) cache.delete(key);
    }
  }

  async function cached(bucket, work, force) {
    const now = Date.now();
    const hit = cache.get(bucket);
    const ttl = hit && hit.value.ok ? BALANCE_CACHE_OK_MS : BALANCE_CACHE_ERROR_MS;
    if (!force && hit && now - hit.at < ttl) return hit;
    const pending = inFlight.get(bucket);
    if (pending) return pending;
    const request = (async () => {
      let value;
      try {
        value = await work();
      } catch {
        value = { ok: false, code: 'service', hint: null };
      }
      const record = { at: Date.now(), value };
      cache.set(bucket, record);
      pruneCache(Date.now());
      return record;
    })();
    inFlight.set(bucket, request);
    try {
      return await request;
    } finally {
      if (inFlight.get(bucket) === request) inFlight.delete(bucket);
    }
  }

  async function readAccount(providerId, entry, selection, meta, force) {
    if (!entry) {
      if (providerId === 'tokenbank') {
        const record = await cached('tokenbank:portal', () => readTokenBank(ctx), force);
        if (!record.value.ok && record.value.code === 'account-required') cache.delete('tokenbank:portal');
        return record;
      }
      return { at: Date.now(), value: { ok: false, code: 'unsupported', hint: null } };
    }
    if (entry.kind === 'none') {
      return { at: Date.now(), value: { ok: false, code: 'unsupported', hint: null } };
    }
    const canonicalId = entry.id;

    // DeepSeek Account uses DSH's signed-in grant. The token is never read or
    // returned by this plugin; DSH's account service makes the Platform query.
    if (canonicalId === 'deepseek-account') {
      const bucket = 'deepseek-account:service';
      const record = await cached(bucket, async () => {
        try {
          return normalizeAccountOutcome(await ctx.deepseekAccount.getBalance(meta));
        } catch {
          return { ok: false, code: 'network', hint: null };
        }
      }, force);
      // A signed-out result must not delay detecting a new sign-in.
      if (!record.value.ok && record.value.code === 'signed-out') cache.delete(bucket);
      return record;
    }

    const refs = credentialRefs(providerId, entry, canonicalId);
    const resolved = await resolveCredential(ctx, refs);

    // Official DeepSeek API-key routes fall back to the signed-in DSH account
    // when no API key is configured (the default profile is often account-only).
    if ((canonicalId === 'deepseek-official' || canonicalId === 'deepseek') && !resolved.ok) {
      if (resolved.code === 'bad-key') return { at: Date.now(), value: { ok: false, code: 'bad-key', hint: resolved.hint } };
      const record = await cached('deepseek-account:fallback', async () => {
        try {
          const normalized = normalizeAccountOutcome(await ctx.deepseekAccount.getBalance(meta));
          if (normalized.ok) return normalized;
          if (normalized.code === 'signed-out') return { ok: false, code: 'no-key', hint: refs[0] || null };
          return normalized;
        } catch {
          return { ok: false, code: 'network', hint: null };
        }
      }, force);
      if (!record.value.ok && record.value.code === 'no-key') cache.delete('deepseek-account:fallback');
      return record;
    }
    if (!resolved.ok) return { at: Date.now(), value: { ok: false, code: resolved.code, hint: resolved.hint } };

    let secret = resolved.value;
    const extra = {};
    if (canonicalId === 'openai-codex') {
      const accountId = await resolveCredential(ctx, ['DSH_USAGE_CODEX_ACCOUNT_ID']);
      if (accountId.ok) extra.accountId = accountId.value;
    }
    const endpointKey = (canonicalId === 'deepseek-official' || canonicalId === 'deepseek') ? deepseekEndpoint() : '';
    const bucket = `${canonicalId}\u0000${endpointKey}\u0000${resolved.ref}\u0000${fingerprint(secret)}`;
    return cached(bucket, async () => {
      if (isExtraProvider(canonicalId)) return readExtraProvider(canonicalId, secret);
      if (canonicalId === 'minimax-cn' || canonicalId === 'minimax') {
        // Pay-as-you-go inference keys (sk-api-…) use the wallet endpoint;
        // subscription keys (sk-cp-…) use the token-plan endpoint. Try the
        // wallet first for non-subscription keys, then the plan endpoints.
        if (!secret.startsWith('sk-cp-')) {
          const wallet = await readMiniMaxWallet(canonicalId, secret);
          if (wallet.ok) return wallet;
          if (wallet.code === 'network' || wallet.code === 'timeout' || wallet.code === 'unauthorized') return wallet;
        }
        const plan = await readMiniMaxMPlan(canonicalId, secret);
        if (plan.ok) return plan;
        if (plan.code === 'noPlan' || plan.code === 'timeout') return plan;
      }
      try {
        return normalizeReaderResult(await reader.read(entry, secret, extra));
      } catch {
        return { ok: false, code: 'network', hint: null };
      }
    }, force);
  }

  async function directorySnapshot(lang) {
    // Resolve credentials one at a time: the credential service may be
    // serialized internally, and concurrent probes can all be rejected.
    const providers = [];
    for (const preset of manualProviders(lang)) {
      let configured = false;
      try {
        if (preset.id === 'deepseek-account') {
          const state = await ctx.deepseekAccount.getState();
          configured = state && state.status === 'credential-stored';
        } else if (preset.id === 'tokenbank') {
          const record = await ctx.credentials.readRecord('dsh-tokenbank/identity');
          configured = !!(record && record.payload && typeof record.payload.sessionToken === 'string' && record.payload.sessionToken.trim() !== '');
        } else {
          const entry = capabilityFor(preset.id);
          const canonicalId = entry?.id || preset.id;
          const refs = credentialRefs(preset.id, entry, canonicalId);
          const resolved = await resolveCredential(ctx, refs);
          configured = resolved.ok;
        }
      } catch {
        configured = false;
      }
      providers.push({ ...preset, configured });
    }
    return { providers, infoOnly: infoOnlyProviders(lang) };
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/api/account-balance/providers',
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' });
        if (!isTrustedRequest(req, bindHost)) return sendJson(res, 403, { ok: false, error: 'forbidden' });
        const query = readQuery(req);
        const lang = metadataFromQuery(query).locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
        return sendJson(res, 200, { ok: true, ...(await directorySnapshot(lang)) });
      } catch {
        return sendJson(res, 500, { ok: false, error: 'internal' });
      }
    },
  }), 'account-balance: provider directory route');

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/api/account-balance/credential',
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method' });
        if (!isTrustedRequest(req, bindHost)) return sendJson(res, 403, { ok: false, error: 'forbidden' });
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        if (!contentType.startsWith('application/json')) return sendJson(res, 415, { ok: false, error: 'content-type' });
        let body;
        try {
          body = await readJsonBody(req, 16 * 1024);
        } catch (error) {
          const tooLarge = error && error.code === 'too-large';
          return sendJson(res, tooLarge ? 413 : 400, { ok: false, error: tooLarge ? 'payload' : 'bad-json' });
        }
        const preset = manualProviderById(body && body.id);
        if (!preset || !preset.configurable || !preset.primaryRef) return sendJson(res, 400, { ok: false, error: 'invalid-provider' });
        const entry = capabilityFor(preset.id);
        const canonicalId = entry?.id || preset.id;
        const refs = credentialRefs(preset.id, entry, canonicalId);
        if (!refs.includes(preset.primaryRef)) return sendJson(res, 400, { ok: false, error: 'invalid-provider' });
        const key = typeof body.key === 'string' ? body.key.trim() : '';
        if (key.length < 8 || key.length > 4096 || !/^[\x21-\x7e]+$/.test(key)) {
          return sendJson(res, 400, { ok: false, error: 'invalid-key' });
        }
        try {
          await ctx.credentials.set(preset.primaryRef, key);
        } catch {
          return sendJson(res, 502, { ok: false, error: 'save-failed' });
        }
        // The new value gets its own credential fingerprint; drop any prior
        // in-memory snapshots so the next query cannot reuse an old result.
        cache.clear();
        return sendJson(res, 200, { ok: true, id: preset.id, configured: true });
      } catch {
        return sendJson(res, 500, { ok: false, error: 'internal' });
      }
    },
  }), 'account-balance: credential setup route');

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return sendJson(res, 405, { ok: false, error: 'method' });
        }
        if (!isTrustedRequest(req, bindHost)) {
          return sendJson(res, 403, { ok: false, error: 'forbidden' });
        }
        const query = readQuery(req);
        const force = query.get('refresh') === '1';
        priceService.ensureFresh({ force });
        const meta = metadataFromQuery(query);
        const selection = readSelection(ctx, query);
        const providerId = selection.provider.toLowerCase();
        const entry = capabilityFor(providerId);
        const canonicalId = entry?.id || providerId;
        const providerName = friendlyProviderName(providerId, entry, ctx);
        const providerKind = entry && typeof entry.kind === 'string' ? entry.kind : 'none';

        const record = await readAccount(providerId, entry, selection, meta, force);
        const account = record.value;
        let status = 'ready';
        let kind = account.ok ? account.kind : providerKind;
        let error = null;
        if (!account.ok) {
          error = account.code;
          if (error === 'signed-out') status = 'signed-out';
          else if (error === 'unsupported') status = 'unsupported';
          else status = 'error';
          kind = providerKind === 'usage' ? 'usage' : providerKind === 'balance' ? 'balance' : 'none';
        }

        // Pricing is evaluated after the provider request so a window boundary
        // crossed while waiting cannot produce mismatched status and rates.
        const now = Date.now();
        const pricingProvider = entry?.id || providerId;
        const pricingTables = priceService.tables();
        const priceMeta = priceService.meta(pricingProvider);
        const unit = quoteAt(selection.model, now, pricingProvider, undefined, pricingTables);
        let displayWindow = unit.window;
        if (displayWindow === null && (providerKind === 'usage' || providerKind === 'oauth') && isDeepSeekScheduleModel(selection.model)) {
          displayWindow = isPeak(now) ? 'peak' : 'idle';
        }
        const next = displayWindow === null ? null : (unit.next || nextChange(now));
        const snapshot = priceSnapshotOf(pricingProvider, pricingTables);
        const pricing = {
          known: !!unit.known,
          input: unit.input,
          cacheRead: unit.cacheRead,
          cacheWrite: unit.cacheWrite,
          output: unit.output,
          currency: unit.currency,
          window: displayWindow,
          peak: displayWindow === 'peak',
          next,
          model: unit.model,
          requested: selection.model,
          source: priceMeta.source,
          sourceUrl: priceMeta.sourceUrl || null,
          syncedAt: priceMeta.fetchedAt || null,
          snapshot: snapshot ? { asOf: snapshot.asOf, schedule: snapshot.schedule } : null,
        };

        if (!hasHolidayCoverage(now)) {
          const year = new Date(now + 8 * 3600 * 1000).getUTCFullYear();
          if (year > HOLIDAY_TABLE_THROUGH_YEAR) ctx.logger?.warn?.(`[account-balance] holiday schedule table covers through ${HOLIDAY_TABLE_THROUGH_YEAR}`);
        }

        return sendJson(res, 200, {
          ok: true,
          selection,
          provider: {
            id: selection.provider,
            canonicalId,
            name: providerName,
            kind: providerKind,
          },
          status,
          error,
          kind: status === 'ready' ? kind : (providerKind === 'none' ? 'none' : providerKind === 'usage' ? 'usage' : 'balance'),
          balance: account.ok && account.kind === 'balance' ? account.balance : null,
          usage: account.ok && account.kind === 'usage' ? account.usage : null,
          credentialHint: account.ok ? null : (account.hint || null),
          pricing,
          updatedAt: record.at,
          checkedAt: now,
        });
      } catch {
        return sendJson(res, 500, { ok: false, error: 'internal' });
      }
    },
  }), 'account-balance: summary route');

}
