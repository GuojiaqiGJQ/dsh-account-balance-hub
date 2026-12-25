// Runtime price synchronisation for the account-balance plugin.
//
// Two public, read-only price sources are used:
//   * DeepSeek's official pricing page, in its clean Markdown form (CNY).
//   * models.dev/api.json, a community-maintained model catalogue (USD).
//
// Prices found online are only overlaid for providers whose currency and
// billing shape match the source. Everything else keeps the audited built-in
// fallback and is labelled as a built-in snapshot in the UI. A failed fetch
// never erases a previously fetched table and never replaces it with guessed
// values.

import fs from 'node:fs';
import path from 'node:path';
import { BUILTIN_PRICE_TABLES } from './pricing.js';

export const DEEPSEEK_PRICING_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md';
export const MODELS_DEV_URL = 'https://models.dev/api.json';

export const PRICE_TTL_MS = 6 * 60 * 60 * 1000;
export const PRICE_RETRY_MS = 5 * 60 * 1000;
const PRICE_CHECK_MS = 30 * 60 * 1000;
const FORCE_MIN_INTERVAL_MS = 30 * 1000;
const USER_AGENT = 'dsh-account-balance/1.1';

const DEEPSEEK_SCHEDULE = {
  offsetMinutes: 480,
  peakWindows: [[9, 12], [14, 18]],
  peakDays: 'weekdays',
  holidays: true,
};

const DEEPSEEK_ALIASES = {
  'deepseek-v4-flash': 'deepseek-flash',
  'deepseek-v4-flash-vision-exp': 'deepseek-flash',
};

// Only providers whose built-in table uses USD flat pricing are overlaid from
// models.dev. CNY regional tables (minimax-cn, mimo) and providers with a
// peak/off-peak schedule (DeepSeek, OpenRouter) are deliberately excluded:
// models.dev publishes a single USD figure and would lose or mix that shape.
export const MODELS_DEV_PROVIDER_MAP = Object.freeze({
  moonshotai: 'moonshotai',
  zai: 'zai',
  minimax: 'minimax',
  novita: 'novita-ai',
  siliconflow: 'siliconflow',
});

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function finiteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function shanghaiDate(ms) {
  try {
    return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

function cleanCell(cell) {
  return String(cell)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseYuanPrice(cell) {
  const compact = cleanCell(cell).replace(/[,\uFF0C\s]/g, '');
  if (!/(?:元|¥|￥)/.test(compact)) return null;
  const match = /^(?:人民币)?(?:¥|￥)?([0-9]+(?:\.[0-9]+)?)(?:元)?$/.exec(compact);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function validTriple(price) {
  return isRecord(price)
    && finiteNonNegative(price.input)
    && finiteNonNegative(price.cacheRead)
    && finiteNonNegative(price.output);
}

/**
 * Parse the official DeepSeek pricing Markdown. The model columns are read
 * from the table header; peak rows become `standard`, idle rows `offPeak`.
 * Returns null when the page shape is not recognised, so callers keep their
 * previous snapshot instead of showing a guessed price.
 */
export function parseDeepSeekPricingMarkdown(markdown, fetchedAt = Date.now()) {
  if (typeof markdown !== 'string' || markdown.length === 0) return null;
  const rows = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cleanCell);
    rows.push(cells);
  }
  const modelToken = /^[a-z][a-z0-9._:-]+(?:\(\d+\))?$/i;
  let headerIndex = -1;
  let columns = [];
  for (let i = 0; i < rows.length; i++) {
    const found = [];
    rows[i].forEach((cell, j) => {
      if (modelToken.test(cell) && cell.includes('-')) {
        found.push([j, cell.replace(/\(\d+\)$/, '').toLowerCase()]);
      }
    });
    if (found.length > 0 && found[0][0] >= 3) {
      headerIndex = i;
      columns = found;
      break;
    }
  }
  if (headerIndex < 0 || columns.length === 0) return null;
  const firstModelColumn = columns[0][0];
  const collected = {};
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length <= firstModelColumn) continue;
    const meta = row.slice(0, firstModelColumn).join(' ');
    if (!meta.includes('价格')) continue;
    const category = meta.includes('缓存未命中') ? 'input'
      : meta.includes('缓存命中') ? 'cacheRead'
      : meta.includes('输出') ? 'output' : null;
    const period = meta.includes('空闲') ? 'offPeak' : meta.includes('高峰') ? 'peak' : null;
    if (!category || !period) continue;
    for (const [column, modelName] of columns) {
      if (column >= row.length) continue;
      const value = parseYuanPrice(row[column]);
      if (value === null) continue;
      const bucket = collected[modelName] || (collected[modelName] = { standard: {}, offPeak: {} });
      bucket[period === 'peak' ? 'standard' : 'offPeak'][category] = value;
    }
  }
  const models = {};
  for (const [modelName, bucket] of Object.entries(collected)) {
    if (!validTriple(bucket.standard) || !validTriple(bucket.offPeak)) continue;
    models[modelName] = {
      standard: {
        input: bucket.standard.input,
        cacheRead: bucket.standard.cacheRead,
        cacheWrite: 0,
        output: bucket.standard.output,
      },
      offPeak: {
        input: bucket.offPeak.input,
        cacheRead: bucket.offPeak.cacheRead,
        cacheWrite: 0,
        output: bucket.offPeak.output,
      },
    };
  }
  if (Object.keys(models).length === 0) return null;
  const aliases = {};
  for (const [from, to] of Object.entries(DEEPSEEK_ALIASES)) {
    if (Object.prototype.hasOwnProperty.call(models, to)) aliases[from] = to;
  }
  return {
    currency: 'CNY',
    asOf: shanghaiDate(fetchedAt),
    source: 'deepseek-official',
    sourceUrl: DEEPSEEK_PRICING_URL,
    fetchedAt,
    schedule: {
      ...DEEPSEEK_SCHEDULE,
      peakWindows: DEEPSEEK_SCHEDULE.peakWindows.map((window) => [...window]),
    },
    aliases,
    models,
  };
}

