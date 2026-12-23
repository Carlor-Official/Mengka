# Mengka v3.7.3 更新日志

## 🔧 修复

- **修复部分红包详情查询成功后，金额和份数仍显示为 0 的问题**。`get_red_packet_info` 现在兼容整数和十进制数字字符串两种格式，即使同一条响应中混用这两种格式，也能正确读取红包总金额、总份数、已领取金额和已领取份数。

## 升级提示

已有插件无需修改调用方式。`send_object` 中的 `total_amount`、`total_num`、`recv_amount` 和 `recv_num` 仍以整数返回。上游未提供的字段仍默认为 0。

升级前请备份并保留现有 `data/` 目录。手动升级时请同时替换主程序和 `public/`，Windows 桌面版请使用同一安装包内的 `Mengka-Desktop.exe` 和 `mengka.exe`。已注册的框架无需重新领取注册卡。
