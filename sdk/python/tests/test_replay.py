import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from mengka_sdk.replay import main, replay
from examples.replay import register


class ReplayPackage(unittest.TestCase):
    def test_online_claim_and_finish(self):
        data = b"a" * (1024 * 1024 + 1)
        claims, reports = [], []

        def run(*extra, change=lambda: None):
            def send(step, body):
                if step == "claim":
                    claims.append(body)
                    change()
                    return dict(scope="group", text="签到", expected="签到成功")
                self.assertEqual(step, "finish")
                reports.append(body["report"])

            example = Path(__file__).resolve().parents[1] / "examples" / "replay.py"
            args = ["replay", str(example), "--connect", "http://127.0.0.1:7878", *extra]
            with patch("sys.argv", args), patch("sys.stdout", io.StringIO()), patch("mengka_sdk.replay._runner", return_value=send):
                return main()

        self.assertEqual(run(), 0)
        self.assertEqual(claims, [{}])
        self.assertTrue(reports[-1]["passed"])
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder) / "demo plugin.tgz"
            args = ("--package", str(archive))
            archive.touch()
            with self.assertRaises(ValueError):
                run(*args)
            with archive.open("wb") as f:
                f.truncate(512 * 1024 * 1024 + 1)
            with self.assertRaises(ValueError):
                run(*args)
            with self.assertRaises(ValueError):
                run("--package", "invalid.exe")
            with self.assertRaises(SystemExit):
                run("--package")
            self.assertEqual(len(claims), 1)
            archive.write_bytes(data)
            self.assertEqual(run(*args), 0)
            self.assertEqual(claims[-1], {"package_sha256": hashlib.sha256(data).hexdigest()})
            self.assertTrue(reports[-1]["passed"])
            self.assertEqual(run(*args, change=lambda: archive.write_bytes(b"b" * len(data))), 1)
            self.assertFalse(reports[-1]["passed"])
            self.assertIn("插件包已变更", reports[-1]["error"])
            self.assertEqual(run(*args, change=archive.unlink), 1)
            self.assertEqual(len(reports), 4)
            self.assertFalse(reports[-1]["passed"])
            self.assertIn("无法重新读取插件包", reports[-1]["error"])


class Replay(unittest.IsolatedAsyncioTestCase):
    async def test_protocol_and_removed_action(self):
        for pid, scope in [(0, "channel"), (9, "temp"), (2, "direct"), (3, "group"), (4, "group")]:
            with self.assertRaises(ValueError):
                await replay(register, dict(protocol_id=pid, scope=scope, text="签到"))

        def removed(router, api):
            @router.command("签到")
            async def handler(event, match):
                await api.call("get_node_list", {})

        result = await replay(removed, dict(scope="group", text="签到"))
        self.assertFalse(result["passed"])
        self.assertTrue(result["error"])

    async def test_calls(self):
        for pid in [0, 2, 9, 10]:
            r = await replay(register, dict(scope="group", text="签到", protocol_id=pid, expected="签到成功"))
            self.assertTrue(r["passed"], r)
            self.assertEqual(r["calls"], [dict(action="ob_send_message" if pid >= 9 else "send_group_msg", reply="签到成功")])
            self.assertEqual(r["trace"], [dict(rule=1, status="match")])

    async def test_diagnose(self):
        sample = dict(scope="group", text="签到")
        self.assertEqual((await replay(register, dict(sample, scope="c2c")))["trace"][0]["status"], "scope")
        self.assertEqual((await replay(register, dict(sample, text="ping")))["trace"][0]["status"], "miss")
        self.assertFalse((await replay(register, dict(sample, expected="other")))["passed"])

        def fail(router, api):
            @router.command("签到")
            def handler(event, match):
                raise RuntimeError("error")

        r = await replay(fail, sample)
        self.assertEqual(r["error"], "error")
        self.assertTrue(r["matched"])
        self.assertFalse(r["passed"])
