# 1.0.70

## 中文

这一版修复复习页空格偶尔完全无响应的问题，尤其是从 WorkBuddy/Chatterfly 语音输入切回 Obsidian 之后。

- 以前的键盘处理只认 `event.code === 'Space'`；输入法或语音组件产生的事件可能只有 `key === ' '`，`code` 为空或 `Unidentified`，于是空格被静默忽略；
- 现在空格同时识别 `code`、`key`（空格/Spacebar）和 Enter 的对应值；
- Space/Enter 监听改到 **window 捕获阶段**，避免被 Obsidian 的快捷键作用域或其他处理器提前截断；
- 只处理当前活动复习视图的按键，不会影响笔记编辑器；
- 保留原有的成对 keydown/keyup 处理，空格评分后不会再次揭示下一张。

**请测试**

1. 在复习页按空格，确认答案揭示；
2. 在答案面按空格评「良好」，确认进入下一张且下一张答案没有被自动揭示；
3. 用 ChatFly/WorkBuddy 语音输入后切回来，再按空格测试；
4. 在其他 Obsidian 页面打字，确认空格输入不受影响。

## English

This release fixes Space occasionally doing nothing in the review view, especially after switching back from WorkBuddy/Chatterfly voice input.

- The old handler only accepted `event.code === 'Space'`; IME or voice tools can emit `key === ' '` with an empty or `Unidentified` `code`, so the key was silently ignored;
- Space now accepts both `code` and `key` (space/Spacebar), with matching Enter handling;
- Space/Enter listeners now run in the **window capture phase**, so Obsidian's key scope or another handler cannot stop them first;
- Only the active review view handles these keys; note editors are unaffected;
- The existing paired keydown/keyup handling is retained, so rating with Space does not reveal the next card.

**Please test**

1. Press Space in review and confirm the answer reveals;
2. Press Space on the answer side to rate Good; the next card should appear without its answer revealing;
3. Use ChatFly/WorkBuddy voice input, switch back and press Space;
4. Type in another Obsidian page and confirm Space still works there.
