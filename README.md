# simple4Clock

远程团队 Discord 考勤：进指定语音房记在岗，Go Live 记共享屏幕，每天发一条总结日报。另有只读统计页。

不监控屏幕内容，只记录 Discord 的 `self_stream` / `self_video` 状态。

## 功能

- 进入考勤语音房开始计时，离开结束
- 开/关屏幕共享、摄像头分段记录
- `/status` 当前状态 + 今日累计
- `/stats` 今天或本周
- `/report today` 立即把今日日报发到指定文字频道
- 每天 21:00（北京时间，可配）自动发日报
- `http://127.0.0.1:3000/?token=...` 只读统计页

## Discord 应用

- Application ID：`1544290744439668818`
- 特权 Intent 全部关闭
- 代码开启：Guilds、Guild Voice States

邀请（先把 Bot 权限按计划勾好）：

```
https://discord.com/oauth2/authorize?client_id=1544290744439668818&permissions=2147568640&scope=bot%20applications.commands
```

权限：查看频道、发消息、嵌入链接、读取历史、Slash 命令。Bot **不用**进语音。

## 配置

复制 `.env.example` 为 `.env`，至少填：

- `DISCORD_TOKEN`
- `DISCORD_GUILD_ID`
- `VOICE_CHANNEL_ID`（考勤语音房）
- `REPORT_CHANNEL_ID`（日报文字频道）
- `STATS_TOKEN`

本机走 Mihomo 时保留 `HTTPS_PROXY=http://127.0.0.1:7890`。

## 运行

```bash
npm install
npx tsc
node dist/index.js
```

systemd 单元见 `deploy/simple4clock.service`。
