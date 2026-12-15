# 1.0.94

## 中文

这一版修复新卡首日误触发子卡的问题，并给慢答累计 Hard 分设置上限。

- **新卡首评不计入子卡失败分**；
- **开启 1 分钟、10 分钟学习步骤时**：
  - 新卡首日的第一次复习不计；
  - 同一天后续因学习步骤产生的多次复习，最多只保留最新的一条；
  - 不会因为 1m/10m 反复复习而重复累计失败分；
- **关闭学习步骤时**：
  - 首日只有一次首评，按正常一次计算，不再套用首日去重；
- **单次慢答累计 Hard 上限**：
  - 每次回答最多累计 2 个慢答步；
  - 默认 0.5/步，因此最多 +1 Hard；
  - 超过 2 倍预算后继续拖时间不会再加分；
  - 历史日志中的超大慢答分在子卡评分时也会按当前设置截断；
- **自动建子卡提示停留当前卡**：
  - 提示出现时不再先跳到下一张卡；
  - 点取消或子卡流程未创建时，才跳到下一张卡；
  - 点建子卡并成功创建后，父卡暂停、队列重载，不再额外跳卡。

**请测试**

1. 新卡（开启 1m/10m 学习步骤）首日反复评 Again/Hard：确认不会在首次或当天重复累计到子卡阈值；
2. 关闭学习步骤后，新卡首评按一次正常计入，但不会因为默认阈值直接触发子卡；
3. 在答案面停留很久导致超时：确认慢答加分最多为 +1 Hard（默认设置）；
4. 对已有失败历史的卡跨过子卡阈值：确认提示出现时仍停留在当前卡，点取消才进入下一张；
5. 点建子卡时走子卡流程；创建成功后父卡被暂停并移出队列，取消子卡则回到下一张。

## English

This release fixes child-card prompts triggering on a new card's first day and caps slow-answer Hard points.

- **First review of a new card is ignored for the child failing score**;
- **With 1m/10m learning steps enabled**:
  - the first review on the new card's first day is ignored;
  - repeated learning-step reviews on that same day keep at most the newest follow-up;
  - day-one repeats no longer accumulate repeatedly;
- **With learning steps disabled**:
  - the day's single first review counts normally, without first-day de-duplication;
- **Slow-answer Hard cap**:
  - each answer accumulates at most 2 slow steps;
  - with the default 0.5 per step, that is at most +1 Hard;
  - staying past 2x the budget no longer adds more;
  - oversized historical slow points are clamped to the current setting during child scoring;
- **Automatic child prompt stays on the current card**:
  - review no longer advances before the prompt is resolved;
  - Cancel or a child flow that creates nothing advances to the next card;
  - Build child card runs the child flow; once created, the parent is paused and the queue reloads without an extra advance.

**Please test**

1. With 1m/10m learning steps enabled, rate a new card Again/Hard repeatedly on day one; confirm it does not cross the child threshold from repeated day-one reviews;
2. With learning steps disabled, confirm the first review counts once normally but default thresholds do not trigger a child prompt by themselves;
3. Stay on the answer side past overtime; confirm slow points are capped at +1 Hard with defaults;
4. Rate a card with failing history across the child threshold; confirm the prompt appears while staying on the current card and Cancel advances only after dismissal;
5. Choose Build child card; confirm the child flow runs and, once created, the parent is paused and leaves the queue; cancelling the child flow advances instead.
