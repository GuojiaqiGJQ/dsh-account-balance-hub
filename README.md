# 账户余额中心 · dsh-account-balance-hub

一个为 DeepSeek Harness（DSH）添加左侧栏入口的余额插件。它在用户栏上方显示当前所选模型对应服务商的余额或剩余额度，并可在明细面板中显示官方计费时段与每百万 tokens 的参考单价。

> 发布包：`dsh-account-balance-hub` · 源码与问题反馈：<https://github.com/GuojiaqiGJQ/dsh-account-balance-hub> · 许可证：MIT

## 功能

- **自动跟随当前会话模型**：每个浏览器窗口按自己当前会话的模型选择读取余额，不会误用其他窗口的默认模型。切换服务商或模型后自动刷新。
- **左侧栏入口与底部卡片**：主导航中新增「账户余额」；用户栏上方显示低干扰的圆角卡片，点击整张卡片可强制刷新。收起侧栏后保留紧凑的钱包按钮，并显示计费时段状态点。
- **手动切换查看**：面板右上角的「切换模型」按钮可临时查看任一已配置模型的余额或额度，不会改变当前会话实际使用的模型。选择「跟随当前模型」或点击提示条的「返回跟随当前模型」即可恢复自动跟随。手动查看是当前页面的临时状态，刷新页面后回到自动跟随。
- **更多主流服务商**：同一菜单中的「更多主流服务商」按服务商查询账号余额或套餐额度，不要求绑定到某个会话模型。已配置的服务商排在前面；未配置的可就地填写只读查询 Key 后直接查询。
- **计费时段**：对 DeepSeek 官方模型显示「高峰时段 / 空闲时段」及距离下一次切换的倒计时，并在面板列出完整的官方时段说明。
- **小字 token 价格与自动同步**：卡片右下角以小字显示当前时段生效的输入（缓存未命中）、输入（缓存命中）、输出参考单价；面板展示带币种、单位、价格日期与来源的明细。Host 启动后会在后台同步官方/公开价格目录，详见「计费口径与价格同步」。查不到的价格不猜测、不显示数字。

## 支持的服务商

### 跟随会话或手动选择模型

| 服务商 / 路由 | 查询方式 |
| --- | --- |
| `deepseek-account` | 复用 DSH 已登录的 DeepSeek 账号，通过宿主 `deepseekAccount` 服务读取官方钱包余额（充值余额、赠送余额分开显示）。没有 API Key 的 `deepseek-official` / `deepseek` 路由也会在已登录账号时回退到该余额。 |
| `deepseek-official`、`deepseek` | 通过 `DEEPSEEK_API_KEY`（或 `DEEPSEEK_OFFICIAL_API_KEY`）查询 DeepSeek 官方 `/user/balance`。 |
| `moonshotai-cn`、`moonshotai`、`kimi` 等 | 通过 Moonshot/Kimi 的 `/v1/users/me/balance` 查询现金可用余额；中国区路由只向 `api.moonshot.cn` 发送密钥，不尝试国际站。 |
| `minimax-cn`、`minimax` | 普通按量推理 Key（`sk-api-…`）直接查询官方钱包余额：国内站走 `api.minimax.cn/account/query_balance`，国际站走 `api.minimax.io` 对应接口。订阅 Key（`sk-cp-…`）查询 M Plan 套餐剩余额度窗口。普通钱包查询不需要 Admin API Key。 |
| `tokenbank` | 复用 `dsh-tokenbank` 插件已登录的门户会话，在宿主内只读查询 TokenBank 钱包余额并显示为 USD。未登录 TokenBank 时提示先在 TokenBank 插件中登录；不使用 OpenAI 兼容网关 Key 猜测余额。 |
| `zai`、`zhipu`、`zai-coding-cn`、`zai-coding`、`openrouter`、`mimo`、`mimo-token-plan`、`kimi-coding`、`opencode`、`opencode-go`、`anthropic`、`openai-codex` | 使用内置适配器读取对应服务的余额或订阅窗口（通常为剩余额度百分比）。OAuth 类提供商仅读取宿主凭据服务中明确配置的令牌，不自动搬运其他插件的登录态。 |

### 「更多主流服务商」目录

目录由 `extended-providers.js` 提供，共 20 个预设（已出现在模型目录里的服务商会自动去重）。未配置的服务商点击后会展开内联表单，填写查询 Key 并保存后立即查询：

