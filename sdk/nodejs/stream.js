import { SDKError } from './errors.js'

export function c2cReply(event) {
  const official = event?.platform ? event.platform === 'official_bot' : [9, 10].includes(event?.protocol_id)
  return official && (!event.post_type || event.post_type === 'friend_message') &&
    (!event.scope || event.scope === 'c2c') && !event.group_openid && !event.guild_id && !event.channel_id
}

export function suggestions(value) {
  const rows = typeof value === 'string' ? [value] : value
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 3) throw new TypeError('Provide 1 to 3 suggestions')
  return rows.map(row => {
    const text = typeof row === 'string' ? row : row?.text
    if (typeof text !== 'string' || !text.trim() || [...text].length > 20) {
      throw new TypeError('Each suggestion must contain 1 to 20 characters')
    }
    return { text }
  })
}

// Stop waiting even when the producer is blocked. Never resend a frame after cancellation.
async function * readChunks(source, signal, pendingDelay) {
  if (typeof source === 'string') source = [source]
  const iterator = source?.[Symbol.asyncIterator]?.() ?? source?.[Symbol.iterator]?.()
  if (!iterator) throw new TypeError('chunks must be a string, iterable or async iterable')
  let finished = false
  try {
    for (;;) {
      let abort, timer
      const stopped = () => new SDKError('Stream cancelled', { code: 'ABORTED', uncertain: false })
      if (signal?.aborted) throw stopped()
      try {
        const next = iterator.next()
        const read = signal ? Promise.race([next, new Promise((_, reject) => {
          abort = () => reject(stopped())
          signal.addEventListener('abort', abort, { once: true })
          if (signal.aborted) abort()
        })]) : next
        // A stalled generator must not keep the last buffered text waiting.
        const delay = pendingDelay()
        let result = delay == null ? await read : await Promise.race([
          read, new Promise(resolve => { timer = setTimeout(() => resolve(null), delay) })
        ])
        if (result === null) {
          yield null
          result = await read
        }
        if (result.done) { finished = true; return }
        if (typeof result.value !== 'string') throw new TypeError('Each chunk must be a string')
        if (result.value) yield result.value
      } finally {
        clearTimeout(timer)
        if (abort) signal.removeEventListener('abort', abort)
      }
    }
  } finally {
    if (!finished && iterator.return) {
      // Async generators can still be waiting on I/O. Cleanup must not block abort.
      Promise.resolve().then(() => iterator.return()).catch(() => {})
    }
  }
}

export function createStreamReply(call, nextSeq) {
  return async function replyStream(event, chunks, options = {}) {
    if (!c2cReply(event)) throw new TypeError('Streaming requires an official C2C message')
    const target = event.target || event.user_openid
    const msgId = event.msg_id || event.message_id || event.official?.d?.id
    const selfId = event.self_id ?? Number(event.app_id)
    if (!Number.isSafeInteger(selfId) || selfId <= 0 || typeof target !== 'string' || !target ||
        typeof msgId !== 'string' || !msgId) throw new TypeError('C2C reply requires self_id, target and msg_id')
    const { minIntervalMs = 300, contentType = 'text', suggestPrompt, signal, timeoutMs } = options
    if (!['text', 'markdown'].includes(contentType) || !Number.isFinite(minIntervalMs) || minIntervalMs < 0 || minIntervalMs > 2147483647) {
      throw new TypeError('Expected text or markdown and a valid minIntervalMs')
    }
    const interval = Math.max(300, minIntervalMs)
    const prompts = suggestPrompt == null ? null : suggestions(suggestPrompt)
    let text = '', index = 0, seq, streamId, last = 0
    const pending = []
    const send = async state => {
      if (signal?.aborted) throw new SDKError('Stream cancelled', { code: 'ABORTED', uncertain: false })
      text += pending.join('')
      pending.length = 0
      if (!index || prompts) seq = nextSeq(msgId)
      const payload = {
        input_mode: 'replace', input_state: state, index, content_type: contentType,
        content_raw: text, msg_id: msgId, msg_seq: seq
      }
      if (streamId) payload.stream_msg_id = streamId
      if (state === 20) payload.suggest_prompt = prompts
      const result = await call('ob_send_stream_message',
        { self_id: selfId, scope: 'c2c', target, payload }, { signal, timeoutMs })
      if (!index) {
        if (typeof result?.id !== 'string' || !result.id.trim()) {
          throw new SDKError('Missing first stream id', { code: 'MISSING_STREAM_ID', uncertain: true })
        }
        streamId = result.id
      }
      index++
      last = performance.now()
      return result
    }
    const pendingDelay = () => pending.length ? Math.max(0, Math.ceil(interval + last - performance.now())) : null
    for await (const chunk of readChunks(chunks, signal, pendingDelay)) {
      if (chunk === null) { await send(1); continue }
      pending.push(chunk)
      if (!index || performance.now() - last >= interval) await send(1)
    }
    if (!index) return
    if (prompts && pending.length) await send(1)
    return send(prompts ? 20 : 10)
  }
}
