<div align="center">
  <img src="mengka-nt-logo.png" width="256" alt="Mengka" />

  <p>
    <a href="https://github.com/Carlor-Official/Mengka/releases/latest"><img src="https://img.shields.io/badge/下载-GitHub%20Releases-7C5CFC?style=flat-square" alt="GitHub Releases" /></a>
    <img src="https://img.shields.io/badge/平台-Windows%20%7C%20Linux-2684FF?style=flat-square" alt="Windows 与 Linux" />
    <img src="https://img.shields.io/badge/架构-AMD64%20%7C%20ARM64-7C5CFC?style=flat-square" alt="AMD64 与 ARM64" />
    <img src="https://img.shields.io/badge/管理-WebUI%20%7C%20Desktop-F59E0B?style=flat-square" alt="WebUI 与原生桌面端" />
    <img src="https://img.shields.io/badge/插件-插件市场%20%7C%20IPC%20%7C%20WebSocket-00ADD8?style=flat-square" alt="插件市场与接入" />
  </p>

  <p><strong>Mengka</strong></p>
  <p>统一管理 QQbot、Android 与 Linux 的跨平台 QQ 机器人框架</p>
  <p>多账号管理 · 消息与运营 · 内置插件市场 · 原生 Windows 桌面端 / Linux</p>

  <p>
    <a href="https://github.com/Carlor-Official/Mengka/releases/latest">下载最新版</a>
    · <a href="https://mengka.net/">项目官网</a>
    · <a href="https://mengka.net/plugins.html">插件市场</a>
    · <a href="https://mengka.net/guide/getting-started.html">部署指南</a>
    · <a href="https://mengka.net/api/">API 文档</a>
    · <a href="https://github.com/Carlor-Official/Mengka/issues">问题反馈</a>
  </p>
</div>

---

## 项目简介

Mengka 是一套跨平台 QQ 机器人框架，整合 QQ 官方机器人 API v2（`QQbot`）与 QQ NT 协议（`Android`、`Linux`），将账号、消息与运营控制台、内置插件市场和运行状态集中到原生 Windows 桌面端或浏览器中管理。

框架支持 Windows 与 Linux，可统一管理 `QQbot`、`Android` 与 `Linux` 三大平台账号。`Android` / `Linux` 账号自动生成并维护独立的设备信息与登录状态；`QQbot` 原生支持 `AppID` / `AppSecret`（WebSocket / Webhook）与频道、群聊、私聊完整能力。

首次使用通过注册卡完成初始化；已有部署可通过迁移保留 UID 和授权权益。完成后使用本地管理员账号登录，初始化入口自动锁定。

