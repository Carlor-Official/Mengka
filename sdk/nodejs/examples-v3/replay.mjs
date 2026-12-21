export function register(router, api) {
  router.command('签到', async event => {
    await api.reply(event, '签到成功')
  }, { scope: 'group' })
}
