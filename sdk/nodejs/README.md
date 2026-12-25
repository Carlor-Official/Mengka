# Mengka Node.js SDK v3.3.4

## Mengka v3.8.1 接入说明

SDK v3.3.4 沿用插件协议 v3.1，现有插件无需修改连接方式或事件处理代码。

### 官方机器人群聊回复

管理员确认群资料绑定后，聊天管理和群组管理会同步显示群名、群号和头像。绑定、改名或解绑都不改变插件的回复方式，也不要求插件维护群号映射。

收到官方群消息时，直接传入原事件即可。

```js
await api.reply(event, '收到')
```

手动调用 `ob_send_message` 时，使用原机器人账号和 `scope="group"`，将事件中的 `target` 或 `group_openid` 作为目标。二者均缺失时请检查事件来源，不要用显示群号、群名或 `union_group_openid` 替代。Android 和 Linux 普通 QQ 群消息仍使用 `group_id`。

### Webhook 配置

框架提供免费公网 IP SSL 证书申请功能。已有 HTTPS 回调可继续使用。

首次申请时，在账号的 Webhook 面板选择「免费 IP 证书」，核对自动填入的公网 IP，确保公网 TCP 443 端口可用且能直达框架，再申请并启用。详见[申请与续期指南](https://mengka.net/deploy/#webhook-ip-ssl)。

同一框架的 Webhook 机器人共用证书和自动续期设置。每个机器人都要使用自己的回调地址。保存并启动机器人后，复制对应 AppID 的完整 HTTPS 链接到 QQ 开放平台，保存验证并选择订阅事件。续期成功后无需更改链接，也无需修改框架的「外部访问」。

调用 `createAPI` 时，`url` 仍填写插件服务地址。回调链接仅供 QQ 开放平台推送事件。若平台验址成功但插件未收到消息，先核对订阅的事件并查看框架账号的「接入诊断」，再检查插件权限和指令匹配。

## 开发工具

在管理台「API 调试 → MCP 授权」勾选需要的只读工具。选择「永久」创建的授权在框架重启后仍可使用，管理员可随时撤销。已有临时授权不会转为永久。永久授权不延长回放任务的有效期。

### 插件回放

在聊天管理中右键或长按收到的文字消息，选择「生成测试用例」。也可以从「API 调试 → 插件回放」创建。核对脱敏文本后，下载 JSON 样例或创建一次性回放。操作步骤详见[插件回放与 MCP 只读授权](https://mengka.net/development/developer-tools.html)。

在本 SDK 源码目录安装依赖后执行以下任一命令。在线模式会提示输入管理台生成的回放码，自动化测试可使用 `MENGKA_REPLAY_TOKEN`。只连接自己的 HTTPS 服务或本机地址。

```sh
node replay.mjs examples-v3/replay.mjs mengka-case.json
node replay.mjs examples-v3/replay.mjs --connect http://127.0.0.1:7878
node replay.mjs examples-v3/replay.mjs --connect http://127.0.0.1:7878 --package plugin.zip
```

示例匹配群聊中的「签到」，回复「签到成功」。用自己的模块路径替换示例，导出 `register(router, api)` 注册指令，复用生产插件的注册函数。通过参数里的 `api` 调用 SDK，不要在模块加载时创建生产连接。也可在本地测试中导入 `replay.mjs` 的 `replay(register, sample)`。

本机终端会显示规则序号、匹配状态、模拟调用和异常。命中且符合预期时退出码为 0。在线回放会把调用名、模拟回复与诊断结果传回管理台，10 分钟后失效。仅测试可信代码，插件自己的文件访问和网络请求不受模拟约束。关联插件只决定诊断的归属，不能授权代码安装或更新。

如需将在线回放结果关联到可信的托管插件包，请在命令末尾追加 `--package 文件路径`。支持非空且不超过 512 MiB 的 `.zip`、`.tar.gz` 和 `.tgz` 文件。SDK 领取任务前在本机计算 SHA-256，只提交摘要，回放结束后再次核对。若文件已变更或无法读取，回放将标记为失败，请检查后重测。

回放只运行指定模块的 `register(router, api)`，不会解压或启动包内程序。请自行确认注册模块与该构建产物一致，回放通过后仍需手动确认并安装同一个包。

## 已发布的 SDK

用于当前 Mengka 插件接口的 JavaScript / TypeScript 客户端，支持正向 WebSocket、反向 WebSocket、HTTP 和框架托管 IPC。Node.js 22 或更高版本。

从 GitHub 下载 [v3.3.4 正式版 ZIP](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-nt-node-sdk.zip)（[SHA256](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-nt-node-sdk.zip.sha256)），解压后即可安装。接入说明见 [官网文档](https://mengka.net/development/nodejs-sdk.html)。

## 安装

在 SDK 的 `package.json` 所在目录执行 `node -p "require('./package.json').version"` 查看版本。执行 `npm ci --omit=dev` 安装运行依赖。将该目录作为项目中的本地依赖，或直接从 `index.js` 导入。

## WebSocket

```js
import { createAPI } from './index.js'

const api = createAPI({
  url: 'ws://127.0.0.1:3001/',
  token: process.env.MENGKA_SERVICE_TOKEN,
  name: 'example', version: '1.0.0', author: 'developer',
  permissions: { group_message: true, friend_message: true, system_event: true },
})
api.on('event', event => {
  // 原样保留 post_type / sub_type 和事件字段。
  if (event.post_type === 'group_message') console.error(event.msg.uid)
})
await api.connect()
const accounts = await api.get_bot_list({})
console.error(accounts)
api.close()
```

所有 API 使用对象参数：`api.action_name(params, options)` 或 `api.call(action, params, options)`。账号接口按 `self_id` 和 `protocol_id` 定位；协议 ID 0 有效，须读取框架实际返回的 ID。设备指纹由框架自动生成和维护，`add_account` 与 `update_account` 不再传入 `device_profile_id`，也不再提供 `create_device_profile`、`get_device_profile_list`。旧位置参数、`client_type`、`forProtocol` 不再支持。

SDK 保留普通 API 和仅托管 IPC 可用的账号委托 API 方法及参数类型，已移除的方法会在发送请求前返回 `API_REMOVED`。接口参数类型见 `contracts.d.ts`；返回值保持框架原样，具体字段请查 [API 文档](https://mengka.net/api/)。账号范围、权益、等级及文件权限由框架检查，SDK 不绕过检查。

QQ 宠物通过 `qqpet_operation` 调用文档中的 30 项业务操作，`catalog` 用于查询操作目录。其余宠物底层接口以及已移除的好友申请、群申请、群临时消息与文件上传接口不可调用。具名方法和 `call()` 遵守相同规则；错误包含 `code: 'API_REMOVED'`、`status: 'removed'`、`action` 和 `uncertain: false`。

调用自定义发包、等级加速、第三方扫码授权及红包领取和领取材料接口时，Free 至少需要 64 级，Plus 至少需要 32 级，Pro 不设 QQ 等级门槛。Free 和 Plus 每次调用都要核验所选 QQ 的最新等级。含红包消息段的事件也按此规则控制推送。自框架 3.0.7 起，其他 API（包括 QQ 宠物和独立农场）不额外限制 QQ 等级，仍需满足账号在线、当前授权及接口业务条件。接口与事件由框架校验，仅更新 SDK 不会改变旧框架的权益规则。

自身扫码登录与第三方扫码授权分别校验。支持此规则的框架中，`get_login_qr`、`query_login_qr`、登录安全验证二维码及 `login_account` 的 Linux 无密码扫码分支，Free 禁止调用，Plus / Pro 不设 QQ 等级前置条件，仍须通过 VM 实时权益检查。`scan_qr` 和 `auth_qr` 属于第三方扫码授权，适用上面的等级门槛。账号页正常登录及其他安全校验保持原有规则。

`login_account` 对离线 Linux 账号若检测到本地已有会话缓存，会优先自动尝试 `cache_login` 免扫码恢复上线；无可用缓存时才会按账号配置继续（已保存密码走 NT 密码登录，未保存密码则转为获取登录二维码，扫码分支遵守上述自身扫码登录权益）。常规密码登录及框架管理员账号页的正常扫码流程保持各自原有规则。

## 反向 WebSocket

```js
import { createReverseAPI } from './index.js'
const api = createReverseAPI({
  host: '127.0.0.1', port: 3002, path: '/', token: process.env.MENGKA_SERVICE_TOKEN,
  name: 'example', version: '1.0.0', author: 'developer',
  permissions: { group_message: true },
})
api.on('ready', async () => {
  try { console.error(await api.get_bot_list({})) } catch (error) { console.error(error.message) }
})
api.on('event', event => console.error(event.post_type))
await api.listen()
```

将框架反向服务地址指向此监听端口，并设置相同令牌。SDK 验证 Authorization Bearer 后等待框架 `ready`，发送 `plugin_info`，收到确认后才允许请求。一个 SDK 实例接入一个框架连接；已有连接时拒绝新连接挤占。断开后由框架重新连接，不重放请求。

## HTTP

```js
import { createHTTPAPI } from './index.js'
const api = createHTTPAPI({ url: 'http://127.0.0.1:3003/', token: process.env.MENGKA_SERVICE_TOKEN })
console.error(await api.get_bot_list({}))
```

HTTP 请求使用 `POST /api/{action}` 和 JSON 参数对象，令牌放在 Authorization 请求头，不放 URL。HTTP 客户端不接收事件，也不跟随重定向。

## 托管 IPC

```js
import { createNativePlugin } from './index.js'
const plugin = createNativePlugin({ pluginId: 'example.plugin', version: '1.0.0', actions: ['get_bot_list'] })
plugin.on('event', event => plugin.logger.info(event.post_type))
await plugin.start()
const accounts = await plugin.api.get_bot_list({})
plugin.logger.info('账号列表', accounts)
// 数据保存在 plugin.dataPath；程序结束时调用 plugin.close()。
```

`pluginId`、`version` 和 `actions` 必须与安装包 `mengka-plugin.json` 对应。插件安装清单使用 schema 3，根层 `framework_api` 为 `"3.0.0"`，`runtime.transport` 为 `"native-ipc-v1"`，`runtime.api_version` 为 `"1"`。它们是协议标识，不随框架补丁版本改动。hello 的 `api_version` 同样为 `"1"`。

框架通过 `MENGKA_PLUGIN_CONNECTION_FILE` 传入插件实例和数据目录。SDK 将握手中的实例标识与该文件核对。stdout 专用于 IPC JSON 行协议，日志请使用 `plugin.logger`（stderr）。当前协议只有握手、事件与请求结果，没有旧 SDK 的配置快照热更或 activate/stop 控制帧。进程停止以管道关闭为准。

Linux 框架的 IPC 导入仍需要 Docker，先检查并准备环境，再按 Docker Engine 的目标架构打包 `linux/amd64` 或 `linux/arm64` 可执行入口与运行依赖。自 3.0.7 起，Windows 框架直接运行 Windows amd64 PE 可执行入口（通常是 `.exe`），不需要 Docker。Windows 原生插件使用框架运行账号的权限，不具备同等容器文件系统隔离，只导入可信插件。源码 SDK 不包含 Node 可执行程序，不能直接以 `.js` 文件作为入口，也不能依赖宿主机的 Node。业务数据统一写入 `plugin.dataPath`；Linux 容器使用持久化 `/data` 和只读 `/plugin`，Windows 使用框架分配的实际目录。外部 HTTP / WebSocket 接入不需要 Docker；参见 [插件导入文档](https://mengka.net/reference/managed-plugins.html)。

## 事件

`api.on('event', handler)` 接收全部获授权事件，也可按原生 `post_type` 订阅。详细类型见 `events.d.ts`，不转换为旧事件别名。

事件权限为 `group_message`、`friend_message`、`group_event`、`friend_event`、`bot_online`、`bot_offline`、`system_event`。群临时消息使用 `friend_message` 权限。系统事件是连接级别，没有 QQ 账号身份。`msg.uid`、好友申请 `request_id` 是十进制字符串，请勿转成 Number。

## 登录安全验证与消息回应

在网页完成当前 NT 登录的安全验证后，使用同一账号和协议继续登录；读取返回的 `next`，只有 `done` 才表示登录完成。

```js
const login = await api.ntlogin_retry_security_verify({ self_id: 123456789, protocol_id: 0 })
console.error(login.next)
```

有原生群消息序号时使用 `set_group_msg_reaction`；`is_add: false` 表示取消回应。`msg_seq` 不能用框架的 `message_id` 代替；只有框架消息编号时仍使用 `set_msg_emoji_like`。

```js
await api.set_group_msg_reaction({
  self_id: 123456789, protocol_id: 0, group_id: 987654321,
  msg_seq: 100, emoji_id: '76', is_add: false,
})
```

参数与返回值见 [NT 安全验证继续登录](https://mengka.net/api/ntlogin_retry_security_verify.html)和[群消息表情回应](https://mengka.net/api/set_group_msg_reaction.html)。

## 获取好友会员信息

在支持 `get_friend_vip_info` 的框架上，Android 和 Linux QQ 都可查询。传入在线账号的 `self_id`、实际的 `protocol_id` 和好友的 `user_id`。

```js
const vip = await api.get_friend_vip_info({
  self_id: 10001, protocol_id: 0, user_id: 10002,
})
console.log(vip.user_id, vip.vip_type, vip.vip_name, vip.vip_level)
```

根据 `vip_type` 判断身份，`0` 为非会员，`1` 为会员，`2` 为超级会员，`3` 为大会员。多种身份同时有效时返回最高类型。`vip_level` 为对应的会员等级，非会员或等级未知时为 `0`。查询自己、非好友或无法确认身份时会抛出错误。

## 发送网易云音乐卡片

使用已连接的 `api`，将账号、群号和示例网址换成实际值。使用字符串 `"163"` 可兼容旧版框架。

`audio` 请直接传入播放服务返回的完整音频链接，保留原有的 `+` 和 `%2B`，无需额外编码或解码。框架 v3.6.6 修复了使用默认签名服务时这些字符可能被改写的问题。若链接有有效期，请在发送前获取新链接。卡片生成后，链接过期仍可能导致无法播放。

```js
const account = { self_id: 10001, protocol_id: 0 }
const result = await api.get_music_ark({
  ...account,
  type: '163',
  title: '示例歌曲',
  content: '示例歌手',
  url: 'https://example.com/song/123',
  audio: 'https://example.com/audio/123.mp3?part=a+b%2Bc&quality=high',
  image: 'https://example.com/cover/123.jpg'
})
const message = [{ type: 'ark', data: result.data }]
await api.send_group_msg({ ...account, group_id: 987654321, message })
```

[get_music_ark](https://mengka.net/api/get_music_ark.html) 只生成卡片。请将 `result.data` 原样放入消息段。发给好友时，将最后一行换成 `await api.send_friend_msg({ ...account, user_id: 10002, message })`。

## QQ 等级与补挂（框架 v3.6.3 起）

使用已连接的 `api` 和在线账号的实际协议 ID。Android 与 Linux 均可查询[累计活跃天数](https://mengka.net/api/get_qq_level_active_days.html)，返回的 `active_days` 包含小数。以下示例只查询等级，补挂调用已用注释标出。

```js
const account = { self_id: 123456789, protocol_id: 0 }
const info = await api.get_qq_level_active_days(account)
console.log(info.level, info.active_days)

// 仅在需要补挂时执行
// await api.execute_level_tasks({
//   ...account, tasks: ['去看免费小说'], mode: 'makeup'
// }, { timeoutMs: 900_000 })
```

[执行等级任务](https://mengka.net/api/execute_level_tasks.html)仅适用于 Android。省略 `mode` 或传入 `"first"` 表示首次执行，`"makeup"` 会检查当天进度并跳过常规已完成的任务（显式执行 `电脑QQ在线` 时仍会尝试恢复同 QQ 的离线 Linux 实例上线）。若请求超时，请先用 `get_level_tasks` 核对进度，避免直接重试。

## QQ 农场登录码

支持双协议取码的框架版本可为 Android 和 Linux QQ 账号获取登录码。使用账号实际的 `protocol_id`；这是协议配置 ID，`0` 有效，不是固定的平台枚举。旧框架若返回不支持，请升级框架，SDK 不会切换账号或自动回退到另一协议。

`get_qq_classic_farm_code` 和通用 `call` 均返回 `{ code: string }`。`code` 是临时登录凭据，不是业务状态码；不要写入日志、错误上报或公开分享。该接口不会自动登录游戏，也不表示等级任务已完成。

```js
async function loginFarm(api, selfId, protocolId, loginWithCode) {
  const { code } = await api.get_qq_classic_farm_code({
    self_id: selfId, protocol_id: protocolId,
  })
  await loginWithCode(code) // 插件自己的农场登录实现；不打印登录码。
}
```

参数、适用协议和错误说明见 [QQ 农场登录码](https://mengka.net/api/get_qq_classic_farm_code.html)。
## 错误与重试

```js
try {
  await api.call('get_bot_info', { self_id: 123456789, protocol_id: 0 }, { timeoutMs: 30000 })
} catch (error) {
  console.error(error.message)
  // error.response 保留业务返回；等级限制含 requiredLevel/currentLevel。
  // error.uncertain=true 时操作可能已执行，应查询实际结果后人工决定是否重试。
}
```

默认等待 30 秒。`timeoutMs` 和 `AbortSignal` 只停止等待，不能撤销已发送的操作。超时、断线、网络失败均不会自动重发。正向连接由调用方显式再次 `connect()`；反向连接由框架重连。长等级任务可显式设置 `{ timeoutMs: 15 * 60 * 1000 }`，不要在超时后直接重复执行。

## 官方机器人协议（统一协议 v3.1）

Node.js 和 Python SDK 共享 384 项动作契约，含 95 项 `ob_*` 官方机器人动作，覆盖至 QQ 官方机器人 API v2 `v1.55.0`。

- 协议 ID：`protocol_id: 9`（官方机器人 WebSocket）、`protocol_id: 10`（官方机器人 Webhook），`self_id` 为官方机器人 AppID。
- 新增事件权限：`official_interaction`（按钮/互动回调 `INTERACTION_CREATE`）与 `official_guild`（频道/子频道/成员/表态/论坛事件）；群聊与单聊消息继续复用 `group_message` / `friend_message`。
- `await api.reply(event, '收到！')` 自动选择动作。官方机器人调用 `ob_send_message`，群聊和单聊回复附带 `msg_id` 和递增的 `msg_seq`。Android / Linux 账号使用 `send_group_msg` 或 `send_friend_msg`。
- 错误透传：调用 `ob_*` 动作遇到腾讯官方 API 拒绝时，`SDKError.officialResponse` 完整保留腾讯原始错误码、`trace_id` 及返回体。

下载 [SDK 3.3.4 插件开发与 AI 速查指南](https://mengka.net/downloads/mengka-sdk-3.3.4.md)，或对照 [QQbot 流式接口示例](https://mengka.net/api/ob_send_stream_message.html)。

## 流式回复与单聊建议

在 QQbot 的单聊消息处理器中使用。普通文本或 Markdown 回复可带 1 至 3 条建议，每条最多 20 个字符。群聊、频道私信、媒体和普通 QQ 消息不支持此选项。

```js
await api.reply(event, '想了解什么？', { suggestPrompt: ['帮助', '查看示例'] })
```

需要逐段展示时，把文本、同步迭代器或异步迭代器交给 `replyStream`。以下示例每次传入新增文本。

```js
const controller = new AbortController()
const result = await api.replyStream(event, ['你好', '，世界'], {
  contentType: 'text', minIntervalMs: 300, timeoutMs: 30000,
  suggestPrompt: ['继续'], signal: controller.signal
})
```

方法按顺序提交累计全文。`contentType` 可选 `text` 或 `markdown`。首片立即发送，默认合并 300 毫秒内的后续文本（`minIntervalMs` 低于 300 时按 300 计算），结束时提交剩余文本。返回结束片的平台响应，空输入返回 `undefined`。`timeoutMs` 为单次调用的等待时间。外部调用 `controller.abort()` 可停止等待。超时、取消、断线或首片未返回 ID 时不补发后续片。请先确认实际发送结果。

## 指令注册与按钮回执

在正向、反向 WebSocket 或托管 IPC 初始化后注册。以下代码使用已创建的 `api`。保留旧监听时请避免同一业务重复回复。

```js
import { PluginRouter } from './sdk/index.js'

const router = new PluginRouter(api, 'demo.hello', {
  ackTimeoutMs: 2000,
  onRecord: record => console.error(record.status)
})
router.command(/^\/查 (.+)$/, async (event, match) => {
  await api.reply(event, '查询 ' + match[1])
}, { scope: 'group', priority: 10, cooldownMs: 3000, stop: true })

const data = router.buttonData('help')
router.onButton('help', async (event, ackOnce) => {
  if (await ackOnce(0)) console.error('已确认帮助按钮')
})
```

`command` 支持字符串精确匹配或正则，`scope` 可选 `group`、`c2c`、`temp`、`channel`、`direct`。`priority` 较大者优先。冷却按账号、协议与用户区分。`stop` 仅停止当前路由器的后续规则，`fallback: true` 只在普通规则均未命中时触发。两个注册方法都返回注销函数，`router.close()` 清理当前路由器的监听与计时器。

把 `data` 填入 QQbot 回调按钮的 `action.data`。插件和动作名均限 1 至 64 位字母、数字、点、下划线、短横线。只有匹配 `mk:demo.hello:help` 的点击才会交给上面的处理器。订阅 `official_interaction` 并声明 `ob_ack_interaction`。默认 2 秒内检查用户权限并回执一次，重复或超时调用返回 `false`。`router.records` 保留最近 100 条记录，超时通过 `onRecord` 或标准错误提醒。去重按 AppID 和交互 ID 在进程内共享，窗口 5 分钟，上限 4096 条。请为不同进程使用不同按钮标识，勿再手工回执同一按钮。

自 v3.6.7 起，框架会对 `mk:<插件标识>:<动作>` 格式的按钮按 AppID 和 `interaction_id` 去重，防止多个实例重复提交。按钮标识只用于分发，敏感操作仍需核对点击者权限。

## 本地开发监听

每个外部插件放在独立目录，运行 `node sdk/dev.mjs bot.mjs`。监听入口所在目录内的 `.js`、`.mjs`、`.cjs`，排除隐藏目录、`node_modules`、`data` 和 `logs`。检测变化后先结束原进程，再启动当前插件。生产环境默认关闭，托管 IPC 不支持该命令。

## 示例

`examples-v3` 包含正向 WebSocket、HTTP 与托管 IPC 示例。先按示例配置服务地址、令牌及插件清单，再运行对应入口。SDK 附件不包含框架服务端或 Node.js 运行时。

