# 1.0.118

## 中文

本次更新重做复习界面的延后菜单、修正来源笔记的行定位，并新增相似卡片提醒：

- **延后菜单（三项）**：点「延后」按钮直接弹出「后移一张」「移到今天队尾」「拉回延后卡」：
  - **后移一张**：可连续点击，菜单保持打开并显示「已点 N 张」，停手 **1.2 秒**后一次性把当前卡挪到位，不会点一下就切卡；只在活动区内累加，到末尾即封顶，绝不挤进延后区；评分/编辑/退出会取消未提交的计数；
  - **移到今天队尾**：把当前卡追加到延后区末尾，连续延后 A、B 时队尾保持 A → B 的放入顺序；
  - **拉回延后卡**：把延后区按 A → B 原序放回队首，撤销延后，不改变复习计划、不写复习日志；
  - 移除原来的数字张数列表、自定义张数弹窗、设置项与整段颠倒。
- **来源笔记定位修正**：修复题库等长笔记里「打开来源笔记」跳到错误行的问题——以前短行 `答案:D` 可能在文件靠前处先满分命中，把真正独特的题干行挤掉；现在先按信息量最长、最独特的锚点行匹配，再用后续几行是否连续吻合消歧，准确落到卡片对应的位置。
- **相似卡片提醒**：复习工具栏与浏览预览新增常驻「相似卡片」按钮（`copy` 图标，与现有图标区分）：
  - 没有达到阈值的相似卡时置灰；达到设置阈值时正常可点（tooltip 显示最高相似度）；最高相似度 **≥ 90%** 时变红提醒；
  - 问答卡互比时分别算题目相似度 A 与答案相似度 B，总相似度 = `A × 0.75 + B × 0.25`（题目权重是答案的 3 倍，一问多答也能提示）；cloze 与导图卡等同对待、全文等权比对，其余跨类型组合也走全文等权；图片遮挡卡仅图片路径相同时视为 100%；同源分组兄弟卡不参与；
  - 设置页新增「相似卡片阈值」（0–100，默认 70%）；点开按钮按相似度降序列出相似卡，点某条直接跳到浏览视图并选中该卡。

**请测试**

1. 复习界面点「延后」，连点 3 次「后移一张」，确认期间停留在当前卡且计数递增，停 1.2 秒后一次挪 3 张；再试「移到今天队尾」两次后点「拉回延后卡」，确认按放入顺序恢复。
2. 在长题库笔记里对有重复短答案行的卡片点「打开这张卡片的来源笔记」，确认跳到该卡片自己的题干行。
3. 打开设置「相似卡片阈值」（默认 70%），确认复习与浏览预览的相似卡片按钮在无相似时置灰、有相似时可点、≥90% 变红；点开列表并点某一条，确认跳到浏览视图并选中对应卡。

## English

This update reworks the defer menu, fixes source-note line locating, and adds similar-card alerts:

- **Three-action defer menu**: the Defer button opens "Move back one card", "Move to the end of today's queue", and "Restore deferred cards":
  - **Move back one card** accumulates repeated clicks while the menu stays open showing "N queued", then commits all steps at once after **1.2 seconds** of quiet — the screen never jumps on the first click. Steps stay inside the active queue and stop at its end, never crossing into the deferred tail; rating, editing or exiting cancels an uncommitted count;
  - **Move to the end of today's queue** appends the card to the deferred tail, preserving deferral order (A, B) when several cards are parked;
  - **Restore deferred cards** puts the whole deferred tail back at the front in that same order (A, B), undoing the defers without changing FSRS or writing review logs;
  - The numeric count list, custom-count dialog, setting and full-queue reversal are removed.
- **Source-note line locating fixed**: in long notes such as question banks, a short repeated line like `答案:D` could score an exact match earlier in the file and win over the card's unique question line. The resolver now tries the longest, most distinctive anchor first and breaks ties using agreement with the following snapshot lines, landing on the card's actual block.
- **Similar cards**: an always-present "Similar cards" button (`copy` icon, distinct from existing icons) in the review toolbar and Browse preview:
  - grey when nothing reaches the configured threshold, clickable above it (tooltip shows the best percentage), and red at **90% or higher**;
  - Q&A vs Q&A scores question similarity `A` and answer similarity `B` separately, then compares `A × 0.75 + B × 0.25` (question weighted 3× as much as the answer), so "one question, several answers" cards are flagged; cloze and mind-map cards are treated identically with equal-weight whole-text comparison, as are other cross-type pairs; image-occlusion cards match only on identical image path; sibling cards from the same group are excluded;
  - new "Similar card threshold" setting (0–100, default 70%). Clicking the button lists matches in descending order; clicking one opens Browse and selects that card.

**Please test**

1. In review, open Defer and click "Move back one card" three times: confirm the screen stays on the current card with an increasing count, then moves three places after 1.2 seconds. Then park two cards at the tail and "Restore deferred cards" to confirm they return in the order they were parked.
2. In a long question-bank note with repeated short answer lines, click "Open the note this card came from" and confirm the cursor lands on that card's own question line.
3. Check the "Similar card threshold" setting (default 70%), then verify the button in both review and Browse preview is grey with no matches, clickable with matches, and red at 90%+; open the list and click an entry to confirm Browse selects it.
