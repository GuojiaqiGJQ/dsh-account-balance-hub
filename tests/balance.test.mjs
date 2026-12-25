import test from 'node:test';
import assert from 'node:assert/strict';

import { quoteAt, priceSnapshotOf, isPeak } from '../pricing.js';
import { parseMoonshotBalance, parseDeepSeekBalance } from '../accounts.js';

let definition;
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      definition = value;
    },
  },
};
await import('../client.js');
const ReactStub = {
  createElement() { return null; },
  useSyncExternalStore() { return null; },
  useState(value) { return [value, () => {}]; },
  useRef(value) { return { current: value }; },
  useEffect() {},
  useCallback(value) { return value; },
};
const client = definition.factory(() => ReactStub);
const I = client.__internals;

test('plugin factory exposes the expected inject contract and no remote account dependency', () => {
  assert.deepEqual(client.inject, ['slots', 'locale', 'remote', 'uiSession', 'modelDirectories']);
  assert.equal(typeof client.apply, 'function');
});

test('official DeepSeek wording is used for both billing periods', () => {
  assert.equal(I.textOf('zh', 'period.peak'), '高峰时段');
  assert.equal(I.textOf('zh', 'period.idle'), '空闲时段');
  assert.equal(I.textOf('en', 'period.peak'), 'Peak hours');
  assert.equal(I.textOf('en', 'period.idle'), 'Off-peak');
  assert.equal(I.textOf('zh', 'price.input'), '输入（缓存未命中）');
  assert.equal(I.textOf('zh', 'price.cache'), '输入（缓存命中）');
  assert.equal(I.textOf('zh', 'price.snapshotNote', { date: '2026-09-10' }), '参考单价（2026-09-10）。实际扣费以服务商账单为准。');
});

test('official schedule wording lists peak hours and all other off-peak hours', () => {
  const schedule = { offsetMinutes: 480, peakWindows: [[9, 12], [14, 18]], peakDays: 'weekdays', holidays: true };
  const zh = I.scheduleTexts(schedule, 'zh');
  assert.equal(zh.peak, '北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00');
  assert.equal(zh.idle, '其余时段，包括周末及中国法定节假日全天');
  const en = I.scheduleTexts(schedule, 'en');
  assert.match(en.peak, /^Beijing time, Monday–Friday \(excluding Chinese public holidays\), 9:00–12:00, 14:00–18:00$/);
  assert.equal(en.idle, 'All other hours, including weekends and Chinese public holidays in full');
});

test('provider directory and synchronized price labels exist in both locales', () => {
  const keys = [
    'switch.current', 'switch.moreTitle', 'switch.moreNote', 'switch.extraBalance', 'switch.extraUsage',
    'switch.extraConfigured', 'switch.extraNotConfigured', 'switch.extraSetup', 'switch.extraSignIn',
    'switch.keyTitle', 'switch.keyLabel', 'switch.keyPlaceholder', 'switch.keyPrivacy', 'switch.keySave',
    'switch.keySaving', 'switch.keyCancel', 'switch.keyRequired', 'switch.keyInvalid', 'switch.keySaveError',
    'switch.infoTitle', 'switch.infoNote', 'switch.dirError',
    'price.snapshotNoteSynced', 'price.sourceBuiltin', 'price.sourceOfficial', 'price.sourceModelsDev',
  ];
  for (const lang of ['zh', 'en']) {
    for (const key of keys) {
      const value = I.textOf(lang, key);
      assert.equal(typeof value, 'string');
      assert.notEqual(value, key, `${lang} is missing ${key}`);
      assert.ok(value.length > 0);
    }
  }
  assert.equal(I.textOf('zh', 'switch.current'), '当前模型');
  assert.match(I.textOf('zh', 'price.snapshotNoteSynced', { date: '2026-12-25', source: 'models.dev 自动同步' }), /2026-12-25.*models\.dev/);
  assert.match(I.textOf('en', 'price.sourceOfficial'), /DeepSeek/);
  assert.match(I.textOf('zh', 'switch.keyTitle', { name: 'StepFun' }), /StepFun/);
});

test('periodInfo reports current period, opposite period and countdown', () => {
  const summary = { pricing: { window: 'idle', next: { peak: true, ms: 2 * 3600 * 1000 + 60 * 1000 } } };
  const zh = I.periodInfo(summary, 'zh');
  assert.equal(zh.kind, 'idle');
  assert.equal(zh.label, '空闲时段');
  assert.equal(zh.nextText, '2 小时后转高峰时段');
  assert.equal(zh.hint, '当前为空闲时段，距高峰时段还有 2 小时');
  const en = I.periodInfo(summary, 'en');
  assert.equal(en.label, 'Off-peak');
  assert.equal(en.nextText, 'Peak hours in 2h');
  assert.equal(I.periodInfo({ pricing: { window: null } }, 'zh'), null);
});

