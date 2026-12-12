# 1.0.85

## 中文

这一版把巩固从正常复习页里拆出来，避免打开巩固时覆盖正在进行的复习。

- 巩固使用独立标签页，顶部显示「巩固」；
- 正常复习标签页保持不变，可以来回切换；
- 巩固评分后立即写入日志、关闭巩固页，并回到刷新后的统计页；
- 巩固页跳过或退出也会回到统计页；
- 退出巩固不会写日志、不改调度，并带确认；
- 24 小时内复习过的困难卡在统计页变灰、显示「今日复习」、不可再点；
- 巩固困难/路径/鉴别/混淆按钮排除这些刚复习过的卡；
- 24 小时后自动恢复。

**请测试**

1. 打开正常复习，再打开一张巩固卡，确认出现两个独立标签页；
2. 给巩固卡评分，确认巩固页关闭并回到统计页；
3. 确认正常复习页仍在，当前卡没有被替换；
4. 回到统计页，确认刚巩固的卡变灰、点击无反应，并从未巩固按钮中排除；
5. 在巩固页点退出，确认可选择「继续巩固」或「退出且不记录」。

## English

This release separates consolidation from the normal review page so opening consolidation no longer replaces a review session in progress.

- Consolidation opens in its own tab labelled "Consolidation";
- The normal review tab is left untouched and can be switched back to;
- Rating a consolidation card writes the log, closes the consolidation tab, and returns to the refreshed stats page;
- Skipping or exiting consolidation also returns to stats;
- Exiting consolidation writes no log and does not change the schedule, with a confirmation;
- Hard cards reviewed in the last 24 hours are greyed out, show "Reviewed today", and cannot be clicked;
- The hard/path/differentiation/mixed consolidation buttons exclude those cards;
- They return automatically after 24 hours.

**Please test**

1. Open normal review, then open a consolidation card and confirm two separate tabs;
2. Rate the consolidation card and confirm its tab closes and stats returns;
3. Confirm the normal review tab still shows the same card;
4. Check stats: the just-consolidated card is greyed out, unclickable, and excluded from the buttons;
5. On the consolidation page, exit and confirm "Keep consolidating" / "Exit without rating".
