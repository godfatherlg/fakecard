# 1.0.84

## 中文

这一版让记混卡标记直接显示本卡的历史记混次数。

- 按钮显示成 `记混卡标记（N 次）`；
- 次数来自真实复习日志里的 `mixed` 标记；
- 统计范围与子卡弹窗一致：最近 100 条日志、最多 730 天；
- 不是根据作答时间或按钮是否亮着推算的；
- 按钮亮起只表示“本次评分要带记混标记”，评完自动重置；
- 历史次数保留并继续累计；
- 子卡弹窗继续显示“复习 N 次，其中记混 M 次（百分比）”。

**请测试**

1. 打开一张有过记混记录的卡，确认按钮显示次数；
2. 点标记后确认没有立即评分；
3. 评分后重新打开同一张卡，确认次数更新；
4. 没有记混日志的卡显示 `记混卡标记（0 次）`。

## English

This release shows the card's historical mixed-up count on the mark button.

- The button reads `Mixed-up mark (N)`;
- The count comes from `mixed` flags in real review logs;
- The window matches the child prompt: latest 100 logs, up to 730 days;
- It is not inferred from answer time or from the button being active;
- The active state only means the next rating will carry the mark, and resets after rating;
- The historical count remains and keeps accumulating;
- The child prompt still shows "N reviews, M mixed up (percent)".

**Please test**

1. Open a card with mixed-up history and confirm the count appears;
2. Click the mark and confirm it does not rate immediately;
3. Rate, reopen the card, and confirm the count updates;
4. A card with no mixed logs shows `Mixed-up mark (0)`.