本仓库用于发布完整安装包、双语言统一 SDK 和更新说明。完整部署、插件开发与接口文档请访问[官网](https://mengka.net/)。

## 核心能力

| 模块 | 能力 |
| --- | --- |
| 账号管理 | 统一管理 `QQbot`、`Android` 与 `Linux` 账号，查看在线状态、会话和账号日志 |
| 协议与设备 | `QQbot` 原生对接 QQ API v2，`Android` / `Linux` 自动生成与维护账号专属设备指纹 |
| 官方机器人能力 | 群聊 / 频道 / 私聊消息、富媒体与模板消息、表情表态、频道权限、日程、公告与防刷管理 |
| 消息与社交能力 | 群聊与私聊消息、富媒体、合并转发、引用撤回、幸运字符抽取、空间个性赞与消息接收方式管理 |
| 好友与群管理 | 查询联系人、好友免打扰、处理申请与邀请，管理群成员、公告、文件和相册 |
| 等级任务 | 查看任务与加速进度，手动执行或设置自动计划 |
| 插件市场与扩展 | 内置插件市场（打通 GitHub / Gitee / Discord 三大来源，一键校验安装 IPC 托管插件、独立服务接入指引、`/releases` 最新版定时刷新与开发者自助投稿），支持 HTTP、正反向 WebSocket 与托管 IPC（统一协议 v3.1） |
| 桌面端与 WebUI | Windows 原生无边框桌面客户端（`Mengka-Desktop.exe` 系统托盘常驻）、浏览器管理后台、移动端适配与在线 API 调试 |

具体接口的协议支持范围与调用条件见 [API 文档（381 项公开目录条目）](https://mengka.net/api/)。

## 平台支持

| 平台 | 安装包 | 启动文件 | 架构 |
| --- | --- | --- | --- |
| Windows | ZIP | `Mengka-Desktop.exe`（桌面端推荐）/ `mengka.exe --headless`（无头命令行） | AMD64 / x86_64 |
| Linux | TAR.GZ | `mengka` | AMD64 / x86_64 |
| Linux | TAR.GZ | `mengka` | ARM64 / aarch64 |

## 快速开始

### 1. 下载与解压

从 [GitHub Releases](https://github.com/Carlor-Official/Mengka/releases/latest) 下载对应系统的安装包和 `SHA256SUMS.txt`，核对校验值后完整解压到独立目录。

### 2. 启动框架

<details open>
<summary><strong>Windows</strong></summary>

- **桌面端（推荐）**：直接双击解压目录中的 **`Mengka-Desktop.exe`**，启动原生无边框窗口与系统托盘常驻守护（在交互式桌面直接双击 `mengka.exe` 也会自动交接至 `Mengka-Desktop.exe`）。
- **无头命令行模式（Windows Server Core / 远程终端）**：

```powershell
.\mengka.exe --headless
```

详见 [Windows 部署指南](https://mengka.net/deploy/windows.html)。

</details>

<details>
<summary><strong>Linux</strong></summary>

在解压目录执行：

```bash
chmod +x ./mengka
./mengka
```

需要后台常驻运行时，按 [Linux 部署指南](https://mengka.net/deploy/linux.html) 配置服务。

</details>

### 3. 完成初始化

1. `Mengka-Desktop.exe` 启动后自动进入初始化向导。命令行模式请打开终端显示的完整初始化地址（含访问码），不要分享访问码。
2. 输入注册卡，阅读并确认使用协议与隐私说明。
3. 设置管理员账号和密码。
4. 完成后进入框架控制台，使用管理员账号登录。

命令行启动优先显示已配置的访问地址。未配置时优先显示可识别的公网地址，没有公网地址时再显示内网地址。显示的地址不会自动开放端口或配置反向代理。

已有部署需要换机时，可在原部署发起迁移并在新部署中完成确认。无法访问原部署时，联系管理员核验后恢复。迁移完成后旧部署失效，账号数据和插件数据需另行备份、搬迁。

### 4. 添加账号

在账号列表点击“添加账号”，按需选择 **`QQbot`**、**`Android`** 或 **`Linux`** 平台：
- **`QQbot`**：填写 `AppID`、`AppSecret` 与接入模式（`Webhook` / `WebSocket`）即可快速启动，并支持在控制台管理频道、日程、成员、公告与审计日志。
- **`Android` / `Linux`**：填写 QQ 信息并选择协议（如 `QQ Phone`、`QQ Pad`、`TIM Phone`、`TIM Pad`、`QQ`），框架自动生成专属设备指纹，发起登录后按提示完成验证。

### 5. 配置 QQbot Webhook（按需）

从 v3.7.1 起，框架提供免费公网 IP SSL 证书申请功能。已正常接收消息的机器人无需重新配置。

- **已有 HTTPS**。在账号的 Webhook 面板填写公网 HTTPS 地址。使用反向代理时，请将生成的回调路径转发到框架。
- **没有域名**。选择「免费 IP 证书」，核对框架自动填入的公网 IP。确认公网 TCP 443 端口已放行、未被占用且能直达框架，再按提示申请并启用。自动续期默认开启，续签后新证书自动生效。

同一框架只需申请一次。保存并启动机器人后，分别复制各自的回调地址，到 QQ 开放平台保存验证并订阅事件。接收回调无需修改「外部访问」。详见[申请与续期指南](https://mengka.net/deploy/#webhook-ip-ssl)和 [v3.7.1 更新日志](./release-notes/release-notes-v3.7.1.md)。

### 6. 绑定官方机器人群资料（按需）

从 v3.7.2 起，在聊天管理或群组管理中打开「绑定群聊」。管理员核对并确认后，两处都会显示群名称、群号和头像。可按群名或群号搜索，也可以单独设置显示名称。

- **绑定码**。选择框架中已加入该群的在线普通 QQ 账号，生成绑定码。请另一位群成员在群内 @ 官方机器人并发送 `绑定 绑定码`，将后面的绑定码替换为本次生成的数字。绑定后支持定期同步群名和手动刷新。
- **群内登记**。没有同群普通 QQ 账号时，群成员可在群内 @ 官方机器人并发送 `绑定群聊 群号 群名`，将群号和群名替换为实际信息。此方式下群名变更需手动更新。

解绑会保留原有备注和标签。详见 [v3.7.2 更新日志](./release-notes/release-notes-v3.7.2.md)。

## 插件市场与插件开发

在框架管理台进入 **插件服务 → 插件市场**（或访问[官网插件市场](https://mengka.net/plugins.html)），即可浏览并一键安装托管 IPC 插件、查看独立服务接入步骤或直达 Discord 社区插件原帖。

插件开发者可直接在后台点击 **插件服务 → 插件市场 → 发布 / 我的插件** 粘贴 GitHub / Gitee 仓库或 `/releases` 链接完成三态接入能力自动检测（一键安装 / 接入指南 / 仅展示引导）、自动追踪最新版本与自助上架管理，或在官方 Discord `#插件分享` 频道发帖自动同步收录。

开发与上架文档：[插件开发入门](https://mengka.net/development/getting-started.html) · [发布插件到市场](https://mengka.net/development/publish-to-market.html) · [通信协议 v3.1](https://mengka.net/reference/protocol.html) · [托管 IPC 插件导入](https://mengka.net/reference/managed-plugins.html)

### SDK 版本与下载

Node.js 和 Python SDK **v3.3.4** 均适用于插件协议 v3.1，支持[流式回复](https://mengka.net/api/ob_send_stream_message.html)、单聊建议、指令注册、按钮回执和本地开发监听。用法见 [SDK 3.3.4 插件开发与 AI 速查指南](https://mengka.net/downloads/mengka-sdk-3.3.4.md)。

自框架 v3.6.9 起，MCP 支持永久只读授权，重启后仍可用，管理员可随时撤销。临时授权不会自动转为永久。

在聊天管理中可将消息转为测试用例，用 SDK 在本机回放指令，核对模拟回复，再用 `--package` 关联待导入的托管插件包。详见[插件回放与 MCP 只读授权](./sdk/developer-tools.md)和[官网开发工具文档](https://mengka.net/development/developer-tools.html)。

自框架 v3.6.7 起，`mk:<插件标识>:<动作>` 格式的按钮按机器人 AppID 和 `interaction_id` 去重，避免多个实例重复提交同一回执。

### Node.js SDK（统一协议 v3.1）

Node.js SDK **v3.3.4** 支持 HTTP、正向与反向 WebSocket、托管 IPC，包含 **384 项** 动作契约（含 381 项公开目录条目和 3 项托管委托动作）及 TypeScript 类型定义。已移除的动作保留兼容提示。

下载 [v3.3.4 正式版 Node.js SDK ZIP](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-nt-node-sdk.zip) 与 [SHA256 校验文件](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-nt-node-sdk.zip.sha256)，或查看 [源码与安装说明](./sdk/nodejs/)。详细文档见 [Node.js SDK 文档](https://mengka.net/development/nodejs-sdk.html)（需要 Node.js 22+）。

### Python SDK（统一协议 v3.1）

Python SDK **v3.3.4**（`mengka_sdk`）支持 HTTP、正反向 WebSocket 与托管 IPC，与 Node.js SDK 共享同一套 384 项 v3.1 统一契约。

下载 [v3.3.4 正式版 Python SDK ZIP](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-python-sdk.zip) 与 [SHA256 校验文件](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-python-sdk.zip.sha256)，或查看 [源码与安装说明](./sdk/python/)。详细文档见 [Python SDK 文档](https://mengka.net/development/python-sdk.html)（需要 Python 3.10+）。

## 数据与更新

- 运行数据保存在安装目录中的 `data`，更新前请备份数据与插件目录。
- [v3.9.2](./release-notes/release-notes-v3.9.2.md) 将框架初始化向导「获取注册卡」、管理台「关于 → 交流群聊」及官方站点的 Discord 社区邀请入口统一更新为最新永久链接，并修复宿主机系统时间存在快慢偏差时在线更新误报「更新授权已过期或时间无效」及新版本启动校验受本机时钟漂移影响的问题。
- [v3.9.1](./release-notes/release-notes-v3.9.1.md) 在 QQbot「接入诊断」面板中新增「本次启动来源」展示，补齐并区分 QQbot 启动自动拉起、手动启动、主动停用与框架服务关闭重启的近期日志语义及 WebSocket 优雅关闭握手，并修复对已在线或连接中 QQbot 重复调用 `login_account` / 启动接口时强制掐断重登与额外消耗腾讯 `IDENTIFY` 配额的问题。
- [v3.9.0](./release-notes/release-notes-v3.9.0.md) 在框架设置「框架信息与授权权益」中新增 Free / Plus / Pro 三档权益对比与权益卡在线兑换入口（核销后即时续租同步会话与等级门槛，无需重启框架），全面下线并移除全部 QQ 宠物与搭子相关接口（含 `qqpet_operation` 通用入口，统一返回 `API_REMOVED` / HTTP `410` 并同步 SDK 与官网标记为已移除），并修复系统设置弹窗从「账号」切换分栏时的过渡动画停滞问题。
- [v3.8.9](./release-notes/release-notes-v3.8.9.md) 全面升级 `qqpet_operation` 适配 QQ 宠物新版学习与打工（`outdoor_version=4`）及 70 项全模块业务动作，扩展 `get_qq_level_active_days` 活跃天数升级进度曲线与等级任务 API 对 8 项会员签到成长任务的支持并修复任务偶发卡 `待核对` 问题，统一账号列表「平台」列图标加文字样式，并修复开启自动更新后遇验证端强制更新时中断下载或停留在受限页的问题。
- [v3.8.8](./release-notes/release-notes-v3.8.8.md) 重构了官方机器人基于 `err_code` 的错误处理、严格白名单退避重试与 `msg_id + msg_seq` 幂等复用策略，新增本地防封禁熔断器、失效关系链自动清理及夜间禁推/每日主动消息上限冷却保护，并修复后台昵称补全对失效 OpenID 持续轮询及 WebSocket `Identify` 连续收到 `OpCode 9` 时无限重连的问题。
- [v3.8.7](./release-notes/release-notes-v3.8.7.md) 升级了强制更新后台全自动无感执行、退避自愈与新版激活首启抗洪峰机制，优化受限更新页自动衔接、跨标签复用已就绪更新包及登录态静默续期，并修复运行期多线程并发中断更新、活跃插件与长连接停机超时及 Windows 桌面端切换期间重复拉起后端进程的问题。
- [v3.8.6](./release-notes/release-notes-v3.8.6.md) 升级了外观与 8 款主题色平滑插值切换及桌面端动态主题色背景，统一全站设置卡片、带边框表单控件与分段/标签弹性滑动指示器，并修复部分弹窗关闭闪烁及靛蓝圆角跳变与暗黑底色残留问题。
- [v3.8.5](./release-notes/release-notes-v3.8.5.md) 优化了 QQbot WebSocket 例行网关重连（`OpCode 7`）的无感恢复与静默模式恢复日志配对、开放平台白名单与凭证报错透传及 `GROUP_BOT_RECV_SCOPE_CHANGE` 被动群回复支持，并修复 Windows 系统环境变量代理干扰导致无法登录及会话过期（`4006`）后重连死循环的问题。
- [v3.8.4](./release-notes/release-notes-v3.8.4.md) 新增 `set_group_invite`、`set_group_apply`、`set_friend_apply`、`set_filtered_friend_apply` 统一申请与邀请多状态控制 API，优化 `get_red_packet_info` 未拆封统计字段按需返回与 `get_farm_friends` 暂停维护提示，并修复同一实例多 Linux `3.2.32` 账号签名受限及 `get_qq_classic_farm_code` 等级门槛豁免问题。
- [v3.8.3](./release-notes/release-notes-v3.8.3.md) 升级了云端协议签名与账号身份绑定校验、等级加速与会员任务云端协同链路，并修复部分低等级账号在 Linux `3.2.32` 与登录握手阶段偶发签名受限的问题。
- [v3.8.2](./release-notes/release-notes-v3.8.2.md) 将部署迁移默认改为一步直迁（免原框架二次确认）并支持原实例离线自动放行，优化重装遗失迁移码的 Discord 自助恢复与 QIMEI 多级高可用中转链路，并修复初始化向导迁移失败后切回注册卡仍提示输入迁移码的问题。
- [v3.8.1](./release-notes/release-notes-v3.8.1.md) 将 Linux `PC` 协议回退至长连接更稳定的 `3.2.32`（Android 保持 `9.3.95`），重构管理台与桌面端全套表单交互组件，并修复通过 API / 等级任务补挂登录 Linux、Linux QQ 空间与 `get_skey`、Android 在线状态查询及离线迁移账号查询等问题。
- [v3.8.0](./release-notes/release-notes-v3.8.0.md) 将 Android 协议全量升级至 `9.3.95`（旧版 `9.3.75` 与 `9.3.90` 下线），支持未绑定设备指纹的账号在点击「登录」时自动生成并绑定专属设备指纹。
- [v3.7.3](./release-notes/release-notes-v3.7.3.md) 修复了部分红包详情查询成功后金额和份数仍显示为 0 的问题。已有插件无需修改 `get_red_packet_info` 的调用方式。
- 从 v3.7.2 起，框架会在本地保留近期的 Android 账号脱敏诊断记录。如遇换票失败，请记下发生时间，先保留账号和缓存。请勿在公开渠道上传完整日志。
- v3.7.1 改善了后台重启与在线更新期间的 Webhook 消息接收。首次从旧版升级时仍可能短暂中断，回调接续从升级后的下一次后台重启或在线更新起生效。
- 推荐使用管理台顶部的 **在线更新**。下载由当前安装的版本执行。从旧版升级到 v3.6.5 后，后续在线更新可在大包下载变慢或中断时自动切换到分片下载。详见[升级检查单](https://mengka.net/releases/upgrade.html)。
- Windows 旧版在线更新至 v3.6.0 或更高版本时会补齐 `Mengka-Desktop.exe`。无头环境请使用 `mengka.exe --headless`。手动更新时，程序与 `public` 静态资源需配套替换。
- 安装包不包含用户账号、运行数据库、日志或私钥。
- 管理员密码、插件令牌和登录缓存请妥善保管，不要公开分享。

## 常见问题

<details>
<summary><strong>管理页面无法打开</strong></summary>

Windows 桌面版直接通过客户端窗口访问；命令行或服务器远程部署时确认框架已启动，检查防火墙与反向代理配置（代理需支持 WebSocket）。

</details>

<details>
<summary><strong>外部访问地址填错，新地址打不开，旧页面又不能保存</strong></summary>

在原先可信的后台打开登录页或「外部访问」设置，选择「恢复自动识别」，填写管理员账号、密码和图形验证码。恢复后可以从原地址重新登录或继续编辑，无需删除账号或清理缓存。若地址由服务器环境变量指定，请修改或清除对应设置后重启框架。

</details>

<details>
<summary><strong>账号登录失败</strong></summary>

检查账号协议配置与密码，根据页面提示完成验证。查看账号日志确认失败原因，避免反复提交验证码。

</details>

<details>
<summary><strong>插件无法连接或看不到账号</strong></summary>

检查连接方式、地址、令牌及插件运行状态。托管 IPC 插件需在 `mengka-plugin.json` 清单中声明对应接口和事件权限。

</details>

## 下载与反馈

- 安装包：[GitHub Releases](https://github.com/Carlor-Official/Mengka/releases/latest)
- 插件市场：[官网插件市场](https://mengka.net/plugins.html) · [插件发布指南](https://mengka.net/development/publish-to-market.html)
- 使用与开发：[官网文档](https://mengka.net/guide/) · [API 参考](https://mengka.net/api/)
- Bug 与建议：[提交 Issue](https://github.com/Carlor-Official/Mengka/issues)