function validWebPrice(value) {
  return finiteNonNegative(value);
}

/**
 * Build USD flat-price tables from a models.dev catalogue. Model ids are
 * normalised to lower case because DSH catalogs use lower-case ids while the
 * catalogue keeps vendor casing (for example MiniMax-M4-Highspeed).
 */
export function buildModelsDevTables(catalog, fetchedAt = Date.now()) {
  const tables = {};
  if (!isRecord(catalog)) return tables;
  for (const [providerId, sourceProvider] of Object.entries(MODELS_DEV_PROVIDER_MAP)) {
    const provider = catalog[sourceProvider];
    if (!isRecord(provider) || !isRecord(provider.models)) continue;
    const models = {};
    for (const [rawId, rawModel] of Object.entries(provider.models)) {
      if (!isRecord(rawModel) || !isRecord(rawModel.cost)) continue;
      const id = String(rawId).trim().toLowerCase();
      if (id === '') continue;
      const cost = rawModel.cost;
      if (!validWebPrice(cost.input) || !validWebPrice(cost.output)) continue;
      // A zero/zero cost without a free marker is usually a placeholder, not
      // a genuinely free model; do not let it replace a fallback table.
      if (cost.input === 0 && cost.output === 0 && !/free/i.test(id)) continue;
      const cacheRead = validWebPrice(cost.cache_read) ? cost.cache_read : null;
      const cacheWrite = validWebPrice(cost.cache_write) ? cost.cache_write : 0;
      models[id] = {
        standard: {
          input: cost.input,
          cacheRead,
          cacheWrite,
          output: cost.output,
        },
      };
    }
    if (Object.keys(models).length === 0) continue;
    tables[providerId] = {
      currency: 'USD',
      asOf: shanghaiDate(fetchedAt),
      source: 'models.dev',
      sourceUrl: 'https://models.dev',
      fetchedAt,
      models,
    };
  }
  return tables;
}

function validTable(table) {
  return isRecord(table)
    && isRecord(table.models)
    && Object.keys(table.models).length > 0;
}

