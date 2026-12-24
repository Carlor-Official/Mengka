import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { PluginRouter, SDKError, createNativePlugin } from '../index.js'
import { Session } from '../common.js'
import { watchPlugin } from '../dev.mjs'
import { API_CONTRACTS } from '../contracts.js'

const dm = {
  platform: 'official_bot', protocol_id: 9, self_id: 102000001, post_type: 'friend_message',
  scope: 'c2c', user_openid: 'USER_OPENID', message_id: 'SOURCE_MSG_ID', raw_message: '/help'
}
function fixture() {
  const api = new Session('ws')
  const calls = []
  api.call = async (action, params) => {
    assert.ok(API_CONTRACTS[action], action)
    calls.push({ action, ...params })
    return { id: 'id' + calls.length }
  }
  return { api, calls }
}

test('ordinary friend replies use the public action and preserve protocol zero', async () => {
  const { api, calls } = fixture()
  await api.reply({ post_type: 'friend_message', platform: 'android', self_id: 123, protocol_id: 0, sender: { user_id: 456 } }, 'pong')
  assert.deepEqual(calls, [{ action: 'send_friend_msg', self_id: 123, protocol_id: 0, user_id: 456,
    message: [{ type: 'text', data: { text: 'pong' } }] }])
  assert.throws(
    () => api.reply({ post_type: 'group_temp_message', platform: 'android', self_id: 123, protocol_id: 0, group_id: 789, sender: { user_id: 456 } }, 'pong'),
    err => err instanceof SDKError && err.code === 'API_REMOVED' && /群临时会话主动回复接口已停用/.test(err.message)
  )
  assert.equal(calls.length, 1)
})

test('C2C replyStream uses the first result ID, ordered full text and one sequence', async () => {
  const { api, calls } = fixture()
  const chunks = async function * () {
    yield '你好'; yield ''; yield '，世界'
    await wait(400)
    assert.equal(calls.length, 2, 'trailing text must flush even if the producer stalls')
  }
  assert.deepEqual(await api.replyStream(dm, chunks()), { id: 'id3' })
  const common = { input_mode: 'replace', content_type: 'text', msg_id: dm.message_id, msg_seq: 1 }
  assert.deepEqual(calls, ['你好', '你好，世界', '你好，世界'].map((text, index) => ({
    action: 'ob_send_stream_message', self_id: dm.self_id, scope: 'c2c', target: dm.user_openid,
    payload: { ...common, input_state: index === 2 ? 10 : 1, index, content_raw: text,
      ...(index ? { stream_msg_id: 'id1' } : {}) }
  })))
  await api.replyStream(dm, '', {})
  await api.reply(dm, 'more', { suggestPrompt: ['查看'] })
  assert.equal(calls[3].payload.msg_seq, 2)
  assert.deepEqual(calls[3].payload.suggest_prompt, [{ text: '查看' }])
})

test('C2C suggestions only accompany supported replies and the final stream frame', async () => {
  const { api, calls } = fixture()
  await api.replyStream({ ...dm, protocol_id: 10 }, ['a', 'b', 'c'], {
    minIntervalMs: 60000, contentType: 'markdown', suggestPrompt: ['继续', { text: '返回' }]
  })
  assert.deepEqual(calls.map(({ payload: p }) => [p.index, p.msg_seq, p.input_state, p.content_raw]),
    [[0, 1, 1, 'a'], [1, 2, 1, 'abc'], [2, 3, 20, 'abc']])
  assert.ok(calls.slice(0, 2).every(row => !row.payload.suggest_prompt))
  assert.deepEqual(calls[2].payload.suggest_prompt, [{ text: '继续' }, { text: '返回' }])
  for (const bad of [{ ...dm, scope: 'group' }, { ...dm, platform: 'android' }, { ...dm, scope: 'direct' }]) {
    await assert.rejects(api.replyStream(bad, 'no'), /C2C/)
    assert.throws(() => api.reply(bad, 'no', { suggestPrompt: ['x'] }), /C2C/)
  }
  for (const bad of [[], ['x', 'x', 'x', 'x'], [' '], ['🥳'.repeat(21)]]) {
    await assert.rejects(api.replyStream(dm, 'no', { suggestPrompt: bad }), /suggestion/)
  }
  assert.throws(() => api.reply(dm, { msg_type: 7 }, { suggestPrompt: ['x'] }), /text or markdown/)
  assert.equal(calls.length, 3)
})

test('no retry or extra end frame after cancellation, missing ID, failed or uncertain sends', async () => {
  const { api, calls } = fixture()
  const controller = new AbortController()
  async function * chunks() {
    yield 'first'
    controller.abort()
    yield 'late'
  }
  await assert.rejects(api.replyStream(dm, chunks(), { signal: controller.signal }), { code: 'ABORTED' })
  assert.equal(calls.length, 1)
  const duringRead = new AbortController()
  async function * stalled() {
    yield 'a'
    setImmediate(() => duringRead.abort())
    await new Promise(() => {})
  }
  await assert.rejects(api.replyStream(dm, stalled(), { signal: duringRead.signal }), { code: 'ABORTED' })
  assert.equal(calls.length, 2)
  api.call = async () => ({})
  await assert.rejects(api.replyStream(dm, 'hello'), { code: 'MISSING_STREAM_ID', uncertain: true })
  const connection = new Session('ws')
  connection.ready = true
  let attempts = 0
  connection.sender = () => { attempts++ }
  await assert.rejects(connection.replyStream(dm, 'hello', { timeoutMs: 10 }), { code: 'TIMEOUT', uncertain: true })
  assert.equal(attempts, 1)
  assert.equal(connection.pending.size, 0)
  const ipc = createNativePlugin({ pluginId: 'demo.sdk', version: '1.0.0', actions: ['ob_send_message'] })
  await assert.rejects(ipc.replyStream(dm, 'hello'), /not declared/)
})

