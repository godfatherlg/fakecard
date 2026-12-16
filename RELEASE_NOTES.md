# 1.0.96

## 中文

这一版统一了牌组管理入口，补齐卡片移动路径，并修复牌组下拉框中长名称遮挡下拉箭头的问题。

- **统一的「管理牌组」**：
  - 设置 → 牌组、卡片面板、编辑器工具栏和浏览视图都可以打开同一个「管理牌组」弹窗；
  - 在弹窗顶部输入名称即可新建牌组，创建后会在当前卡片面板中自动选中；
  - 每个牌组一行显示卡片数量，点「重命名」可直接改名；
  - 重命名会同步更新该牌组下的所有卡片，以及默认牌组、按牌组每日上限、保存的筛选条件和考试计划；
  - 牌组名为空或与已有牌组重名时会被拦截并提示；
  - 重命名后，今日已复习数量会按新牌组名统计，之前按旧牌组名记录的复习也能正确计入；
- **卡片移动更方便**：
  - 浏览视图预览里直接修改「牌组」即可移动当前卡片，并提示「已移动到牌组：xxx」；
  - 卡片操作栏的「移动到…」可选择目标牌组，菜单底部也能直接打开「管理牌组」；
  - 勾选多张卡片后可批量移动到目标牌组；
  - 移动完成后会自动刷新列表和状态栏；
- **牌组下拉框箭头不再被遮挡**：
  - 修复自定义样式覆盖下拉框右侧内边距的问题，长牌组名只在箭头前截断；
  - 浏览预览、编辑器工具栏、浏览筛选和批量移动的下拉框使用统一宽度范围，过长的牌组名不会再撑开或挤窄界面；
  - 复习栏、导图面板等使用原生下拉框的界面保持箭头区域完整；
  - 卡片面板中较窄的牌组行会自动换行，不再把下拉框挤没；
- **其他修复**：
  - 源码改用 Obsidian 的 `createEl` / `createSpan` 辅助方法，清除插件审查中的 `prefer-create-el` 警告。

**请测试**

1. 从设置 → 牌组、卡片面板、编辑器工具栏和浏览视图分别打开「管理牌组」，确认弹窗可以正常打开并显示各牌组的卡片数量；
2. 新建一个牌组，确认创建后当前卡片面板会选中它；再重命名牌组，确认其中的卡片、默认牌组、每日上限、筛选条件和考试计划都同步更新；
3. 尝试使用空名称或已有牌组名重命名，确认会被拦截并提示；
4. 在浏览视图中分别用预览里的牌组下拉、「移动到…」单张菜单和勾选多张后的批量「移动到…」移动卡片，确认提示、列表和状态栏都正确更新；
5. 使用较长的中文或英文牌组名，检查浏览预览、编辑器工具栏、浏览工具栏、复习栏和卡片面板中的下拉框，确认牌组名不会遮挡下拉箭头，下拉框宽度保持一致。

## English

This release unifies deck management, makes moving cards easier, and fixes long deck names covering the dropdown chevron.

- **Unified Manage decks dialog**:
  - Open the same Manage decks dialog from Settings → Decks, card panels, the editor toolbar and Browse;
  - create a new deck from the input at the top of the dialog; the card panel that opened it selects the new deck right away;
  - each deck row shows its card count and has a Rename button;
  - renaming updates every card in that deck plus the default deck, per-deck daily limits, saved filters and exam plans;
  - empty or duplicate deck names are rejected with a notice;
  - after a rename, today's reviewed count follows the new deck name, including reviews already recorded under the old name;
- **Easier card moving**:
  - change the Deck directly in the Browse preview to move the selected card, with a "Moved to deck: …" notice;
  - use Move to… on the card actions to pick a target deck; the bottom of that menu also opens Manage decks;
  - check several cards to move them all with the bulk Move to… selector;
  - the list and status bar refresh after every move;
- **Deck dropdown chevrons stay visible**:
  - custom select padding no longer overwrites the right-hand space reserved for the native chevron, so long deck names truncate before the arrow;
  - Browse preview, the editor toolbar, the Browse filter and the bulk move selector use consistent width ranges instead of growing or squeezing the layout;
  - native deck dropdowns such as the review bar and mind map panel keep their full arrow area;
  - narrow deck rows in card panels wrap instead of crushing the selector;
- **Other fixes**:
  - replaced manual `document.createElement` calls with Obsidian's `createEl` / `createSpan` helpers, clearing the `prefer-create-el` source warnings.

**Please test**

1. Open Manage decks from Settings → Decks, a card panel, the editor toolbar and Browse; confirm the dialog opens and shows each deck's card count;
2. Create a new deck and confirm the opening card panel selects it; rename a deck and confirm its cards, the default deck, daily limits, saved filters and exam plans all follow the new name;
3. Try renaming to an empty name or an existing deck name; confirm it is rejected with a notice;
4. In Browse, move cards with the preview Deck dropdown, the single-card Move to… menu and the bulk Move to… selector after checking several cards; confirm the notices, list and status bar update correctly;
5. With a long Chinese or English deck name, check the dropdowns in the Browse preview, editor toolbar, Browse toolbar, review bar and card panels; confirm the name does not cover the chevron and the selector widths stay consistent.