test('token prices use provider schedule, currency and exact model lookup', () => {
  const weekdayPeak = Date.UTC(2026, 11, 24, 2, 0, 0); // Thursday 10:00 Beijing
  const weekdayLate = Date.UTC(2026, 11, 25, 12, 0, 0); // Friday 20:00 Beijing
  const weekendMorning = Date.UTC(2026, 11, 26, 2, 0, 0); // Saturday 10:00 Beijing
  const holidayMorning = Date.UTC(2026, 9, 1, 2, 0, 0); // National Day 10:00 Beijing
  const peak = quoteAt('deepseek-flash', weekdayPeak, 'deepseek-account');
  assert.deepEqual({ input: peak.input, cacheRead: peak.cacheRead, output: peak.output, window: peak.window, known: peak.known }, { input: 2, cacheRead: 0.04, output: 8, window: 'peak', known: true });
  for (const idleTime of [weekdayLate, weekendMorning, holidayMorning]) {
    const idle = quoteAt('deepseek-flash', idleTime, 'deepseek-official');
    assert.deepEqual({ input: idle.input, cacheRead: idle.cacheRead, output: idle.output, window: idle.window }, { input: 1, cacheRead: 0.02, output: 4, window: 'idle' });
  }
  assert.equal(isPeak(weekdayPeak), true);
  assert.equal(isPeak(holidayMorning), false);
  const kimi = quoteAt('kimi-k3', weekdayPeak, 'moonshotai');
  assert.deepEqual({ input: kimi.input, cacheRead: kimi.cacheRead, output: kimi.output, currency: kimi.currency, window: kimi.window, known: kimi.known }, { input: 3, cacheRead: 0.3, output: 15, currency: 'USD', window: null, known: true });
  assert.equal(quoteAt('kimi-k3', weekdayPeak, 'tokenbank').known, false);
  assert.equal(quoteAt('not-a-real-model', weekdayPeak, 'deepseek-official').known, false);
  assert.equal(priceSnapshotOf('deepseek-official').schedule.holidays, true);
  assert.equal(I.formatPriceNumber(0.04), '0.04');
  assert.equal(I.formatPriceNumber(0.3), '0.3');
  assert.equal(I.formatPriceNumber(13.5), '13.5');
});

test('money formatting preserves decimal precision at display time', () => {
  assert.equal(I.parseDecimal('0E-16').units, 0n);
  assert.equal(I.parseDecimal('5.0000000000000000').scale, 16);
  assert.equal(I.formatMoney(I.parseDecimal('0E-16'), 'CNY', 'zh').plain, '¥ 0.00');
  assert.equal(I.formatMoney(I.parseDecimal('5.0000000000000000'), 'CNY', 'zh').plain, '¥ 5.00');
  assert.equal(I.formatMoney(I.parseDecimal('1234.565'), 'CNY', 'zh').plain, '¥ 1,234.57');
  assert.equal(I.formatMoney(I.parseDecimal('-1.2'), 'USD', 'en').plain, '-$ 1.20');
  assert.equal(I.formatMoney(I.parseDecimal('9007199254740993.994'), 'USD', 'en').plain, '$ 9,007,199,254,740,993.99');
  assert.equal(I.parseDecimal('not money'), null);
});

test('host balance snapshot normalizes debit/bonus wallets and API balances', () => {
  const official = I.normalizeHostBalance({
    isAvailable: true,
    wallets: [
      { currency: 'USD', total: '0', recharge: '0', bonus: '0' },
      { currency: 'CNY', total: '1498.1781815', recharge: '1498.1781815', bonus: '0' },
    ],
  });
  assert.equal(official.currencies[0].currency, 'CNY');
  assert.equal(I.formatMoney(official.currencies[0].total, 'CNY', 'zh').plain, '¥ 1,498.18');
  assert.equal(official.currencies[0].split, true);
  assert.equal(official.currencies[1].currency, 'USD');
  const api = I.normalizeHostBalance({ wallets: [{ currency: 'CNY', total: '31.1586', recharge: null, bonus: null }] });
  assert.equal(I.formatMoney(api.currencies[0].total, 'CNY', 'zh').plain, '¥ 31.16');
  assert.equal(api.currencies[0].split, false);
});

test('remaining quota windows normalize percentages and ignore invalid rows', () => {
  const usage = I.normalizeHostUsage({ plan: 'M Plan', windows: [{ key: '5h', percent: 8, resetsAt: 1000 }, { key: '7d', percent: 19 }, { key: 'bad', percent: 'x' }] });
  assert.equal(usage.plan, 'M Plan');
  assert.deepEqual(usage.windows.map((item) => [item.key, item.used, item.remaining]), [['5h', 8, 92], ['7d', 19, 81]]);
  assert.equal(usage.windows[0].resetsAt, 1000);
  assert.equal(I.normalizeHostUsage({ windows: [] }), null);
  const clamped = I.normalizeHostUsage({ windows: [{ key: 'cycle', percent: 150 }] });
  assert.equal(clamped.windows[0].remaining, 0);
});

test('provider errors are specific and never expose raw upstream details', () => {
  const moonshot = { provider: { id: 'moonshotai-cn', canonicalId: 'moonshotai', name: 'Moonshot' }, credentialHint: 'MOONSHOTAI_CN_API_KEY' };
  assert.match(I.errorMessage('no-key', moonshot, 'zh'), /MOONSHOTAI_CN_API_KEY/);
  assert.match(I.errorMessage('no-key', moonshot, 'en'), /MOONSHOTAI_CN_API_KEY/);
  assert.match(I.errorMessage('network', moonshot, 'zh'), /Moonshot/);
  assert.match(I.errorMessage('account-required', { provider: { id: 'tokenbank', name: 'TokenBank' } }, 'zh'), /TokenBank/);
  assert.match(I.errorMessage('host-unreachable', null, 'zh'), /DSH/);
  assert.equal(I.catalogGroupLabel({ id: 'deepseek-account', name: 'deepseek-account' }, 'zh'), 'DeepSeek 账号');
  assert.equal(I.catalogGroupLabel({ id: 'moonshotai-cn', name: 'moonshotai-cn' }, 'zh'), 'Moonshot / Kimi');
});

test('vendored provider parsers accept expected upstream shapes', () => {
  const moonshot = parseMoonshotBalance({ code: 0, data: { available_balance: 31.1586 } });
  assert.equal(moonshot.ok, true);
  assert.equal(moonshot.balance.total, 31.1586);
  const deepseek = parseDeepSeekBalance({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '100.01' }] });
  assert.equal(deepseek.ok, true);
  assert.equal(deepseek.balance.total, 100.01);
});
