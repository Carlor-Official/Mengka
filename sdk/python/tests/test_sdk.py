import asyncio
import http.server
import io
import json
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from mengka_sdk import (
    API_ACTIONS,
    API_CONTRACTS,
    EVENT_PERMISSIONS,
    SDKError,
    create_http_api,
    create_native_plugin,
)
from mengka_sdk.common import ReplySeqTracker, build_reply_call


class _PipeStream:
    """In-memory blocking line stream for deterministic Managed IPC tests."""

    def __init__(self) -> None:
        self._buf = io.BytesIO()
        self._lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._eof = False

    def feed(self, obj: dict) -> None:
        data = (json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8")
        with self._cond:
            pos = self._buf.tell()
            self._buf.seek(0, io.SEEK_END)
            self._buf.write(data)
            self._buf.seek(pos)
            self._cond.notify_all()

    def close(self) -> None:
        with self._cond:
            self._eof = True
            self._cond.notify_all()

    def readline(self) -> bytes:
        with self._cond:
            while True:
                line = self._buf.readline()
                if line:
                    return line
                if self._eof:
                    return b""
                self._cond.wait(timeout=0.05)


class TestUnifiedPythonSDK(unittest.TestCase):
    def test_contract_parity_with_node_sdk(self):
        self.assertEqual(len(API_ACTIONS), 384)
        self.assertIn("get_friend_vip_info", API_ACTIONS)
        self.assertIn("get_qq_level_active_days", API_ACTIONS)
        for act in ("ob_send_message", "ob_send_stream_message", "ob_get_group_announces", "ob_ack_interaction", "send_group_msg", "get_bot_list", "draw_group_lucky_word", "draw_friend_lucky_word", "set_qzone_custom_praise", "set_friend_not_disturb", "set_group_msg_mask", "get_account_auto_login", "set_account_auto_login", "set_group_invite", "set_group_apply", "set_friend_apply", "set_filtered_friend_apply"):
            self.assertIn(act, API_ACTIONS)
        self.assertIn("official_interaction", EVENT_PERMISSIONS)
        self.assertIn("official_guild", EVENT_PERMISSIONS)

    def test_level_requirements_match_framework(self):
        for action in (
            "send_packet", "get_level_tasks", "execute_level_tasks", "level_task_management", "scan_qr", "auth_qr",
            "get_group_red_packets", "get_red_packet_info", "grab_group_voice_red_packet", "grab_red_packet", "upload_red_packet_voice",
        ):
            with self.subTest(action=action):
                self.assertIn("Free 至少需要 64 级，Plus 至少需要 32 级，Pro 不设 QQ 等级门槛", API_CONTRACTS[action]["usageConditions"])
        self.assertIn("Free 不可调用", API_CONTRACTS["get_login_qr"]["usageConditions"])

    def test_netease_music_ark_preserves_playback_url(self):
        api = create_http_api(url="https://example.com", token="test")
        audio = "https://example.com/audio/123.mp3?part=a+b%2Bc&quality=high"
        with patch.object(api._opener, "open") as send:
            response = send.return_value.__enter__.return_value
            response.status = 200
            response.read.return_value = b'{"ok":true,"data":{"data":{"view":"music"}}}'
            result = asyncio.run(api.get_music_ark(
                self_id=10001, protocol_id=0, type="163", title="Song", content="Artist",
                url="https://example.com/song/123", image="https://example.com/cover/123.jpg", audio=audio,
            ))
            request = send.call_args.args[0]
            self.assertEqual(request.full_url, "https://example.com/api/get_music_ark")
            self.assertEqual(json.loads(request.data)["audio"], audio)
            self.assertEqual(result["data"]["view"], "music")

    def test_official_group_reply_keeps_openid_with_local_display_metadata(self):
        tracker = ReplySeqTracker()
        for pid in (9, 10):
            original = {
                "platform": "official_bot", "post_type": "group_message", "scope": "group",
                "protocol_id": pid, "self_id": 102000000 + pid, "msg_id": f"message-{pid}",
                "group_id": 123456789, "group_name": "示例群", "union_group_openid": "UNION_EXAMPLE",
            }
            group = f"GROUP_{pid}"
            for seq, field in enumerate(("target", "group_openid"), start=1):
                call = build_reply_call({**original, field: group}, "收到", tracker)
                self.assertEqual(call, ("ob_send_message", {
                    "self_id": original["self_id"], "protocol_id": pid, "scope": "group", "target": group,
                    "payload": {"content": "收到", "msg_type": 0, "msg_id": original["msg_id"], "msg_seq": seq},
                }))
            with self.assertRaisesRegex(TypeError, "missing target"):
                build_reply_call(original, "收到", tracker)

    def test_http_client_unified_reply_and_official_response(self):
        calls = []
        state = {"fail_next": False}

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                return

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                action = self.path.removeprefix("/api/")
                calls.append((action, body, self.headers.get("Authorization")))
                if state["fail_next"]:
                    state["fail_next"] = False
                    resp = {
                        "ok": False,
                        "error": "官方接口拒绝",
                        "official_response": {"http_status": 403, "body": {"code": 304023}, "trace_id": "tr-py-1"},
                    }
                    self.send_response(403)
                elif action == "get_friend_vip_info":
                    resp = {"ok": True, "data": {"user_id": 10002, "vip_type": 0, "vip_name": "非会员", "vip_level": 0}}
                    self.send_response(200)
                else:
                    resp = {"ok": True, "data": {"id": "ok-py-1"}}
                    self.send_response(200)
                raw = json.dumps(resp).encode("utf-8")
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        port = server.server_address[1]
        t = threading.Thread(target=server.serve_forever, daemon=True)
        t.start()
        try:
            api = create_http_api(url=f"http://127.0.0.1:{port}", token="py-secret")

            # Official bot reply increments msg_seq automatically
            ob_ev = {
                "post_type": "group_message",
                "platform": "official_bot",
                "self_id": 102000001,
                "protocol_id": 9,
                "scope": "group",
                "group_openid": "GRP_1",
                "msg_id": "MSG_99",
            }
            api.reply_sync(ob_ev, "第一条")
            api.reply_sync(ob_ev, {"msg_type": 2, "markdown": {"content": "**第二条**"}})
            self.assertEqual(calls[0][0], "ob_send_message")
            self.assertEqual(calls[0][1]["payload"]["msg_seq"], 1)
            self.assertEqual(calls[0][2], "Bearer py-secret")
            self.assertEqual(calls[1][1]["payload"]["msg_seq"], 2)

            # Android event reply routes to send_group_msg
            api.reply_sync({"post_type": "group_message", "platform": "android", "self_id": 10001, "protocol_id": 0, "group_id": 888}, "hi")
            self.assertEqual(calls[2][0], "send_group_msg")
            self.assertEqual(calls[2][1]["group_id"], 888)

            params = {"self_id": 10001, "protocol_id": 0, "user_id": 10002}
            friend = asyncio.run(api.get_friend_vip_info(**params))
            self.assertEqual(calls[3][:2], ("get_friend_vip_info", params))
            self.assertEqual(friend, {"user_id": 10002, "vip_type": 0, "vip_name": "非会员", "vip_level": 0})

            # Official error preserves official_response
            state["fail_next"] = True
            with self.assertRaises(SDKError) as ctx:
                api.call_sync("ob_get_group_announces", {"self_id": 102000001, "scope": "group", "target": "GRP_1"})
            self.assertEqual(ctx.exception.official_response["trace_id"], "tr-py-1")
            self.assertEqual(ctx.exception.http_status, 403)
        finally:
            server.shutdown()
            server.server_close()

    def test_managed_ipc_plugin_handshake_events_and_actions(self):
        async def run():
            inp = _PipeStream()
            out_frames = []

            class OutStream:
                def write(self, data: bytes) -> int:
                    frame = json.loads(data.decode("utf-8"))
                    out_frames.append(frame)
                    if frame.get("type") == "hello":
                        inp.feed({
                            "type": "ready",
                            "transport": "native-ipc-v1",
                            "api_version": "1",
                            "framework_api": "3.0.0",
                            "plugin_id": "demo.unified",
                        })
                    elif frame.get("type") == "action":
                        inp.feed({"type": "action_result", "id": frame["id"], "ok": True, "data": {"echo": frame["action"]}})
                    return len(data)

                def flush(self) -> None:
                    pass

            plugin = create_native_plugin(
                plugin_id="demo.unified",
                version="1.0.0",
                actions=["ob_send_message", "send_group_msg"],
                input_stream=inp,
                output_stream=OutStream(),
            )
            received = []
            plugin.on("group_message", lambda ev: received.append(ev))
            await plugin.start()

            res = await plugin.ob_send_message(self_id=102000001, scope="group", target="G1", payload={"content": "hi", "msg_type": 0})
            self.assertEqual(res, {"echo": "ob_send_message"})

            # Undeclared action is blocked by manifest guard
            with self.assertRaises(SDKError):
                await plugin.call("get_bot_list", {})

            inp.feed({"type": "event", "data": {"post_type": "group_message", "platform": "official_bot", "self_id": 102000001}})
            await asyncio.sleep(0.08)
            self.assertEqual(len(received), 1)
            self.assertEqual(received[0]["platform"], "official_bot")

            plugin.close()
            inp.close()

        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
