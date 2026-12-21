"""Offline replay of one trusted local plugin registration function."""
from __future__ import annotations

import asyncio
import getpass
import hashlib
import inspect
import json
import os
import runpy
import stat
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from .router import PluginRouter
from .common import validate_action
from .ws_client import _WSSessionBase


def _event(sample):
    scope, text, protocol = sample["scope"], sample["text"], sample.get("protocol_id", 9)
    if (scope not in ("group", "c2c", "channel", "direct", "temp") or type(protocol) is not int
            or not isinstance(text, str) or not text.strip() or len(text.encode()) > 8192):
        raise ValueError("Invalid replay case")
    platform = "official_bot" if protocol in (9, 10) else "linux" if protocol == 2 else "android"
    if protocol not in (0, 1, 2, 3, 4, 7, 8, 9, 10) or (
            scope == "temp" if platform == "official_bot" else scope in ("channel", "direct")):
        raise ValueError("Unsupported replay scope or protocol")
    event = dict(post_type={"group": "group_message", "temp": "group_temp_message"}.get(scope, "friend_message"),
                 platform=platform, scope=scope, protocol_id=protocol, self_id=10001,
                 user_id=10002, sender={"user_id": 10002}, raw_message=text, content=text,
                 message_id="mock-message", message=[{"type": "text", "data": {"text": text}}])
    if scope in ("group", "temp"):
        event["group_id"] = 10003
    if platform == "official_bot":
        event["user_openid"] = "mock-user"
        key = {"group": "group_openid", "channel": "channel_id", "direct": "guild_id"}.get(scope)
        if key:
            event[key] = "mock-" + scope
    return event


async def replay(register, sample):
    event = _event(sample)
    api = _WSSessionBase()
    router = PluginRouter(api, "replay")
    trace, calls = [], []
    report = dict(matched=False, passed=False, calls=calls, trace=trace, error="")

    def record(rule, status):
        if len(trace) < 256:
            trace.append(dict(rule=rule, status=status))

    async def call(action, params=None, **options):
        params = validate_action(action, params, "ws")
        payload = params.get("payload") or {}
        parts = params.get("message") or []
        message = "".join(p.get("data", {}).get("text", "") for p in parts if isinstance(p, dict)) if isinstance(parts, list) else str(parts)
        reply = str(payload.get("content") or payload.get("content_raw") or (payload.get("markdown") or {}).get("content") or message)
        if len(calls) >= 32 or len(reply.encode()) > 8192 or len(action) > 128:
            raise ValueError("Replay limit exceeded")
        calls.append(dict(action=action, reply=reply))
        return dict(id=f"mock-{len(calls)}", message_id=f"mock-{len(calls)}")

    api.call = call
    try:
        registration = register(router, api)
        if inspect.isawaitable(registration):
            await registration
        report["matched"] = await router.dispatch(event, trace=record)
        report["passed"] = report["matched"] and (sample.get("expected") is None or
                                                  any(c["reply"] == sample["expected"] for c in calls))
    except Exception as exc:
        report["matched"] = any(t["status"] in ("match", "fallback") for t in trace)
        report["error"] = (str(exc) or type(exc).__name__)[:120]
    finally:
        router.close()
    return report


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _runner(origin):
    url = urlsplit(origin)
    if url.scheme != "https" and not (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1", "::1")):
        raise ValueError("Use HTTPS or loopback")
    if not url.hostname or url.username or url.password:
        raise ValueError("Invalid origin")
    key = os.environ.pop("MENGKA_REPLAY_TOKEN", None) or getpass.getpass("Replay token: ").strip()
    if not key.startswith("mkr_") or len(key) != 47 or not key[4:].replace("-", "").replace("_", "").isalnum():
        raise ValueError("Invalid replay token")
    opener = urllib.request.build_opener(_NoRedirect)

    def send(step, data):
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        if len(body) > 65536:
            raise ValueError("Report too large for console")
        request = urllib.request.Request(f"{url.scheme}://{url.netloc}/api/v1/replay/{step}", data=body,
                                         headers={"Content-Type": "application/json", "Authorization": "Bearer " + key})
        with opener.open(request, timeout=10) as response:
            if step == "claim":
                return json.load(response)
    return send


def _package_digest(path):
    if not path.name.lower().endswith((".zip", ".tar.gz", ".tgz")):
        raise ValueError("Expected .zip, .tar.gz or .tgz package")
    info = path.stat()
    if not stat.S_ISREG(info.st_mode) or not 1 <= info.st_size <= 512 * 1024 * 1024:
        raise ValueError("Expected a non-empty package up to 512 MiB")
    digest = hashlib.sha256()
    count = 0
    with path.open("rb") as stream:
        while chunk := stream.read(1024 * 1024):
            count += len(chunk)
            if count > info.st_size:
                raise ValueError("Package changed while reading")
            digest.update(chunk)
    if count != info.st_size:
        raise ValueError("Incomplete package")
    return digest.hexdigest()


def main():
    online = len(sys.argv) >= 3 and sys.argv[2] == "--connect"
    with_package = online and len(sys.argv) == 6 and sys.argv[4] == "--package" and sys.argv[5]
    if not with_package and len(sys.argv) != (4 if online else 3):
        raise SystemExit("Usage: python -m mengka_sdk.replay plugin.py case.json | --connect https://host [--package plugin.zip]")
    filename, source = sys.argv[1:3]
    archive = Path(sys.argv[5]).absolute() if with_package else None
    claim = {"package_sha256": _package_digest(archive)} if archive else {}
    send = _runner(sys.argv[3]) if online else None
    sample = send("claim", claim) if send else json.loads(Path(source).read_text(encoding="utf-8"))
    try:
        register = runpy.run_path(filename)["register"]
        report = asyncio.run(replay(register, sample))
    except Exception as exc:
        report = dict(matched=False, passed=False, trace=[], calls=[], error=(str(exc) or type(exc).__name__)[:120])
    package_error = ""
    if archive:
        try:
            if _package_digest(archive) != claim["package_sha256"]:
                package_error = "插件包已变更，请重新回放"
        except (OSError, ValueError):
            package_error = "无法重新读取插件包，请检查文件后重新回放"
        if package_error:
            report.update(passed=False, error=package_error)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if send:
        report = {**report, "error": package_error or ("插件执行异常，请查看本机终端" if report["error"] else "")}
        if len(json.dumps({"report": report}, ensure_ascii=False, separators=(",", ":")).encode()) > 65536:
            report = dict(matched=report["matched"], passed=False, calls=[], trace=[], error=package_error or "报告超过 64 KiB，请查看本机终端")
        send("finish", {"report": report})
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