test('commands respect scope, priority, stop, regex captures, cooldown, fallback and old listeners', async () => {
  const { api } = fixture()
  const router = new PluginRouter(api, 'demo.cmd')
  const seen = []
  api.on('friend_message', () => seen.push('legacy'))
  router.command('/help', () => seen.push('low'))
  router.command(/^\/(help)$/, (_, match) => seen.push(match[1]), { scope: 'c2c', priority: 10, stop: true, cooldownMs: 60000 })
  router.command(/.*/, () => seen.push('fallback'), { priority: 100, fallback: true })
  await router.dispatch(dm)
  await router.dispatch(dm)
  await router.dispatch({ ...dm, self_id: 123 })
  await router.dispatch({ ...dm, scope: 'group', post_type: 'group_message' })
  await router.dispatch({ ...dm, raw_message: '?' })
  await router.dispatch({ post_type: 'message_sent', raw_message: '/help' })
  router.close()
  api.receive({ type: 'event', data: dm })
  assert.equal(api.listenerCount('event'), 0)
  assert.deepEqual(seen, ['help', 'help', 'low', 'fallback', 'legacy'])
})

test('namespaced callbacks acknowledge once across routers and ignore late and legacy clicks', async () => {
  const { api, calls } = fixture()
  const records = []
  const a = new PluginRouter(api, 'demo.a', { ackTimeoutMs: 50, onRecord: r => records.push(r.status) })
  const b = new PluginRouter(api, 'demo.b')
  let other = 0
  b.onButton('ok', () => { other++ })
  const click = {
    post_type: 'official_interaction', self_id: dm.self_id, interaction_id: 'iid-test',
    interaction_data: { resolved: { button_data: a.buttonData('ok') } }
  }
  let acknowledgements
  a.onButton('ok', async (_, ack) => { acknowledgements = await Promise.all([ack(0), ack(1)]) })
  api.receive({ type: 'event', data: click })
  api.receive({ type: 'event', data: click })
  await wait(0)
  assert.deepEqual(acknowledgements, [true, false])
  assert.deepEqual(calls, [{ action: 'ob_ack_interaction', self_id: dm.self_id, interaction_id: 'iid-test', code: 0 }])
  assert.equal(other, 0)
  assert.ok(records.includes('duplicate'))
  assert.equal(await a.dispatch({ ...click, interaction_data: { button_data: 'ok' } }), false)
  let late
  a.onButton('slow', (_, ack) => { late = ack })
  await a.dispatch({ ...click, interaction_id: 'iid-slow', interaction_data: { button_data: a.buttonData('slow') } })
  await wait(70)
  assert.equal(await late(), false)
  assert.equal(records.at(-1), 'timeout')
  let attempts = 0
  api.call = async () => { attempts++; throw new SDKError('unknown', { uncertain: true }) }
  await assert.rejects(a.dispatch({ ...click, interaction_id: 'iid-error' }), /unknown/)
  assert.equal(await a.dispatch({ ...click, interaction_id: 'iid-error' }), false)
  assert.equal(attempts, 1)
  assert.ok(records.includes('unknown'))
  a.close()
  b.close()
})

test('watch mode restarts only the edited external plugin and releases the previous child', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mengka-node-watch-'))
  const control = new AbortController()
  const entries = []
  const watchers = []
  const read = async i => (await readFile(join(root, String(i), 'pids'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean)
  const started = async (i, count) => {
    for (let j = 0; j < 200; j++) { if ((await read(i)).length >= count) return; await wait(25) }
    assert.fail('watch child did not start')
  }
  try {
    for (const i of [0, 1]) {
      const dir = join(root, String(i))
      await mkdir(dir)
      entries[i] = join(dir, 'index.mjs')
      await writeFile(entries[i], "import {appendFileSync} from 'node:fs'\nappendFileSync('pids', process.pid+'\\n'); setInterval(()=>{},5000)")
      watchers.push(watchPlugin(entries[i], [], { signal: control.signal, interval: 30 }))
    }
    await Promise.all([started(0, 1), started(1, 1)])
    await writeFile(join(root, '0', 'handler.js'), 'export const version = 2')
    await started(0, 2)
    const pids = await read(0)
    assert.equal(pids.length, 2)
    assert.equal((await read(1)).length, 1)
    assert.throws(() => process.kill(Number(pids[0]), 0), { code: 'ESRCH' })
  } finally {
    control.abort()
    await Promise.all(watchers)
    await rm(root, { recursive: true, force: true })
  }
})
