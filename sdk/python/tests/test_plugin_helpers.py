import asyncio
import re
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mengka_sdk import API_CONTRACTS, PluginRouter, SDKError, create_http_api
from mengka_sdk.dev import watch_plugin
from mengka_sdk.ws_client import _WSSessionBase


DM = dict(platform="official_bot", protocol_id=9, self_id=102000001, post_type="friend_message",
          scope="c2c", user_openid="USER_OPENID", message_id="SOURCE_MSG_ID", raw_message="/help")


class Helpers(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.api = _WSSessionBase()
        self.calls = []

        async def record(action, params, **options):
            self.assertIn(action, API_CONTRACTS)
            self.calls.append(dict(action=action, **params))
            return {"id": f"id{len(self.calls)}"}

        self.api.call = record

    async def test_ordinary_friend_reply(self):
        await self.api.reply(dict(post_type="friend_message", platform="android", self_id=123,
                                  protocol_id=0, sender=dict(user_id=456)), "pong")
        self.assertEqual(self.calls, [dict(action="send_friend_msg", self_id=123, protocol_id=0, user_id=456,
                                           message=[dict(type="text", data=dict(text="pong"))])])
        with self.assertRaises(SDKError) as err:
            await self.api.reply(dict(post_type="group_temp_message", platform="android", self_id=123,
                                      protocol_id=0, group_id=789, sender=dict(user_id=456)), "pong")
        self.assertEqual(err.exception.code, "API_REMOVED")
        self.assertIn("群临时会话主动回复接口已停用", str(err.exception))
        self.assertEqual(len(self.calls), 1)

    async def test_ordered_stream_and_reply(self):
        async def parts():
            for part in ("你好", "", "，世界"):
                yield part
            await asyncio.sleep(0.4)
            self.assertEqual(len(self.calls), 2, "trailing text must flush while the producer waits")

        response = await self.api.reply_stream(DM, parts())
        self.assertEqual(response, {"id": "id3"})
        for i, text in enumerate(("你好", "你好，世界", "你好，世界")):
            payload = dict(input_mode="replace", input_state=10 if i == 2 else 1, index=i,
                           content_type="text", content_raw=text, msg_id=DM["message_id"], msg_seq=1)
            if i:
                payload["stream_msg_id"] = "id1"
            self.assertEqual(self.calls[i], dict(action="ob_send_stream_message", self_id=DM["self_id"],
                                                 scope="c2c", target=DM["user_openid"], payload=payload))
        self.assertIsNone(await self.api.reply_stream(DM, ""))
        await self.api.reply(DM, "more", suggest_prompt=["查看"])
        self.assertEqual(self.calls[3]["payload"]["msg_seq"], 2)
        self.assertEqual(self.calls[3]["payload"]["suggest_prompt"], [{"text": "查看"}])

    async def test_suggestions_and_pending_chunks(self):
        http = create_http_api(url="http://localhost:3000", token="local")
        http.call = self.api.call
        await http.reply_stream(dict(DM, protocol_id=10), ["a", "b", "c"], content_type="markdown",
                                min_interval=600, suggest_prompt=["继续", {"text": "返回"}])
        payloads = [row["payload"] for row in self.calls]
        self.assertEqual([(p["index"], p["msg_seq"], p["input_state"], p["content_raw"]) for p in payloads],
                         [(0, 1, 1, "a"), (1, 2, 1, "abc"), (2, 3, 20, "abc")])
        self.assertFalse(any("suggest_prompt" in p for p in payloads[:-1]))
        self.assertEqual(payloads[-1]["suggest_prompt"], [{"text": "继续"}, {"text": "返回"}])
        for bad in (dict(DM, scope="group"), dict(DM, platform="android"), dict(DM, scope="direct")):
            with self.assertRaises(ValueError):
                await self.api.reply_stream(bad, "no")
            with self.assertRaises(ValueError):
                await self.api.reply(bad, "no", suggest_prompt=["x"])
        for prompts in ([], [" "], ["x"] * 4, ["🥳" * 21]):
            with self.assertRaises(ValueError):
                await self.api.reply_stream(DM, "no", suggest_prompt=prompts)
        with self.assertRaises(ValueError):
            await self.api.reply(DM, {"msg_type": 7}, suggest_prompt=["x"])
        self.assertEqual(len(self.calls), 3)

    async def test_cancel_missing_id_timeout_no_replay(self):
        self.api.call = AsyncMock(return_value={})
        with self.assertRaises(SDKError) as err:
            await self.api.reply_stream(DM, "hello")
        self.assertEqual(err.exception.code, "MISSING_STREAM_ID")
        self.api.call.assert_awaited_once()
        for cancel in (False, True):
            api = _WSSessionBase()
            api.ready = True
            api._ws = AsyncMock()
            task = asyncio.create_task(api.reply_stream(DM, "hello", timeout=10 if cancel else 0.01))
            if cancel:
                await asyncio.sleep(0)
                task.cancel()
                with self.assertRaises(asyncio.CancelledError):
                    await task
            else:
                with self.assertRaises(SDKError) as failure:
                    await task
                self.assertTrue(failure.exception.uncertain)
                self.assertEqual(failure.exception.code, "TIMEOUT")
            self.assertFalse(api._pending)
            api._ws.send.assert_awaited_once()

    async def test_routing_scope_priority_cooldown_and_fallback(self):
        router = PluginRouter(self.api, "demo.cmd")
        seen = []
        self.api.on("friend_message", lambda _: seen.append("legacy"))
        router.command("/help")(lambda *_: seen.append("low"))
        router.command(re.compile(".*"), priority=100, fallback=True)(lambda *_: seen.append("fallback"))

        @router.command(re.compile(r"^/(help)$"), scope="c2c", priority=10, cooldown=60, stop=True)
        async def command(event, match):
            seen.append(match[1])

        for event in (DM, DM, dict(DM, self_id=123), dict(DM, scope="group", post_type="group_message"),
                      dict(DM, raw_message="?"), dict(DM, post_type="message_sent")):
            await router.dispatch(event)
        router.close()
        self.api._receive({"type": "event", "data": DM})
        self.assertEqual(len(self.api._bus._listeners["event"]), 0)
        self.assertEqual(seen, ["help", "help", "low", "fallback", "legacy"])

    async def test_ack_once_late_duplicate_and_unknown(self):
        statuses, acks = [], []
        a = PluginRouter(self.api, "demo.a", ack_timeout=0.05, on_record=lambda row: statuses.append(row["status"]))
        b = PluginRouter(self.api, "demo.b")
        b.on_button("ok")(lambda *_: acks.append("other"))
        click = dict(post_type="official_interaction", self_id=DM["self_id"], interaction_id="iid-test",
                     interaction_data={"resolved": {"button_data": a.button_data("ok")}})

        @a.on_button("ok")
        async def ok(_, ack):
            acks.extend(await asyncio.gather(ack(), ack(1)))

        for _ in range(2):
            self.api._receive({"type": "event", "data": click})
        await asyncio.sleep(0.02)
        self.assertEqual(acks, [True, False])
        self.assertIn("duplicate", statuses)
        self.assertEqual(self.calls, [dict(action="ob_ack_interaction", self_id=DM["self_id"],
                                           interaction_id="iid-test", code=0)])
        self.assertFalse(await a.dispatch(dict(click, interaction_data={"button_data": "ok"})))
        a.on_button("slow")(lambda _, ack: acks.append(ack))
        await a.dispatch(dict(click, interaction_id="slow", interaction_data={"button_data": a.button_data("slow")}))
        await asyncio.sleep(0.07)
        self.assertFalse(await acks[-1]())
        self.assertEqual(statuses[-1], "timeout")
        self.api.call = AsyncMock(side_effect=SDKError("unknown", uncertain=True))
        failed = dict(click, interaction_id="unknown")
        with self.assertRaises(SDKError):
            await a.dispatch(failed)
        self.assertFalse(await a.dispatch(failed))
        self.api.call.assert_awaited_once()
        self.assertIn("unknown", statuses)
        a.close()
        b.close()


class Watcher(unittest.TestCase):
    def test_isolated_restart(self):
        with tempfile.TemporaryDirectory() as work:
            stop = threading.Event()
            threads = []
            paths = [Path(work) / name for name in ("one", "two")]

            def count(path):
                file = path / "pids"
                return len(file.read_text().splitlines()) if file.exists() else 0

            def started(path, total):
                for _ in range(200):
                    if count(path) >= total:
                        return
                    time.sleep(0.025)
                self.fail("watch child did not start")

            try:
                for path in paths:
                    path.mkdir()
                    entry = path / "app.py"
                    entry.write_text("import os, time\nwith open('pids', 'a') as f: print(os.getpid(), file=f)\ntime.sleep(10)")
                    thread = threading.Thread(target=watch_plugin, args=(entry,), kwargs=dict(stopped=stop, interval=0.03))
                    threads.append(thread)
                    thread.start()
                    started(path, 1)
                (paths[0] / "handler.py").write_text("VERSION = 2")
                started(paths[0], 2)
                self.assertEqual([count(path) for path in paths], [2, 1])
            finally:
                stop.set()
                for thread in threads:
                    thread.join(5)
                    self.assertFalse(thread.is_alive())
