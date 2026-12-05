# 1.0.62

## 中文

这一版修复插件审查中的 `prefer-create-el` 警告。

- 图片卡复制图片时，画布改用 Obsidian 的 `createEl('canvas')`，不再直接使用 `document.createElement`。
- 图片复制的行为不变：作答面仍是带蒙板的 PNG，答案面仍是展开图；剪贴板不可用时仍退回复制卡片 ID。
- 这是代码质量修复，不影响已有卡片、排期或界面操作。

## English

This release fixes the `prefer-create-el` plugin review warning.

- The image-card clipboard canvas now uses Obsidian's `createEl('canvas')` instead of `document.createElement`.
- Image copying is unchanged: the question side is a masked PNG, the answer side is revealed, and an unavailable image clipboard still falls back to the card ID.
- This is a code-quality fix; existing cards, scheduling and UI behavior are unaffected.