| 服务商（目录 id） | 查询方式 / 凭据引用 | 备注 |
| --- | --- | --- |
| DeepSeek 账号 / DeepSeek API（`deepseek-account` / `deepseek-official`） | 同上 | 复用 DSH 登录或 `DEEPSEEK_API_KEY` |
| Moonshot / Kimi 国内、国际（`moonshotai-cn` / `moonshotai`） | `MOONSHOTAI_CN_API_KEY` / `MOONSHOTAI_API_KEY` | 官方余额接口 |
| MiniMax 国内、国际（`minimax-cn` / `minimax`） | `MINIMAX_CN_API_KEY` / `MINIMAX_API_KEY` | 普通 Key 查钱包，`sk-cp-` 订阅 Key 查额度 |
| 智谱 GLM / Z.AI（`zai`） | `ZAI_API_KEY`（也识别 `ZHIPU_API_KEY` 等环境变量） | 官方余额接口 |
| OpenRouter（`openrouter`） | `OPENROUTER_API_KEY` | Credits 余额 |
| 阶跃星辰 StepFun（`stepfun`） | `STEPFUN_API_KEY`（也识别 `STEP_API_KEY`） | 官方 `GET https://api.stepfun.com/v1/accounts` 的 CNY 余额 |
| Novita AI（`novita`） | `NOVITA_API_KEY` | 官方计费余额接口，优先 `/openapi/v1/billing/balance/detail`，兼容旧 `/v3/user/balance`；`availableBalance / 10000` 为 USD |
| 硅基流动 SiliconFlow 国际站（`siliconflow`） | `SILICONFLOW_API_KEY` | 官方 `https://api.siliconflow.com/v1/user/info` 的 USD 总余额；国内站已下线 API 余额查询，仅列为说明项 |
| 阿里云百炼 / 通义千问（`dashscope`） | `DASHSCOPE_API_KEY`（也识别 `ALIBABA_API_KEY` 等） | **实验性**：使用社区验证的充值余额查询端点；阿里云未提供公开的简单 API Key 钱包接口，失败时明确显示不可用 |
| 小米 MiMo 按量 / Token Plan（`mimo` / `mimo-token-plan`） | `MIMO_API_KEY` / `MIMO_TOKEN_PLAN_API_KEY` | 内置适配器 |
| 智谱 GLM Coding Plan 国内 / Z.AI Coding Plan 国际（`zai-coding-cn` / `zai-coding`） | `ZAI_CODING_CN_API_KEY` / `ZAI_API_KEY` | 查询套餐剩余额度窗口 |
| Kimi For Coding、OpenCode Go、OpenCode Zen（`kimi-coding` / `opencode-go` / `opencode`） | `KIMI_CODING_API_KEY` / `OPENCODE_GO_API_KEY` / `OPENCODE_API_KEY` | 查询订阅额度 / 用量窗口 |
| TokenBank（`tokenbank`） | 复用门户登录会话，不需要填写 Key | 与跟随模式相同 |

另有 18 个服务商只以灰色说明项列出，不提供查询按钮：OpenAI、Anthropic Claude API、Google Gemini API、xAI Grok API、Groq、Mistral AI、Together AI、Fireworks AI、Cerebras、DeepInfra、NVIDIA NIM、Hugging Face、火山方舟 / 豆包、腾讯混元、百度千帆、讯飞星火、硅基流动国内站、Cohere。它们目前没有面向推理 API Key 的公开余额/额度接口（部分需要云账号 AK/SK 或仅控制台可见），插件不会猜测或显示虚构余额。

### 已实际验证与待联调范围

- 当前机器已配置并实际验证成功：DeepSeek 账号余额、DeepSeek API 余额、Moonshot 国内余额、MiniMax 国内普通 Key 钱包余额、TokenBank 余额；手动目录选择 TokenBank 后返回跟随模式、内联 Key 表单的显示/校验/清理也已在运行中的界面验证。
- 新增的 StepFun、Novita、SiliconFlow 国际站、阿里云百炼余额适配，以及 MiMo / GLM Coding / Kimi For Coding / OpenCode 等需要独立 Key 的账号级额度预设，当前环境没有对应真实 Key，**尚未做真实账户联调**。它们按官方文档（或明确标注的实验性社区接口）实现；拿到 Key 后若上游返回形状变化，会显示具体失败类型而不是假数字。

## 计费口径与价格同步

### 官方时段

DeepSeek 的时段名称和说明采用[官方「模型 & 价格」页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)的用词，而非「高峰期 / 低峰期」：

