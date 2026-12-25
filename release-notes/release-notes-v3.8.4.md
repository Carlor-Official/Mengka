# Mengka v3.8.4 更新日志

## ✨ 新增

- **新增统一群邀请、入群申请与好友申请多状态控制 API**。新增 `set_group_invite`（统一控制群聊邀请的 `approve` 同意、`reject` 拒绝与 `ignore` 忽略，补齐群邀请拒绝与忽略能力）、`set_group_apply`（统一控制入群申请的 `approve`、`reject` 与 `ignore`，支持拒绝拉黑 `block` 与过滤通知收件箱 `filtered`，`get_group_system_notifications` 同步支持 `filtered` 查询）、`set_friend_apply`（统一控制普通好友申请同意备注/分组与拒绝拉黑）及 `set_filtered_friend_apply`（统一控制过滤好友申请同意与删除忽略）；`set_friend_request` 同步支持 `action` 与 `blacklist`，原有拆分接口保留向下兼容。

## ⚡ 优化

- **优化 `get_red_packet_info` 未拆封状态的统计字段返回**。当红包处于未拆封可抢状态（如 `state = 16`）等上游未下发金额与份数统计的场景时，`send_object` 直接省略 `total_amount`、`total_num`、`recv_amount` 与 `recv_num`，不再填充占位 `0`；当上游实际返回统计数值时仍以整数输出。
- **调整 `get_farm_friends` 维护提示并避免占用农场登录码**。因腾讯 QQ 经典农场小游戏通信校验升级，`get_farm_friends` 现直接返回暂停维护指引并引导改用 `get_qq_classic_farm_code` 由插件侧自行连接，不再发起前置农场会话消耗一次性登录码；同时修正农场业务请求异常被误报为“登录码已被使用”的提示文案。

## 🔧 修复

- **修复同一框架实例登录多个 Linux 3.2.32 账号时签名受限的问题**。修复同一宿主机下第 2 个及以上 Linux `3.2.32` 账号登录或发包时误报“签名设备会话与上报账号不一致，请勿跨账号复用签名槽位”的问题。
- **修复 `get_qq_classic_farm_code` 与申请审批命令误受 QQ 等级门槛限制的问题**。恢复 `get_qq_classic_farm_code` 及好友、群聊申请与邀请审批命令不额外限制 QQ 等级的调用策略，与接口文档说明保持一致。

## 升级提示

升级前请备份并保留现有 `data/` 目录。手动升级时请同时替换主程序和 `public/`，Windows 桌面版请使用同一安装包内的 `Mengka-Desktop.exe` 和 `mengka.exe`。已注册的框架无需重新领取注册卡，各协议账号登录态与设备指纹在升级后可直接保留。
