import { createAPI, createHTTPAPI, createNativePlugin, PluginRouter, type FrameworkEvent } from '../index.js'
const api = createAPI({ url: 'ws://localhost:3001', token: 'test', name: 'test', version: '1.0.0', author: 'test' })
void api.get_bot_list({})
void api.get_bot_info({ self_id: 10001, protocol_id: 0 })
const friend = { self_id: 10001, protocol_id: 0, user_id: 10002 }
api.get_friend_vip_info(friend).then(result => {
  const type: 0 | 1 | 2 | 3 = result.vip_type
  const level: number = result.vip_level
  if (result.vip_type === 2) { const name: '超级会员' = result.vip_name; void name }
  void type; void level
})
void api.call('get_friend_vip_info', friend).then(result => result.vip_name)
// @ts-expect-error the friend ID is required independently of self_id
void api.get_friend_vip_info({ self_id: 10001, protocol_id: 0 })
// @ts-expect-error the protocol ID must be explicit
void api.call('get_friend_vip_info', { self_id: 10001, user_id: 10002 })
void api.ntlogin_retry_security_verify({ self_id: 10001, protocol_id: 0 })
api.open_account_security_access({ self_id: 10001, protocol_id: 0, type: 'getToken' }).then(result => {
  if ('token' in result) {
    const expiresAt: number | string = result.expiresAt
    // @ts-expect-error new Linux expiry cannot be assumed numeric
    const numericExpiry: number = result.expiresAt
    void expiresAt; void numericExpiry
  } else { const failed: 'failed' = result.next; void failed }
})
api.call('open_account_security_access', { self_id: 10001, protocol_id: 0, type: 'getToken' }).then(result => {
  if ('token' in result) { const token: string = result.token; void token }
})
void api.set_group_msg_reaction({ self_id: 10001, protocol_id: 0, group_id: 12345, msg_seq: 123, emoji_id: '76', is_add: false, emoji_type: null })
// @ts-expect-error native sequence reaction requires explicit add/remove
void api.set_group_msg_reaction({ self_id: 10001, protocol_id: 0, group_id: 12345, msg_seq: 123, emoji_id: '76' })
// @ts-expect-error nullable numeric type does not accept string
void api.set_group_msg_reaction({ self_id: 10001, protocol_id: 0, group_id: 12345, msg_seq: 123, emoji_id: '76', is_add: false, emoji_type: '1' })
// @ts-expect-error legacy positional arguments are intentionally unsupported
void api.get_bot_info(10001)
// @ts-expect-error explicit protocol ID required
void api.get_bot_info({ self_id: 10001 })
const http = createHTTPAPI({ url: 'http://localhost:3001', token: 'test' })
void http.get_bot_list({})
const ipc = createNativePlugin({ pluginId: 'example.test', version: '1.0.0', actions: ['get_account_delegation'] })
void ipc.api.get_account_delegation({ receipt: 'test' })
const receive = (event: FrameworkEvent) => {
  if (event.post_type === 'group_temp_message') { const group: number | undefined = event.group_id; const uid: string = event.msg.uid; void group; void uid }
  if (event.post_type === 'official_interaction') { const id: string | undefined = event.interaction_id; void id }
  if (event.post_type === 'system_event') { const time: number = event.time; void time }
  if (event.post_type === 'group_message') { void api.reply(event, 'ok') }
}
void api.ob_get_group_announces({ self_id: 102000001, scope: 'group', target: 'GRP_1' })
void api.ob_get_group_announces({ app_id: '102000001', scope: 'group', target: 'GRP_1' })
void api.ob_send_message({ self_id: 102000001, scope: 'group', target: 'GRP_1', payload: { content: 'hi', msg_type: 0 } })
void api.ob_send_message({ app_id: '102000001', scope: 'group', target: 'GRP_1', payload: { content: 'hi', msg_type: 0 } })
api.on('event', receive)
const routes = new PluginRouter(api, 'demo', { ackTimeoutMs: 1500 })
routes.command('/ping', async (event) => {
  await api.reply(event, 'pong', { suggestPrompt: ['继续'] })
  await api.replyStream(event, ['a', 'b'], { minIntervalMs: 300, contentType: 'text' })
  await ipc.replyStream(event, '文本')
}, { scope: 'c2c', cooldownMs: 1000, priority: 1, stop: true })
routes.onButton('go', async (_, ackOnce) => {
  const ok: boolean = await ackOnce(0)
  // @ts-expect-error state codes are restricted to 0..5
  await ackOnce(6)
  void ok
})
routes.close()
// @ts-expect-error service node APIs are no longer part of the framework
void api.get_node_list({})
// @ts-expect-error manual device profile creation is no longer part of the framework
void api.create_device_profile({})
// @ts-expect-error manual device profile listing is no longer part of the framework
void api.get_device_profile_list({})
void api.add_account({ self_id: 10001, protocol_id: 0, password: 'secret' })
void api.update_account({ self_id: 10001, protocol_id: 0, new_protocol_id: 0, password: 'secret' })
void api.get_farm_friends({ self_id: 10001, protocol_id: 0 })
// @ts-expect-error accounts no longer accept manual device_profile_id on creation
void api.add_account({ self_id: 10001, protocol_id: 0, device_profile_id: 1 })
// @ts-expect-error accounts no longer accept manual device_profile_id on update
void api.update_account({ self_id: 10001, protocol_id: 0, new_protocol_id: 0, device_profile_id: 1 })
// @ts-expect-error accounts are selected without service node parameters
void api.get_bot_info({ self_id: 10001, protocol_id: 0, node_id: 1 })
// @ts-expect-error IPC context no longer exposes node IDs
void ipc.nodeId

