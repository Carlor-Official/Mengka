import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, rmdirSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { replay } from '../replay.mjs'
import { register } from '../examples-v3/replay.mjs'

const sample = { scope: 'group', text: '签到', expected: '签到成功', protocol_id: 9 }
test('rejects incompatible protocols and does not simulate removed actions as success', async () => {
  await assert.rejects(replay(register, { ...sample, scope: 'temp' }), /Unsupported/)
  await assert.rejects(replay(register, { ...sample, protocol_id: 0, scope: 'channel' }), /Unsupported/)
  for (const disabledProtocol of [3, 4]) {
    await assert.rejects(replay(register, { ...sample, protocol_id: disabledProtocol }), /Unsupported/)
  }
  const r = await replay((router,api) => router.command('签到', () => api.call('get_node_list', {})), sample)
  assert.equal(r.passed, false)
  assert.ok(r.error)
})
test('offline replay uses SDK replies and fresh router, without a live account', async () => {
  for (const protocol_id of [0, 2, 9, 10]) {
    const r = await replay(register, { ...sample, protocol_id })
    assert.equal(r.passed, true)
    assert.deepEqual(r.calls, [{ action: protocol_id >= 9 ? 'ob_send_message' : 'send_group_msg', reply: sample.expected }])
    assert.deepEqual(r.trace, [{ rule: 1, status: 'match' }])
  }
})
test('replay explains a miss, mismatch and thrown handler', async () => {
  assert.equal((await replay(register, { ...sample, scope: 'c2c' })).trace[0].status, 'scope')
  assert.equal((await replay(register, { ...sample, text: 'ping' })).trace[0].status, 'miss')
  assert.equal((await replay(register, { ...sample, expected: 'wrong' })).passed, false)
  const r = await replay(router => router.command('签到', () => { throw new Error('broken') }), sample)
  assert.equal(r.error, 'broken')
  assert.equal(r.matched, true)
  assert.equal(r.passed, false)
})

test('CLI binds only a local digest and always finishes failed if the package changes', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'mengka-replay-'))
  const archive = join(dir, 'demo plugin.tar.gz')
  const data = Buffer.alloc(1024 * 1024 + 1, 17)
  const digest = createHash('sha256').update(data).digest('hex')
  const claims = [], reports = []
  let change = () => {}
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    if (req.url === '/api/v1/replay/claim') {
      claims.push(JSON.parse(body))
      change()
      res.end(JSON.stringify(sample))
    } else if (req.url === '/api/v1/replay/finish') {
      reports.push(JSON.parse(body).report)
      res.writeHead(204).end()
    } else res.writeHead(404).end()
  })
  t.after(() => {
    server.close()
    rmSync(archive, { force: true })
    rmdirSync(dir)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const run = (...extra) => promisify(execFile)(process.execPath, [
    'replay.mjs', 'examples-v3/replay.mjs', '--connect', 'http://127.0.0.1:' + server.address().port, ...extra
  ], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, MENGKA_REPLAY_TOKEN: 'mkr_' + 'a'.repeat(43) }, timeout: 15000 })

  await run()
  assert.deepEqual(claims, [{}])
  assert.equal(reports.at(-1).passed, true)
  writeFileSync(archive, '')
  await assert.rejects(run('--package', archive))
  truncateSync(archive, 512 * 1024 * 1024 + 1)
  await assert.rejects(run('--package', archive))
  await assert.rejects(run('--package', 'invalid.exe'))
  await assert.rejects(run('--package'))
  assert.equal(claims.length, 1)
  writeFileSync(archive, data)
  await run('--package', archive)
  assert.deepEqual(claims.at(-1), { package_sha256: digest })
  assert.equal(reports.at(-1).passed, true)
  change = () => writeFileSync(archive, Buffer.alloc(data.length, 18))
  await assert.rejects(run('--package', archive))
  assert.equal(reports.at(-1).passed, false)
  assert.match(reports.at(-1).error, /插件包已变更/)
  change = () => rmSync(archive)
  await assert.rejects(run('--package', archive))
  assert.equal(reports.length, 4)
  assert.equal(reports.at(-1).passed, false)
  assert.match(reports.at(-1).error, /无法重新读取插件包/)
})
