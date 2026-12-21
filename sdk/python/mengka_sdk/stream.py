from __future__ import annotations

import asyncio
import math
from collections.abc import AsyncIterable, Iterable
from typing import Any

from .errors import SDKError


def c2c_reply(event: dict[str, Any]) -> bool:
    official = (event["platform"] == "official_bot" if event.get("platform")
                else event.get("protocol_id") in (9, 10))
    return (official and event.get("post_type", "friend_message") == "friend_message"
            and event.get("scope", "c2c") == "c2c"
            and not any(event.get(k) for k in ("group_openid", "channel_id", "guild_id")))


def suggestions(value: Any) -> list[dict[str, str]]:
    rows = [value] if isinstance(value, str) else value
    if not isinstance(rows, (list, tuple)) or not 1 <= len(rows) <= 3:
        raise ValueError("Provide 1 to 3 suggestions")
    result = []
    for row in rows:
        text = row.get("text") if isinstance(row, dict) else row
        if not isinstance(text, str) or not text.strip() or len(text) > 20:
            raise ValueError("Each suggestion must contain 1 to 20 characters")
        result.append({"text": text})
    return result


async def _parts(chunks: Iterable[str] | AsyncIterable[str]):
    if isinstance(chunks, str):
        yield chunks
    elif isinstance(chunks, AsyncIterable):
        async for chunk in chunks:
            yield chunk
    else:
        for chunk in chunks:
            yield chunk


class StreamReplies:
    async def reply_stream(
        self,
        event: dict[str, Any],
        chunks: Iterable[str] | AsyncIterable[str],
        *,
        content_type: str = "text",
        min_interval: float = 0.3,
        suggest_prompt: str | list[str | dict[str, str]] | None = None,
        timeout: float = 30.0,
    ) -> Any:
        """Send ordered full-text frames. Stop on cancellation, failure or unknown delivery."""
        if not c2c_reply(event):
            raise ValueError("Streaming requires an official C2C message")
        target = event.get("target") or event.get("user_openid")
        msg_id = event.get("msg_id") or event.get("message_id") or (event.get("official") or {}).get("d", {}).get("id")
        self_id = event.get("self_id")
        if self_id is None and str(event.get("app_id", "")).isdecimal():
            self_id = int(event["app_id"])
        if (type(self_id) is not int or self_id <= 0 or not isinstance(target, str) or not target
                or not isinstance(msg_id, str) or not msg_id):
            raise ValueError("C2C reply requires self_id, target and msg_id")
        if (content_type not in ("text", "markdown") or not math.isfinite(min_interval)
                or min_interval < 0 or not math.isfinite(timeout) or timeout <= 0):
            raise ValueError("Expected text or markdown, a non-negative min_interval and a positive timeout")
        prompts = suggestions(suggest_prompt) if suggest_prompt is not None else None
        interval = max(0.3, min_interval)
        loop = asyncio.get_running_loop()
        pending: list[str] = []
        text = stream_id = ""
        index = seq = 0
        last = 0.0

        async def send(state: int):
            nonlocal text, stream_id, index, seq, last
            text += "".join(pending)
            pending.clear()
            if not index or prompts:
                seq = self._reply_seq.next_seq(msg_id)
            payload: dict[str, Any] = {
                "input_mode": "replace", "input_state": state, "index": index,
                "content_type": content_type, "content_raw": text, "msg_id": msg_id, "msg_seq": seq,
            }
            if stream_id:
                payload["stream_msg_id"] = stream_id
            if state == 20:
                payload["suggest_prompt"] = prompts
            result = await self.call("ob_send_stream_message", {
                "self_id": self_id, "scope": "c2c", "target": target, "payload": payload,
            }, timeout=timeout)
            if index == 0:
                first_id = result.get("id") if isinstance(result, dict) else None
                if not isinstance(first_id, str) or not first_id.strip():
                    raise SDKError("Missing first stream id", code="MISSING_STREAM_ID", uncertain=True)
                stream_id = first_id
            index += 1
            last = loop.time()
            return result

        parts = _parts(chunks)
        try:
            while True:
                try:
                    if pending:
                        read = asyncio.create_task(anext(parts))
                        try:
                            done, _ = await asyncio.wait({read}, timeout=max(0, last + interval - loop.time()))
                            if not done:
                                await send(1)
                            chunk = await read
                        finally:
                            if not read.done():
                                read.cancel()
                                await asyncio.gather(read, return_exceptions=True)
                            elif not read.cancelled():
                                # A failed delayed write can coincide with iterator exhaustion.
                                read.exception()
                    else:
                        chunk = await anext(parts)
                except StopAsyncIteration:
                    break
                if not isinstance(chunk, str):
                    raise TypeError("Each chunk must be a string")
                if not chunk:
                    continue
                pending.append(chunk)
                if not index or loop.time() - last >= interval:
                    await send(1)
        finally:
            await parts.aclose()
        if not index:
            return None
        if prompts and pending:
            await send(1)
        return await send(20 if prompts else 10)