void api.send_packet({ self_id: 10001, protocol_id: 0, cmd: 'Example.Service.Command', data: '0801' })
void api.call('send_packet', { self_id: 10001, protocol_id: 0, cmd: 'Example.Service.Command', data: '0801', rsp: false })
// @ts-expect-error send_packet requires the actual SSO command
void api.send_packet({ self_id: 10001, protocol_id: 0, data: '0801' })
// @ts-expect-error generic call has the same required payload contract
void api.call('send_packet', { self_id: 10001, protocol_id: 0, cmd: 'Example.Service.Command' })


// Farm codes are credentials, not numeric business result codes.
const checkFarmCode = (value: import('../index.js').QQClassicFarmCodeResult) => {
  const code: string = value.code
  // @ts-expect-error farm credential cannot be assumed to be a numeric status
  const numericCode: number = value.code
  void code; void numericCode
}
api.get_qq_classic_farm_code({ self_id: 10001, protocol_id: 0 }).then(checkFarmCode)
api.call('get_qq_classic_farm_code', { self_id: 10001, protocol_id: 2 }).then(checkFarmCode)
http.get_qq_classic_farm_code({ self_id: 10001, protocol_id: 2 }).then(checkFarmCode)
ipc.call('get_qq_classic_farm_code', { self_id: 10001, protocol_id: 0 }).then(checkFarmCode)
// @ts-expect-error explicit protocol selection is still required
void api.get_qq_classic_farm_code({ self_id: 10001 })

// BEGIN V360 TYPE TESTS
void api.draw_group_lucky_word({ self_id: 10001, protocol_id: 0, group_id: 98765 })
void api.draw_friend_lucky_word({ self_id: 10001, protocol_id: 0, user_id: 23456 })
void api.set_qzone_custom_praise({ self_id: 10001, protocol_id: 0, item_id: -1 })
void api.set_friend_not_disturb({ self_id: 10001, protocol_id: 0, user_id: 23456, enable: true })
void api.set_group_msg_mask({ self_id: 10001, protocol_id: 0, group_id: 98765, mask: 4 })
// END V360 TYPE TESTS

// BEGIN V361 TYPE TESTS
void api.get_account_auto_login({ self_id: 10001, protocol_id: 0 })
void api.set_account_auto_login({ self_id: 10001, protocol_id: 0, enable: true })
void api.set_account_auto_login({ self_id: 10001, protocol_id: 0, mode: 'inherit' })
// END V361 TYPE TESTS

// BEGIN V384 TYPE TESTS
void api.set_group_invite({ self_id: 10001, protocol_id: 0, group_id: 20002, msg_seq: 1, action: 'reject', reason: '拒绝', block: true })
void api.set_group_apply({ self_id: 10001, protocol_id: 0, group_id: 20002, request_id: 1, request_type: 1, action: 'ignore', filtered: true })
void api.set_friend_apply({ self_id: 10001, protocol_id: 0, user_id: 30003, request_id: '123', msg_type: 1, request_type: 1, action: 'reject', blacklist: true })
void api.set_filtered_friend_apply({ self_id: 10001, protocol_id: 0, user_id: 30003, action: 'delete' })
void api.set_friend_request({ self_id: 10001, protocol_id: 0, request_key: 'k', action: 'reject', blacklist: true })
// END V384 TYPE TESTS
