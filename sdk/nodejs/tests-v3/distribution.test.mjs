import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { publicFiles } from '../scripts/public-files.mjs'
import { API_ACTIONS } from '../index.js'
import { API_CONTRACTS } from '../contracts.js'

test('standalone public distribution explicitly includes lock/types but excludes private and legacy files', () => {
  assert.equal(new Set(publicFiles).size, publicFiles.length)
  for (const path of publicFiles) { assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path); assert.doesNotMatch(path, /framework-reference|SOURCE\.json|\.git|node_modules|private|^docs\//) }
  assert.ok(publicFiles.includes('package-lock.json')); assert.ok(publicFiles.includes('events.d.ts'))
  assert.ok(publicFiles.includes('tests-v3/removed-actions.test.mjs')); assert.ok(publicFiles.includes('tests-v3/types.mts'))
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)))
  assert.equal(lock.version, pkg.version); assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(pkg.private, true, 'publishing remains gated until joint acceptance')
  assert.match(readFileSync(new URL('../README.md', import.meta.url), 'utf8'), /`login_account`.*Linux.*未保存密码.*登录二维码.*自身扫码登录权益/)
})
test('SDK generated contract and retirement metadata are consistent in the standalone distribution', () => {
  const source = JSON.parse(readFileSync(new URL('../contract-source.json', import.meta.url)))
  const policyBytes = readFileSync(new URL('../public-api-policy.json', import.meta.url))
  const policy = JSON.parse(policyBytes)
  assert.equal(source.policySHA256, createHash('sha256').update(policyBytes).digest('hex'))
  assert.equal(source.actionCount, API_ACTIONS.length)
  assert.deepEqual(API_CONTRACTS.get_qq_level_active_days.params.map(p => p.name), ['self_id', 'protocol_id'])
  assert.deepEqual(API_CONTRACTS.get_friend_vip_info.params.map(p => [p.name, p.required, p.type]), [
    ['self_id', true, 'number'], ['protocol_id', true, 'number'], ['user_id', true, 'number']
  ])
  const mode = API_CONTRACTS.execute_level_tasks.params.find(p => p.name === 'mode')
  assert.equal(mode.required, false)
  assert.match(mode.description, /first.*makeup/)
  assert.match(source.sha256, /^[a-f0-9]{64}$/); assert.match(source.managedSHA256, /^[a-f0-9]{64}$/)
  assert.deepEqual(API_ACTIONS.filter(x => API_CONTRACTS[x].removed).sort(), policy.removedActions.slice().sort())
  assert.equal(API_CONTRACTS.qqpet_operation.removed, true)
  assert.equal(API_CONTRACTS.qqpet_operation.allowedOperations, undefined)
  assert.deepEqual(API_ACTIONS.filter(x => API_CONTRACTS[x].transport === 'ipc').sort(), ['get_account_delegation', 'release_account_delegation', 'set_account_delegation'])
  for (const action of ['get_qq_classic_farm_code']) {
    assert.match(API_CONTRACTS[action].usageConditions, /不额外限制 QQ 等级/)
    assert.doesNotMatch(API_CONTRACTS[action].usageConditions, /48|16/)
    assert.ok(!API_CONTRACTS[action].removed)
  }
  for (const action of [
    'send_packet', 'get_level_tasks', 'execute_level_tasks', 'level_task_management', 'scan_qr', 'auth_qr',
    'get_group_red_packets', 'get_red_packet_info', 'grab_group_voice_red_packet', 'grab_red_packet', 'upload_red_packet_voice'
  ]) {
    assert.match(API_CONTRACTS[action].usageConditions, /Free 至少需要 64 级，Plus 至少需要 32 级，Pro 不设 QQ 等级门槛/, action)
  }
  for (const action of ["get_login_qr", "query_login_qr", "login_account", "get_security_verify_qr", "query_security_verify_qr", "ntlogin_get_security_verify_qr", "ntlogin_query_security_verify_qr"]) {
    assert.match(API_CONTRACTS[action].usageConditions, /Free.*不可调用.*Plus \/ Pro.*不设 QQ 等级前置条件/)
    assert.match(API_CONTRACTS[action].usageConditions, /VM 实时权益检查/)
    assert.doesNotMatch(API_CONTRACTS[action].usageConditions, /10[–—~-]100\s*ms|增加.*延迟|随机延迟/)
    assert.doesNotMatch(API_CONTRACTS[action].usageConditions, /至少需要 32|Plus 可在框架账号页/)
  }
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.doesNotMatch(readme, /10[–—~-]100\s*ms|增加.*延迟|随机延迟/)
  assert.match(readme, /自框架 3\.0\.7 起.*不额外限制 QQ 等级/)
  assert.match(readme, /Windows.*amd64 PE.*不需要 Docker/)
  assert.match(readme, /Linux.*Docker.*linux\/amd64.*linux\/arm64/)
  assert.match(readme, /设备指纹由框架自动生成和维护/)
  assert.equal(API_CONTRACTS.add_account.params.some(param => param.name === 'device_profile_id'), false)
  assert.equal(API_CONTRACTS.update_account.params.some(param => param.name === 'device_profile_id'), false)
  assert.equal(API_CONTRACTS.set_account_delegation.params.find(param => param.name === 'device_profile_id')?.required, true)
})