function normalizeDeepSeekTable(table) {
  if (!validTable(table)) return null;
  return {
    currency: 'CNY',
    asOf: typeof table.asOf === 'string' ? table.asOf : shanghaiDate(table.fetchedAt),
    source: 'deepseek-official',
    sourceUrl: DEEPSEEK_PRICING_URL,
    fetchedAt: Number.isFinite(table.fetchedAt) ? table.fetchedAt : 0,
    schedule: {
      ...DEEPSEEK_SCHEDULE,
      peakWindows: DEEPSEEK_SCHEDULE.peakWindows.map((window) => [...window]),
    },
    aliases: isRecord(table.aliases) ? { ...table.aliases } : {},
    models: table.models,
  };
}

function normalizeModelsDevState(value) {
  if (!isRecord(value) || !isRecord(value.tables)) return null;
  const tables = {};
  for (const [providerId, rawTable] of Object.entries(value.tables)) {
    if (!Object.prototype.hasOwnProperty.call(MODELS_DEV_PROVIDER_MAP, providerId)) continue;
    if (!validTable(rawTable)) continue;
    tables[providerId] = {
      currency: 'USD',
      asOf: typeof rawTable.asOf === 'string' ? rawTable.asOf : shanghaiDate(rawTable.fetchedAt),
      source: 'models.dev',
      sourceUrl: 'https://models.dev',
      fetchedAt: Number.isFinite(rawTable.fetchedAt) ? rawTable.fetchedAt : 0,
      models: rawTable.models,
    };
  }
  if (Object.keys(tables).length === 0) return null;
  return { fetchedAt: Number.isFinite(value.fetchedAt) ? value.fetchedAt : 0, tables };
}

/**
 * Create the price service used by the Host. It never blocks a balance read:
 * cached / built-in tables are returned immediately and refreshes run in the
 * background. The optional cacheDir stores only public price snapshots.
 */
