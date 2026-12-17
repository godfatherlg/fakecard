# 1.0.98

## 中文

这一版改进了复习完成页的「加复习 / 加新卡」：不再预设固定数量，改为弹窗由你输入要加几张，并且加出的额度只属于当前牌组，不会串到其他牌组。

- **手动输入要加的张数**：
  - 复习完成页的按钮改为「加复习（还剩 N 张）」和「加新卡」；
  - 点击后弹出输入框，默认空白，只显示可输入范围提示（如 `1 到 3`）；
  - 输入空白、小数、0 或超过可用数量都会被拦截，并提示「请输入 1 到 max 之间的整数」；
  - 确认后按输入张数立即加入当前牌组的队列，只影响本次会话，不会修改每日上限设置；
- **加额按牌组隔离**：
  - 完成页顶部显示当前牌组（如「牌组：ZZN」或「牌组：全部牌组」）；
  - 在某个牌组里点「加复习 / 加新卡」，临时增加的新卡或到期复习额度只对该牌组生效，不串到其他牌组；
  - 「全部牌组」使用独立的共享额度池，不会影响单独进入某个牌组时的上限；
- **设置调整**：
  - 移除「加复习 / 加新卡」的默认数量设置项，弹窗始终由你自己输入；
  - 旧版本保存的默认数量数据会在加载时自动清理；
  - 更新「每天复习上限」的说明文案。

**请测试**

1. 把某个牌组的新卡或复习上限设为 0（或在当天完成全部到期卡后），打开复习完成页，确认能看到当前牌组；
2. 点击「加复习」或「加新卡」，确认输入框初始为空且显示范围提示；留空或输入超过剩余数量，确认提示错误且弹窗不关闭；
3. 输入一个有效张数并添加，确认只加入当前牌组的相应数量卡片；
4. 切换到另一个牌组，确认上一步加的额度不会出现在这个牌组；再切回「全部牌组」，确认共享额度池符合预期；
5. 打开设置页，确认已没有「加复习 / 加新卡默认数量」这一项。

## English

This release improves the "Add reviews" and "Add new cards" actions on the review completion screen: instead of a preset count, a dialog now asks you to type how many cards to add, and the extra allowance stays with the current deck instead of leaking to other decks.

- **Type the number yourself**:
  - the completion-screen buttons now read "Add reviews (N left)" and "Add new cards";
  - clicking one opens a dialog with an empty input and a range hint (for example `1 to 3`);
  - blank, decimal, zero or over-limit input is rejected with a message showing the allowed range;
  - confirming adds the entered number of cards to the current deck for this session only and never changes your daily limits;
- **Per-deck allowances**:
  - the completion screen now shows the current deck (for example "Deck: ZZN" or "Deck: All decks");
  - adding reviews or new cards for one deck only affects that deck and never leaks into other decks;
  - "All decks" has its own shared allowance pool that stays separate from single-deck reviews;
- **Settings cleanup**:
  - removed the default amount setting for add reviews / add new cards; the dialog always starts empty;
  - old saved values of that setting are cleared on load;
  - updated the wording for the daily review limit setting.

**Please test**

1. Set a deck's new-card or review limit to 0 (or finish all due cards for the day), open the review completion screen and confirm the current deck is shown;
2. Click "Add reviews" or "Add new cards" and confirm the input starts empty with a range hint; submit blank or an over-limit value and confirm an error appears without closing the dialog;
3. Enter a valid number and confirm only that many cards from the current deck are added;
4. Switch to another deck and confirm the allowance added above does not apply there; then switch to "All decks" and confirm the shared pool works as expected;
5. Open Settings and confirm the default amount item for add reviews / add new cards is gone.
