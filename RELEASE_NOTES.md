# 1.0.59

## 中文

这一版把复习题接入外部批改流程，并把原来的批改 skill 整理成可复制的生成规格。

- **作答面复制**：问答、挖空和导图卡的问题面新增「复制题目 / 复制导图」按钮；图片卡不显示复制按钮。
- **复制选项**：设置 → fakecard → 批改模板 → 复制题目按钮的内容，可选择「仅题目」或「题目 + 参考答案」。
  - 「仅题目」是默认值，只复制卡面题目，适合能按题目在 fakecard 卡库查找答案的本地 AI。
  - 「题目 + 参考答案」会带上答案、卡片类型、牌组和作答占位，适合不能读取本地卡库的外部 AI 平台；注意答案会进入剪贴板。
  - 导图卡复制的是带层级的文本大纲，不是图片。
- **批改 skill 模板**：设置中可复制一份脱敏的简答批改 skill 规格。把它交给 AI 平台后，平台会先生成一个完整可运行的 skill，而不是直接批改一次。
  - 保留证据链、简写豁免、语义到位闸、语义/术语双轨评分、错误分类、记法、对照图和自检规则。
  - 内置性能预算：目标 2 分钟，硬上限 3 分钟。
  - OCR 只跑一次；只核对影响判分的疑字，最多 2 次小范围裁切；超过约 60 秒或图片不可读时，保留已识别文字和「待确认」，继续评分。
  - 个人路径、账号、API Key 和本地脚本名已移除，OCR / 语音模型由使用者自己配置。

**请测试**

1. 在问答、挖空、导图卡的问题面确认有复制按钮；图片卡确认没有。
2. 在设置里切换「仅题目 / 题目 + 参考答案」，分别复制一次，确认内容差异；导图卡应复制文本大纲。
3. 复制批改 skill 模板，粘贴到 AI 平台，确认它会先生成一个包含评分规则、2 分钟目标和 OCR 降级策略的完整 skill。

## English

This release connects review questions to an external grading workflow and turns the old grading skill into a copyable skill-generation spec.

- **Copy from the question side**: Q&A, cloze and mind-map cards now have a Copy question / Copy mind map button; image cards do not.
- **Copy options**: Settings -> fakecard -> Grading template -> Question copy content offers Question only or Question + reference answer.
  - Question only is the default and matches a local AI that can look the card up by its prompt.
  - Question + reference answer includes the answer, card type, deck and an answer slot for AI platforms that cannot read the local card library. The answer goes on the clipboard.
  - A mind map copies its indented outline text, never a picture.
- **Grading skill template**: Settings also copies a sanitized short-answer grading skill spec. The AI platform first generates a complete runnable skill instead of grading one answer.
  - It keeps the evidence chain, shorthand exemption, semantic gate, dual semantic/terminology scoring, error categories, mnemonics, comparison diagram and self-check.
  - It includes a performance budget: a 2-minute target and a 3-minute hard cap.
  - OCR runs once; only score-affecting uncertain characters are checked, with at most two small crops; after about 60 seconds or an unreadable image, keep recognized text and pending items and continue grading.
  - Personal paths, accounts, API keys and local script names are removed; users configure their own OCR / voice models.

**Please test**

1. Check the copy button on Q&A, cloze and mind-map question sides; confirm image cards do not show it.
2. Switch Question copy content between the two modes and copy once each; the mind map should copy outline text.
3. Copy the grading skill template into your AI platform and confirm it generates a complete skill with the scoring rules, 2-minute target and OCR fallback.
