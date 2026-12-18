# Content spec (Boricua Spanish learning site)

Learner: native Chinese speaker, fluent in English, knows Spanish grammar basics
(conjugation, reflexive verbs) but has SMALL vocabulary. Goal: understand everyday
Puerto Rican Spanish while travelling. All explanations are in Simplified Chinese.

Spanish must be natural, correct, Latin-American / Puerto Rican usage (ustedes, never
vosotros; guagua, china, chavos, zafacón, etc. where natural). Correct accents and ¿¡.
Facts must be true; avoid precise dates/numbers/statistics unless you are sure.

## Reading file: spanish-example/readings/<id>.json

```json
{
  "id": "comida-01-mofongo",          // == filename without .json
  "topic": "comida",                  // given in your assignment
  "level": 1,                         // 1 = A1-A2, 2 = A2-B1, 3 = B1
  "type": "story",                    // "story" or "dialogue"
  "title": "El mofongo",
  "title_zh": "蒙凤果",
  "intro_zh": "一句中文引子，吸引人去读",
  "sentences": [
    { "sp": "Mesero",                 // speaker, ONLY for dialogues
      "es": "¿Qué van a pedir?",
      "zh": "你们要点什么？",
      "note": "ir a + 动词原形 表示将要做某事；pedir 是“点（菜）”。" }
  ],
  "phrases": { "ir a": "将要…（近将来时）" },   // multi-word expressions / idioms used in the text (lowercase, as they literally appear in the text)
  "gloss": {
    "qué": ["qué", "什么", "what"],
    "van": ["ir", "去；(van a) 将要", "they/you-all go"],
    "pedir": ["pedir", "点（菜）；请求", "to order, to ask for"]
  },
  "quiz": [
    { "q": "¿Qué quiere saber el mesero?", "options": ["...", "...", "...", "..."], "answer": 0, "why": "中文解释为什么" }
  ]
}
```

Rules:
- Sentence count: level 1 = 12-14 short sentences; level 2 = 14-18; level 3 = 16-20 (longer sentences ok).
  One sentence per entry (a short pair like "¡Wepa! ¡Qué rico!" may share an entry).
- Level 1: present tense mostly, high-frequency words. Level 2: add pretérito/imperfecto, ir a,
  object pronouns. Level 3: subjunctive, conditionals, richer vocabulary.
- `zh`: natural Chinese translation.
- `note`: 1-3 Chinese sentences, like a good tutor: explain the hardest words, the verb form
  (which verb, which tense), idioms, Puerto Rican usage/pronunciation, or cultural background.
  Never empty, never just a repeat of the translation.
- `gloss`: EVERY word form that appears in any sentence `es` MUST have an entry. Key = the form
  exactly as in text, lowercased (tokens are matched by regex /[a-záéíóúüñ]+/gi, so "pa'" -> "pa",
  "EE.UU." -> "ee" and "uu"). Value = [lemma (dictionary form; nouns with article e.g. "la playa"),
  Chinese meaning IN THIS CONTEXT (for verbs, mention the tense/person briefly when not infinitive,
  e.g. "去（过去时，他）"), short English gloss]. Proper names get entries too
  (e.g. "yunque": ["El Yunque", "云盖雨林（波多黎各的热带雨林）", "El Yunque rainforest"]).
- `quiz`: exactly 3 comprehension questions, question and options in simple Spanish, 4 options,
  `answer` = index of the correct option (vary the position!), `why` in Chinese.
- Stories should be genuinely interesting: concrete details, a little humour or surprise, real culture.
- After writing each file run: `node tools/validate.mjs spanish-example/readings/<id>.json` and fix every error.

## Vocab deck file: spanish-example/vocab/<id>.json

```json
{
  "id": "viaje-aeropuerto",
  "title_zh": "机场与航班",
  "icon": "✈️",
  "words": [
    { "es": "la maleta", "zh": "行李箱", "en": "suitcase", "pos": "n",
      "ex": "Mi maleta no llegó.", "ex_zh": "我的行李箱没到。" },
    { "es": "la guagua", "zh": "公交车（波多黎各用法）", "en": "bus", "pos": "n", "pr": true,
      "ex": "La guagua pasa cada media hora.", "ex_zh": "公交车每半小时一班。" }
  ]
}
```

Rules:
- Exactly 50 words per deck, ordered most useful first. No duplicates within or across your decks.
- `es`: nouns WITH article (el/la/los/las); verbs in infinitive (reflexives with -se); adjectives
  masculine singular; fixed phrases allowed in phrase decks.
- `pos`: one of n, v, adj, adv, prep, conj, pron, phrase, interj.
- `pr: true` only for words/usages that are specifically Puerto Rican / Caribbean.
- `ex`: a short, natural, everyday example sentence (max ~10 words) that CONTAINS the word
  (possibly conjugated/inflected); `ex_zh` its Chinese translation.
- Choose words a traveller will actually HEAR and READ in Puerto Rico. Skip trivial cognates only
  if nothing is learned from them; do include high-frequency basics.
- After writing each file run: `node tools/validate.mjs spanish-example/vocab/<id>.json` and fix every error.

Do NOT run git commands. Do NOT edit files other than the ones assigned to you.