> 高峰时段：北京时间周一至周五（不含中国法定节假日）9:00 - 12:00、14:00 - 18:00。  
> 空闲时段：其余时段，包括周末及中国法定节假日全天。

### 自动更新的来源

`price-sync.js` 在 Host 中运行，启动时立即后台拉取，之后每 30 分钟检查一次、超过 6 小时自动刷新；失败后 5 分钟内不重复请求，手动刷新会触发强制更新（最多每 30 秒一次）。余额读取不会被价格网络请求阻塞：先用已有快照返回，更新完成后的轮询自动显示新价格。

| 价格表 | 自动来源 | 币种 / 形态 |
| --- | --- | --- |
| `deepseek-account`、`deepseek-official`、`deepseek` | DeepSeek [官方价格页 Markdown](https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md) | CNY；同时读取官方高峰 / 空闲两行价格，自动识别表头中的模型列、更新模型集合与别名（`deepseek-v4-flash* → deepseek-flash`）。当前实测同步成功，日期为 2026-12-25；页面价格为 Flash 空闲 ¥1 / ¥0.02 / ¥4、高峰 ¥2 / ¥0.04 / ¥8（输入 / 缓存命中 / 输出，每百万 tokens），Pro 空闲 ¥4.5 / ¥0.15 / ¥13.5、高峰 ¥9 / ¥0.3 / ¥27。 |
| `moonshotai`、`zai`、`minimax`、`novita`、`siliconflow` | [models.dev/api.json](https://models.dev/api.json) | USD，平峰单一价格；模型 id 统一小写匹配。当前实测同步成功，例如新增的 `glm-5.4`、`minimax-m4-highspeed` 可直接取到价格。 |
| `minimax-cn`、`mimo`、`openrouter` | 内置兜底快照 | CNY 区域表（`minimax-cn`、`mimo`）与带峰谷/网关调度的 `openrouter` 不会被单一 USD 目录覆盖，面板标注「内置快照」与快照日期。 |
| 其它（订阅套餐、StepFun / 百炼等无匹配价格表的路由） | 无 | 不显示 token 单价，只显示余额/额度；不猜价。 |

- 每次只覆盖币种与计费形态兼容的提供商整张表；models.dev 中的 `deepseek`（单 USD 值、无峰谷）不会覆盖 DeepSeek 官方 CNY 峰谷表。
- 价格更新成功后，面板标注「参考单价（日期 · DeepSeek 官方价格页自动同步）」或「参考单价（日期 · models.dev 自动同步）」；来源不可用或数据形状无法识别时继续显示内置兜底，并明确标注「内置快照」。内置快照来自 MIT 许可的 `@dougen/dsh-deepseek-usage` 0.24.0，DeepSeek 兜底日期 2026-09-10，其余见各表 `asOf`。
- 规范化后的公开价格快照缓存在 `%DSH_PROFILE_DIR%\cache\account-balance\prices-v1.json`；若 Host 未提供该环境变量，则使用系统临时目录下的 `dsh-account-balance\prices-v1.json`。缓存只包含公开价格与拉取时间，不含任何 Key、余额或会话数据；损坏或过期时自动重新拉取。
- 只按提供商 + 精确模型名（或明确别名）取价；新模型尚未被来源收录或来源结构变化时不显示猜测价。价格是参考值，实际扣费以服务商账单为准。

## 更新与隐私

- 页面可见时每 2 秒向本机 DSH 路由检查一次当前会话模型并取得快照；`settings/document-updated` 事件和目录变更会立即触发检查。
- 宿主按服务商与凭据指纹缓存成功结果 15 秒、失败结果 8 秒，并合并同一服务的并发请求；点击卡片、刷新按钮或手动切换模型会绕过缓存。页面隐藏时暂停轮询，切回前台时立即刷新。
- 读取余额使用的 API Key 与登录凭据只由 DSH 宿主通过 `ctx.credentials` / `ctx.deepseekAccount` 解析，并仅发送到对应服务商的官方接口；不会返回浏览器，也不会写入本插件文件或日志。
- 内联 Key 表单只允许把输入保存到目录预设白名单里的主凭据引用（如 `STEPFUN_API_KEY`），通过 DSH 宿主的 `ctx.credentials.set` 写入凭据服务；不接受任意引用名。Key 用密码框输入，不写入 URL、localStorage、sessionStorage 或日志，保存接口的响应也不会回显；取消、按 Esc 或关闭菜单会清空内存中的输入。
- 本地写凭据接口 `POST /api/account-balance/credential` 仅接受本机回环（或绑定主机）且同源的 `application/json` 请求，拒绝跨站/异源请求；请求体上限 16KB，Key 长度必须在 8–4096 之间且仅含可打印 ASCII 字符。`GET /api/account-balance/providers` 只返回预设目录与布尔「是否已配置」，不返回 Key 或任何凭据内容。
- 刷新失败时不会编造数字：同一服务商已有上次成功读数时保留并标记「更新失败」，否则显示具体原因（如未配置 Key、无可用套餐、网络错误、未登录账号、上游形状异常）。切换模型或手动选择其他模型时，在新结果返回前会保留上一模型/服务商的读数和标签并显示同步状态，读取成功后才整体切换；如果新服务商查询失败，则显示新服务商的失败原因，不把旧余额继续当作新服务商的结果。
- `/api/account-balance/summary` 仅接受本机回环（或绑定主机）且同源的 GET 请求，拒绝跨站与异源请求，不返回凭据、上游响应正文或原始异常。

## 界面与无障碍

界面文字通过 DSH Client locale 服务提供中文与英文，颜色只使用 `--dsw-alias-*` 主题变量，已在明暗主题下检查。模型菜单是原生按钮组，支持 Tab、Esc 和点击外部关闭；卡片是原生按钮，显示焦点轮廓并带完整的 `aria-label` 与悬浮说明。收起侧栏时，三个底部操作在紧凑栏内纵向排列，避免溢出 56px 侧栏。内联 Key 表单自动聚焦输入框并滚动到固定标题下方，密码框带仅供浏览器识别的隐藏用户名字段；所有服务商目录和说明项都使用真实文本，不依赖仅颜色区分。

## 安装与卸载

### 通过搜索安装（推荐）

在 DSH Web/Desktop 的 **插件 → 发现（Discover / 插件市场）** 中搜索以下任一关键词，找到「账户余额中心 / Account Balance Hub」后点击安装：

`账户余额`、`余额`、`余额查询`、`token 价格`、`dsh-account-balance-hub`

也可以在对话中直接让 Agent：「搜索并安装 DSH 账户余额插件」——Agent 会使用已配置的插件市场索引进行搜索。

### 通过 npm 包名直接安装

尚未显示在插件市场索引时，也可以直接用 npm 包名安装：

```bash
dsh plugin --profile <你的 profile> add dsh-account-balance-hub
```

例如本机桌面端 profile 是 `desktop`：`dsh plugin --profile desktop add dsh-account-balance-hub`。也可以在 DSH 的 **插件 → 添加插件** 中按包名 `dsh-account-balance-hub` 安装。运行时需要 DSH `0.4.0-alpha.1`（已验证的版本，`engines.dsh` 为 `^0.4.0-alpha.1`）。安装后无需构建步骤。卸载通过插件页完成，插件会清理样式、计时器、订阅、目录监听、价格同步计时器和全部槽位入口。

## 开发与测试

- `client.js`：浏览器半——左侧入口、底部卡片、面板、手动模型菜单/服务商目录、内联 Key 表单、每会话跟随和展示逻辑；只从模块加载器取得 React。
- `index.js`：Host 半——本机只读路由、当前/手动模型解析、凭据解析与白名单保存、服务商请求编排、缓存和响应归一化。
- `extended-providers.js`：新增主流服务商的余额目录与 StepFun / Novita / SiliconFlow 国际站 / 百炼适配。
- `price-sync.js`：DeepSeek 官方价格页 Markdown 解析、models.dev 目录映射、后台刷新、缓存与回退。
- `accounts.js`、`pricing.js`：来自 `@dougen/dsh-deepseek-usage` 0.24.0 的 MIT 适配器/价格基线；`pricing.js` 追加了价格快照元数据导出、可注入的覆盖表参数与运行时同步说明。
- `proxy.js`：本插件不提供显式代理设置，保留该模块仅用于满足内置适配器的导入；不会调用显式代理路径。
- `tests/balance.test.mjs`、`tests/providers-prices.test.mjs`：`node --test tests/*.test.mjs` 当前 19 项测试全部通过，覆盖金额格式化、响应归一化、官方用词、时段文本与错误说明、官方价格页解析、models.dev 映射、价格缓存/离线回退/退避、目录预设，以及 Host 目录/写凭据/摘要路由的本地信任校验与不回显 Key。
