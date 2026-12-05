# 1.0.61

## 中文

这一版把复制做成所有卡片、两面都能用的统一入口，并加入卡片 ID 和图片复制。

- **所有卡片都能复制**：问答、挖空、导图、图片卡在作答面和答案面都会显示复制按钮，统一放在复习页顶部工具栏，不占用「显示答案」和评分按钮的位置。
- **简单复制**：默认复制唯一卡片 ID，适合能通过 ID 在 fakecard 卡库中查卡的 AI 平台。旧的「仅题目」设置会自动迁移为「仅卡片 ID」。
- **完整复制**：
  - 问答 / 挖空：卡片 ID、题目、参考答案、卡片类型、牌组和作答占位。
  - 导图：卡片 ID、导图大纲、展开后的完整大纲、类型、牌组和作答占位。
  - 图片：直接复制 PNG 图片。作答面复制带蒙板的图片，答案面复制展开后的原图；图片剪贴板不可用时退回复制卡片 ID。
- 设置名称改为「复制按钮的内容」，可选择「仅卡片 ID」或「完整卡片」。

**请测试**

1. 在问答、挖空、导图、图片卡的两面确认顶部都有复制按钮。
2. 简单模式分别复制一次，确认剪贴板只有卡片 ID。
3. 完整模式：文本卡包含 ID、题目和答案；导图包含大纲；图片卡粘贴到聊天窗口应得到图片。
4. 图片卡在作答面复制时答案区域应为蒙板，翻到答案面后复制应为展开图。

## English

This release makes copying a single control on every card and both sides, and adds card-ID and image copying.

- **Every card can be copied**: Q&A, cloze, mind-map and image cards all show a copy button on both the question and answer sides. It lives in the review toolbar so it does not compete with Show answer or the rating buttons.
- **Simple mode**: copies the unique card ID, for AI platforms that can look a card up by ID in the fakecard library. The old Question-only setting migrates to Card ID.
- **Full mode**:
  - Q&A / cloze: card ID, question, reference answer, card type, deck and an answer slot.
  - Mind map: card ID, outline, expanded outline, type, deck and an answer slot.
  - Image: copies a PNG. The question side is copied with its masks; the answer side is the revealed picture. If the image clipboard is unavailable, it falls back to the card ID.
- The setting is now Copy button content, with Card ID (simple) and Full card.

**Please test**

1. Confirm the copy button is in the top toolbar on both sides of Q&A, cloze, mind-map and image cards.
2. Copy once in simple mode and confirm the clipboard contains only the card ID.
3. In full mode: a text card includes the ID, question and answer; a mind map includes the outline; pasting an image card into a chat window should produce a picture.
4. Copy an image card on the question side (answers should be masked) and again after revealing the answer (the picture should be fully visible).
