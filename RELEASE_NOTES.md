# 1.0.102

## 中文

这一版主要修复界面动态变化时的布局抖动，并改进答案底部学习笔记的展开体验：

- **动态按钮和胶囊不再挤压布局**：
  - 建子卡按钮失败分达到上限变红时，保持固定 `26×26` 尺寸，不再插入分数徽标；失败分仍可在悬停提示和按钮菜单中查看；
  - 计时胶囊变橙、变红以及显示 `超时：Hard +0.5` / `+1` 时宽度和高度保持不变，加分提示改为胶囊下方不参与布局的小标签；
  - 录音按钮、记混卡标记按钮、浏览页排序表头和页面导航按钮都会预留状态切换后的空间，切换文案、次数或箭头时不再撑宽或挤压相邻内容。
- **展开路径点 / 鉴别点自动滚动**：在长答案底部展开学习笔记时，正文会自动向下滚动；短笔记滚到完整可见，长笔记回到标题和开头，收起笔记不影响当前滚动位置。

**请测试**

1. 复习一张答案较长的卡片，确认计时胶囊变红时工具栏和正文不跳动，`+0.5` 和 `+1` 正常显示；
2. 让一张卡的失败分到达上限，确认建子卡按钮变红但尺寸不变，悬停提示和菜单仍能看到分数与重新计数；
3. 在录音、记混卡标记出现次数、浏览页切换排序、统计/浏览切换页签时，确认按钮和相邻内容不抖动；
4. 在长答案底部展开「路径点」或「鉴别点」，确认正文自动滚动并显示展开内容；收起时不会改变滚动位置。

## English

This release focuses on layout stability when controls change state and on reading notes near the bottom of the answer:

- **Dynamic buttons and the countdown capsule no longer squeeze the layout**:
  - When the child-card failing score reaches the threshold, the button turns red at a fixed `26×26` size without inserting a score badge; the failing score remains available in the tooltip and reset menu;
  - The countdown capsule keeps the same width and height while it turns orange or red and shows `Too slow: +0.5 Hard` / `+1`; the overtime hint is now a small tag attached below the capsule and does not participate in layout;
  - The record button, mixed-up mark button, browse sort headers, and page-tab buttons reserve space for their changing labels, counts, or arrows, so switching states no longer widens or squeezes neighboring content.
- **Auto-scroll when opening recall path / differentiation notes**: Opening a study note near the bottom of a long answer scrolls the reading pane down automatically; short notes scroll just enough to show the whole note, long notes bring their heading and beginning back to the top, and closing a note leaves the scroll position unchanged.

**Please test**

1. Review a card with a long answer; confirm the toolbar and body stay put when the countdown capsule turns red and that `+0.5` and `+1` appear correctly;
2. Let a card's failing score reach the threshold; confirm the child-card button turns red at the same size and the tooltip and menu still show the score and reset action;
3. Toggle recording, let mixed-up mark counts load, change the browse sort column, and switch between Stats/Browse tabs; confirm buttons and neighboring content do not jump;
4. Expand "Recall path" or "Differentiation point" near the bottom of a long answer; confirm the pane scrolls to show the opened content and closing it does not move the scroll position.
