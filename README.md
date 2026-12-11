# Boricua 西语

为去波多黎各旅行准备的西语练习站：先听、再写、再看字；用模拟场景代替选择题；词库只做复习。

线上（纯网页模式）：https://learn-language-tnt.github.io/

## 两种用法

**纯网页模式（手机）** — 直接打开上面的网址。可以听写、对照纠错、记生词、复习词库、做脚本场景。没有 AI，语音用浏览器自带的西语声音（或仓库 `audio/` 里已经生成好的神经语音）。记录存在这台设备的浏览器里，不同设备之间不同步。

**本地模式（电脑，推荐）** — 在自己的电脑上跑一个小服务，页面就多出：

- 神经语音（波多黎各口音 `es-PR-Karina` / `es-PR-Victor`），生成一次后缓存在 `audio/`
- 本机 AI：调用你电脑上已登录的 Claude Code（`claude` 命令）或 Gemini CLI（`gemini` 命令），在设置里选用哪个，用来讲解听错的原因、按你的兴趣生成新的听写材料、陪你做自由对话并复盘、根据最近的表现更新"学习画像"并自动调整难度
- YouTube 字幕导入：贴一个视频链接，取回西语字幕，逐句听写，每个词可点、可加入生词本

```bash
git clone https://github.com/learn-language-tnt/learn-language-tnt.github.io.git
cd learn-language-tnt.github.io
pip install edge-tts yt-dlp
python local/server.py
```

然后打开 http://localhost:8787 。服务只监听 127.0.0.1。

可选环境变量：

| 变量 | 作用 |
| --- | --- |
| `BORICUA_COOKIES_FROM=chrome` | 让 yt-dlp 使用浏览器里的 YouTube 登录（`chrome` / `safari` / `firefox` / `edge`） |
| `BORICUA_TTS=openai` + `OPENAI_API_KEY` | 改用 OpenAI 的语音合成 |
| `BORICUA_AI_MODEL` | Claude Code 用的模型，默认 `haiku`（最便宜） |
| `BORICUA_GEMINI_MODEL` | Gemini CLI 用的模型，默认 `flash-lite`（最便宜） |
| `BORICUA_GLOSS_CHUNK=80` | 字幕词义分段准备（每段 80 行，三段并行），长视频更快；默认整篇一次请求 |
| `BORICUA_PORT` | 端口，默认 8787 |

想让手机也用上神经语音：在电脑上听过的句子会留在 `audio/`，把这个目录提交并推送到 `main` 即可。

## 结构

- `index.html` `app.js` `app.css` — 无构建步骤的单页应用
- `local/server.py` — 本地服务（仅标准库 + edge-tts + yt-dlp）
- `data/readings/` 40 篇听写材料，`data/vocab/` 28 组词库，`data/suggest.json` 推荐视频
- `node tools/validate.mjs && node tools/build.mjs` — 校验并打包成 `data/content.json`
