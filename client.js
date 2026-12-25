// Account balance for DeepSeek Harness — browser half.
// A native sidebar panel entry, a compact live card above the user bar, and
// one shared store following the currently selected model/provider. The Host
// route owns credentials and upstream requests; this file never sees a secret.
window.__ModuleLoader__.load({
  id: 'dsh-account-balance-hub',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState, useSyncExternalStore } = React;

    const NS = 'account-balance';
    const PANEL_ID = 'account-balance';
    const CARD_ID = 'account-balance-footer';
    const SUMMARY_PATH = '/api/account-balance/summary';
    const POLL_MS = 2000;
    const REQUEST_TIMEOUT_MS = 45 * 1000;
    const CLIENT_VERSION = '0.4.0-alpha.1';
    const ZERO = Object.freeze({ units: 0n, scale: 0 });
    const EMPTY_CURRENCY = Object.freeze({ currency: 'CNY', recharge: ZERO, bonus: ZERO, total: ZERO });

    const ZH = {
      'panel.title': '账户余额',
      'panel.subtitle': '查看所选模型的账户余额、计费时段与 token 单价',
      'balance.label': '可用余额',
      'balance.recharge': '充值余额',
      'balance.bonus': '赠送余额',
      'quota.label': '剩余额度',
      'action.refresh': '刷新余额',
      'action.refreshing': '刷新中…',
      'action.checkSignIn': '检查登录状态',
      'action.retry': '重试',
      'state.loading': '读取中',
      'state.ready': '已同步',
      'state.syncing': '同步中',
      'state.stale': '更新失败',
      'state.signedOut': '未登录',
      'state.error': '暂不可用',
      'loading.title': '正在读取当前模型的账户信息',
      'loading.body': '正在通过 DSH 读取当前所选服务商的余额与计费信息…',
      'signedOut.title': '尚未登录 DeepSeek 账号',
      'signedOut.body': '请前往 设置 → 账号 登录。登录成功后，这里会自动显示余额。',
      'error.title': '{provider} 余额暂不可用',
      'unsupported.title': '暂不支持查询 {provider} 余额',
      'error.noKey': '未配置 {provider} 的 API Key，请前往 设置 → 模型 配置后重试。',
      'error.noKeyHint': '未找到 {hint}。请前往 设置 → 模型 配置 {provider} 的 API Key 后重试。',
      'error.auth': '{provider} 的 API Key 无效，或没有读取余额的权限。',
      'error.noPlan': '{provider} 当前账号没有可查询的套餐额度。',
      'error.network': '无法连接 {provider} 的余额接口，请检查网络后重试。',
      'error.timeout': '读取 {provider} 的余额超时，请检查网络后重试。',
      'error.shape': '{provider} 的余额接口暂时没有返回可用数据，请稍后重试。',
      'error.empty': '{provider} 的余额接口返回了空数据，请稍后重试。',
      'error.unavailable': '{provider} 的账户当前不可用，请前往服务商控制台查看。',
      'error.service': '{provider} 的账户服务暂时不可用，请稍后重试。',
      'error.unsupported': '该服务商没有向插件开放可用的余额查询接口，余额仍可在服务商控制台查看。',
      'error.host': '无法连接 DSH 的余额服务，请确认 DSH 正在运行后重试。',
      'error.accountRequired': '需要先在 TokenBank 插件中登录账号，才能读取钱包余额。',
      'stale.note': '本次刷新失败，当前显示上次成功读取的余额。',
      'updated.at': '更新于 {time} · 自动跟随当前模型',
      'updated.manual': '更新于 {time} · 手动查看模式',
      'other.title': '其他币种',
      'info.text': '余额按当前所选模型的服务商读取；API Key 与登录凭据只由 DSH 在本机使用，不会发送到浏览器。',
      'card.refreshHint': '点击刷新',
      'period.peak': '高峰时段',
      'period.idle': '空闲时段',
      'period.flat': '全天同价',
      'period.hint': '当前为{current}，距{next}还有 {duration}',
      'period.next': '{duration}后转{next}',
      'period.switching': '计费时段即将切换',
      'period.flatHint': '当前模型全天同一价格',
      'price.title': '所选模型计费',
      'price.input': '输入（缓存未命中）',
      'price.cache': '输入（缓存命中）',
      'price.output': '输出',
      'price.perMillion': '百万 tokens 价格',
      'price.unit': '价格单位：百万 tokens',
      'price.currency': '币种：{currency}',
      'price.snapshotNote': '参考单价（{date}）。实际扣费以服务商账单为准。',
      'price.snapshotNoteSynced': '参考单价（{date} · {source}）。实际扣费以服务商账单为准。',
      'price.sourceBuiltin': '内置快照',
      'price.sourceOfficial': 'DeepSeek 官方价格页自动同步',
      'price.sourceModelsDev': 'models.dev 自动同步',
      'price.unknown': '当前模型暂无可用价格快照，因此只显示账户余额。',
      'schedule.title': '高峰时段与空闲时段',
      'schedule.peak': '高峰时段',
      'schedule.idle': '空闲时段',
      'schedule.peakText': '{days} {hours}（{zone}{holiday}）',
      'schedule.idleTextHoliday': '工作日其余时段、周末及法定节假日全天',
      'schedule.idleText': '上述时段之外及周末',
      'schedule.weekday': '工作日',
      'schedule.everyday': '每天',
      'schedule.zoneBeijing': '北京时间',
      'schedule.zoneOffset': 'UTC{offset}',
      'schedule.holiday': '，法定节假日除外',
      'schedule.listSep': '、',
      'quota.remaining': '剩余 {remaining}%',
      'quota.used': '已用 {used}%',
      'quota.reset': '{time} 重置',
      'quota.plan': '套餐：{plan}',
      'window.5h': '5 小时',
      'window.7d': '7 天',
      'window.30d': '30 天',
      'window.cycle': '当前周期',
      'window.mcp': 'MCP / 工具（月）',
      'window.7d-opus': 'Opus 7 天',
      'badge.5h': '5H',
      'badge.7d': '7D',
      'badge.30d': '30D',
      'badge.cycle': '周期',
      'badge.mcp': 'MCP',
      'badge.7d-opus': 'OPUS',
      'short.loading': '读取中…',
      'short.signedOut': '未登录',
      'short.noKey': '未配置 Key',
      'short.auth': '鉴权失败',
      'short.unsupported': '不支持',
      'short.network': '网络异常',
      'short.noPlan': '无可用套餐',
      'short.accountRequired': '需要登录',
      'short.error': '暂不可用',
      'switch.button': '切换模型',
      'switch.buttonAria': '手动切换要查看余额的模型',
      'switch.menuTitle': '选择要查看的模型',
      'switch.note': '仅切换余额与价格显示，不会改变当前会话使用的模型。',
      'switch.follow': '跟随当前模型',
      'switch.followHint': '自动跟随会话中选中的模型',
      'switch.manual': '手动查看',
      'switch.current': '当前模型',
      'switch.manualNotice': '正在手动查看 {model} 的余额，不会改变会话模型。',
      'switch.manualTooltip': '手动查看模式',
      'switch.loading': '模型目录加载中…',
      'switch.empty': '暂无可选模型',
      'switch.backToFollow': '返回跟随当前模型',
      'switch.moreTitle': '更多主流服务商',
      'switch.moreNote': '按服务商查看账户余额或套餐额度；未配置的服务商可在此填写查询 Key。',
      'switch.extraBalance': '账户余额',
      'switch.extraUsage': '套餐额度',
      'switch.extraConfigured': '已配置',
      'switch.extraNotConfigured': '未配置',
      'switch.extraSetup': '填写 Key',
      'switch.extraSignIn': '需登录',
      'switch.keyTitle': '配置 {name}',
      'switch.keyLabel': '只读查询 Key',
      'switch.keyPlaceholder': '粘贴 API Key',
      'switch.keyPrivacy': '仅保存在本机 DSH 凭据中，不写入日志，也不会显示在这张卡片上。',
      'switch.keySave': '保存并查询',
      'switch.keySaving': '保存中…',
      'switch.keyCancel': '取消',
      'switch.keyRequired': '请输入 API Key。',
      'switch.keyInvalid': 'API Key 格式不正确，请检查是否含空格或其他无效字符。',
      'switch.keySaveError': '保存失败，请稍后重试。',
      'switch.infoTitle': '暂无公开 API 余额接口的服务商',
      'switch.infoNote': '以下服务商仍需前往各自控制台查看，本插件不会猜测或显示虚构余额。',
      'switch.dirError': '服务商目录加载失败，请稍后重试。',
    };

    const EN = {
      'panel.title': 'Account balance',
      'panel.subtitle': 'Balance, billing period, and token rates for the selected model',
      'balance.label': 'Available balance',
      'balance.recharge': 'Top-up balance',
      'balance.bonus': 'Bonus balance',
      'quota.label': 'Remaining quota',
      'action.refresh': 'Refresh balance',
      'action.refreshing': 'Refreshing…',
      'action.checkSignIn': 'Check sign-in',
      'action.retry': 'Try again',
      'state.loading': 'Loading',
      'state.ready': 'Synced',
      'state.syncing': 'Syncing',
      'state.stale': 'Update failed',
      'state.signedOut': 'Signed out',
      'state.error': 'Unavailable',
      'loading.title': 'Reading the selected model account',
      'loading.body': 'Fetching the balance and billing details for the selected provider through DSH…',
      'signedOut.title': 'Not signed in to DeepSeek',
      'signedOut.body': 'Go to Settings → Account to sign in. Your balance will appear here automatically.',
      'error.title': '{provider} balance is unavailable',
      'unsupported.title': '{provider} balance is not supported yet',
      'error.noKey': 'No API key is configured for {provider}. Go to Settings → Models to configure it.',
      'error.noKeyHint': '{hint} was not found. Go to Settings → Models to configure an API key for {provider}.',
      'error.auth': '{provider} rejected the API key or it cannot read the balance.',
      'error.noPlan': 'The {provider} account has no queryable plan quota.',
      'error.network': 'Could not reach the {provider} balance API. Check your network and try again.',
      'error.timeout': 'The {provider} balance request timed out. Check your network and try again.',
      'error.shape': 'The {provider} balance API did not return usable data. Try again later.',
      'error.empty': 'The {provider} balance API returned no data. Try again later.',
      'error.unavailable': 'The {provider} account is currently unavailable. Check the provider console.',
      'error.service': 'The {provider} account service is temporarily unavailable. Try again later.',
      'error.unsupported': 'This provider does not expose a balance API to plugins. You can still check it in the provider console.',
      'error.host': 'Could not reach the DSH balance service. Make sure DSH is running and try again.',
      'error.accountRequired': 'Sign in through the TokenBank plugin before reading its wallet balance.',
      'stale.note': 'Refresh failed. Showing the last successfully loaded balance.',
      'updated.at': 'Updated at {time} · Follows the selected model',
      'updated.manual': 'Updated at {time} · Manual view',
      'other.title': 'Other currencies',
      'info.text': 'Balances are read from the selected model provider. API keys and login credentials are used only inside DSH on this machine and never sent to the browser.',
      'card.refreshHint': 'Click to refresh',
      'period.peak': 'Peak hours',
      'period.idle': 'Off-peak',
      'period.flat': 'Flat rate',
      'period.hint': 'Current: {current} · {next} in {duration}',
      'period.next': '{next} in {duration}',
      'period.switching': 'Billing period is about to change',
      'period.flatHint': 'Same rate all day for this model',
      'price.title': 'Selected model pricing',
      'price.input': 'Input (cache miss)',
      'price.cache': 'Input (cache hit)',
      'price.output': 'Output',
      'price.perMillion': 'Price per million tokens',
      'price.unit': 'Price unit: per million tokens',
      'price.currency': 'Currency: {currency}',
      'price.snapshotNote': 'Reference rates ({date}). Actual charges follow the provider bill.',
      'price.snapshotNoteSynced': 'Reference rates ({date}, {source}). Actual charges follow the provider bill.',
      'price.sourceBuiltin': 'built-in snapshot',
      'price.sourceOfficial': 'auto-synced from DeepSeek’s official pricing page',
      'price.sourceModelsDev': 'auto-synced from models.dev',
      'price.unknown': 'No current price snapshot is available for this model, so only the account balance is shown.',
      'schedule.title': 'Time-based billing periods',
      'schedule.peak': 'Peak hours',
      'schedule.idle': 'Off-peak',
      'schedule.peakText': '{days} {hours} ({zone}{holiday})',
      'schedule.idleTextHoliday': 'Other weekday hours, all weekend, and public holidays',
      'schedule.idleText': 'Hours outside the peak windows and all weekend',
      'schedule.weekday': 'Weekdays',
      'schedule.everyday': 'Every day',
      'schedule.zoneBeijing': 'Beijing time',
      'schedule.zoneOffset': 'UTC{offset}',
      'schedule.holiday': ', excluding public holidays',
      'schedule.listSep': ', ',
      'quota.remaining': '{remaining}% remaining',
      'quota.used': '{used}% used',
      'quota.reset': 'Resets {time}',
      'quota.plan': 'Plan: {plan}',
      'window.5h': '5-hour',
      'window.7d': '7-day',
      'window.30d': '30-day',
      'window.cycle': 'Current cycle',
      'window.mcp': 'MCP / tools (monthly)',
      'window.7d-opus': 'Opus 7-day',
      'badge.5h': '5H',
      'badge.7d': '7D',
      'badge.30d': '30D',
      'badge.cycle': 'CYCLE',
      'badge.mcp': 'MCP',
      'badge.7d-opus': 'OPUS',
      'short.loading': 'Loading…',
      'short.signedOut': 'Not signed in',
      'short.noKey': 'No API key',
      'short.auth': 'Auth failed',
      'short.unsupported': 'Unsupported',
      'short.network': 'Network error',
      'short.noPlan': 'No active plan',
      'short.accountRequired': 'Sign-in required',
      'short.error': 'Unavailable',
      'switch.button': 'Switch model',
      'switch.buttonAria': 'Manually switch the model whose balance is shown',
      'switch.menuTitle': 'Choose a model to inspect',
      'switch.note': 'Only the balance and pricing shown here change. The model used in this conversation stays the same.',
      'switch.follow': 'Follow current model',
      'switch.followHint': 'Automatically follow the model selected in this conversation',
      'switch.manual': 'Manual view',
      'switch.current': 'Current',
      'switch.manualNotice': 'Showing {model} manually. Your conversation model is unchanged.',
      'switch.manualTooltip': 'Manual view',
      'switch.loading': 'Loading model catalog…',
      'switch.empty': 'No models available',
      'switch.backToFollow': 'Back to current model',
      'switch.moreTitle': 'More providers',
      'switch.moreNote': 'Inspect account balances or plan quotas by provider. Add a query key here for providers not configured yet.',
      'switch.extraBalance': 'Account balance',
      'switch.extraUsage': 'Plan quota',
      'switch.extraConfigured': 'Configured',
      'switch.extraNotConfigured': 'Not configured',
      'switch.extraSetup': 'Add key',
      'switch.extraSignIn': 'Sign in required',
      'switch.keyTitle': 'Configure {name}',
      'switch.keyLabel': 'Read-only query key',
      'switch.keyPlaceholder': 'Paste API key',
      'switch.keyPrivacy': 'Stored only in local DSH credentials. It is never logged or shown on this card.',
      'switch.keySave': 'Save and query',
      'switch.keySaving': 'Saving…',
      'switch.keyCancel': 'Cancel',
      'switch.keyRequired': 'Enter an API key.',
      'switch.keyInvalid': 'The API key format is invalid. Check for spaces or other unsupported characters.',
      'switch.keySaveError': 'Could not save the key. Please try again.',
      'switch.infoTitle': 'Providers without a public balance API',
      'switch.infoNote': 'Check these in their own consoles. The plugin never guesses or invents a balance.',
      'switch.dirError': 'Could not load the provider directory. Please try again.',
    };

    const FALLBACK_LOCALE = Object.freeze({ active: 'en' });
    const EMPTY_CATALOG = Object.freeze({ value: null, status: 'idle', error: null });
    const NOOP = () => {};

    // ---- locale ------------------------------------------------------------
    function langOf(active) {
      return typeof active === 'string' && active.trim().toLowerCase().startsWith('zh') ? 'zh' : 'en';
    }

    function browserLang() {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') return langOf(navigator.language);
      } catch {}
      return 'zh';
    }

    function localeSnapshot(ctx) {
      try {
        if (ctx && ctx.locale && typeof ctx.locale.getSnapshot === 'function') {
          const snapshot = ctx.locale.getSnapshot();
          if (snapshot && typeof snapshot === 'object') return snapshot;
        }
      } catch {}
      return FALLBACK_LOCALE;
    }

    function currentLang(ctx) {
      const active = localeSnapshot(ctx).active;
      return typeof active === 'string' && active !== '' ? langOf(active) : browserLang();
    }

    function subscribeLocale(ctx, listener) {
      try {
        if (ctx && ctx.locale && typeof ctx.locale.subscribe === 'function') {
          const dispose = ctx.locale.subscribe(listener);
          return typeof dispose === 'function' ? dispose : NOOP;
        }
      } catch {}
      return NOOP;
    }

    function useLang(ctx) {
      const subscribe = useCallback((listener) => subscribeLocale(ctx, listener), [ctx]);
      const getSnapshot = useCallback(() => localeSnapshot(ctx), [ctx]);
      const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      return langOf(snapshot.active);
    }

    function textOf(lang, key, values) {
      const dict = lang === 'zh' ? ZH : EN;
      let text = typeof dict[key] === 'string' ? dict[key] : key;
      if (values) {
        for (const name of Object.keys(values)) text = text.split('{' + name + '}').join(String(values[name]));
      }
      return text;
    }

    // ---- money and number formatting --------------------------------------
    const DECIMAL_RE = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

    function parseDecimal(raw) {
      if (typeof raw !== 'string') return null;
      const match = DECIMAL_RE.exec(raw.trim());
      if (!match) return null;
      const exponent = Number(match[5] || 0);
      if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 400) return null;
      const fraction = match[3] !== undefined ? match[3] : (match[4] || '');
      const digits = (match[2] || '') + fraction;
      let units = BigInt(digits === '' ? '0' : digits);
      if (match[1] === '-') units = -units;
      let scale = fraction.length - exponent;
      if (scale < 0) {
        units *= 10n ** BigInt(-scale);
        scale = 0;
      }
      return { units, scale };
    }

    function currencySymbol(currency) {
      if (currency === 'CNY') return '¥';
      if (currency === 'USD') return '$';
      return currency || '';
    }

    function currencyRank(currency) {
      return currency === 'CNY' ? 0 : currency === 'USD' ? 1 : 2;
    }

    function formatMoney(decimal, currency, lang) {
      const negative = decimal.units < 0n;
      const absolute = negative ? -decimal.units : decimal.units;
      let scaled = absolute;
      if (decimal.scale < 2) scaled = absolute * 10n ** BigInt(2 - decimal.scale);
      else if (decimal.scale > 2) {
        const divisor = 10n ** BigInt(decimal.scale - 2);
        const remainder = absolute % divisor;
        scaled = absolute / divisor + (remainder * 2n >= divisor ? 1n : 0n);
      }
      const whole = scaled / 100n;
      const cents = String(Number(scaled % 100n)).padStart(2, '0');
      let grouped;
      try {
        grouped = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 0 }).format(whole);
      } catch {
        grouped = whole.toString();
      }
      const symbol = currencySymbol(currency);
      const text = grouped + '.' + cents;
      return { symbol: (negative ? '-' : '') + symbol, text, plain: (negative ? '-' : '') + symbol + ' ' + text };
    }

    function primaryCurrency(data) {
      return data && Array.isArray(data.currencies) && data.currencies.length > 0 ? data.currencies[0] : EMPTY_CURRENCY;
    }

    function formatPriceNumber(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
      try {
        return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value);
      } catch {
        return String(value);
      }
    }

    function formatTime(timestamp, lang) {
      if (!timestamp) return '—';
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
        }).format(new Date(timestamp));
      } catch {
        return new Date(timestamp).toLocaleTimeString();
      }
    }

    function formatResetTime(timestamp, lang) {
      if (!timestamp) return '';
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(timestamp));
      } catch {
        return new Date(timestamp).toLocaleString();
      }
    }

    function formatDuration(ms, lang) {
      let totalMinutes = Math.max(1, Math.ceil(ms / 60000));
      const days = Math.floor(totalMinutes / 1440);
      totalMinutes -= days * 1440;
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes - hours * 60;
      if (lang === 'zh') {
        const parts = [];
        if (days > 0) parts.push(days + ' 天');
        if (hours > 0) parts.push(hours + ' 小时');
        if (hours === 0 && minutes > 0) parts.push(minutes + ' 分钟');
        return parts.join(' ');
      }
      const parts = [];
      if (days > 0) parts.push(days + 'd');
      if (hours > 0) parts.push(hours + 'h');
      if (hours === 0 && minutes > 0) parts.push(minutes + 'm');
      return parts.join(' ');
    }

    // ---- model / provider presentation ------------------------------------
    function providerLabel(summary, lang) {
      const p = summary && summary.provider ? summary.provider : null;
      const id = String(p && (p.canonicalId || p.id) || '').toLowerCase();
      if (id === 'deepseek-account') return lang === 'zh' ? 'DeepSeek 账号' : 'DeepSeek Account';
      if (id === 'deepseek-official' || id === 'deepseek') return 'DeepSeek';
      if (id === 'moonshotai') return 'Moonshot';
      if (id === 'minimax-cn' || id === 'minimax') return 'MiniMax';
      if (id === 'kimi-coding') return 'Kimi Coding';
      if (id === 'mimo-token-plan') return 'MiMo Token Plan';
      if (id === 'zai-coding-cn' || id === 'zai-coding') return 'GLM Coding';
      if (id === 'zai') return 'Z.AI';
      if (id === 'openai-codex') return 'Codex';
      if (id === 'anthropic') return 'Claude';
      if (p && typeof p.name === 'string' && p.name.trim() !== '') return p.name.trim();
      return p && p.id ? p.id : (lang === 'zh' ? '当前服务商' : 'provider');
    }

    function catalogGroupLabel(group, lang) {
      const id = String(group && group.id || '').toLowerCase();
      if (id === 'deepseek-account') return lang === 'zh' ? 'DeepSeek 账号' : 'DeepSeek Account';
      if (id === 'deepseek-official' || id === 'deepseek') return 'DeepSeek API';
      if (id === 'moonshotai-cn' || id === 'moonshotai') return 'Moonshot / Kimi';
      if (id === 'minimax-cn' || id === 'minimax') return 'MiniMax';
      if (group && typeof group.name === 'string' && group.name !== '' && group.name !== group.id) return group.name;
      return group && group.id ? group.id : '';
    }

    function catalogModelName(ctx, providerId, modelId) {
      try {
        const catalogState = ctx && ctx.modelDirectories ? ctx.modelDirectories.catalogState : null;
        const catalog = catalogState && typeof catalogState.getSnapshot === 'function' ? catalogState.getSnapshot() : null;
        const groups = catalog && catalog.value && Array.isArray(catalog.value.groups) ? catalog.value.groups : [];
        const wanted = String(providerId || '').toLowerCase();
        for (const group of groups) {
          if (String(group.id).toLowerCase() !== wanted) continue;
          for (const model of group.models || []) {
            if (model.id === modelId) return model.name || model.id;
          }
        }
      } catch {}
      return modelId || '';
    }

    function periodInfo(summary, lang) {
      const pricing = summary && summary.pricing;
      if (!pricing || (pricing.window !== 'peak' && pricing.window !== 'idle')) return null;
      const current = pricing.window === 'peak' ? 'peak' : 'idle';
      const nextKind = current === 'peak' ? 'idle' : 'peak';
      const currentLabel = textOf(lang, 'period.' + current);
      const nextLabel = textOf(lang, 'period.' + nextKind);
      let remaining = null;
      const next = pricing.next;
      if (next) {
        const at = Number(next.at);
        const ms = Number.isFinite(at) && at > 0 ? at - Date.now() : Number(next.ms);
        if (Number.isFinite(ms) && ms > 0) remaining = ms;
      }
      const duration = remaining === null ? '' : formatDuration(remaining, lang);
      const hint = duration === ''
        ? textOf(lang, 'period.switching')
        : textOf(lang, 'period.hint', { current: currentLabel, next: nextLabel, duration });
      const nextText = duration === '' ? '' : textOf(lang, 'period.next', { next: nextLabel, duration });
      return { kind: current, label: currentLabel, hint, nextText };
    }

    function errorMessage(error, summary, lang) {
      const provider = providerLabel(summary, lang);
      const t = (key, values) => textOf(lang, key, values);
      if (error === 'host-unreachable') return t('error.host');
      if (error === 'no-key') {
        return summary && summary.credentialHint
          ? t('error.noKeyHint', { hint: summary.credentialHint, provider })
          : t('error.noKey', { provider });
      }
      if (error === 'bad-key' || error === 'unauthorized') return t('error.auth', { provider });
      if (error === 'noPlan') return t('error.noPlan', { provider });
      if (error === 'timeout') return t('error.timeout', { provider });
      if (error === 'network' || error === 'proxy' || error === 'proxyInvalid') return t('error.network', { provider });
      if (error === 'empty') return t('error.empty', { provider });
      if (error === 'unavailable') return t('error.unavailable', { provider });
      if (error === 'service') return t('error.service', { provider });
      if (error === 'unsupported') return t('error.unsupported');
      if (error === 'account-required') return t('error.accountRequired');
      if (error === 'signed-out') return t('signedOut.body');
      return t('error.shape', { provider });
    }

    function shortStatus(state, lang) {
      if (state.phase === 'loading') return textOf(lang, 'short.loading');
      if (state.phase === 'signed-out') return textOf(lang, 'short.signedOut');
      if (state.phase === 'unsupported') return textOf(lang, 'short.unsupported');
      switch (state.error) {
        case 'no-key': return textOf(lang, 'short.noKey');
        case 'bad-key':
        case 'unauthorized': return textOf(lang, 'short.auth');
        case 'noPlan': return textOf(lang, 'short.noPlan');
        case 'account-required': return textOf(lang, 'short.accountRequired');
        case 'network':
        case 'timeout':
        case 'proxy':
        case 'proxyInvalid':
        case 'host-unreachable': return textOf(lang, 'short.network');
        default: return textOf(lang, 'short.error');
      }
    }

    function statusLabel(state, status, lang) {
      if (state.refreshing && (status === 'ready' || status === 'stale')) return textOf(lang, 'state.syncing');
      if (status === 'signed-out') return textOf(lang, 'state.signedOut');
      if (status === 'error' || status === 'unsupported') return textOf(lang, 'state.error');
      if (status === 'loading') return textOf(lang, 'state.loading');
      return textOf(lang, 'state.' + status);
    }

    // ---- data normalization from the Host snapshot -------------------------
    function normalizeHostBalance(raw) {
      const wallets = raw && Array.isArray(raw.wallets) ? raw.wallets : [];
      const currencies = [];
      for (const wallet of wallets) {
        if (!wallet || typeof wallet.currency !== 'string') continue;
        const currency = wallet.currency.toUpperCase();
        if (!/^[A-Z]{3}$/.test(currency)) continue;
        const total = parseDecimal(wallet.total);
        if (!total) continue;
        const split = typeof wallet.recharge === 'string' && typeof wallet.bonus === 'string';
        const recharge = split ? parseDecimal(wallet.recharge) : null;
        const bonus = split ? parseDecimal(wallet.bonus) : null;
        currencies.push({ currency, total, recharge: recharge || null, bonus: bonus || null, split });
      }
      currencies.sort((a, b) => currencyRank(a.currency) - currencyRank(b.currency) || a.currency.localeCompare(b.currency));
      if (currencies.length === 0) currencies.push({ ...EMPTY_CURRENCY, split: false });
      return { kind: 'balance', currencies, isAvailable: !raw || raw.isAvailable !== false };
    }

    function normalizeHostUsage(raw) {
      const windows = [];
      if (raw && Array.isArray(raw.windows)) {
        for (const item of raw.windows) {
          if (!item || typeof item.key !== 'string' || typeof item.percent !== 'number' || !Number.isFinite(item.percent)) continue;
          const used = Math.max(0, Math.min(100, item.percent));
          windows.push({
            key: item.key,
            used,
            remaining: 100 - used,
            resetsAt: typeof item.resetsAt === 'number' && Number.isFinite(item.resetsAt) ? item.resetsAt : null,
          });
        }
      }
      if (windows.length === 0) return null;
      return { kind: 'usage', plan: raw && typeof raw.plan === 'string' && raw.plan !== '' ? raw.plan : null, windows };
    }

    function normalizeSummaryData(summary) {
      if (!summary || summary.status !== 'ready') return null;
      if (summary.kind === 'usage') return normalizeHostUsage(summary.usage);
      if (summary.kind === 'balance') return summary.balance && typeof summary.balance === 'object' ? normalizeHostBalance(summary.balance) : null;
      return null;
    }

    // ---- shared store: follows the selected model and keeps one snapshot ----
    // The Host's agentDefaultModel is only the default for unselected Sessions.
    // The active Conversation's exact provider/model lives in the Client's
    // per-Session model directory; read it here and send it to the Host so
    // each window/tab follows its own selected model.
    function readClientSelection(ctx) {
      try {
        const currentSource = ctx.uiSession && ctx.uiSession.adapter && ctx.uiSession.adapter.current;
        const binding = currentSource && typeof currentSource.getSnapshot === 'function' ? currentSource.getSnapshot() : null;
        const sessionId = binding && binding.key;
        if (typeof sessionId !== 'string' || sessionId === '') return null;
        const directories = ctx.modelDirectories;
        if (!directories || typeof directories.directoryFor !== 'function') return null;
        const directory = directories.directoryFor(sessionId);
        const store = directory && directory.store;
        const snapshot = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null;
        const current = snapshot && snapshot.current;
        if (!current || typeof current.provider !== 'string' || current.provider.trim() === '') return null;
        if (typeof current.model !== 'string' || current.model.trim() === '') return null;
        return { provider: current.provider.trim().toLowerCase(), model: current.model.trim() };
      } catch {
        return null;
      }
    }

    function selectionKey(selection) {
      return selection ? selection.provider + '\u0000' + selection.model : '';
    }

    function createBalanceStore(ctx) {
      let state = Object.freeze({
        phase: 'loading', summary: null, data: null, error: null, updatedAt: null, refreshing: true, manual: null, current: null,
      });
      const listeners = new Set();
      const lastGood = new Map();
      let pollTimer = null;
      let selectionWaitTimer = null;
      let selectionWaitAttempts = 0;
      let visibilityHandler = null;
      let focusHandler = null;
      let settingsOff = null;
      let currentBindingOff = null;
      let directoryStoreOff = null;
      let watchedSessionId = undefined;
      let lastSelection = null;
      let lastSelectionKey = '';
      let manualSelection = null;
      let disposed = false;
      let nextRequestId = 0;
      let busyRequestId = 0;
      let lastSig = '';

      function notify() {
        for (const listener of Array.from(listeners)) {
          try { listener(); } catch {}
        }
      }

      function signature(next) {
        return JSON.stringify({
          summary: next.summary || null,
          phase: next.phase,
          error: next.error || null,
          updatedAt: next.updatedAt || null,
          refreshing: next.refreshing === true,
          manual: next.manual || null,
          current: next.current ? next.current.provider + '/' + next.current.model : null,
        });
      }

      function commit(patch) {
        const next = { ...state, ...patch };
        const sig = signature(next);
        if (sig === lastSig) return;
        lastSig = sig;
        state = Object.freeze(next);
        notify();
      }

      function resetForSelection() {
        // Keep the previous provider's complete snapshot on screen while the
        // new selection is being read. Only a fresh response replaces it (or
        // an actual failure replaces it with the new provider's error state).
        commit({ manual: manualSelection, current: lastSelection, refreshing: true });
      }

      function summaryUrl(force, selection) {
        const active = localeSnapshot(ctx).active;
        const locale = typeof active === 'string' && active !== '' ? active : (browserLang() === 'zh' ? 'zh-CN' : 'en-US');
        const params = new URLSearchParams({
          locale,
          version: CLIENT_VERSION,
          tz: String(-new Date().getTimezoneOffset() * 60),
        });
        if (selection) {
          params.set('provider', selection.provider);
          params.set('model', selection.model);
        }
        if (force) params.set('refresh', '1');
        return SUMMARY_PATH + '?' + params.toString();
      }

      function onDirectoryChange() {
        if (disposed) return;
        const fresh = readClientSelection(ctx);
        if (!fresh) return;
        const key = selectionKey(fresh);
        if (key === lastSelectionKey) return;
        const hadSelection = lastSelectionKey !== '';
        lastSelection = fresh;
        lastSelectionKey = key;
        selectionWaitAttempts = 0;
        if (manualSelection) {
          commit({ current: fresh });
          return;
        }
        if (hadSelection) resetForSelection();
        else commit({ current: fresh });
        if (listeners.size > 0 && pollTimer !== null) refresh({ force: false, busy: true });
      }

      function attachDirectory(initial) {
        let sessionId = null;
        try {
          const currentSource = ctx.uiSession && ctx.uiSession.adapter && ctx.uiSession.adapter.current;
          const binding = currentSource && typeof currentSource.getSnapshot === 'function' ? currentSource.getSnapshot() : null;
          if (binding && typeof binding.key === 'string' && binding.key !== '') sessionId = binding.key;
        } catch {}
        if (sessionId !== watchedSessionId) {
          watchedSessionId = sessionId;
          if (typeof directoryStoreOff === 'function') {
            try { directoryStoreOff(); } catch {}
          }
          directoryStoreOff = null;
          lastSelection = null;
          lastSelectionKey = '';
          selectionWaitAttempts = 0;
          if (!initial && !manualSelection) resetForSelection();
          if (sessionId !== null) {
            try {
              const directory = ctx.modelDirectories && typeof ctx.modelDirectories.directoryFor === 'function'
                ? ctx.modelDirectories.directoryFor(sessionId)
                : null;
              const store = directory && directory.store;
              if (store && typeof store.subscribe === 'function') {
                directoryStoreOff = store.subscribe(onDirectoryChange);
              }
            } catch {}
          }
        }
        const fresh = readClientSelection(ctx);
        if (fresh) {
          const key = selectionKey(fresh);
          const hadSelection = lastSelectionKey !== '';
          if (key !== lastSelectionKey) {
            lastSelection = fresh;
            lastSelectionKey = key;
            selectionWaitAttempts = 0;
            if (!manualSelection) {
              if (!initial && hadSelection) resetForSelection();
              else commit({ current: fresh });
              if (!initial && listeners.size > 0 && pollTimer !== null) refresh({ force: false, busy: true });
            } else commit({ current: fresh });
          }
        }
      }

      function onCurrentBindingChange() {
        if (!disposed) attachDirectory(false);
      }

      async function refresh(options = {}) {
        if (disposed) return;
        const force = options.force === true;
        const busy = options.busy === true;
        const fresh = readClientSelection(ctx);
        if (fresh) {
          const key = selectionKey(fresh);
          const previousKey = lastSelectionKey;
          const changed = key !== previousKey;
          lastSelection = fresh;
          lastSelectionKey = key;
          selectionWaitAttempts = 0;
          if (!manualSelection && changed && previousKey !== '') resetForSelection();
          else if (selectionKey(state.current) !== key) commit({ current: fresh });
        }
        const activeSelection = manualSelection || lastSelection;
        // The active Session exists but its model selection projection is still
        // loading. Wait briefly for it rather than briefly showing the global
        // default provider's balance instead.
        if (!activeSelection && watchedSessionId && selectionWaitAttempts < 25) {
          selectionWaitAttempts += 1;
          if (busy && !state.refreshing) commit({ ...state, refreshing: true });
          if (selectionWaitTimer === null) {
            selectionWaitTimer = setTimeout(() => {
              selectionWaitTimer = null;
              if (!disposed && listeners.size > 0) refresh({ busy: true });
            }, 120);
          }
          return;
        }
        const id = ++nextRequestId;
        if (busy) {
          busyRequestId = id;
          if (!state.refreshing) commit({ ...state, refreshing: true });
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
          const response = await fetch(summaryUrl(force, activeSelection), {
            cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' },
          });
          let body = null;
          try { body = await response.json(); } catch {}
          if (!response.ok || !body || body.ok !== true) throw new Error('route');
          if (disposed || id !== nextRequestId) return;
          const summary = body;
          let parsed = null;
          let failure = typeof summary.error === 'string' ? summary.error : null;
          if (summary.status === 'ready') {
            parsed = normalizeSummaryData(summary);
            if (!parsed) failure = 'empty';
          }
          const refreshing = id >= busyRequestId ? false : state.refreshing;
          if (parsed) {
            const updatedAt = typeof summary.updatedAt === 'number' ? summary.updatedAt : Date.now();
            lastGood.set(summary.provider.id, { data: parsed, updatedAt });
            commit({ phase: 'ready', summary, data: parsed, error: null, updatedAt, refreshing });
            return;
          }
          const good = summary.provider && lastGood.get(summary.provider.id);
          if (good) {
            commit({ phase: 'stale', summary, data: good.data, error: failure || summary.status || 'empty', updatedAt: good.updatedAt, refreshing });
            return;
          }
          const phase = summary.status === 'signed-out' ? 'signed-out' : summary.status === 'unsupported' ? 'unsupported' : 'error';
          commit({ phase, summary, data: null, error: failure || summary.status || 'empty', updatedAt: null, refreshing });
        } catch {
          if (disposed || id !== nextRequestId) return;
          const refreshing = id >= busyRequestId ? false : state.refreshing;
          if (state.data && state.summary) {
            commit({ ...state, phase: 'stale', error: 'host-unreachable', refreshing });
          } else {
            commit({ ...state, phase: state.phase === 'unsupported' || state.phase === 'signed-out' ? state.phase : 'error', error: 'host-unreachable', refreshing });
          }
        } finally {
          clearTimeout(timeoutId);
        }
      }

      function onVisibility() {
        if (!disposed && typeof document !== 'undefined' && document.visibilityState !== 'hidden') refresh();
      }

      function setManual(selection) {
        if (disposed) return;
        if (selection && typeof selection.provider === 'string' && selection.provider.trim() !== ''
          && typeof selection.model === 'string' && selection.model.trim() !== '') {
          manualSelection = {
            provider: selection.provider.trim().toLowerCase(),
            model: selection.model.trim(),
            name: typeof selection.name === 'string' && selection.name !== '' ? selection.name : selection.model.trim(),
          };
        } else {
          manualSelection = null;
        }
        selectionWaitAttempts = 0;
        resetForSelection();
        refresh({ force: true, busy: true });
      }

      function onFocus() {
        if (!disposed) refresh();
      }

      function startPolling() {
        if (disposed || pollTimer !== null || typeof window === 'undefined') return;
        pollTimer = window.setInterval(() => {
          if (typeof document === 'undefined' || document.visibilityState !== 'hidden') refresh();
        }, POLL_MS);
        if (typeof document !== 'undefined') {
          visibilityHandler = onVisibility;
          document.addEventListener('visibilitychange', visibilityHandler);
        }
        focusHandler = onFocus;
        window.addEventListener('focus', focusHandler);
        try {
          const currentSource = ctx.uiSession && ctx.uiSession.adapter && ctx.uiSession.adapter.current;
          if (currentSource && typeof currentSource.subscribe === 'function') currentBindingOff = currentSource.subscribe(onCurrentBindingChange);
        } catch {}
        try {
          if (ctx.remote && typeof ctx.remote.$on === 'function') {
            const off = ctx.remote.$on('settings/document-updated', () => { refresh(); });
            if (typeof off === 'function') settingsOff = off;
          }
        } catch {}
        attachDirectory(true);
        Promise.resolve().then(() => {
          if (!disposed && listeners.size > 0) refresh({ busy: true });
        });
      }

      function stopPolling() {
        if (pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (selectionWaitTimer !== null) {
          clearTimeout(selectionWaitTimer);
          selectionWaitTimer = null;
        }
        if (visibilityHandler && typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
        if (focusHandler && typeof window !== 'undefined') window.removeEventListener('focus', focusHandler);
        focusHandler = null;
        if (typeof settingsOff === 'function') {
          try { settingsOff(); } catch {}
        }
        settingsOff = null;
        if (typeof currentBindingOff === 'function') {
          try { currentBindingOff(); } catch {}
        }
        currentBindingOff = null;
        if (typeof directoryStoreOff === 'function') {
          try { directoryStoreOff(); } catch {}
        }
        directoryStoreOff = null;
        watchedSessionId = undefined;
      }

      function subscribe(listener) {
        listeners.add(listener);
        if (listeners.size === 1) startPolling();
        return () => {
          listeners.delete(listener);
          if (listeners.size === 0) stopPolling();
        };
      }

      function getSnapshot() {
        return state;
      }

      function dispose() {
        disposed = true;
        stopPolling();
        listeners.clear();
      }

      return {
        subscribe,
        getSnapshot,
        refresh: () => refresh({ force: true, busy: true }),
        setManual,
        dispose,
      };
    }

    function useBalance(store) {
      return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    }

    function statusOf(state) {
      if (state.phase === 'stale') return 'stale';
      return state.phase;
    }

    // ---- icons (currentColor only; colors follow the host theme) -----------
    function IconBase(props) {
      return h('svg', {
        width: props.size || 18,
        height: props.size || 18,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: props.strokeWidth || 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
        className: props.className,
      }, props.children);
    }

    function WalletIcon(props) {
      return h(IconBase, { size: props.size, strokeWidth: props.active ? 1.95 : 1.8 },
        h('path', { d: 'M4.5 7.25A2.25 2.25 0 0 1 6.75 5h10.5v2.5' }),
        h('rect', { x: 3, y: 7.5, width: 18, height: 12, rx: 2.7 }),
        h('path', { d: 'M21 11.5h-4.1a2.3 2.3 0 0 0 0 4.6H21' }),
        h('circle', { cx: 16.9, cy: 13.8, r: 0.65, fill: 'currentColor', stroke: 'none' }));
    }

    function RefreshIcon(props) {
      return h(IconBase, { size: props.size || 15, strokeWidth: 2, className: props.spin ? 'dsab-spin' : undefined },
        h('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }),
        h('path', { d: 'M21 3v6h-6' }));
    }

    function AlertIcon(props) {
      return h(IconBase, { size: props.size || 24 },
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M12 7.5v5.5' }),
        h('circle', { cx: 12, cy: 16.5, r: 0.8, fill: 'currentColor', stroke: 'none' }));
    }

    function ShieldIcon(props) {
      return h(IconBase, { size: props.size || 15 },
        h('path', { d: 'M12 3 19 6v5c0 4.4-2.8 8.4-7 10-4.2-1.6-7-5.6-7-10V6l7-3Z' }),
        h('path', { d: 'm9 12 2 2 4-4' }));
    }

    function SwitchIcon(props) {
      return h(IconBase, { size: props.size || 14, strokeWidth: 1.9 },
        h('path', { d: 'M4 7h14' }), h('path', { d: 'm15 4 3 3-3 3' }),
        h('path', { d: 'M20 17H6' }), h('path', { d: 'm9 14-3 3 3 3' }));
    }

    function ChevronDownIcon(props) {
      return h(IconBase, { size: props.size || 12, strokeWidth: 2, className: props.className },
        h('path', { d: 'm6 9 6 6 6-6' }));
    }

    function CheckIcon(props) {
      return h(IconBase, { size: props.size || 14, strokeWidth: 2.1 },
        h('path', { d: 'm5 12 4.5 4.5L19 7' }));
    }

    function IconIn(props) {
      return h(IconBase, { size: props.size || 11, strokeWidth: 2.15 },
        h('path', { d: 'M20 4v16' }), h('path', { d: 'M20 12H6' }), h('path', { d: 'M10 7l5 5-5 5' }));
    }

    function IconOut(props) {
      return h(IconBase, { size: props.size || 11, strokeWidth: 2.15 },
        h('path', { d: 'M4 4v16' }), h('path', { d: 'M4 12h14' }), h('path', { d: 'M14 7l5 5-5 5' }));
    }

    function IconCache(props) {
      return h(IconBase, { size: props.size || 11, strokeWidth: 2.15 },
        h('path', { d: 'M13 2 3 14h7l-1 8 10-12h-7l1-8Z' }));
    }

    function BalanceIcon(props) {
      return h(WalletIcon, { size: typeof props.size === 'number' ? props.size : 16, active: !!props.active });
    }

    // ---- token prices and usage gauges ------------------------------------
    function priceTooltip(pricing, lang) {
      const t = (key, values) => textOf(lang, key, values);
      const sym = currencySymbol(pricing.currency);
      return [
        t('price.perMillion') + ' (' + pricing.currency + ')',
        t('price.input') + ' ' + sym + formatPriceNumber(pricing.input),
        t('price.cache') + ' ' + sym + formatPriceNumber(pricing.cacheRead),
        t('price.output') + ' ' + sym + formatPriceNumber(pricing.output),
      ].join('\n');
    }

    function PriceGroup(props) {
      const pricing = props.pricing;
      if (!pricing || !pricing.known) return null;
      const title = priceTooltip(pricing, props.lang);
      const item = (icon, value) => h('span', { className: 'dsab-price' }, icon, formatPriceNumber(value));
      return h('span', { className: 'dsab-card-prices', title },
        item(h(IconIn, null), pricing.input),
        item(h(IconCache, null), pricing.cacheRead),
        item(h(IconOut, null), pricing.output));
    }

    function windowName(key, lang) {
      const value = textOf(lang, 'window.' + key);
      return value === 'window.' + key ? key : value;
    }

    function windowBadge(key, lang) {
      const value = textOf(lang, 'badge.' + key);
      return value === 'badge.' + key ? key.toUpperCase() : value;
    }

    function gaugeHint(item, lang) {
      const t = (key, values) => textOf(lang, key, values);
      let hint = windowName(item.key, lang) + ' · ' + t('quota.remaining', { remaining: Math.round(item.remaining) }) + ' · ' + t('quota.used', { used: Math.round(item.used) });
      if (item.resetsAt) hint += ' · ' + t('quota.reset', { time: formatResetTime(item.resetsAt, lang) });
      return hint;
    }

    function UsageGauge(props) {
      const item = props.item;
      const size = props.size || 42;
      const strokeWidth = props.stroke || 4;
      const center = size / 2;
      const radius = (size - strokeWidth) / 2;
      const circumference = 2 * Math.PI * radius;
      const sweep = 220 / 360;
      const arc = circumference * sweep;
      const usedRatio = Math.max(0, Math.min(100, item.used)) / 100;
      const usedLength = arc * usedRatio;
      const remainingLength = arc - usedLength;
      const hint = gaugeHint(item, props.lang);
      const remainingLow = item.remaining <= 20;
      const arcColor = remainingLow
        ? 'var(--dsw-alias-state-error-primary, #ec1313)'
        : 'var(--dsw-alias-state-success-primary, #22c55e)';
      return h('div', {
        className: 'dsab-gauge ' + (props.large ? 'dsab-gauge--lg' : 'dsab-gauge--sm'),
        style: { width: size + 'px', height: size + 'px' },
        title: hint,
        role: 'img',
        'aria-label': hint,
      },
        h('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, 'aria-hidden': true },
          h('circle', {
            cx: center, cy: center, r: radius, fill: 'none',
            style: { stroke: 'color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 24%, transparent)' },
            strokeWidth,
            strokeLinecap: usedRatio > 0 && usedRatio < 1 ? 'round' : 'butt',
            strokeDasharray: usedLength + ' ' + circumference,
            transform: 'rotate(160 ' + center + ' ' + center + ')',
          }),
          h('circle', {
            cx: center, cy: center, r: radius, fill: 'none',
            style: { stroke: arcColor, strokeOpacity: 0.82 },
            strokeWidth,
            strokeLinecap: remainingLength > 0 && usedRatio > 0 ? 'round' : 'butt',
            strokeDasharray: remainingLength + ' ' + circumference,
            transform: 'rotate(' + (160 + 220 * usedRatio) + ' ' + center + ' ' + center + ')',
          })),
        h('span', { className: 'dsab-gauge-value' }, String(Math.round(item.remaining))),
        h('span', { className: 'dsab-gauge-badge' }, windowBadge(item.key, props.lang)));
    }

    function UsageGauges(props) {
      return h('div', { className: props.className || 'dsab-gauges' },
        props.windows.map((item) => h(UsageGauge, { key: item.key, item, lang: props.lang, size: props.size, stroke: props.stroke, large: props.large })));
    }

    // ---- compact footer card ----------------------------------------------
    function railDotKind(state, status) {
      if (status === 'ready') {
        if (state.summary && state.summary.pricing && state.summary.pricing.window === 'peak') return 'peak';
        return 'ready';
      }
      if (status === 'stale') return 'stale';
      if (status === 'signed-out') return 'signed-out';
      if (status === 'error' || status === 'unsupported') return 'error';
      return 'loading';
    }

    function BalanceCard(props) {
      const state = useBalance(props.store);
      const lang = useLang(props.ctx);
      const status = statusOf(state);
      const summary = state.summary;
      const data = state.data;
      const pricing = summary && summary.pricing ? summary.pricing : null;
      const period = periodInfo(summary, lang);
      const isUsage = !!data && data.kind === 'usage';
      const hasData = (status === 'ready' || status === 'stale') && !!data;
      const provider = providerLabel(summary, lang);
      const label = summary
        ? provider + ' ' + textOf(lang, isUsage ? 'quota.label' : 'balance.label')
        : textOf(lang, 'balance.label');
      const hasMoney = hasData && data.kind === 'balance';
      const primary = hasMoney ? primaryCurrency(data) : EMPTY_CURRENCY;
      const money = hasMoney ? formatMoney(primary.total, primary.currency, lang) : null;
      const showPeriod = !!period;
      const showFlat = !period && summary && pricing && pricing.known && !isUsage && pricing.window === null;
      const showPrice = !isUsage && pricing && pricing.known;
      const short = shortStatus(state, lang);
      const parts = [];
      if (hasMoney) parts.push(label + ' ' + money.plain);
      else if (hasData && isUsage) {
        parts.push(label + ': ' + data.windows.map((item) => windowName(item.key, lang) + ' ' + textOf(lang, 'quota.remaining', { remaining: Math.round(item.remaining) })).join(', '));
      } else parts.push(label + ': ' + short);
      if (state.manual) parts.push(textOf(lang, 'switch.manualTooltip'));
      if (status === 'stale') parts.push(textOf(lang, 'state.stale'));
      if (period) parts.push(period.hint);
      else if (showFlat) parts.push(textOf(lang, 'period.flatHint'));
      parts.push(textOf(lang, 'card.refreshHint'));
      const tooltip = parts.join(' · ');
      const onClick = () => { props.store.refresh(); };

      if (!props.wide) {
        const dotKind = railDotKind(state, status);
        const dotClass = 'dsab-dot dsab-dot--' + dotKind + (state.refreshing ? ' dsab-pulse' : '');
        return h('button', {
          type: 'button', className: 'dsab-rail', title: tooltip, 'aria-label': tooltip,
          'aria-busy': state.refreshing ? 'true' : undefined, onClick,
        }, h(WalletIcon, { size: 18 }), h('span', { className: dotClass, 'aria-hidden': true }));
      }

      let content;
      if (hasMoney) {
        content = h('div', { className: 'dsab-card-bottom' },
          h('span', { className: 'dsab-card-amount', title: money.plain },
            h('span', { className: 'dsab-card-symbol' }, money.symbol),
            h('span', { className: 'dsab-card-value' }, money.text)),
          showPrice ? h(PriceGroup, { pricing, lang }) : null);
      } else if (hasData && isUsage) {
        content = h('div', { className: 'dsab-card-gauges' },
          h(UsageGauges, { windows: data.windows, lang, size: 42, stroke: 4 }));
      } else {
        content = h('div', { className: 'dsab-card-bottom' },
          h('span', { className: 'dsab-card-amount' },
            h('span', { className: 'dsab-card-note' }, short)),
          showPrice ? h(PriceGroup, { pricing, lang }) : null);
      }

      return h('button', {
        type: 'button', className: 'dsab-card', title: tooltip, 'aria-label': tooltip,
        'aria-busy': state.refreshing ? 'true' : undefined, onClick,
      },
        h('span', { className: 'dsab-card-head' },
          h('span', { className: 'dsab-card-label' }, label),
          showPeriod
            ? h('span', { className: 'dsab-period dsab-period--' + period.kind },
              h('span', { className: 'dsab-period-dot', 'aria-hidden': true }), period.label)
            : showFlat ? h('span', { className: 'dsab-period dsab-period--flat' }, textOf(lang, 'period.flat')) : null),
        content);
    }

    // ---- detail panel ------------------------------------------------------
    function StateCard(props) {
      return h('div', {
        className: 'dsab-hero dsab-state' + (props.error ? ' dsab-state--error' : ''),
        role: props.error ? 'alert' : 'status',
      },
        h('div', { className: 'dsab-state-icon' }, props.icon),
        h('h2', { className: 'dsab-state-title' }, props.title),
        h('p', { className: 'dsab-state-body' }, props.body));
    }

    function Breakdown(props) {
      const money = props.currency;
      return h('div', { className: 'dsab-breakdown' },
        h('div', { className: 'dsab-stat' },
          h('span', { className: 'dsab-stat-label' }, textOf(props.lang, 'balance.recharge')),
          h('span', { className: 'dsab-stat-value' }, formatMoney(money.recharge, money.currency, props.lang).plain)),
        h('div', { className: 'dsab-stat' },
          h('span', { className: 'dsab-stat-label' }, textOf(props.lang, 'balance.bonus')),
          h('span', { className: 'dsab-stat-value' }, formatMoney(money.bonus, money.currency, props.lang).plain)));
    }

    function scheduleTexts(schedule, lang) {
      const t = (key, values) => textOf(lang, key, values);
      const windows = Array.isArray(schedule.peakWindows) ? schedule.peakWindows : [];
      const hour = (n) => String(n) + ':00';
      const hours = windows.map(([from, to]) => hour(from) + '–' + hour(to)).join(textOf(lang, 'schedule.listSep'));
      const offset = Number.isFinite(schedule.offsetMinutes) ? schedule.offsetMinutes : 480;
      const officialDeepSeek = offset === 480 && schedule.peakDays === 'weekdays' && schedule.holidays === true;
      if (officialDeepSeek) {
        // Official wording from DeepSeek's Models & Pricing page:
        // "北京时间周一至周五（不含中国法定节假日）9:00 - 12:00、14:00 - 18:00
        // 为高峰时段；其余时段，包括周末及中国法定节假日全天均为空闲时段。"
        return lang === 'zh'
          ? { peak: '北京时间周一至周五（不含中国法定节假日）' + hours, idle: '其余时段，包括周末及中国法定节假日全天' }
          : { peak: 'Beijing time, Monday–Friday (excluding Chinese public holidays), ' + hours, idle: 'All other hours, including weekends and Chinese public holidays in full' };
      }
      const zone = offset === 480
        ? t('schedule.zoneBeijing')
        : t('schedule.zoneOffset', { offset: (offset < 0 ? '-' : '+') + 'UTC' + String(Math.abs(Math.floor(offset / 60))).padStart(2, '0') + ':' + String(Math.abs(offset % 60)).padStart(2, '0') });
      const days = schedule.peakDays === 'everyday' ? t('schedule.everyday') : t('schedule.weekday');
      const holiday = schedule.holidays === true ? t('schedule.holiday') : '';
      return {
        peak: t('schedule.peakText', { days, hours, zone, holiday }),
        idle: schedule.holidays === true ? t('schedule.idleTextHoliday') : t('schedule.idleText'),
      };
    }

    function ModelSwitcher(props) {
      const { ctx, store, lang, manual, current } = props;
      const t = (key, values) => textOf(lang, key, values);
      const [open, setOpen] = useState(false);
      const [directory, setDirectory] = useState({ status: 'idle', providers: [], infoOnly: [] });
      const [setupId, setSetupId] = useState(null);
      const [keyValue, setKeyValue] = useState('');
      const [keySaving, setKeySaving] = useState(false);
      const [keyError, setKeyError] = useState('');
      const saveSeqRef = useRef(0);
      const keyInputRef = useRef(null);
      const keyFormRef = useRef(null);
      const wrapRef = useRef(null);
      const triggerRef = useRef(null);
      const catalogState = ctx.modelDirectories ? ctx.modelDirectories.catalogState : null;
      const subscribeCatalog = useCallback((listener) => {
        if (!catalogState || typeof catalogState.subscribe !== 'function') return NOOP;
        const off = catalogState.subscribe(listener);
        return typeof off === 'function' ? off : NOOP;
      }, [catalogState]);
      const getCatalog = useCallback(() => {
        if (!catalogState || typeof catalogState.getSnapshot !== 'function') return EMPTY_CATALOG;
        return catalogState.getSnapshot() || EMPTY_CATALOG;
      }, [catalogState]);
      const catalog = useSyncExternalStore(subscribeCatalog, getCatalog, getCatalog);
      const groups = catalog && catalog.value && Array.isArray(catalog.value.groups) ? catalog.value.groups : [];

      useEffect(() => {
        if (!open) return;
        if (ctx.modelDirectories && typeof ctx.modelDirectories.readCatalog === 'function') {
          ctx.modelDirectories.readCatalog().catch(() => {});
        }
        const onPointerDown = (event) => {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
        };
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            if (triggerRef.current) triggerRef.current.focus();
          }
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
          document.removeEventListener('mousedown', onPointerDown);
          document.removeEventListener('keydown', onKeyDown);
        };
      }, [open, ctx]);

      useEffect(() => {
        if (!open) {
          // Invalidate any in-flight save callback when the menu closes.
          saveSeqRef.current += 1;
          setSetupId(null);
          setKeyValue('');
          setKeyError('');
          setKeySaving(false);
          return;
        }
        let cancelled = false;
        setDirectory((prev) => ({ ...prev, status: 'loading' }));
        (async () => {
          try {
            const response = await fetch('/api/account-balance/providers?locale=' + encodeURIComponent(browserLang()), {
              cache: 'no-store', headers: { Accept: 'application/json' },
            });
            let body = null;
            try { body = await response.json(); } catch {}
            if (cancelled) return;
            if (!response.ok || !body || body.ok !== true) throw new Error('directory');
            setDirectory({
              status: 'ready',
              providers: Array.isArray(body.providers) ? body.providers : [],
              infoOnly: Array.isArray(body.infoOnly) ? body.infoOnly : [],
            });
          } catch {
            if (!cancelled) setDirectory((prev) => ({ ...prev, status: 'error' }));
          }
        })();
        return () => { cancelled = true; };
      }, [open]);

      useEffect(() => {
        if (!setupId) return;
        const input = keyInputRef.current;
        if (input) {
          try { input.focus({ preventScroll: true }); } catch { try { input.focus(); } catch {} }
        }
        const form = keyFormRef.current;
        if (form && typeof form.scrollIntoView === 'function') {
          try {
            form.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            // scrollIntoView treats the scrollport top as visible, but the
            // sticky section heading covers it. Keep the whole form below the
            // heading and above the bottom edge of the dropdown.
            const menu = typeof form.closest === 'function' ? form.closest('.dsab-model-menu') : null;
            const heading = form.closest && form.closest('.dsab-model-extra')
              ? form.closest('.dsab-model-extra').querySelector('.dsab-model-group-title') : null;
            if (menu) {
              const formRect = form.getBoundingClientRect();
              const menuRect = menu.getBoundingClientRect();
              const headingHeight = heading ? heading.getBoundingClientRect().height : 0;
              const topLimit = menuRect.top + headingHeight + 8;
              const bottomLimit = menuRect.bottom - 8;
              if (formRect.top < topLimit) menu.scrollTop -= (topLimit - formRect.top);
              else if (formRect.bottom > bottomLimit) menu.scrollTop += (formRect.bottom - bottomLimit);
            }
          } catch {}
        }
      }, [setupId]);

      const currentDisplay = (() => {
        if (!current) return '';
        const id = String(current.provider).toLowerCase();
        for (const group of groups) {
          if (String(group.id).toLowerCase() !== id) continue;
          for (const model of group.models || []) {
            if (model.id === current.model) return model.name || model.id;
          }
        }
        return current.model;
      })();

      const choose = (selection) => {
        store.setManual(selection);
        setOpen(false);
        if (triggerRef.current) triggerRef.current.focus();
      };

      const catalogIds = new Set(groups.map((group) => String(group && group.id || '').toLowerCase()));
      const extraProviders = directory.providers.filter((provider) =>
        provider && typeof provider.id === 'string' && !catalogIds.has(provider.id.toLowerCase()));
      const sortedExtras = [
        ...extraProviders.filter((provider) => provider.configured),
        ...extraProviders.filter((provider) => !provider.configured),
      ];
      const infoOnly = Array.isArray(directory.infoOnly) ? directory.infoOnly : [];

      const selectExtra = (provider) => {
        if (provider.configured || !provider.configurable) {
          choose({
            provider: provider.id,
            model: typeof provider.model === 'string' && provider.model !== '' ? provider.model : '__account__',
            name: provider.name || provider.id,
          });
          return;
        }
        setSetupId((previous) => previous === provider.id ? null : provider.id);
        setKeyValue('');
        setKeyError('');
      };

      const saveKey = async (event, provider) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (keySaving) return;
        const key = keyValue.trim();
        if (key === '') {
          setKeyError(t('switch.keyRequired'));
          return;
        }
        if (key.length > 4096 || /[\s\u0000-\u001f\u007f]/.test(key)) {
          setKeyError(t('switch.keyInvalid'));
          return;
        }
        const seq = ++saveSeqRef.current;
        setKeySaving(true);
        setKeyError('');
        try {
          const response = await fetch('/api/account-balance/credential', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ id: provider.id, key }),
          });
          let body = null;
          try { body = await response.json(); } catch {}
          if (seq !== saveSeqRef.current) return;
          if (!response.ok || !body || body.ok !== true) {
            setKeyError(body && body.error === 'invalid-key' ? t('switch.keyInvalid') : t('switch.keySaveError'));
            return;
          }
          setDirectory((prev) => ({
            ...prev,
            providers: prev.providers.map((item) => item.id === provider.id ? { ...item, configured: true } : item),
          }));
          setSetupId(null);
          setKeyValue('');
          choose({
            provider: provider.id,
            model: typeof provider.model === 'string' && provider.model !== '' ? provider.model : '__account__',
            name: provider.name || provider.id,
          });
        } catch {
          if (seq === saveSeqRef.current) setKeyError(t('switch.keySaveError'));
        } finally {
          if (seq === saveSeqRef.current) setKeySaving(false);
        }
      };

      return h('div', { className: 'dsab-switch-wrap', ref: wrapRef },
        h('button', {
          ref: triggerRef, type: 'button',
          className: 'dsab-switch' + (manual ? ' is-manual' : ''),
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          'aria-label': t('switch.buttonAria'),
          title: t('switch.buttonAria'),
          onClick: () => setOpen((value) => !value),
        },
          h(SwitchIcon, { size: 14 }),
          h('span', { className: 'dsab-switch-text' }, t('switch.button')),
          manual ? h('span', { className: 'dsab-switch-active-dot', 'aria-hidden': true }) : null,
          h(ChevronDownIcon, { size: 12, className: 'dsab-chevron' })),
        open
          ? h('div', { className: 'dsab-model-menu', role: 'dialog', 'aria-label': t('switch.menuTitle') },
            h('div', { className: 'dsab-model-menu-head' },
              h('div', { className: 'dsab-model-menu-title' }, t('switch.menuTitle')),
              h('p', { className: 'dsab-model-menu-note' }, t('switch.note'))),
            h('button', {
              type: 'button',
              className: 'dsab-model-option dsab-model-follow' + (!manual ? ' is-selected' : ''),
              'aria-pressed': !manual ? 'true' : 'false',
              onClick: () => choose(null),
            },
              h('span', { className: 'dsab-model-option-copy' },
                h('span', { className: 'dsab-model-option-name' }, t('switch.follow')),
                h('span', { className: 'dsab-model-option-hint' },
                  t('switch.followHint') + (currentDisplay ? ' · ' + currentDisplay : ''))),
              !manual ? h(CheckIcon, { size: 14 }) : null),
            groups.length === 0
              ? h('div', { className: 'dsab-model-menu-empty' }, catalog && catalog.status === 'error' ? t('switch.empty') : t('switch.loading'))
              : h('div', { className: 'dsab-model-groups' }, groups.map((group) => {
                const models = Array.isArray(group.models) ? group.models : [];
                if (models.length === 0) return null;
                const groupId = String(group.id).toLowerCase();
                return h('section', { className: 'dsab-model-group', key: group.id },
                  h('div', { className: 'dsab-model-group-title' }, catalogGroupLabel(group, lang)),
                  models.map((model) => {
                    const selected = !!manual && manual.provider === groupId && manual.model === model.id;
                    const isCurrent = !!current && current.provider === groupId && current.model === model.id;
                    return h('button', {
                      key: group.id + '/' + model.id, type: 'button',
                      className: 'dsab-model-option' + (selected ? ' is-selected' : ''),
                      'aria-pressed': selected ? 'true' : 'false',
                      onClick: () => choose({ provider: group.id, model: model.id, name: model.name || model.id }),
                    },
                      h('span', { className: 'dsab-model-option-copy' },
                        h('span', { className: 'dsab-model-option-name' },
                          h('span', { className: 'dsab-model-option-label' }, model.name || model.id),
                          isCurrent ? h('span', { className: 'dsab-model-current-tag' }, t('switch.current')) : null)),
                      selected ? h(CheckIcon, { size: 14 }) : null);
                  }));
              })),
            sortedExtras.length > 0
              ? h('section', { className: 'dsab-model-extra', 'aria-label': t('switch.moreTitle') },
                h('div', { className: 'dsab-model-group-title' }, t('switch.moreTitle')),
                h('p', { className: 'dsab-extra-note' }, t('switch.moreNote')),
                sortedExtras.map((provider) => {
                  const selected = !!manual && manual.provider === provider.id.toLowerCase();
                  const isSetup = setupId === provider.id;
                  const configurableOpen = !provider.configured && provider.configurable;
                  const statusText = provider.configured
                    ? t('switch.extraConfigured')
                    : provider.configurable ? t('switch.extraNotConfigured') + ' · ' + t('switch.extraSetup') : t('switch.extraSignIn');
                  const kindText = provider.kind === 'usage' ? t('switch.extraUsage') : t('switch.extraBalance');
                  const row = h('button', {
                    type: 'button',
                    className: 'dsab-model-option dsab-extra-option' + (selected ? ' is-selected' : '') + (provider.configured ? '' : ' is-unconfigured'),
                    'aria-pressed': provider.configured ? (selected ? 'true' : 'false') : 'false',
                    'aria-expanded': configurableOpen ? (isSetup ? 'true' : 'false') : undefined,
                    onClick: () => selectExtra(provider),
                  },
                    h('span', { className: 'dsab-model-option-copy' },
                      h('span', { className: 'dsab-model-option-name' },
                        h('span', { className: 'dsab-model-option-label' }, provider.name || provider.id),
                        h('span', { className: 'dsab-extra-kind' }, kindText)),
                      h('span', { className: 'dsab-model-option-hint' }, statusText)),
                    provider.configured && selected ? h(CheckIcon, { size: 14 }) : null);
                  const form = !isSetup ? null : h('form', {
                    ref: keyFormRef,
                    className: 'dsab-key-form',
                    onSubmit: (event) => saveKey(event, provider),
                  },
                    h('input', {
                      type: 'text', name: 'username', className: 'dsab-key-username',
                      value: 'account-balance', autoComplete: 'username', readOnly: true,
                      tabIndex: -1, 'aria-hidden': 'true',
                    }),
                    h('label', { className: 'dsab-key-label', htmlFor: 'dsab-key-' + provider.id },
                      t('switch.keyTitle', { name: provider.name || provider.id }) + ' · ' + t('switch.keyLabel')),
                    h('input', {
                      ref: keyInputRef,
                      id: 'dsab-key-' + provider.id,
                      name: 'apiKey',
                      className: 'dsab-key-input',
                      type: 'password',
                      value: keyValue,
                      placeholder: t('switch.keyPlaceholder'),
                      autoComplete: 'new-password',
                      autoCapitalize: 'off',
                      autoCorrect: 'off',
                      spellCheck: false,
                      disabled: keySaving,
                      'aria-label': t('switch.keyLabel'),
                      onChange: (event) => { setKeyValue(event.target.value); if (keyError) setKeyError(''); },
                    }),
                    h('p', { className: 'dsab-key-privacy' }, t('switch.keyPrivacy')),
                    keyError ? h('p', { className: 'dsab-key-error', role: 'alert' }, keyError) : null,
                    h('div', { className: 'dsab-key-actions' },
                      h('button', { type: 'button', className: 'dsab-key-cancel', disabled: keySaving, onClick: () => { setSetupId(null); setKeyValue(''); setKeyError(''); } }, t('switch.keyCancel')),
                      h('button', { type: 'submit', className: 'dsab-key-save', disabled: keySaving }, keySaving ? t('switch.keySaving') : t('switch.keySave'))));
                  return h(React.Fragment, { key: provider.id }, row, form);
                }))
              : null,
            infoOnly.length > 0
              ? h('details', { className: 'dsab-info-only' },
                h('summary', { className: 'dsab-info-only-summary' }, t('switch.infoTitle')),
                h('p', { className: 'dsab-info-only-note' }, t('switch.infoNote')),
                h('div', { className: 'dsab-info-only-list' }, infoOnly.map((item) =>
                  h('span', { className: 'dsab-info-only-chip', key: item.id }, item.name || item.id))))
              : null,
            directory.status === 'error'
              ? h('div', { className: 'dsab-extra-status', role: 'status' }, t('switch.dirError'))
              : null
            )
          : null);
    }

    function PricingSection(props) {
      const summary = props.summary;
      const lang = props.lang;
      if (!summary || !summary.pricing || summary.kind !== 'balance') return null;
      const pricing = summary.pricing;
      const t = (key, values) => textOf(lang, key, values);
      const provider = providerLabel(summary, lang);
      const modelId = pricing.requested || (summary.selection && summary.selection.model) || '—';
      const selectedProvider = String(summary.selection && summary.selection.provider || '').toLowerCase();
      const summaryProvider = String(summary.provider.id || '').toLowerCase();
      const summaryCanonical = String(summary.provider.canonicalId || '').toLowerCase();
      const manualName = typeof props.manualName === 'string' && props.manualName !== ''
        && selectedProvider !== '' && (selectedProvider === summaryProvider || selectedProvider === summaryCanonical)
        ? props.manualName : '';
      const model = manualName || catalogModelName(props.ctx, summary.provider.id, modelId) || modelId;
      const period = periodInfo(summary, lang);
      const head = h('div', { className: 'dsab-pricing-head' },
        h('div', null,
          h('span', { className: 'dsab-section-kicker' }, t('price.title')),
          h('div', { className: 'dsab-model-line' },
            h('span', { className: 'dsab-model-name' }, model),
            h('span', { className: 'dsab-model-provider' }, provider))),
        h('div', { className: 'dsab-pricing-status' },
          period
            ? h(React.Fragment, null,
              h('span', { className: 'dsab-period dsab-period--' + period.kind, title: period.hint },
                h('span', { className: 'dsab-period-dot', 'aria-hidden': true }), period.label),
              period.nextText ? h('span', { className: 'dsab-period-next' }, period.nextText) : null)
            : pricing.known ? h('span', { className: 'dsab-period dsab-period--flat' }, t('period.flat')) : null));

      if (!pricing.known) {
        return h('section', { className: 'dsab-pricing', 'aria-label': t('price.title') },
          head,
          h('p', { className: 'dsab-price-unknown' }, t('price.unknown')));
      }
      const sym = currencySymbol(pricing.currency);
      const priceCell = (label, value) => h('div', { className: 'dsab-price-cell' },
        h('span', { className: 'dsab-price-cell-label' }, label),
        h('span', { className: 'dsab-price-cell-value' }, typeof value === 'number' ? sym + ' ' + formatPriceNumber(value) : '—'));
      const schedule = pricing.snapshot && pricing.snapshot.schedule ? pricing.snapshot.schedule : null;
      const texts = schedule ? scheduleTexts(schedule, lang) : null;
      const sourceId = typeof pricing.source === 'string' ? pricing.source : 'builtin';
      const dateLabel = pricing.snapshot && pricing.snapshot.asOf ? pricing.snapshot.asOf : '—';
      const note = sourceId === 'deepseek-official' || sourceId === 'models.dev'
        ? t('price.snapshotNoteSynced', {
          date: dateLabel,
          source: t(sourceId === 'deepseek-official' ? 'price.sourceOfficial' : 'price.sourceModelsDev'),
        })
        : t('price.snapshotNote', { date: dateLabel, provider });
      return h('section', { className: 'dsab-pricing', 'aria-label': t('price.title') },
        head,
        h('div', { className: 'dsab-price-grid' },
          priceCell(t('price.input'), pricing.input),
          priceCell(t('price.cache'), pricing.cacheRead),
          priceCell(t('price.output'), pricing.output)),
        h('div', { className: 'dsab-price-meta' },
          h('span', null, t('price.unit')),
          h('span', null, t('price.currency', { currency: pricing.currency }))),
        texts
          ? h('div', { className: 'dsab-schedule' },
            h('div', { className: 'dsab-schedule-title' }, t('schedule.title')),
            h('div', { className: 'dsab-schedule-row' + (period && period.kind === 'peak' ? ' is-current' : '') },
              h('span', { className: 'dsab-period-dot dsab-period-dot--peak', 'aria-hidden': true }),
              h('span', null, h('strong', null, t('schedule.peak')), '：', texts.peak)),
            h('div', { className: 'dsab-schedule-row' + (period && period.kind === 'idle' ? ' is-current' : '') },
              h('span', { className: 'dsab-period-dot dsab-period-dot--idle', 'aria-hidden': true }),
              h('span', null, h('strong', null, t('schedule.idle')), '：', texts.idle)))
          : null,
        h('p', { className: 'dsab-price-note' }, note));
    }

    function BalancePanel(props) {
      const state = useBalance(props.store);
      const lang = useLang(props.ctx);
      const t = (key, values) => textOf(lang, key, values);
      const status = statusOf(state);
      const summary = state.summary;
      const data = state.data;
      const pricing = summary && summary.pricing ? summary.pricing : null;
      const period = periodInfo(summary, lang);
      const refreshing = state.refreshing;
      const provider = providerLabel(summary, lang);
      const isUsage = !!data && data.kind === 'usage';
      const hasData = (status === 'ready' || status === 'stale') && !!data;
      const buttonText = refreshing
        ? t('action.refreshing')
        : status === 'signed-out'
          ? t('action.checkSignIn')
          : status === 'error'
            ? t('action.retry')
            : t('action.refresh');

      let body = null;
      if (status === 'loading' && !data) {
        body = h(StateCard, {
          icon: h('span', { className: 'dsab-spinner', 'aria-hidden': true }),
          title: t('loading.title'), body: t('loading.body'),
        });
      } else if (status === 'signed-out') {
        body = h(StateCard, { icon: h(WalletIcon, { size: 26 }), title: t('signedOut.title'), body: t('signedOut.body') });
      } else if (status === 'unsupported') {
        body = h(StateCard, {
          icon: h(AlertIcon, { size: 26 }),
          title: t('unsupported.title', { provider }),
          body: t('error.unsupported'),
        });
      } else if (status === 'error' && !data) {
        body = h(StateCard, {
          error: true, icon: h(AlertIcon, { size: 26 }),
          title: t('error.title', { provider }),
          body: errorMessage(state.error || 'shape', summary, lang),
        });
      } else if (hasData && data.kind === 'balance') {
        const primary = primaryCurrency(data);
        const total = formatMoney(primary.total, primary.currency, lang);
        const chipText = statusLabel(state, status, lang);
        const others = data.currencies.slice(1);
        body = h(React.Fragment, null,
          h('div', { className: 'dsab-hero' },
            h('div', { className: 'dsab-hero-top' },
              h('span', { className: 'dsab-hero-label' }, provider + ' · ' + t('balance.label')),
              h('span', { className: 'dsab-chip dsab-chip--' + status },
                h('span', { className: 'dsab-dot dsab-dot--' + status + (refreshing ? ' dsab-pulse' : ''), 'aria-hidden': true }),
                h('span', null, chipText))),
            h('div', { className: 'dsab-amount' + (refreshing ? ' dsab-amount--refreshing' : ''), title: total.plain },
              h('span', { className: 'dsab-amount-symbol' }, total.symbol),
              h('span', { className: 'dsab-amount-value' }, total.text)),
            h('p', { className: 'dsab-updated' }, t(state.manual ? 'updated.manual' : 'updated.at', { time: formatTime(state.updatedAt, lang) })),
            primary.split ? h(Breakdown, { lang, currency: primary }) : null,
            status === 'stale'
              ? h('div', { className: 'dsab-stale', role: 'status' },
                h('span', { className: 'dsab-dot dsab-dot--stale', 'aria-hidden': true }),
                h('span', null, t('stale.note'), state.error === 'host-unreachable' ? ' ' + errorMessage(state.error, summary, lang) : ''))
              : null),
          others.length > 0
            ? h('div', { className: 'dsab-other' },
              h('h2', { className: 'dsab-other-title' }, t('other.title')),
              h('div', { className: 'dsab-other-grid' }, others.map((item) => {
                const other = formatMoney(item.total, item.currency, lang);
                return h('div', { className: 'dsab-other-card', key: item.currency },
                  h('div', { className: 'dsab-other-currency' }, item.currency + ' · ' + t('balance.label')),
                  h('div', { className: 'dsab-other-amount' }, other.plain),
                  item.split ? h('div', { className: 'dsab-other-breakdown' },
                    h('span', null, t('balance.recharge') + ' ', h('strong', null, formatMoney(item.recharge, item.currency, lang).plain)),
                    h('span', null, t('balance.bonus') + ' ', h('strong', null, formatMoney(item.bonus, item.currency, lang).plain))) : null);
              })))
            : null);
      } else if (hasData && isUsage) {
        const chipText = statusLabel(state, status, lang);
        body = h('div', { className: 'dsab-hero' },
          h('div', { className: 'dsab-hero-top' },
            h('span', { className: 'dsab-hero-label' }, provider + ' · ' + t('quota.label')),
            h('span', { className: 'dsab-chip dsab-chip--' + status },
              h('span', { className: 'dsab-dot dsab-dot--' + status + (refreshing ? ' dsab-pulse' : ''), 'aria-hidden': true }),
              h('span', null, chipText))),
          data.plan ? h('p', { className: 'dsab-usage-plan' }, t('quota.plan', { plan: data.plan })) : null,
          h('div', { className: 'dsab-usage-grid' + (refreshing ? ' dsab-amount--refreshing' : '') },
            h(UsageGauges, { windows: data.windows, lang, size: 76, stroke: 5.5, large: true })),
          h('p', { className: 'dsab-updated' }, t(state.manual ? 'updated.manual' : 'updated.at', { time: formatTime(state.updatedAt, lang) })),
          status === 'stale'
            ? h('div', { className: 'dsab-stale', role: 'status' },
              h('span', { className: 'dsab-dot dsab-dot--stale', 'aria-hidden': true }),
              h('span', null, t('stale.note')))
            : null);
      }

      return h('section', { className: 'dsab-panel', 'aria-label': t('panel.title') },
        h('div', { className: 'dsab-panel-inner' },
          h('header', { className: 'dsab-header' },
            h('div', { className: 'dsab-heading' },
              h('div', { className: 'dsab-heading-icon' }, h(WalletIcon, { size: 22 })),
              h('div', { className: 'dsab-heading-copy' },
                h('h1', { className: 'dsab-title' }, t('panel.title')),
                h('p', { className: 'dsab-subtitle' }, t('panel.subtitle')))),
            h('div', { className: 'dsab-actions' },
              h(ModelSwitcher, { ctx: props.ctx, store: props.store, lang, manual: state.manual, current: state.current }),
              h('button', {
                type: 'button', className: 'dsab-refresh', disabled: refreshing,
                onClick: () => { props.store.refresh(); },
              }, h(RefreshIcon, { spin: refreshing }), h('span', null, buttonText)))),
          state.manual
            ? h('div', { className: 'dsab-manual-strip', role: 'status' },
              h(SwitchIcon, { size: 14 }),
              h('span', { className: 'dsab-manual-text' }, t('switch.manualNotice', { model: state.manual.name || state.manual.model })),
              h('button', {
                type: 'button', className: 'dsab-manual-back',
                onClick: () => { props.store.setManual(null); },
              }, t('switch.backToFollow')))
            : null,
          body,
          h(PricingSection, { summary, lang, ctx: props.ctx, manualName: state.manual ? state.manual.name : null }),
          period && hasData && isUsage
            ? h('div', { className: 'dsab-info-period' },
              h('span', { className: 'dsab-period dsab-period--' + period.kind },
                h('span', { className: 'dsab-period-dot', 'aria-hidden': true }), period.label),
              h('span', { className: 'dsab-period-next' }, period.hint))
            : null,
          h('p', { className: 'dsab-info' }, h(ShieldIcon, { size: 15 }), h('span', null, t('info.text')))));
    }

    // ---- styles ------------------------------------------------------------
    const CSS = `
div[class*="footerActions"]:has(> [data-slot="sidebar.footer.action"] > [data-plugin="dsh-account-balance-hub"] > .dsab-card) {
  flex-wrap: wrap;
}
div[class*="footerActions"]:has(> [data-slot="sidebar.footer.action"] > [data-plugin="dsh-account-balance-hub"] > .dsab-rail) {
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 4px 0;
  width: 100%;
  min-width: 0;
}
.dsab-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary, #d4d4d4);
}
.dsab-dot--ready { background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 78%, var(--dsw-alias-label-secondary, #61666b)); }
.dsab-dot--peak { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dsab-dot--stale { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dsab-dot--signed-out { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dsab-dot--error { background: var(--dsw-alias-state-error-primary, #ec1313); }
.dsab-dot--loading { background: var(--dsw-alias-state-idle-primary, #d4d4d4); }
.dsab-pulse { animation: dsab-pulse 1.25s ease-in-out infinite; }
.dsab-spin { animation: dsab-spin .85s linear infinite; }
@keyframes dsab-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .3; } }
@keyframes dsab-spin { to { transform: rotate(360deg); } }

.dsab-period {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  font-size: 10.5px;
  line-height: 14px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dsab-period--peak { color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 76%, var(--dsw-alias-label-primary, #0f1115)); }
.dsab-period--idle { color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 68%, var(--dsw-alias-label-primary, #0f1115)); }
.dsab-period--flat { font-weight: 500; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-period-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: currentColor;
}
.dsab-period-dot--peak { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dsab-period-dot--idle { background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 78%, var(--dsw-alias-label-secondary, #61666b)); }

.dsab-card {
  box-sizing: border-box;
  flex: 1 1 100%;
  width: 100%;
  min-width: 0;
  min-height: 64px;
  margin-top: 4px;
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.12));
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12px;
  line-height: 15px;
  text-align: left;
  cursor: pointer;
  user-select: none;
  appearance: none;
  transition: border-color .15s ease, background-color .15s ease;
}
.dsab-card:hover { border-color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-card:focus-visible, .dsab-rail:focus-visible, .dsab-refresh:focus-visible, .dsab-switch:focus-visible, .dsab-model-option:focus-visible, .dsab-manual-back:focus-visible, .dsab-key-save:focus-visible, .dsab-key-cancel:focus-visible, .dsab-info-only-summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #0f1115);
  outline-offset: 2px;
}
.dsab-card[aria-busy="true"] { cursor: progress; }
.dsab-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 15px;
  padding-right: 1px;
}
.dsab-card-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 15px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dsab-card-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  min-height: 31px;
}
.dsab-card-amount {
  display: flex;
  align-items: baseline;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 28px;
  overflow: hidden;
  white-space: nowrap;
}
.dsab-card-symbol {
  flex: none;
  font-size: 22px;
  line-height: 28px;
  font-weight: 700;
  letter-spacing: -.02em;
}
.dsab-card-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 24px;
  line-height: 28px;
  font-weight: 700;
  letter-spacing: -.025em;
  font-variant-numeric: tabular-nums;
  transition: opacity .18s ease;
}
.dsab-card-note {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
  line-height: 28px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dsab-card[aria-busy="true"] .dsab-card-value, .dsab-card[aria-busy="true"] .dsab-card-gauges { opacity: .6; }
.dsab-card-prices {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 10.5px;
  line-height: 28px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsab-price { display: inline-flex; align-items: center; gap: 2px; }
.dsab-price svg { display: block; flex: none; opacity: .9; }

.dsab-card-gauges {
  display: flex;
  align-items: center;
  justify-content: space-around;
  width: 100%;
  min-width: 0;
  min-height: 43px;
  padding: 0 4px;
  transition: opacity .18s ease;
}
.dsab-gauges { display: flex; align-items: center; justify-content: space-around; gap: 10px; flex-wrap: wrap; min-width: 0; }
.dsab-gauge { position: relative; flex: none; display: grid; place-items: center; }
.dsab-gauge svg { display: block; }
.dsab-gauge-value {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-64%);
  text-align: center;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -.03em;
  color: var(--dsw-alias-label-primary, #0f1115);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.dsab-gauge--sm .dsab-gauge-value { font-size: 13px; }
.dsab-gauge--lg .dsab-gauge-value { font-size: 23px; transform: translateY(-64%); }
.dsab-gauge-badge {
  position: absolute;
  left: 50%;
  bottom: 1px;
  transform: translateX(-50%);
  box-sizing: border-box;
  max-width: 100%;
  padding: 0 3px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 28%, transparent);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 9px;
  line-height: 11px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsab-gauge--lg .dsab-gauge-badge { bottom: 6px; padding: 0 6px; font-size: 11px; line-height: 15px; }

.dsab-rail {
  box-sizing: border-box;
  position: relative;
  flex: none;
  width: 36px;
  height: 36px;
  margin: 0 auto;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.12));
  color: var(--dsw-alias-label-primary, #0f1115);
  cursor: pointer;
  appearance: none;
  transition: border-color .15s ease;
}
.dsab-rail:hover { border-color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-rail .dsab-dot {
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 7px;
  height: 7px;
  box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-layer-1, #fff);
}

.dsab-panel {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font-family: inherit;
}
.dsab-panel *, .dsab-panel *::before, .dsab-panel *::after { box-sizing: border-box; }
.dsab-panel-inner {
  width: 100%;
  max-width: 880px;
  margin: 0 auto;
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 28px) 32px 40px;
}
.dsab-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
}
.dsab-heading { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dsab-heading-copy { min-width: 0; }
.dsab-heading-icon {
  width: 40px;
  height: 40px;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14));
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #0f1115) 7%, transparent);
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dsab-title { margin: 0; font-size: 24px; line-height: 30px; font-weight: 650; letter-spacing: -.025em; }
.dsab-subtitle { margin: 4px 0 0; font-size: 13px; line-height: 19px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-refresh {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  appearance: none;
  transition: border-color .15s ease, opacity .15s ease;
}
.dsab-refresh:hover:not(:disabled) { border-color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-refresh:disabled { opacity: .68; cursor: progress; }
.dsab-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; flex: none; }
.dsab-switch-wrap { position: relative; }
.dsab-switch {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 11px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  appearance: none;
  transition: border-color .15s ease, background-color .15s ease;
}
.dsab-switch:hover, .dsab-switch[aria-expanded="true"] {
  border-color: var(--dsw-alias-label-secondary, #61666b);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 4%, var(--dsw-alias-bg-layer-1, #fff));
}
.dsab-switch.is-manual {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 44%, var(--dsw-alias-border-l2, rgba(127,127,127,.2)));
}
.dsab-switch-active-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--dsw-alias-state-warn-primary, #f59e0b);
}
.dsab-chevron { transition: transform .15s ease; }
.dsab-switch[aria-expanded="true"] .dsab-chevron { transform: rotate(180deg); }
.dsab-model-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 40;
  width: min(340px, calc(100vw - 32px));
  max-height: min(440px, calc(100vh - 140px));
  overflow-y: auto;
  overflow-x: hidden;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 14px;
  background: var(--dsw-alias-bg-overlay, #fff);
  color: var(--dsw-alias-label-primary, #0f1115);
  box-shadow: 0 16px 44px -12px color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 28%, transparent),
              0 2px 8px color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 8%, transparent);
}
.dsab-model-menu-head { padding: 8px 8px 6px; }
.dsab-model-menu-title { font-size: 13px; line-height: 19px; font-weight: 650; }
.dsab-model-menu-note { margin: 4px 0 0; font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-model-option {
  width: 100%;
  box-sizing: border-box;
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: left;
  cursor: pointer;
}
.dsab-model-option:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 6%, transparent); }
.dsab-model-option.is-selected { background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 8%, transparent); font-weight: 600; }
.dsab-model-option > svg { flex: none; }
.dsab-model-option-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.dsab-model-option-name { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsab-model-option-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsab-model-option-hint { font-size: 11px; line-height: 16px; font-weight: 400; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-model-current-tag {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 9.5px;
  line-height: 14px;
  font-weight: 500;
}
.dsab-model-follow {
  margin: 2px 0 4px;
  padding: 9px 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
}
.dsab-model-groups { display: grid; gap: 3px; margin-top: 3px; }
.dsab-model-group { display: grid; gap: 1px; }
.dsab-model-group-title {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 8px 8px 4px;
  background: var(--dsw-alias-bg-overlay, #fff);
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 11px;
  line-height: 16px;
  font-weight: 600;
  letter-spacing: .03em;
}
.dsab-model-menu-empty { padding: 20px 10px; text-align: center; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-model-extra {
  margin-top: 4px;
  padding-top: 3px;
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.16));
}
.dsab-extra-note { margin: 0 8px 5px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-extra-kind {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 9.5px;
  line-height: 14px;
  font-weight: 500;
  white-space: nowrap;
}
.dsab-extra-option.is-unconfigured .dsab-model-option-label { color: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 76%, var(--dsw-alias-label-secondary, #61666b)); }
.dsab-key-form {
  display: grid;
  gap: 6px;
  margin: 2px 3px 8px 10px;
  padding: 9px 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 3%, transparent);
}
.dsab-key-label { font-size: 11px; line-height: 16px; font-weight: 600; color: var(--dsw-alias-label-primary, #0f1115); }
.dsab-key-username { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.dsab-key-input {
  width: 100%;
  box-sizing: border-box;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  outline: none;
}
.dsab-key-input:focus { border-color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-key-input::placeholder { color: color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 78%, transparent); }
.dsab-key-input:disabled { opacity: .68; cursor: progress; }
.dsab-key-privacy { margin: 0; font-size: 10.5px; line-height: 15px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-key-error { margin: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-state-error-primary, #dc2626); }
.dsab-key-actions { display: flex; justify-content: flex-end; gap: 6px; }
.dsab-key-save, .dsab-key-cancel {
  appearance: none;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font: inherit;
  font-size: 11.5px;
  line-height: 16px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.dsab-key-save { border: 1px solid var(--dsw-alias-brand-primary, #0f1115); background: var(--dsw-alias-brand-primary, #0f1115); color: var(--dsw-alias-bg-layer-1, #fff); }
.dsab-key-cancel { border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2)); background: transparent; color: var(--dsw-alias-label-primary, #0f1115); }
.dsab-key-save:disabled, .dsab-key-cancel:disabled { opacity: .62; cursor: progress; }
.dsab-info-only { margin-top: 6px; padding-top: 4px; border-top: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.16)); }
.dsab-info-only-summary {
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 11px;
  line-height: 16px;
  font-weight: 600;
}
.dsab-info-only-summary:hover { color: var(--dsw-alias-label-primary, #0f1115); }
.dsab-info-only-note { margin: 2px 8px 6px; font-size: 10.5px; line-height: 16px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-info-only-list { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 8px 6px; }
.dsab-info-only-chip {
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 6px;
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 10.5px;
  line-height: 16px;
}
.dsab-extra-status { padding: 8px 8px 2px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-manual-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 9px;
  margin: 0 0 16px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 28%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 7%, transparent);
  color: var(--dsw-alias-label-primary, #0f1115);
  font-size: 12px;
  line-height: 18px;
}
.dsab-manual-strip > svg { flex: none; color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 76%, var(--dsw-alias-label-primary, #0f1115)); }
.dsab-manual-text { min-width: 0; flex: 1 1 200px; }
.dsab-manual-back {
  flex: none;
  appearance: none;
  margin-left: auto;
  padding: 2px 0;
  border: 0;
  background: none;
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
  white-space: nowrap;
}
.dsab-manual-back:hover { opacity: .72; }

.dsab-hero {
  position: relative;
  overflow: hidden;
  padding: 22px 28px 20px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 20px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 4%, transparent),
              0 18px 40px -32px color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 28%, transparent);
}
.dsab-hero-top { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.dsab-hero-label { font-size: 13px; line-height: 18px; font-weight: 550; letter-spacing: .01em; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 11px;
  line-height: 14px;
  font-weight: 550;
  white-space: nowrap;
  color: var(--dsw-alias-label-secondary, #61666b);
  background: color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 8%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 16%, transparent);
}
.dsab-dot--stale.dsab-chip .dsab-dot, .dsab-chip .dsab-dot { width: 7px; height: 7px; }
.dsab-chip--ready {
  color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 70%, var(--dsw-alias-label-primary, #0f1115));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 22%, transparent);
}
.dsab-chip--stale {
  color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 76%, var(--dsw-alias-label-primary, #0f1115));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 24%, transparent);
}
.dsab-amount {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
  margin-top: 12px;
  line-height: 1.08;
  letter-spacing: -.035em;
  font-variant-numeric: tabular-nums;
}
.dsab-amount-symbol { flex: none; font-size: 28px; line-height: 1.1; font-weight: 650; transition: opacity .18s ease; }
.dsab-amount-value { min-width: 0; overflow-wrap: anywhere; font-size: clamp(36px, 5vw, 48px); line-height: 1.08; font-weight: 700; transition: opacity .18s ease; }
.dsab-amount--refreshing .dsab-amount-symbol, .dsab-amount--refreshing .dsab-amount-value { opacity: .6; }
.dsab-updated { margin: 10px 0 0; font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-usage-plan { margin: 12px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-usage-grid { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 28px; min-height: 110px; padding: 18px 0 4px; transition: opacity .18s ease; }
.dsab-breakdown {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  max-width: 440px;
  margin-top: 18px;
}
.dsab-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14));
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 3%, transparent);
}
.dsab-stat-label { font-size: 12px; line-height: 16px; font-weight: 500; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-stat-value { overflow-wrap: anywhere; font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
.dsab-stale {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14));
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dsab-stale .dsab-dot { margin-top: 5px; width: 6px; height: 6px; }
.dsab-other { margin-top: 28px; }
.dsab-other-title { margin: 0 0 10px; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-other-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.dsab-other-card {
  min-width: 0;
  padding: 18px 20px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.dsab-other-currency { font-size: 12px; line-height: 17px; font-weight: 550; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-other-amount { margin: 5px 0 12px; overflow-wrap: anywhere; font-size: 28px; line-height: 36px; font-weight: 700; letter-spacing: -.025em; font-variant-numeric: tabular-nums; }
.dsab-other-breakdown { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-other-breakdown strong { font-weight: 600; color: var(--dsw-alias-label-primary, #0f1115); }

.dsab-pricing {
  margin-top: 18px;
  padding: 24px 28px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2));
  border-radius: 20px;
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.dsab-pricing-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 16px; }
.dsab-section-kicker { display: block; font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .06em; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-model-line { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.dsab-model-name { font-size: 18px; line-height: 24px; font-weight: 650; letter-spacing: -.015em; overflow-wrap: anywhere; }
.dsab-model-provider {
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 5%, transparent);
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 12px;
  line-height: 18px;
}
.dsab-pricing-status { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px 10px; }
.dsab-pricing-status .dsab-period { font-size: 12px; line-height: 18px; }
.dsab-period-next { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-price-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 20px; }
.dsab-price-cell {
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14));
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 3%, transparent);
}
.dsab-price-cell-label { display: block; margin-bottom: 6px; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-price-cell-value { display: block; overflow-wrap: anywhere; font-size: 22px; line-height: 28px; font-weight: 650; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.dsab-price-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-schedule { display: grid; gap: 9px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14)); }
.dsab-schedule-title { font-size: 12px; line-height: 17px; font-weight: 600; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-schedule-row { display: flex; align-items: flex-start; gap: 8px; font-size: 12px; line-height: 19px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-schedule-row .dsab-period-dot { margin-top: 6px; }
.dsab-schedule-row strong { font-weight: 600; white-space: nowrap; }
.dsab-schedule-row.is-current { color: var(--dsw-alias-label-primary, #0f1115); }
.dsab-price-note { margin: 14px 0 0; font-size: 11.5px; line-height: 18px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-price-unknown { margin: 10px 0 0; font-size: 13px; line-height: 21px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-info-period {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 14px;
  padding: 0 2px;
}

.dsab-info {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 18px 0 0;
  padding: 14px 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 3%, transparent);
  color: var(--dsw-alias-label-secondary, #61666b);
  font-size: 12px;
  line-height: 19px;
}
.dsab-info svg { flex: none; margin-top: 2px; }

.dsab-state {
  min-height: 290px;
  padding: 42px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  box-shadow: none;
}
.dsab-state-icon {
  width: 56px;
  height: 56px;
  margin-bottom: 16px;
  display: grid;
  place-items: center;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14));
  border-radius: 16px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 5%, transparent);
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dsab-state--error .dsab-state-icon {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 75%, var(--dsw-alias-label-primary, #0f1115));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 8%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 18%, transparent);
}
.dsab-state-title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 650; letter-spacing: -.01em; }
.dsab-state-body { max-width: 470px; margin: 8px 0 0; font-size: 13px; line-height: 21px; color: var(--dsw-alias-label-secondary, #61666b); }
.dsab-spinner {
  width: 22px;
  height: 22px;
  border: 2px solid color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 14%, transparent);
  border-top-color: var(--dsw-alias-label-primary, #0f1115);
  border-radius: 50%;
  animation: dsab-spin .85s linear infinite;
}

@media (max-width: 600px) {
  .dsab-panel-inner { padding: calc(var(--dsh-frame-top-clearance, 0px) + 24px) 16px 40px; }
  .dsab-header { align-items: flex-start; gap: 12px; margin-bottom: 20px; }
  .dsab-heading { gap: 10px; }
  .dsab-heading-icon { width: 36px; height: 36px; border-radius: 11px; }
  .dsab-title { font-size: 21px; line-height: 27px; }
  .dsab-subtitle { margin-top: 2px; font-size: 12px; line-height: 18px; }
  .dsab-refresh { min-height: 34px; padding: 0 10px; font-size: 12px; }
  .dsab-actions { gap: 6px; }
  .dsab-switch { min-height: 34px; padding: 0 10px; font-size: 12px; }
  .dsab-model-menu { right: auto; left: 0; max-height: min(420px, calc(100vh - 160px)); }
  .dsab-manual-strip { padding: 10px 12px; margin-bottom: 14px; }
  .dsab-manual-back { margin-left: 0; }
  .dsab-hero { padding: 20px 18px; border-radius: 16px; }
  .dsab-amount { gap: 6px; margin-top: 10px; }
  .dsab-amount-symbol { font-size: 24px; }
  .dsab-amount-value { font-size: 36px; }
  .dsab-breakdown { gap: 8px; margin-top: 18px; }
  .dsab-stat { padding: 10px 12px; }
  .dsab-stat-value { font-size: 16px; line-height: 22px; }
  .dsab-usage-grid { gap: 16px; min-height: 102px; }
  .dsab-state { min-height: 230px; padding: 34px 18px; }
  .dsab-info { padding: 12px 13px; }
  .dsab-pricing { margin-top: 14px; padding: 18px 16px; border-radius: 16px; }
  .dsab-pricing-head { gap: 12px; }
  .dsab-model-name { font-size: 16px; line-height: 22px; }
  .dsab-pricing-status { justify-content: flex-start; }
  .dsab-price-grid { gap: 8px; margin-top: 16px; }
  .dsab-price-cell { padding: 12px 10px; }
  .dsab-price-cell-value { font-size: 18px; line-height: 24px; }
}
@media (prefers-reduced-motion: reduce) {
  .dsab-spin, .dsab-pulse, .dsab-spinner { animation: none !important; }
  .dsab-card, .dsab-rail, .dsab-refresh, .dsab-switch, .dsab-chevron, .dsab-model-option, .dsab-amount-symbol, .dsab-amount-value, .dsab-card-value, .dsab-card-gauges, .dsab-usage-grid { transition: none !important; }
}
    `;

    // ---- client plugin body ------------------------------------------------
    const inject = ['slots', 'locale', 'remote', 'uiSession', 'modelDirectories'];

    function apply(ctx) {
      const store = createBalanceStore(ctx);
      ctx.effect(() => () => store.dispose(), 'account-balance: store');
      try {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.effect(() => {
            const dispose = ctx.locale.register(NS, { zh: ZH, en: EN });
            return typeof dispose === 'function' ? dispose : NOOP;
          }, 'account-balance: dictionaries');
        }
      } catch {}
      if (typeof document !== 'undefined') {
        ctx.effect(() => {
          const style = document.createElement('style');
          style.dataset.plugin = 'dsh-account-balance-hub';
          style.dataset.pluginCss = 'account-balance';
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => { style.remove(); };
        }, 'account-balance: styles');
      }

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: PANEL_ID, order: 15,
        label: () => textOf(currentLang(ctx), 'panel.title'),
      }, BalanceIcon));

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: CARD_ID, order: 200,
        label: () => textOf(currentLang(ctx), 'balance.label'),
      }, (props) => h(BalanceCard, { store, ctx, wide: !!props.wide })));

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: PANEL_ID,
      }, () => h(BalancePanel, { store, ctx })));
    }

    return {
      inject,
      apply,
      __internals: {
        parseDecimal,
        formatMoney,
        formatPriceNumber,
        normalizeHostBalance,
        normalizeHostUsage,
        periodInfo,
        catalogGroupLabel,
        catalogModelName,
        scheduleTexts,
        errorMessage,
        textOf,
      },
    };
  },
});
