# Boricua 西语

为去波多黎各旅行准备的西班牙语学习站，以积累词汇量为主线。纯静态页面，学习记录保存在浏览器本地。

- `index.html` / `app.js` / `app.css`：网站本体，无构建步骤
- `data/vocab/*.json`、`data/readings/*.json`：词汇组和带逐词释义、逐句讲解的阅读
- `data/listening.json`：波多黎各真人录音的外链清单（网站不使用合成语音）
- `tools/CONTENT_SPEC.md`：内容格式；`node tools/validate.mjs` 校验；`node tools/build.mjs` 生成 `data/content.json`

改完内容后运行 `node tools/validate.mjs && node tools/build.mjs`。
