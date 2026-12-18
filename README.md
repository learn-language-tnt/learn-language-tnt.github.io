# 语感 · 先听后写

一个听力优先的语言练习站：先听、再写、再看字；用模拟场景代替选择题；词库只做复习。最初为去波多黎各旅行学西语而做，现在可以装多门语言。

线上（纯网页模式）：https://learn-language-tnt.github.io/

## 两种用法

**纯网页模式（手机）** — 直接打开上面的网址。可以听写、对照纠错、记生词、复习词库、做脚本场景。没有 AI，语音用浏览器自带的西语声音（或仓库 `audio/` 里已经生成好的神经语音）。记录存在这台设备的浏览器里，不同设备之间不同步。

**本地模式（电脑，推荐）** — 在自己的电脑上跑一个小服务，页面就多出：

- 神经语音（波多黎各口音 `es-PR-Karina` / `es-PR-Victor`），生成一次后缓存在 `audio/`
- 本机 AI：调用你电脑上已登录的 Claude Code（`claude` 命令）、Codex（`codex` 命令）或 Gemini CLI（`gemini` 命令），在设置里选用哪个，用来讲解听错的原因、按你的兴趣生成新的听写材料、陪你做自由对话并复盘、根据最近的表现更新"学习画像"并自动调整难度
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
| `BORICUA_CODEX_MODEL` | Codex 用的模型，默认用你 Codex 配置里的 |
| `BORICUA_GLOSS_CHUNK` | 字幕每次请求解释几行，默认 5（四个请求并行） |
| `BORICUA_PORT` | 端口，默认 8787 |

想让手机也用上神经语音：在电脑上听过的句子会留在 `audio/`，把这个目录提交并推送到 `main` 即可。

## 课程

顶部可以切换课程。一门课程是一种语言，加上它自己的内容和学习记录，互不影响。

- **Spanish example**：原来的全部西语内容，在 `spanish-example/`。
- **Polski**：波兰语起步内容（12 篇听写材料、4 组词），在 `polish/`。
- **新建自己的课程**：选语言，写下你的情况和想学的内容。新课程是空的，内容由本机 AI 按你的要求生成，存在浏览器里（本地模式下同时备份到 `local/`）。

每个页面顶部都有一个提要求的输入框（需要本地模式）：

| 页面 | 你写什么 | 得到什么 |
| --- | --- | --- |
| 听写 | 想听的话题、角度、风格 | 1 到 5 篇带翻译、讲解和全部词义的听写短文 |
| 实战 | 想练的情景 | 几个由 AI 扮演对方的场景 |
| 真实材料 | 想看什么人讲什么 | AI 出搜索词，yt-dlp 搜 YouTube，AI 再按要求挑。结果存在本机，想换一批再点一次 |
| 词库 | 想补哪方面的词 | 一组 30 条的词、变形和短语 |

本机 AI 可以是 Claude Code、Codex 或 Gemini CLI，在设置里选。

## 结构

- `index.html` `app.js` `app.css` — 无构建步骤的单页应用
- `local/server.py` — 本地服务（仅标准库 + edge-tts + yt-dlp）
- `spanish-example/` `polish/` — 自带课程：`readings/` 听写材料，`vocab/` 词库，`suggest.json` 推荐视频
- `node tools/validate.mjs --course <目录> && node tools/build.mjs <目录>` — 校验并打包成 `<目录>/content.json`
