# 1.0.60

## 中文

这一版修复复习页的普通内部链接和编辑面板的撤销。

- **复习页内部链接可点击**：笔记链接、标题链接以及图片 / 视频等文件链接现在都能从复习页打开；普通点击在新标签页打开，Ctrl/Cmd + 点击用分屏。`obsidian://` 等外部链接保持原样。
- **编辑面板 Ctrl+Z 生效**：问答和挖空面板在输入后立即按 Ctrl+Z，会先把当前输入补进撤销历史，再回到上一状态；第一次撤销不再失效。撤销事件也不会继续冒泡到复习页的「撤销评分」快捷键。
- **媒体链接说明**：视频链接现在能打开视频视图；`#t=...` 是否精确跳到对应秒数仍取决于 Obsidian 对普通媒体链接的支持，本次修复的是链接打不开的问题。

**请测试**

1. 在复习问题面点击 `[[笔记]]`、`[[笔记#标题]]` 和图片 / 视频文件链接，确认能打开；Ctrl/Cmd + 点击确认分屏。
2. 打开问答或挖空编辑面板，输入文字后立刻按 Ctrl+Z，确认第一次就能撤销。
3. 确认在编辑面板按 Ctrl+Z 不会触发复习页的撤销评分。

## English

This release fixes ordinary internal links in review and undo in the edit panels.

- **Internal links work in review**: note links, heading links and image/video file links now open from the review pane. A normal click opens a new tab; Ctrl/Cmd-click opens a split. External `obsidian://` links are unchanged.
- **Ctrl+Z works in the editors**: after typing in the Q&A or cloze panel, the first Ctrl+Z now flushes the pending edit into the history before undoing. Undo no longer bubbles up to the review rating undo shortcut.
- **Media links**: video links now open the video view. Whether `#t=...` seeks to an exact second still depends on Obsidian's handling of ordinary media links; this release fixes the link not opening.

**Please test**

1. From a review question, click a `[[note]]`, `[[note#heading]]` and an image/video file link; confirm they open. Try Ctrl/Cmd-click for a split.
2. Open the Q&A or cloze editor, type, then press Ctrl+Z immediately; the first undo should work.
3. Confirm Ctrl+Z in the editor does not also undo a review rating.
