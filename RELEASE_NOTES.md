# 1.0.100

## 中文

这一版只调整了子卡失败计分：开启新卡学习步骤（例如 `1m 10m`）后，同一段学习流程即使跨天也只保留最后一次评分，不再按自然日重复累计。

- 新卡第一次评分仍然不计入子卡失败分；
- 新卡仍在自定义学习流程中时，同一流程跨天也只按最后一条跟进评分计算：
  - 最后是 Hard：记 1 分，加上该次评分的超时分；
  - 最后是 Again：保留设置里的 Again 权重，加上该次评分的超时分；
  - 最后是 Good / Easy：按通过结束失败累计；
- 卡片毕业后再进入正常复习，失败仍按原规则逐条累计；
- 调度、学习步骤间隔、队列等其他逻辑保持不变。

**请测试**

1. 用 `1m 10m` 学习步骤的新卡：第一次评 Hard 后关闭，第二天卡片仍处于学习中再评 Hard，确认子卡失败分只算最后一次 Hard，不会把两天叠加；
2. 若流程最后一条评 Again，确认仍按设置的 Again 权重计分；
3. 若流程最后一条评 Good，确认失败累计清零；卡片毕业后继续出现复习失败时，正常逐条累计。

## English

This release only changes the child-card failing score: with new-card learning steps (for example `1m 10m`), a single learning flow is scored by its last follow-up rating even when the flow spans multiple days, instead of accumulating once per local day.

- The first rating of a new card still never counts towards the child-card failing score;
- While the new card is still inside its custom learning flow, the whole flow counts only its latest follow-up rating, even across days:
  - ending on Hard adds 1 point plus that review's slow points;
  - ending on Again keeps the configured Again weight plus that review's slow points;
  - ending on Good / Easy ends the failing run;
- After the card graduates and returns to normal reviews, failures accumulate one by one as before;
- Scheduling, learning-step intervals, queues and other logic are unchanged.

**Please test**

1. With a new card using `1m 10m` steps: rate it Hard once and close the app, then rate it Hard again the next day while it is still in learning; confirm the child-card failing score counts only the final Hard instead of adding both days;
2. If the flow ends on Again, confirm it still uses the configured Again weight;
3. If the flow ends on Good, confirm the failing score clears; after graduation, confirm normal review failures accumulate as before.
