# Mengka 统一 Python SDK (`mengka-sdk` v3.1.2)

Mengka 统一插件协议 **v3.1** 的官方 Python SDK，一套代码同时驱动 **官方机器人（WebSocket / Webhook）**、**安卓** 与 **Linux** 三平台账号，完整支持 **正向 WS / 反向 WS / HTTP / 托管 IPC (`native-ipc-v1`)** 四种通信方式。

## 安装

下载 [最新 SDK ZIP](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-python-sdk.zip) 和 [SHA256 校验文件](https://github.com/Carlor-Official/Mengka/raw/refs/heads/main/sdk/releases/mengka-python-sdk.zip.sha256)。使用 Python 3.10 或更高版本，在解压后包含 `pyproject.toml` 的目录中按需选择一条命令。参见[官网文档](https://mengka.net/development/python-sdk.html)。

```bash
# HTTP 与托管 IPC
python -m pip install .

# 同时支持正向和反向 WebSocket
python -m pip install ".[ws]"
```

## 快速示例（一份代码通吃官方机器人 + 安卓 + Linux）

```python
import asyncio
from mengka_sdk import create_api

async def main():
    api = create_api(
        url="ws://127.0.0.1:3001/",
        token="your-plugin-token",
        name="demo-bot",
        version="1.0.0",
        author="developer",
        permissions={
            "group_message": True,
            "friend_message": True,
            "official_interaction": True,
        },
    )

    @api.on("group_message")
    async def on_group(event):
        text = (event.get("raw_message") or event.get("alt_message") or "").strip()
        if text == "/ping":
            # 自动识别官方机器人(自动维护 msg_id/msg_seq -> ob_send_message) 与安卓/Linux(send_group_msg)
            await api.reply(event, "pong!")

    await api.connect()
    # 直接调用 QQ 官方机器人 API v2 (v1.55.0，含 2026-12-11 查询群公告列表)：
    announces = await api.ob_get_group_announces(self_id=102000001, scope="group", target="GROUP_OPENID")
    print(announces)
    await asyncio.Future()

asyncio.run(main())
```

## 获取好友会员信息

在支持 `get_friend_vip_info` 的框架上，Android 和 Linux QQ 都可查询。传入在线账号的 `self_id`、实际的 `protocol_id` 和好友的 `user_id`。

```python
vip = await api.get_friend_vip_info(self_id=10001, protocol_id=0, user_id=10002)
print(vip["user_id"], vip["vip_type"], vip["vip_name"], vip["vip_level"])
```

根据 `vip_type` 判断身份，`0` 为非会员，`1` 为会员，`2` 为超级会员，`3` 为大会员。多种身份同时有效时返回最高类型。`vip_level` 为对应的会员等级，非会员或等级未知时为 `0`。查询自己、非好友或无法确认身份时会抛出错误。

## 发送网易云音乐卡片

在异步函数中使用已连接的 `api`，将账号、群号和示例网址换成实际值。使用字符串 `"163"` 可兼容旧版框架。

`audio` 请直接传入播放服务返回的完整音频链接，保留原有的 `+` 和 `%2B`，无需额外编码或解码。框架 v3.6.6 修复了使用默认签名服务时这些字符可能被改写的问题。若链接有有效期，请在发送前获取新链接。卡片生成后，链接过期仍可能导致无法播放。

```python
account = {"self_id": 10001, "protocol_id": 0}
result = await api.get_music_ark(
    **account,
    type="163",
    title="示例歌曲",
    content="示例歌手",
    url="https://example.com/song/123",
    audio="https://example.com/audio/123.mp3?part=a+b%2Bc&quality=high",
    image="https://example.com/cover/123.jpg",
)
message = [{"type": "ark", "data": result["data"]}]
await api.send_group_msg(**account, group_id=987654321, message=message)
```

[get_music_ark](https://mengka.net/api/get_music_ark.html) 只生成卡片。请将 `result["data"]` 原样放入消息段。发给好友时，将最后一行换成 `await api.send_friend_msg(**account, user_id=10002, message=message)`。

## QQ 等级与补挂（框架 v3.6.3 起）

调用等级加速、自定义发包、第三方扫码授权及红包领取和领取材料接口时，Free 至少需要 64 级，Plus 至少需要 32 级，Pro 不设 QQ 等级门槛。Free 和 Plus 每次调用都要核验所选 QQ 的最新等级。含 `red_packet` 消息段的事件推送也适用上述规则。查询累计活跃天数不受此等级门槛限制。

使用已连接的 `api` 和在线账号的实际协议 ID。Android 与 Linux 均可查询[累计活跃天数](https://mengka.net/api/get_qq_level_active_days.html)，返回的 `active_days` 包含小数。以下示例只查询等级，补挂调用已用注释标出。

```python
account = {"self_id": 123456789, "protocol_id": 0}
info = await api.get_qq_level_active_days(**account)
print(info["level"], info["active_days"])

# 仅在需要补挂时执行
# await api.call("execute_level_tasks", {
#     **account, "tasks": ["去看免费小说"], "mode": "makeup"
# }, timeout=900)
```

[执行等级任务](https://mengka.net/api/execute_level_tasks.html)仅适用于 Android。省略 `mode` 或传入 `"first"` 表示首次执行，`"makeup"` 会检查当天进度并跳过已完成的任务。若请求超时，请先用 `get_level_tasks` 核对进度，避免直接重试。
