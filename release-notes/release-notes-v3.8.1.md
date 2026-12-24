# Mengka v3.8.1 更新日志

## ⚡ 优化

- **Linux 协议回退至稳定版 3.2.32**。Linux `PC` 协议由 `3.2.36` 切回长连接表现更稳定的 `3.2.32`（Build `13172`），Android `Phone` 与 `Pad` 继续保持 `9.3.95`；从 `v3.7.3` 及更早版本直接升级的用户将保留原有 Linux `3.2.32` 登录态，从 `v3.8.0` 升级的用户仅重置 Linux 账号缓存且不影响已在线的 Android、`Tim` 与 `QQbot` 账号。
- **全面重构管理台与桌面端表单交互组件**。统一升级控制台与桌面端所有下拉选择器、复选框、单选卡片、日期时间选择器及二次确认弹窗，消除系统原生控件割裂感，全面支持浅色、深色模式与多主题色联动。
- **优化 Linux 协议 `get_user_agent` 与协议边界提示**。Linux 协议调用 `get_user_agent` 时现输出标准桌面版 Linux QQ User-Agent，同时统一收敛仅支持 Android 协议接口的错误提示。

## 🔧 修复

- **修复通过 API 或等级任务补挂无法再次登录 Linux 账号的问题**。修复「电脑 QQ 在线」任务当日已完成、或 Linux 账号曾主动离线及被顶下线后，调用 `execute_level_tasks`、`level_task_management` 与 `login_account` 无法拉起 Linux 账号登录的问题，并避免任务自动补建 Linux 账号时复制 Android 密码干扰扫码登录链路。
- **修复存在未登录迁移账号时查询账号列表报错的问题**。修复升级后存在尚未重新生成设备指纹的离线账号时，调用 `get_bot_list`、`get_bot_info` 与 `get_account_management_context` 报错失败的问题。
- **修复 Linux 协议下 QQ 空间与 `get_skey` 接口不可用的问题**。补齐 Linux 设备指纹 QZone 兼容标识与网页端票据会话回退逻辑，恢复 Linux 账号调用 `get_skey`、`get_qzone_friend_feeds`、`publish_qzone_feed`、`comment_qzone_feed` 及 `delete_qzone_feed`。
- **修复 Android 9.3.95 下查询用户在线状态失败的问题**。修复 Android `9.3.95` 账号调用 `profile_operation`（`status.get`）查询在线状态返回参数错误的问题。
- **修复等级任务自动创建 Linux 账号时复用 Android 设备指纹的问题**。执行「电脑 QQ 在线」加速任务自动补建 Linux 账号时，改为独立生成专属设备指纹，避免跨协议共用资料。
- **修复历史消息查询接口返回 `protocol_id` 恒为 `0` 的问题**。修复 `get_group_msg_history` 与 `get_friend_msg_history` 返回消息未绑定当前调用账号实际 `protocol_id` 的问题。
- **修复 API 调试目录与 SDK 文档链接不同步的问题**。同步更新内置 API 调试面板、Node.js / Python SDK 与官方文档中的协议说明及接口跳转链接。

## 升级提示

升级前请备份并保留现有 `data/` 目录。手动升级时请同时替换主程序和 `public/`，Windows 桌面版请使用同一安装包内的 `Mengka-Desktop.exe` 和 `mengka.exe`。已注册的框架无需重新领取注册卡。

若从 `v3.8.0` 在线或手动升级至 `v3.8.1`，已登录的 Android（`9.3.95`）、`Tim` 与 `QQbot` 账号不受影响；仅在 `v3.8.0` 中登录过的 Linux（`PC`）账号会自动置为离线并清理 `3.2.36` 缓存，升级完成后在账号列表点击「登录」或通过插件免扫码登录即可自动生成 `3.2.32` 设备指纹并恢复上线。若从 `v3.7.3` 及更早版本直接升级至 `v3.8.1`，原有 Linux（`3.2.32`）账号登录态可直接保留，仅需重新登录 Android（`Phone` / `Pad`）账号。
