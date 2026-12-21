// The registry is shared by routers in this process, never by unrelated user event listeners.
const claims = new Map()
const identifier = /^[A-Za-z0-9_.-]{1,64}$/
const scopes = { group_message: 'group', friend_message: 'c2c', group_temp_message: 'temp' }

function remember(cache, key, expires) {
  cache.delete(key)
  cache.set(key, expires)
  if (cache.size > 4096) cache.delete(cache.keys().next().value)
}

function checkId(value) {
  if (typeof value !== 'string' || !identifier.test(value)) throw new TypeError('Invalid button namespace or action')
  return value
}

export class PluginRouter {
  constructor(api, namespace, { ackTimeoutMs = 2000, onRecord } = {}) {
    this.api = api.api ?? api
    this.namespace = checkId(namespace)
    if (!Number.isSafeInteger(ackTimeoutMs) || ackTimeoutMs <= 0 || ackTimeoutMs > 2147483647) throw new TypeError('Invalid ackTimeoutMs')
    this.ackTimeoutMs = ackTimeoutMs
    this.onRecord = onRecord
    this.records = []
    this.commands = []
    this.buttons = new Map()
    this.timers = new Set()
    this.closed = false
    this.listener = event => this.dispatch(event).catch(() => this.record('handler_error'))
    this.api.on('event', this.listener)
  }

  record(status, interactionId, code) {
    const row = { status, time: Date.now(), interactionId, code }
    this.records.push(row)
    if (this.records.length > 100) this.records.shift()
    if (status === 'timeout' && !this.onRecord) console.warn('[Mengka] Button acknowledgement timed out:', this.namespace)
    try { this.onRecord?.(row) } catch { /* Diagnostics must not change routing. */ }
  }

  buttonData(action) { return 'mk:' + this.namespace + ':' + checkId(action) }

  onButton(action, handler) {
    const key = this.buttonData(action)
    if (this.closed || typeof handler !== 'function' || this.buttons.has(key)) throw new TypeError('Invalid or duplicate button handler')
    this.buttons.set(key, handler)
    return () => { if (this.buttons.get(key) === handler) this.buttons.delete(key) }
  }

  async dispatchButton(event) {
    const data = event.interaction_data
    const handler = this.buttons.get(data?.resolved?.button_data ?? data?.button_data)
    const id = event.interaction_id
    if (!handler || typeof id !== 'string' || !id || !Number.isSafeInteger(event.self_id) || event.self_id < 1) return false
    const key = event.self_id + ':' + id
    const now = performance.now()
    if (claims.get(key) > now) { this.record('duplicate', id); return false }
    remember(claims, key, now + 300000)
    this.record('claimed', id)
    let pending = true
    const finish = () => { pending = false; clearTimeout(timer); this.timers.delete(timer) }
    const expire = () => { if (pending) { finish(); this.record('timeout', id) } }
    const timer = setTimeout(expire, this.ackTimeoutMs)
    this.timers.add(timer)
    const ackOnce = async (code = 0) => {
      if (!Number.isInteger(code) || code < 0 || code > 5) throw new TypeError('Invalid callback code')
      const remaining = Math.ceil(now + this.ackTimeoutMs - performance.now())
      if (remaining <= 0) expire()
      if (!pending || this.closed) return false
      finish()
      try {
        await this.api.call('ob_ack_interaction', { self_id: event.self_id, interaction_id: id, code }, { timeoutMs: remaining })
        this.record('acknowledged', id, code)
        return true
      } catch (error) {
        this.record(error.code === 'TIMEOUT' ? 'timeout' : error.uncertain ? 'unknown' : 'failed', id, code)
        throw error
      }
    }
    await handler(event, ackOnce)
    return true
  }

  command(pattern, handler, { scope, priority = 0, cooldownMs = 0, stop = false, fallback = false } = {}) {
    if (this.closed || (typeof pattern !== 'string' && !(pattern instanceof RegExp)) || typeof handler !== 'function' ||
        (scope !== undefined && !['group', 'c2c', 'temp', 'channel', 'direct'].includes(scope)) ||
        !Number.isFinite(priority) || !Number.isFinite(cooldownMs) || cooldownMs < 0) throw new TypeError('Invalid command')
    const rule = { pattern, handler, scope, priority, cooldownMs, stop, fallback, cooldowns: new Map() }
    this.commands.push(rule)
    this.commands.sort((a, b) => b.priority - a.priority)
    return () => { this.commands = this.commands.filter(item => item !== rule) }
  }

  async dispatch(event, trace) {
    if (this.closed) return false
    if (event.post_type === 'official_interaction') return this.dispatchButton(event)
    if (!Object.hasOwn(scopes, event.post_type)) return false
    const scope = event.scope || scopes[event.post_type]
    const text = String(event.raw_message || event.alt_message || event.content || '').trim()
    const actor = event.user_openid || event.sender?.user_id || event.user_id
    const key = JSON.stringify([event.self_id, event.protocol_id, actor])
    for (const fallback of [false, true]) {
      let matched = false
      for (const [index, rule] of this.commands.entries()) {
        if (this.closed || rule.fallback !== fallback) continue
        if (rule.scope && rule.scope !== scope) { trace?.(index + 1, 'scope'); continue }
        const { pattern, cooldowns } = rule
        if (pattern instanceof RegExp) pattern.lastIndex = 0
        const match = typeof pattern === 'string' ? (text === pattern && [text]) : pattern.exec(text)
        if (!match) { trace?.(index + 1, 'miss'); continue }
        matched = true
        if (rule.cooldownMs && actor != null) {
          const now = performance.now()
          if (cooldowns.get(key) > now) {
            trace?.(index + 1, 'cooldown')
            if (rule.stop) break
            continue
          }
          remember(cooldowns, key, now + rule.cooldownMs)
        }
        trace?.(index + 1, fallback ? 'fallback' : 'match')
        await rule.handler(event, match)
        if (rule.stop) break
      }
      if (matched) return true
    }
    return false
  }

  close() {
    this.closed = true
    this.api.off('event', this.listener)
    for (const timer of this.timers) clearTimeout(timer)
    this.timers.clear()
    this.commands.length = 0
    this.buttons.clear()
  }
}
