// Extra mainstream providers exposed in the manual balance directory.
// Existing DSH-catalog providers continue to use their per-session selection.
// These presets are account-level probes, so they do not require configuring a
// fake model; the Host reports the provider-level balance/quota.

export const ACCOUNT_MODEL = '__account__';

// `providerId` is the id used by capabilityFor / credentialRefs in index.js.
// `nameZh` / `nameEn` are directory labels. `primaryRef` is the one writable
// DSH credential reference offered by the in-panel key setup form.
const PROVIDERS = [
  {
    id: 'deepseek-account',
    providerId: 'deepseek-account',
    nameZh: 'DeepSeek 账号',
    nameEn: 'DeepSeek Account',
    kind: 'balance',
    primaryRef: null,
    configurable: false,
  },
  {
    id: 'deepseek-official',
    providerId: 'deepseek-official',
    nameZh: 'DeepSeek API',
    nameEn: 'DeepSeek API',
    kind: 'balance',
    primaryRef: 'DEEPSEEK_API_KEY',
    configurable: true,
  },
  {
    id: 'moonshotai-cn',
    providerId: 'moonshotai-cn',
    nameZh: 'Moonshot / Kimi（国内）',
    nameEn: 'Moonshot / Kimi (China)',
    kind: 'balance',
    primaryRef: 'MOONSHOTAI_CN_API_KEY',
    configurable: true,
  },
  {
    id: 'moonshotai',
    providerId: 'moonshotai',
    nameZh: 'Moonshot / Kimi（国际）',
    nameEn: 'Moonshot / Kimi (International)',
    kind: 'balance',
    primaryRef: 'MOONSHOTAI_API_KEY',
    configurable: true,
  },
  {
    id: 'minimax-cn',
    providerId: 'minimax-cn',
    nameZh: 'MiniMax（国内）',
    nameEn: 'MiniMax (China)',
    kind: 'balance',
    primaryRef: 'MINIMAX_CN_API_KEY',
    configurable: true,
  },
  {
    id: 'minimax',
    providerId: 'minimax',
    nameZh: 'MiniMax（国际）',
    nameEn: 'MiniMax (International)',
    kind: 'balance',
    primaryRef: 'MINIMAX_API_KEY',
    configurable: true,
  },
  {
    id: 'zai',
    providerId: 'zai',
    nameZh: '智谱 GLM / Z.AI',
    nameEn: 'Zhipu GLM / Z.AI',
    kind: 'balance',
    primaryRef: 'ZAI_API_KEY',
    configurable: true,
  },
  {
    id: 'openrouter',
    providerId: 'openrouter',
    nameZh: 'OpenRouter',
    nameEn: 'OpenRouter',
    kind: 'balance',
    primaryRef: 'OPENROUTER_API_KEY',
    configurable: true,
  },
  {
    id: 'stepfun',
    providerId: 'stepfun',
    nameZh: '阶跃星辰 StepFun',
    nameEn: 'StepFun',
    kind: 'balance',
    primaryRef: 'STEPFUN_API_KEY',
    configurable: true,
  },
  {
    id: 'novita',
    providerId: 'novita',
    nameZh: 'Novita AI',
    nameEn: 'Novita AI',
    kind: 'balance',
    primaryRef: 'NOVITA_API_KEY',
    configurable: true,
  },
  {
    id: 'siliconflow',
    providerId: 'siliconflow',
    nameZh: '硅基流动 SiliconFlow（国际站）',
    nameEn: 'SiliconFlow (International)',
    kind: 'balance',
    primaryRef: 'SILICONFLOW_API_KEY',
    configurable: true,
  },
  {
    id: 'dashscope',
    providerId: 'dashscope',
    nameZh: '阿里云百炼 / 通义千问（实验性）',
    nameEn: 'Alibaba Bailian / Qwen (experimental)',
    kind: 'balance',
    primaryRef: 'DASHSCOPE_API_KEY',
    configurable: true,
  },
  {
    id: 'mimo',
    providerId: 'mimo',
    nameZh: '小米 MiMo（按量）',
    nameEn: 'Xiaomi MiMo (Pay-as-you-go)',
    kind: 'balance',
    primaryRef: 'MIMO_API_KEY',
    configurable: true,
  },
  {
    id: 'mimo-token-plan',
    providerId: 'mimo-token-plan',
    nameZh: '小米 MiMo Token Plan',
    nameEn: 'Xiaomi MiMo Token Plan',
    kind: 'usage',
    primaryRef: 'MIMO_TOKEN_PLAN_API_KEY',
    configurable: true,
  },
  {
    id: 'zai-coding-cn',
    providerId: 'zai-coding-cn',
    nameZh: '智谱 GLM Coding Plan（国内）',
    nameEn: 'Zhipu GLM Coding Plan (China)',
    kind: 'usage',
    primaryRef: 'ZAI_CODING_CN_API_KEY',
    configurable: true,
  },
  {
    id: 'zai-coding',
    providerId: 'zai-coding',
    nameZh: 'Z.AI Coding Plan（国际）',
    nameEn: 'Z.AI Coding Plan (International)',
    kind: 'usage',
    primaryRef: 'ZAI_API_KEY',
    configurable: true,
  },
  {
    id: 'kimi-coding',
    providerId: 'kimi-coding',
    nameZh: 'Kimi For Coding',
    nameEn: 'Kimi For Coding',
    kind: 'usage',
    primaryRef: 'KIMI_CODING_API_KEY',
    configurable: true,
  },
  {
    id: 'opencode-go',
    providerId: 'opencode-go',
    nameZh: 'OpenCode Go',
    nameEn: 'OpenCode Go',
    kind: 'usage',
    primaryRef: 'OPENCODE_GO_API_KEY',
    configurable: true,
  },
  {
    id: 'opencode',
    providerId: 'opencode',
    nameZh: 'OpenCode Zen',
    nameEn: 'OpenCode Zen',
    kind: 'usage',
    primaryRef: 'OPENCODE_API_KEY',
    configurable: true,
  },
  {
    id: 'tokenbank',
    providerId: 'tokenbank',
    nameZh: 'TokenBank',
    nameEn: 'TokenBank',
    kind: 'balance',
    primaryRef: null,
    configurable: false,
  },
];

