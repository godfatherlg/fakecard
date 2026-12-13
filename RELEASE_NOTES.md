# 1.0.87

## 中文

这一版让每日新卡额度可见，并允许在额度用完后临时再学一批新卡。

- 复习页工具栏显示 `今日新卡 已学/上限`；
- 悬停可看到今日剩余额度、当前牌组还有多少新卡；
- 复习完成页显示今日新卡使用情况；
- 额度用完且牌组里还有新卡时，完成页显示「再学 N 张新卡」；
- 加量按当前牌组实际剩余新卡数和「今天多学一点」步长取较小值；
- 加量只对本次会话有效，不修改每日设置；
- 撤销一条新卡评分时，额度会归还；
- 新卡额度仍是全局的，不按牌组分别计算。

**请测试**

1. 复习页确认工具栏出现 `今日新卡 X/Y`；
2. 把当天新卡额度用完，确认完成页显示今日新卡用量和「再学 N 张新卡」；
3. 点击后确认队列重新出现新卡，工具栏额度增加；
4. 撤销一条新卡评分，确认额度数字减少回退；
5. 确认每日设置里的新卡上限没有被这个按钮修改。

## English

This release makes the daily new-card allowance visible and adds a temporary way to study another batch after it runs out.

- The review toolbar shows `New today used/limit`;
- Hovering shows today's remaining allowance and how many new cards this deck holds;
- The finished page shows today's new-card usage;
- When the allowance is used up and the deck still has new cards, it offers "Study N more new cards today";
- The batch is capped by the deck's actual remaining new cards and the "study more" step;
- The boost lasts for this session only and does not change daily settings;
- Undoing a new-card rating returns its slot;
- The new-card allowance remains global, not per-deck.

**Please test**

1. Confirm the review toolbar shows `New today X/Y`;
2. Use up today's new cards and confirm the finished page shows the usage and the extra-batch button;
3. Click it and confirm new cards return with the toolbar quota increased;
4. Undo a new-card rating and confirm the count goes back;
5. Confirm the daily new-card setting itself was not changed.
