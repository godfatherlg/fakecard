# 1.0.105

## 中文

这一版优化了图片蒙版揭开后的显示效果，并新增只调整今日队列显示顺序的“移到今天最后”操作：

- **图片蒙版揭开后显示透明底色**：揭开答案后蒙版不再直接消失，而是保留为透明叠加层：当前组使用与填空答案相近的淡绿色，其他组使用透明灰色阴影；揭开前仍保持不透明遮挡，翻开后图片内容清晰可读；
- **同组与其他组一眼区分**：当前组绿色底色比 cloze 答案更淡，非当前组使用低调的灰色阴影，不会抢注意力；“遮盖全部组”设置继续保持原来的控制方式（开启时其他组以灰色阴影显示，关闭时只显示当前组答案区域），复习、浏览预览和图片放大查看表现一致；
- **把当前卡移到今天队列最后**：复习界面顶部工具栏新增“把这张卡移到今天最后”按钮，也可从命令面板执行同一命令。点击后当前卡移到本轮队列末尾并立即显示下一张。此操作不评分、不写复习记录，也不改变 FSRS、到期时间或卡片原有排序；只调整当前复习会话的显示顺序，重新加载队列或开始新会话后仍按正常排期排序；
- **揭开答案后移动也不会影响下一张**：揭开答案后点击移动，会回到正面重新开始下一张卡；如果当前卡已经是今天最后一张，会给出提示而不会改动队列。

**请测试**

1. 打开一张有多个分组的图片遮挡卡，揭开答案前确认各组仍被不透明蒙版遮挡；揭开后确认当前组显示淡绿色透明底色、其他组显示透明灰色阴影，且图片仍然可读；切换“遮盖全部组”设置，确认其他组阴影相应显示或隐藏；
2. 在复习界面点击顶部工具栏的“把这张卡移到今天最后”按钮（或从命令面板执行“把这张卡移到今天最后”），确认当前卡移到队列最后、下一张显示正面；确认卡片复习次数、到期时间和复习记录均未改变；尝试在揭开答案后移动，确认下一张从正面开始；重新加载复习队列，确认恢复原有今日排序。

## English

This release improves how revealed image occlusion masks look and adds a "move to the end of today's queue" action that only changes the display order of the current review session:

- **Revealed image masks show translucent tints**: instead of disappearing when the answer is shown, masks stay as a transparent overlay. The asked group uses a lighter version of the cloze-answer green, while other groups use a translucent grey shadow. Masks remain opaque before reveal, so the picture stays hidden until you check your answer;
- **Clear distinction between current and other groups**: the asked group's green tint matches cloze answers but is lighter, and non-current groups appear as a subtle grey shadow. The "mask all groups" setting still controls whether other groups are shown (on: grey shadows; off: only the asked group's answer area), consistently across review, browse preview, and image zoom;
- **Move the current card to the end of today's queue**: the review toolbar now has a "Move this card to the end of today's queue" button, also available as a command. Clicking it moves the current card to the end of this session's queue and shows the next card immediately. No rating or review log is written, and FSRS, due dates, and the card's original order are untouched; only the current session's display order changes, and rebuilding the queue or starting a new session returns to the normal schedule order;
- **Moving after revealing stays clean for the next card**: moving after the answer is shown opens the next card on its question side; trying to move the last card gives a notice without changing the queue.

**Please test**

1. Open an image occlusion card with multiple groups and confirm masks are opaque before reveal; after reveal, confirm the asked group has a light green translucent tint and other groups have a translucent grey shadow while the picture remains readable; toggle "mask all groups" to confirm other group shadows show or hide accordingly;
2. In the review view, click the "Move this card to the end of today's queue" toolbar button (or run "Move this card to the end of today's queue" from the command palette) and confirm the current card moves to the end and the next card opens on its question side; verify review count, due date, and review log are unchanged; move a card after revealing the answer and confirm the next card starts on its front side; reload the review queue and confirm the original today's order is restored.