// Providers without a public inference-key balance API remain listed as
// informational rows. They are never selectable and never invent a number.
const INFO_ONLY = [
  { id: 'openai', nameZh: 'OpenAI（GPT）', nameEn: 'OpenAI (GPT)' },
  { id: 'anthropic', nameZh: 'Anthropic Claude API', nameEn: 'Anthropic Claude API' },
  { id: 'gemini', nameZh: 'Google Gemini API', nameEn: 'Google Gemini API' },
  { id: 'xai', nameZh: 'xAI Grok API', nameEn: 'xAI Grok API' },
  { id: 'groq', nameZh: 'Groq', nameEn: 'Groq' },
  { id: 'mistral', nameZh: 'Mistral AI', nameEn: 'Mistral AI' },
  { id: 'together', nameZh: 'Together AI', nameEn: 'Together AI' },
  { id: 'fireworks', nameZh: 'Fireworks AI', nameEn: 'Fireworks AI' },
  { id: 'cerebras', nameZh: 'Cerebras', nameEn: 'Cerebras' },
  { id: 'deepinfra', nameZh: 'DeepInfra', nameEn: 'DeepInfra' },
  { id: 'nvidia', nameZh: 'NVIDIA NIM', nameEn: 'NVIDIA NIM' },
  { id: 'huggingface', nameZh: 'Hugging Face', nameEn: 'Hugging Face' },
  { id: 'aliyun-ark', nameZh: '火山方舟 / 豆包（需云账号账单）', nameEn: 'Volcengine Ark (cloud billing)' },
  { id: 'tencent-hunyuan', nameZh: '腾讯混元（云账号）', nameEn: 'Tencent Hunyuan (cloud account)' },
  { id: 'baidu-qianfan', nameZh: '百度千帆 / 文心', nameEn: 'Baidu Qianfan' },
  { id: 'iflytek-spark', nameZh: '讯飞星火', nameEn: 'iFlytek Spark' },
  { id: 'siliconflow-cn', nameZh: '硅基流动国内站（API 余额查询已下线）', nameEn: 'SiliconFlow China (API balance retired)' },
  { id: 'cohere', nameZh: 'Cohere', nameEn: 'Cohere' },
];

// New providers whose API is not covered by the vendored @dougen adapters.
const EXTRA_CAPABILITIES = {
  stepfun: {
    id: 'stepfun',
    displayName: 'StepFun',
    kind: 'balance',
    refs: ['STEPFUN_API_KEY', 'STEP_API_KEY', 'STEPFUN_CN_API_KEY'],
  },
  novita: {
    id: 'novita',
    displayName: 'Novita AI',
    kind: 'balance',
    refs: ['NOVITA_API_KEY'],
  },
  siliconflow: {
    id: 'siliconflow',
    displayName: 'SiliconFlow',
    kind: 'balance',
    refs: ['SILICONFLOW_API_KEY', 'SILICONFLOW_COM_API_KEY'],
  },
  dashscope: {
    id: 'dashscope',
    displayName: '阿里云百炼',
    kind: 'balance',
    refs: ['DASHSCOPE_API_KEY', 'ALIBABA_API_KEY', 'BAILIAN_API_KEY', 'QWEN_API_KEY'],
  },
};

export function extraCapability(providerId) {
  const id = String(providerId || '').trim().toLowerCase();
  const entry = EXTRA_CAPABILITIES[id];
  return entry ? { ...entry, refs: [...entry.refs] } : null;
}

