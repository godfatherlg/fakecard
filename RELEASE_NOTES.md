# 1.0.101

## 中文

这一版包含两项体验修复：

- **子卡失败提示改为常驻**：失败分达到上限后，「建子卡」按钮会持续显示红色并带分数徽标（例如 `4/4`），刷新或下次再看到这张卡也不会消失；刚越过阈值的那次评分后仍会立即弹出建子卡提示。
- **可重新计数失败分**：在越线弹窗或已变红按钮的菜单里选择「重新计数失败分」，只为当前卡片保存一个新的计数起点，之后从 0 重新累计；不删除复习记录，也不改变统计和排程。
- **修正超时加分显示**：记忆答案超时的徽标现在会先显示 `+0.5`（1.5 倍预算），继续超到 2 倍预算后更新为 `+1`，不会提前停在 `+0.5`；实际评分记录与显示一致。

**请测试**

1. 让一张卡的失败分到达上限，确认当次评分后仍立即弹窗；取消后按钮保持红色并显示分数徽标；
2. 在弹窗或红色按钮菜单中重新计数，确认红色状态消失、失败分从 0 开始，复习历史和排程未变；
3. 记忆答案时分别超过预算约 1.5 倍和 2 倍，确认提示从 `+0.5` 变为 `+1`。

## English

This release includes two usability fixes:

- **Child-card failing hint stays visible**: Once the failing score reaches the threshold, the child-card button stays red with a score badge (for example `4/4`) across refreshes and later showings of the card; the prompt still appears immediately after the rating that crosses the threshold.
- **Reset failing score**: Choose "Reset failing score" in the threshold prompt or the red button menu to store a new per-card counting start point. The score starts again from zero without deleting review history or changing statistics or scheduling.
- **Fix slow-answer badge display**: The answer-side overtime badge now shows `+0.5` at 1.5x the budget and updates to `+1` at 2x instead of freezing early at `+0.5`; the recorded score matches the display.

**Please test**

1. Let a card's failing score reach the threshold; confirm the prompt still appears immediately after that rating and, after canceling, the button stays red with its score badge;
2. Reset the failing score from the prompt or the red button menu; confirm the red state clears, the score starts from zero, and review history and scheduling are untouched;
3. Exceed the answer-side budget by roughly 1.5x and then 2x; confirm the badge changes from `+0.5` to `+1`.
