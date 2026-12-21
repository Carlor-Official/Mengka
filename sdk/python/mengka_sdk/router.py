"""Optional, process-local command and callback routing for WebSocket and IPC."""
from __future__ import annotations

import asyncio
import inspect
import logging
import math
import re
import time
from collections import OrderedDict, deque
from dataclasses import dataclass, field
from typing import Any, Callable

_ID = re.compile(r"[a-zA-Z0-9_.-]{1,64}")
_SCOPES = {"group_message": "group", "friend_message": "c2c", "group_temp_message": "temp"}
_claims: OrderedDict[tuple, float] = OrderedDict()


def _check_id(value: str) -> str:
    if not isinstance(value, str) or not _ID.fullmatch(value):
        raise ValueError("Invalid button namespace or action")
    return value


def _remember(cache: OrderedDict, key: tuple, expires: float):
    cache[key] = expires
    cache.move_to_end(key)
    if len(cache) > 4096:
        cache.popitem(last=False)


async def _invoke(handler, *args):
    result = handler(*args)
    if inspect.isawaitable(result):
        await result


@dataclass
class _Command:
    pattern: re.Pattern
    handler: Callable
    scope: str | None
    priority: int
    cooldown: float
    stop: bool
    fallback: bool
    cooldowns: OrderedDict = field(default_factory=OrderedDict)


class PluginRouter:
    def __init__(self, api, namespace: str, *, ack_timeout: float = 2, on_record: Callable | None = None):
        self.api = api
        self.namespace = _check_id(namespace)
        if not math.isfinite(ack_timeout) or ack_timeout <= 0:
            raise ValueError("Invalid ack_timeout")
        self.ack_timeout = ack_timeout
        self.on_record = on_record
        self.records: deque[dict[str, Any]] = deque(maxlen=100)
        self._buttons: dict[str, Callable] = {}
        self._commands: list[_Command] = []
        self._timers: set[asyncio.TimerHandle] = set()
        self._closed = False
        api.on("event", self._listen)

    def _record(self, status: str, interaction_id=None, code=None):
        row = dict(status=status, time=time.time(), interaction_id=interaction_id, code=code)
        self.records.append(row)
        if self.on_record:
            try:
                self.on_record(row)
            except Exception:
                logging.getLogger(__name__).warning("Button diagnostic hook failed")
        elif status == "timeout":
            logging.getLogger(__name__).warning("Button acknowledgement timed out: %s", self.namespace)

    def button_data(self, action: str) -> str:
        return f"mk:{self.namespace}:{_check_id(action)}"

    def on_button(self, action: str):
        key = self.button_data(action)

        def register(fn: Callable):
            if self._closed or key in self._buttons or not callable(fn):
                raise ValueError("Invalid or duplicate button handler")
            self._buttons[key] = fn
            return fn
        return register

    async def _button(self, event: dict[str, Any]) -> bool:
        data = event.get("interaction_data")
        if not isinstance(data, dict):
            return False
        resolved = data.get("resolved")
        value = resolved.get("button_data") if isinstance(resolved, dict) else None
        value = value if value is not None else data.get("button_data")
        handler = self._buttons.get(value) if isinstance(value, str) else None
        iid, app = event.get("interaction_id"), event.get("self_id")
        if handler is None or not isinstance(iid, str) or not iid or type(app) is not int or app <= 0:
            return False
        now = time.monotonic()
        key = (app, iid)
        if _claims.get(key, 0) > now:
            self._record("duplicate", iid)
            return False
        _remember(_claims, key, now + 300)
        self._record("claimed", iid)

        def expire():
            if timer in self._timers:
                self._timers.remove(timer)
                self._record("timeout", iid)

        timer = asyncio.get_running_loop().call_later(self.ack_timeout, expire)
        self._timers.add(timer)

        async def ack_once(code: int = 0) -> bool:
            if type(code) is not int or not 0 <= code <= 5:
                raise ValueError("Invalid callback code")
            remaining = now + self.ack_timeout - time.monotonic()
            if remaining <= 0:
                expire()
            if timer not in self._timers:
                return False
            self._timers.remove(timer)
            timer.cancel()
            try:
                await self.api.call("ob_ack_interaction", {
                    "self_id": app, "interaction_id": iid, "code": code,
                }, timeout=remaining)
            except asyncio.CancelledError:
                self._record("unknown", iid, code)
                raise
            except Exception as exc:
                status = "unknown" if getattr(exc, "uncertain", False) else "failed"
                self._record("timeout" if getattr(exc, "code", None) == "TIMEOUT" else status, iid, code)
                raise
            self._record("acknowledged", iid, code)
            return True

        await _invoke(handler, event, ack_once)
        return True

    def command(self, pattern: str | re.Pattern, *, scope: str | None = None, priority: int = 0,
                cooldown: float = 0, stop: bool = False, fallback: bool = False):
        if scope not in (None, "group", "c2c", "channel", "direct", "temp"):
            raise ValueError("Invalid command scope")
        if not math.isfinite(priority) or not math.isfinite(cooldown) or cooldown < 0:
            raise ValueError("Invalid command priority or cooldown")
        compiled = re.compile(r"\A" + re.escape(pattern) + r"\Z") if isinstance(pattern, str) else pattern
        if not isinstance(compiled, re.Pattern):
            raise TypeError("Expected string or compiled pattern")

        def register(fn: Callable):
            if self._closed or not callable(fn):
                raise ValueError("Invalid handler or router is closed")
            self._commands.append(_Command(compiled, fn, scope, priority, cooldown, stop, fallback))
            self._commands.sort(key=lambda rule: rule.priority, reverse=True)
            return fn
        return register

    async def _listen(self, event):
        try:
            await self.dispatch(event)
        except Exception:
            self._record("handler_error")

    async def dispatch(self, event: dict[str, Any], *, trace: Callable | None = None) -> bool:
        post = event.get("post_type")
        if self._closed:
            return False
        if post == "official_interaction":
            return await self._button(event)
        if post not in _SCOPES:
            return False
        scope = event.get("scope") or _SCOPES[post]
        text = str(event.get("raw_message") or event.get("alt_message") or event.get("content") or "").strip()
        actor = event.get("user_openid") or (event.get("sender") or {}).get("user_id") or event.get("user_id")
        key = (event.get("self_id"), event.get("protocol_id"), actor)
        for fallback in (False, True):
            matched = False
            for index, rule in enumerate(tuple(self._commands), start=1):
                if self._closed or rule.fallback != fallback:
                    continue
                if rule.scope and rule.scope != scope:
                    if trace:
                        trace(index, "scope")
                    continue
                match = rule.pattern.search(text)
                if not match:
                    if trace:
                        trace(index, "miss")
                    continue
                matched = True
                if rule.cooldown and actor is not None:
                    now = time.monotonic()
                    if rule.cooldowns.get(key, 0) > now:
                        if trace:
                            trace(index, "cooldown")
                        if rule.stop:
                            break
                        continue
                    _remember(rule.cooldowns, key, now + rule.cooldown)
                if trace:
                    trace(index, "fallback" if fallback else "match")
                await _invoke(rule.handler, event, match)
                if rule.stop:
                    break
            if matched:
                return True
        return False

    def close(self):
        self._closed = True
        self.api.off("event", self._listen)
        for timer in self._timers:
            timer.cancel()
        self._timers.clear()
        self._commands.clear()
        self._buttons.clear()
