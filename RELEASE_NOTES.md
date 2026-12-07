# 1.0.65

## 中文

这一版修复复习页“卡片还在、鼠标能翻面，但空格和 Enter 没反应”的问题。

- **队列 loading 不再锁住键盘**：只要屏幕上有卡片，空格和 Enter 就能揭示答案，不再被后台队列刷新挡住；
- **队列失败会复位**：复习队列构建失败或卡住时，`loading` 一定会结束，并显示「无法加载复习队列」，不会让页面永久卡在不可用状态；
- **保留输入法/窗口兜底**：切回 Obsidian、语音输入组合结束、以及 keydown 被输入法吞掉时，仍会恢复焦点或用 keyup 兜底；
- 鼠标「显示答案」和评分按钮逻辑不变。

**请测试**

1. 在复习页按空格和 Enter，确认能揭示答案；
2. 切到 WorkBuddy/其他窗口再切回来，立即按空格；
3. 用 Chatterfly 语音输入后切回，立即按空格；
4. 如果仍然无响应，请把当时是否鼠标可点、焦点在哪告诉我。

## English

This release fixes the review view where the card is visible and the mouse works, but Space and Enter do nothing.

- **A loading queue no longer locks the keyboard**: while a card is on screen, Space and Enter reveal it even if a queue refresh is in flight;
- **Queue failures reset cleanly**: if building the review queue fails or hangs, loading is always cleared and a “Could not load the review queue” notice appears, instead of leaving the view permanently unusable;
- **IME/window fallbacks stay**: returning to Obsidian, finishing a voice-input composition, and a missing keydown still recover focus or use the keyup fallback;
- The mouse Show answer and rating behavior are unchanged.

**Please test**

1. Press Space and Enter in review and confirm the answer reveals;
2. Switch to WorkBuddy or another window, come back and press Space immediately;
3. Use Chatterfly voice input, return and press Space immediately;
4. If it still does nothing, tell me whether the mouse works and where focus is.
