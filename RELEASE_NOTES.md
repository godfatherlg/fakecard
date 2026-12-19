# 1.0.108

## 中文

这一版包含填空卡的列表拆分优化和可配置的每日刷新时间：

- **独立填空卡只按一级列表拆卡**：用右键文件、右键选中文字新建独立填空卡，以及从笔记或选中行生成独立填空时，只按一级列表项拆成卡片（无序和有序列表都支持）；一级列表项下面嵌套的子列表保留在所属一级卡中，不再把每个子项都拆成单独卡片。
- **分组填空按一级列表项归组**：分组填空卡同样把每个一级列表项作为一组，该一级项内嵌套子项的所有高亮共用同一个 `c1/c2/...` 组号，不再每个子项各占一组；平铺的一级列表仍保持一项一组。
- **新增“每日刷新时间”设置（默认凌晨 4 点）**：位于设置 → 每日节奏 → 每日刷新时间（0-23 点），默认 4，与 Anki 一致，方便熬夜学习：凌晨 1-3 点复习仍算前一天。新卡和复习额度、今日统计、连续天数、到期预测、`rated` 搜索、“埋藏到明天”以及状态栏、复习页、浏览页和统计页都会跟随这个刷新时间；到点会自动刷新，窗口重新聚焦时也会补查是否跨天。
- **历史日志自动按学习日重新归类**：升级或修改刷新时间后，会按每条复习记录的实际时间戳重新归入对应学习日文件，不删除日志、不改 FSRS 排期；旧数据中 0 点到刷新时间之间的复习会归到前一天（例如之前凌晨 2-3 点学的 20 张新卡会回到前一天，第二天额度恢复）。迁移安排在 Vault 就绪后执行，并带一次延迟重试，避免大库启动时漏执行。
- **兼容性**：默认刷新时间为凌晨 4 点，可在设置中改为 0-23 的任意整点；设为 0 即恢复自然日午夜刷新。

**请测试**

1. 用包含一级项和嵌套子项的有序/无序列表，分别通过右键文件、右键选中文字测试“新建独立填空卡”：应只按一级项成卡，嵌套子项保留在所属一级卡内。
2. 用同样的列表测试“新建分组填空卡”以及从笔记/选中行生成分组填空卡：同一个一级项及其子项应共用同一组（c1/c2...），不再每个子项单独一组。
3. 打开设置 → 每日节奏，确认“每日刷新时间（0-23 点）”默认为 4；观察牌组的“今日新卡”显示，凌晨 0-4 点的复习应计入前一天，到 4 点后额度刷新；修改刷新时间后，队列和统计应立即按新时间更新。

## English

This release brings two cloze-list improvements plus a configurable study-day rollover:

- **Independent cloze cards split by first-level list items only**: creating independent cloze cards from a file, a selection, or generating from a note or selected lines now splits only first-level list items (ordered and unordered both supported). Nested sublists stay inside their parent card instead of each nested item becoming a separate card.
- **Grouped cloze cards group by first-level list item**: each first-level item is one group; all highlights inside it, including nested subitems, share the same `c1/c2/...` group instead of each subitem taking its own group. Flat first-level lists still get one group per item.
- **New "Daily refresh hour" setting (default 4 AM)**: under Settings → Daily pace → Daily refresh hour (0-23), default 4, matching Anki so studying at 1-3 AM still counts for the previous day. New-card and review quotas, today's stats, streak, due forecast, `rated` search, bury-until-tomorrow, the status bar, review view, Browse and Statistics all follow this study-day boundary. Views refresh automatically at the rollover hour and catch up when the window regains focus.
- **Existing review logs are re-filed automatically**: after upgrading or changing the hour, review logs are regrouped into study-day files by their timestamps. Logs and FSRS schedules are preserved; reviews between midnight and the rollover hour move to the previous day (for example, 20 new cards studied at 2-3 AM no longer consume the next day's quota). The migration runs after the vault is ready and retries once shortly after, so large vaults cannot skip it at startup.
- **Compatibility**: the rollover hour defaults to 4 AM and can be set to any whole hour 0-23; set it to 0 for the old midnight boundary.

**Please test**

1. With ordered and unordered lists containing first-level items and nested subitems, try "New independent cloze cards" from both the file menu and the selection menu: cards should follow first-level items only, with nested items kept inside their parent card.
2. With the same list, try "New grouped cloze card" and generating grouped cloze from a note or selected lines: one first-level item and its subitems should share one group (c1/c2...), not one group per subitem.
3. Open Settings → Daily pace and confirm "Daily refresh hour (0-23)" defaults to 4; check a deck's "New today" count, with reviews at 0-4 AM belonging to the previous day and quotas rolling over at 4 AM; changing the hour should immediately update queues and statistics.