export function isExtraProvider(providerId) {
  return Object.prototype.hasOwnProperty.call(EXTRA_CAPABILITIES, String(providerId || '').trim().toLowerCase());
}

export function manualProviders(lang) {
  const zh = typeof lang === 'string' && lang.toLowerCase().startsWith('zh');
  return PROVIDERS.map((item) => ({
    id: item.id,
    name: zh ? item.nameZh : item.nameEn,
    kind: item.kind,
    model: ACCOUNT_MODEL,
    primaryRef: item.primaryRef,
    configurable: item.configurable,
  }));
}

export function manualProviderById(id) {
  const wanted = String(id || '').trim().toLowerCase();
  const item = PROVIDERS.find((entry) => entry.id === wanted);
  return item ? { ...item, model: ACCOUNT_MODEL } : null;
}

export function infoOnlyProviders(lang) {
  const zh = typeof lang === 'string' && lang.toLowerCase().startsWith('zh');
  return INFO_ONLY.map((item) => ({ id: item.id, name: zh ? item.nameZh : item.nameEn }));
}

async function requestJson(url, secret, timeoutMs = 12000) {
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + secret, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (text.length > 512 * 1024) throw new Error('payload-too-large');
  let body = null;
  try { body = JSON.parse(text); } catch {}
  return { status: response.status, body };
}

function failure(code) {
  return { ok: false, code };
}

function numeric(value) {
  const n = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  return Number.isFinite(n) ? n : null;
}

function balanceResult(currency, total) {
  return {
    ok: true,
    kind: 'balance',
    balance: {
      isAvailable: true,
      wallets: [{ currency, total: String(total), recharge: null, bonus: null }],
    },
  };
}

async function readStepFun(secret) {
  const res = await requestJson('https://api.stepfun.com/v1/accounts', secret);
  if (res.status === 401 || res.status === 403) return failure('unauthorized');
  if (res.status < 200 || res.status >= 300 || !res.body) return failure('shape');
  const total = numeric(res.body.balance);
  if (total === null) return failure('empty');
  return balanceResult('CNY', total);
}

async function readNovita(secret) {
  const paths = [
    'https://api.novita.ai/openapi/v1/billing/balance/detail',
    'https://api.novita.ai/v3/user/balance',
  ];
  let last = failure('shape');
  for (const url of paths) {
    const res = await requestJson(url, secret);
    if (res.status === 401 || res.status === 403) return failure('unauthorized');
    if (res.status === 404 || res.status === 405) { last = failure('shape'); continue; }
    if (res.status < 200 || res.status >= 300 || !res.body) { last = failure('shape'); continue; }
    const raw = numeric(res.body.availableBalance);
    if (raw === null) { last = failure('empty'); continue; }
    // Novita reports availableBalance in units of 1/10000 USD.
    return balanceResult('USD', raw / 10000);
  }
  return last;
}

async function readSiliconFlow(secret) {
  const res = await requestJson('https://api.siliconflow.com/v1/user/info', secret);
  if (res.status === 401 || res.status === 403) return failure('unauthorized');
  if (res.status < 200 || res.status >= 300 || !res.body) return failure('shape');
  const body = res.body;
  if (body.code !== undefined && Number(body.code) !== 20000) {
    if (Number(body.code) === 30014 || Number(body.code) === 401) return failure('unauthorized');
    return failure('shape');
  }
  if (body.status === false) return failure('unauthorized');
  const data = body.data && typeof body.data === 'object' ? body.data : null;
  if (!data) return failure('shape');
  const total = numeric(data.totalBalance);
  if (total === null) return failure('empty');
  // The international platform (api.siliconflow.com) reports USD balances.
  return balanceResult('USD', total);
}

async function readBailian(secret) {
  // Community-verified recharge balance endpoint. Alibaba Cloud has no
  // documented simple API-key wallet endpoint; failures stay explicit and no
  // fallback number is guessed.
  const url = 'https://dashscope.aliyuncs.com/api/v1/recharge/recharge-balance/query';
  const res = await requestJson(url, secret);
  if (res.status === 401 || res.status === 403) return failure('unauthorized');
  if (res.status < 200 || res.status >= 300 || !res.body) return failure('shape');
  const body = res.body;
  const root = body.data && typeof body.data === 'object' ? body.data : body;
  const total = numeric(root.available_balance ?? root.availableBalance ?? body.available_balance);
  if (total === null) return failure('empty');
  return balanceResult('CNY', total);
}

/** Read one of the extra providers. Secrets are used only for this request. */
export async function readExtraProvider(providerId, secret) {
  const id = String(providerId || '').trim().toLowerCase();
  try {
    if (id === 'stepfun') return await readStepFun(secret);
    if (id === 'novita') return await readNovita(secret);
    if (id === 'siliconflow') return await readSiliconFlow(secret);
    if (id === 'dashscope') return await readBailian(secret);
    return failure('unsupported');
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return failure(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network');
  }
}
