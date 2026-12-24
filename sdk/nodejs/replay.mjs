// Runs a trusted local register(router, api) against a disconnected SDK session.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { Session, validate } from './common.js'
import { PluginRouter } from './router.js'

function eventFor({ text, scope, protocol_id: protocol = 9 }) {
  if (!['group', 'temp', 'channel', 'direct', 'c2c'].includes(scope) || !Number.isInteger(protocol) ||
      typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > 8192) throw new Error('Invalid replay case')
  const platform = [9, 10].includes(protocol) ? 'official_bot' : protocol === 2 ? 'linux' : 'android'
  if (![0, 1, 2, 7, 8, 9, 10].includes(protocol) ||
      (platform === 'official_bot' ? scope === 'temp' : ['channel','direct'].includes(scope))) throw new Error('Unsupported replay scope or protocol')
  const event = {
    post_type: scope === 'temp' ? 'group_temp_message' : scope === 'group' ? 'group_message' : 'friend_message',
    scope, platform, protocol_id: protocol, self_id: 10001, user_id: 10002, sender: { user_id: 10002 },
    message_id: 'mock-message', raw_message: text, content: text,
    message: [{ type: 'text', data: { text } }]
  }
  if (scope === 'group' || scope === 'temp') event.group_id = 10003
  if (platform === 'official_bot') {
    event.user_openid = 'mock-user'
    const key = { group: 'group_openid', channel: 'channel_id', direct: 'guild_id' }[scope]
    if (key) event[key] = 'mock-' + scope
  }
  return event
}

export async function replay(register, sample) {
  const event = eventFor(sample)
  const api = new Session('ws')
  const calls = [], trace = []
  const result = { matched: false, passed: false, error: '', calls, trace }
  const router = new PluginRouter(api, 'replay')
  api.call = async (action, params = {}) => {
    params = validate(action, params, 'ws')
    const parts = params.message
    const reply = String(params.payload?.content ?? params.payload?.content_raw ?? params.payload?.markdown?.content ??
      (Array.isArray(parts) ? parts.map(p => p?.data?.text || '').join('') : typeof parts === 'string' ? parts : ''))
    if (calls.length >= 32 || Buffer.byteLength(reply) > 8192 || String(action).length > 128) throw new Error('Replay limit exceeded')
    calls.push({ action: String(action), reply })
    return { id: 'mock-' + calls.length, message_id: 'mock-' + calls.length }
  }
  try {
    await register(router, api)
    result.matched = await router.dispatch(event, (rule, status) => {
      if (trace.length < 256) trace.push({ rule, status })
    })
    result.passed = result.matched && (sample.expected == null || calls.some(c => c.reply === sample.expected))
  } catch (err) {
    result.matched = trace.some(t => ['match', 'fallback'].includes(t.status))
    result.error = String(err?.message || err || 'Handler error').slice(0, 120)
  } finally { router.close() }
  return result
}

async function packageDigest(path) {
  if (!/\.(zip|tar\.gz|tgz)$/i.test(path)) throw new Error('Expected .zip, .tar.gz or .tgz package')
  const file = await stat(path)
  if (!file.isFile() || file.size < 1 || file.size > 512 * 1024 * 1024) {
    throw new Error('Expected a non-empty package up to 512 MiB')
  }
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length
    if (bytes > file.size) throw new Error('Package changed while reading')
    hash.update(chunk)
  }
  if (bytes !== file.size) throw new Error('Incomplete package')
  return hash.digest('hex')
}

async function run(args) {
  const [file, source, origin, flag, archive] = args
  const online = source === '--connect'
  if (!source || (online ? !(args.length === 3 || (args.length === 5 && flag === '--package' && archive)) : args.length !== 2)) {
    throw new Error('Usage: node replay.mjs plugin.mjs case.json | --connect https://host [--package plugin.zip]')
  }
  const packagePath = archive && resolve(archive)
  const digest = packagePath && await packageDigest(packagePath)
  let sample, send
  if (online) {
    const url = new URL(origin)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) throw new Error('Use HTTPS or loopback')
    let key = process.env.MENGKA_REPLAY_TOKEN
    delete process.env.MENGKA_REPLAY_TOKEN
    if (!key) {
      const prompt = createInterface({ input: process.stdin, output: process.stdout, terminal: false })
      try { key = (await prompt.question('Replay token: ')).trim() } finally { prompt.close() }
    }
    if (!/^mkr_[a-zA-Z0-9_-]{43}$/.test(key)) throw new Error('Invalid replay token')
    send = async (step, data) => {
      const body = JSON.stringify(data)
      if (Buffer.byteLength(body) > 65536) throw new Error('Report too large for console')
      const r = await fetch(url.origin + '/api/v1/replay/' + step, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body })
      if (!r.ok) throw new Error('Replay ' + step + ' failed (HTTP ' + r.status + ')')
      return r
    }
    sample = await (await send('claim', digest ? { package_sha256: digest } : {})).json()
  } else sample = JSON.parse(await readFile(source, 'utf8'))
  let result
  try {
    const mod = await import(pathToFileURL(file))
    result = await replay(mod.register, sample)
  } catch (error) {
    result = { matched: false, passed: false, trace: [], calls: [], error: String(error).slice(0,120) }
  }
  let packageError = ''
  if (packagePath) {
    try {
      if (await packageDigest(packagePath) !== digest) packageError = '插件包已变更，请重新回放'
    } catch { packageError = '无法重新读取插件包，请检查文件后重新回放' }
    if (packageError) result = { ...result, passed: false, error: packageError }
  }
  console.log(JSON.stringify(result, null, 2))
  if (send) {
    let report = { ...result, error: packageError || (result.error ? '插件执行异常，请查看本机终端' : '') }
    if (Buffer.byteLength(JSON.stringify({ report })) > 65536) {
      report = { matched: result.matched, passed: false, calls: [], trace: [], error: packageError || '报告超过 64 KiB，请查看本机终端' }
      process.exitCode = 1
    }
    await send('finish', { report })
  }
  if (!result.passed) process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run(process.argv.slice(2))
}
