# 1.0.64

## 中文

这一版修复切回复习页后空格偶尔不能揭示答案的问题。

- 从笔记编辑器、搜索框或其他标签切回复习页时，键盘焦点会重新交回复习视图；
- 空格和 Enter 继续用于揭示答案，评分快捷键也恢复正常；
- 鼠标点击「显示答案」一直可用，不受影响；
- 切到其他视图时不会反过来抢走那里的键盘焦点。

**请测试**

1. 打开复习页，再切到一条笔记并在编辑器里点一下；
2. 切回复习页后直接按空格，确认答案能揭示；
3. 再切到搜索框或其他标签，切回来测试 Enter 和评分快捷键。

## English

This release fixes Space occasionally not revealing the answer after returning to the review view.

- Returning to the review view from a note editor, search field or another tab now restores keyboard focus to the review view;
- Space and Enter still reveal the answer, and the rating shortcuts work again;
- Clicking Show answer with the mouse remains unaffected;
- Switching to another view does not steal its keyboard focus.

**Please test**

1. Open the review view, switch to a note and click inside its editor;
2. Switch back to review and press Space; the answer should reveal;
3. Repeat with the search field or another tab, then test Enter and the rating shortcuts.
