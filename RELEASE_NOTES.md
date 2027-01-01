# 1.0.120

## 中文

本次更新为图片卡新增 OCR 文本流程，改进导图的连线与拥挤分支布局，并细化相似卡和子卡逻辑：

- **图片卡 OCR 文本页**：复习工具栏与浏览预览新增图片卡专用按钮（`scan-text` 图标）。点击后在侧边分栏以 Obsidian 原生编辑器打开该卡的 OCR 文本页，顶部工具条有：
  - 「让 AI OCR（复制 ID 与提示词）」：复制卡片 ID 与提示词（要求把问题面遮蔽内容用 `==...==` 高亮）；
  - 「转成 Cloze 卡」/「转成导图卡」：先把 `==...==` 高亮转成 `{{c1::...}}`，打开对应的现有编辑面板继续调整分组与挖空；点「创建卡片」才真正建卡，继承原图片卡的 FSRS 数据并暂停原卡；
  - 「保存 OCR 文本」：写成永久文件 `fakecard/ocr/<卡片ID>.md`，不转换也一直留存，再次打开直接载入；
- **OCR 联动**：有 OCR 的图片卡，作答/记忆时间按 OCR 高亮（挖空）区域的字数算（无高亮按 OCR 全文，无 OCR 才按蒙版面积）；相似/重复卡与浏览搜索使用 OCR 正文（命中提示「命中在 OCR」）；AI 复制面板与评分复制用 OCR 正文替代图片（高亮按 cloze 规则：问题面 `____`、参考答案原文）；JSON 导出附 `ocr` 字段、CSV 增 `OCR` 列；图片卡复习时仍按原样渲染，不做 cloze 渲染；
- **导图连线与拥挤分支**：连线加粗提亮至 `2px --text-muted`，纵向间隔加大；直接子节点超过 6 个的分支改为「两列 + 背景框」：前一半左列、后一半右列（各列内从上到下按原序），父节点只用一条强调色连线接到背景框，下一同级分支排在框下方；背景框边框与连线同粗同色；
- **导图节点链接可点击**：`[[笔记]]`、`[[PDF#page=…|pdf]]`、`[[视频#t=…|视频]]` 等链接现在可以点击打开（新标签，Ctrl/Cmd 分屏），悬停预览照旧；
- **相似卡细化**：答案、路径点与鉴别点一起纳入相似度；新增「相似卡片变红阈值」（0–100，默认 90）；新增「问答卡按权重匹配」开关（默认关闭：题目/答案/笔记全文等权；打开后只设「题目权重（%）」，默认 75，答案侧自动为 100 减该值，该项仅在开关打开时显示）；暂停（不激活）的卡不再参与相似计算；
- **问答卡挖空子卡**：从问答卡建挖空子卡时，原问题会一起带进子卡内容，避免脱离上下文。

**请测试**

1. 打开一张图片卡，点新按钮打开 OCR 文本页：确认工具条在上方，「让 AI OCR」复制的是卡片 ID + 提示词；粘贴带 `==高亮==` 的文字后点保存，确认生成 `fakecard/ocr/<卡片ID>.md`；再点「转成 Cloze 卡」或「转成导图卡」，确认打开对应面板并预填 `{{c1::...}}`，点「创建卡片」后新卡继承 FSRS 数据且原图片卡已暂停；重载插件后 OCR 内容仍可读。
2. 在设置页检查相似卡三项设置（变红阈值默认 90、按权重匹配默认关闭且题目权重隐藏）；确认暂停卡不触发相似提醒；从问答卡建一张挖空子卡，确认问题在内容里。
3. 打开分支很多的导图卡：确认超过 6 个子节点的分支显示为带背景框的两列，父节点只有一条线连到框，后续同级分支在框下方，连线与框清晰。

## English

This update adds an OCR text workflow for image cards, improves mind-map connectors and crowded-branch layout, and refines similar-card and child-card behaviour:

- **OCR text page for image cards**: a new `scan-text` button appears in the review toolbar and Browse preview for image cards. It opens the card's OCR note in a side split with Obsidian's native editor and a top toolbar:
  - "Copy card ID and OCR prompt" copies the card ID plus a prompt asking the AI to OCR the answer-side picture and mark masked words with `==...==`;
  - "Convert to cloze card" / "Convert to mind-map card" turn those highlights into `{{c1::...}}` and open the corresponding existing panel to adjust groups and masks; pressing "Create card" finally creates the card, inherits the image card's FSRS data and suspends the original;
  - "Save OCR text" writes a permanent file `fakecard/ocr/<card id>.md`, kept even without conversion and reloaded on next open;
- **OCR linkages**: when OCR text exists, answer/memory time is computed from the highlighted (cloze-hole) characters (or the full OCR text if no highlights; mask area only when there is no OCR); similar-card scoring and Browse search use the OCR body (with an "OCR" match hint); the AI copy panel and grading copy replace the picture with OCR text (highlights treated as cloze blanks in the question and plain text in the answer); JSON export adds an `ocr` field and CSV gets an `OCR` column. Review still renders the image card as before, with no cloze rendering;
- **Mind-map connectors and crowded branches**: links are now `2px --text-muted` with wider vertical spacing; a node with more than 6 direct children gets a framed two-column group (first half left column, second half right column, both top-to-bottom in outline order), a single accent line from the parent to the frame, and the next sibling below the frame. The frame border matches the link weight and colour;
- **Clickable links in map nodes**: `[[note]]`, `[[file.pdf#page=33|pdf]]` and `[[clip.mp4#t=2920|video]]` now open on click (new tab, Ctrl/Cmd to split) while hover preview keeps working;
- **Similar cards**: answers, recall paths and differentiation notes are included; new "Similar card red threshold" (0-100, default 90); new "Weighted Q&A similarity" toggle (off by default: whole-card equal weight; on: set only "Question weight (%)", default 75, answer share = 100 minus it, shown only while on); paused cards are excluded;
- **Cloze child cards from Q&A**: the parent question is now included in the seeded text so the child keeps its context.

**Please test**

1. Open an image card and click the new button: verify the toolbar sits at the top and "Copy card ID and OCR prompt" copies the ID plus the prompt. Paste text with `==highlights==`, click Save and confirm `fakecard/ocr/<card id>.md` exists; then click "Convert to cloze card" or "Convert to mind-map card", confirm the corresponding panel opens prefilled with `{{c1::...}}`, and that pressing "Create card" inherits FSRS data and suspends the original image card. Reload and confirm the OCR note is still there.
2. In Settings check the three similar-card controls (red threshold 90, weighted Q&A off with question weight hidden) and confirm paused cards never raise a similar-card alert; create a cloze child from a Q&A card and confirm the question is included.
3. Open a mind map with many branches: confirm nodes with over 6 children show a two-column framed group, one line from the parent to the frame, the next sibling below the frame, and clear connectors/frame borders.
