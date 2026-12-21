def register(router, api):
    @router.command("签到", scope="group")
    async def sign_in(event, match):
        await api.reply(event, "签到成功")