export function createPriceService(options = {}) {
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : globalThis.fetch;
  const nowFn = typeof options.now === 'function' ? options.now : Date.now;
  const ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : PRICE_TTL_MS;
  const retryMs = Number.isFinite(options.retryMs) ? options.retryMs : PRICE_RETRY_MS;
  const checkMs = Number.isFinite(options.checkMs) ? options.checkMs : PRICE_CHECK_MS;
  const builtinTables = options.builtinTables || BUILTIN_PRICE_TABLES;
  const cacheDir = typeof options.cacheDir === 'string' && options.cacheDir !== '' ? options.cacheDir : null;
  const cacheFile = cacheDir ? path.join(cacheDir, 'prices-v1.json') : null;
  const deepseekTimeoutMs = Number.isFinite(options.deepseekTimeoutMs) ? options.deepseekTimeoutMs : 20000;
  const modelsDevTimeoutMs = Number.isFinite(options.modelsDevTimeoutMs) ? options.modelsDevTimeoutMs : 60000;

  let deepseek = null;
  let modelsDev = null;
  const attempts = { deepseek: 0, modelsDev: 0 };
  let inFlight = null;
  let timer = null;
  let disposed = false;
  let lastForcedAt = 0;

  if (cacheFile) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (isRecord(cached) && cached.version === 1) {
        deepseek = normalizeDeepSeekTable(cached.deepseek);
        modelsDev = normalizeModelsDevState(cached.modelsDev);
      }
    } catch {}
  }

  function saveCache() {
    if (!cacheFile || disposed) return;
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      const payload = JSON.stringify({ version: 1, savedAt: nowFn(), deepseek, modelsDev });
      const temporary = cacheFile + '.' + process.pid + '.tmp';
      fs.writeFileSync(temporary, payload, 'utf8');
      fs.renameSync(temporary, cacheFile);
    } catch {}
  }

  function tables() {
    const overlays = {};
    const liveDeepSeek = normalizeDeepSeekTable(deepseek);
    if (liveDeepSeek) {
      overlays['deepseek-account'] = liveDeepSeek;
      overlays['deepseek-official'] = liveDeepSeek;
      overlays.deepseek = liveDeepSeek;
    }
    const liveModelsDev = normalizeModelsDevState(modelsDev);
    if (liveModelsDev) {
      for (const [providerId, table] of Object.entries(liveModelsDev.tables)) {
        overlays[providerId] = table;
      }
    }
    if (Object.keys(overlays).length === 0) return builtinTables;
    return { ...builtinTables, ...overlays };
  }

  function meta(providerId) {
    const id = typeof providerId === 'string' ? providerId.trim().toLowerCase() : '';
    const liveDeepSeek = normalizeDeepSeekTable(deepseek);
    if (liveDeepSeek && (id === 'deepseek' || id === 'deepseek-account' || id === 'deepseek-official')) {
      return {
        source: 'deepseek-official',
        asOf: liveDeepSeek.asOf,
        fetchedAt: liveDeepSeek.fetchedAt,
        sourceUrl: DEEPSEEK_PRICING_URL,
      };
    }
    const liveModelsDev = normalizeModelsDevState(modelsDev);
    if (liveModelsDev && Object.prototype.hasOwnProperty.call(liveModelsDev.tables, id)) {
      const table = liveModelsDev.tables[id];
      return {
        source: 'models.dev',
        asOf: table.asOf,
        fetchedAt: table.fetchedAt,
        sourceUrl: 'https://models.dev',
      };
    }
    return { source: 'builtin', asOf: null, fetchedAt: 0, sourceUrl: null };
  }

  function due(source, now, force) {
    const state = source === 'deepseek' ? deepseek : modelsDev;
    const fetchedAt = state && Number.isFinite(state.fetchedAt) ? state.fetchedAt : 0;
    if (!force) {
      if (state && fetchedAt > 0 && now - fetchedAt < ttlMs) return false;
      if (attempts[source] > 0 && now - attempts[source] < retryMs) return false;
    }
    return true;
  }

  function refresh(refreshOptions = {}) {
    if (disposed || typeof fetchImpl !== 'function') return Promise.resolve({ skipped: true });
    if (inFlight) return inFlight;
    const now = nowFn();
    let force = refreshOptions.force === true;
    if (force && now - lastForcedAt < FORCE_MIN_INTERVAL_MS) force = false;
    if (force) lastForcedAt = now;
    const wantDeepSeek = due('deepseek', now, force);
    const wantModelsDev = due('modelsDev', now, force);
    if (!wantDeepSeek && !wantModelsDev) return Promise.resolve({ skipped: true, deepseek: !!deepseek, modelsDev: !!modelsDev });

    inFlight = (async () => {
      let changed = false;
      const tasks = [];
      if (wantDeepSeek) {
        attempts.deepseek = now;
        tasks.push((async () => {
          try {
            const response = await fetchImpl(DEEPSEEK_PRICING_URL, {
              headers: { accept: 'text/markdown,text/plain;q=0.9,*/*;q=0.5', 'user-agent': USER_AGENT },
              signal: AbortSignal.timeout(deepseekTimeoutMs),
            });
            if (!response || !response.ok) return;
            const markdown = await response.text();
            const table = parseDeepSeekPricingMarkdown(markdown, nowFn());
            if (table) {
              deepseek = table;
              changed = true;
            }
          } catch {}
        })());
      }
      if (wantModelsDev) {
        attempts.modelsDev = now;
        tasks.push((async () => {
          try {
            const response = await fetchImpl(MODELS_DEV_URL, {
              headers: { accept: 'application/json', 'user-agent': USER_AGENT },
              signal: AbortSignal.timeout(modelsDevTimeoutMs),
            });
            if (!response || !response.ok) return;
            const catalog = await response.json();
            const fetchedAt = nowFn();
            const liveTables = buildModelsDevTables(catalog, fetchedAt);
            if (Object.keys(liveTables).length > 0) {
              modelsDev = { fetchedAt, tables: liveTables };
              changed = true;
            }
          } catch {}
        })());
      }
      await Promise.all(tasks);
      if (changed) saveCache();
      return { deepseek: !!deepseek, modelsDev: !!modelsDev, changed };
    })();

    const pending = inFlight;
    pending.then(() => { if (inFlight === pending) inFlight = null; }, () => { if (inFlight === pending) inFlight = null; });
    return pending;
  }

  function ensureFresh(ensureOptions = {}) {
    try {
      const pending = refresh(ensureOptions);
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {}
  }

  function start() {
    if (timer !== null || disposed) return;
    ensureFresh();
    timer = setInterval(() => {
      try {
        const pending = refresh();
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch {}
    }, checkMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  function dispose() {
    disposed = true;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { tables, meta, refresh, ensureFresh, start, dispose };
}
