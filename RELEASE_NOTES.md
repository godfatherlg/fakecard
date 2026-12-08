# 1.0.69

## 中文

这一版加入编辑/建子卡暂停计时，并把 fakecard 的 tooltip 改得更轻、更小。

- 打开问答/挖空编辑页、图片/导图编辑面板时，作答和记忆计时暂停；关闭或取消编辑后恢复；
- 点「建子卡」后的确认框、类型菜单和子卡编辑面板全程暂停，取消或关闭后恢复；
- 编辑和子卡暂停与失焦、录音、播放暂停共用状态，可以叠加；
- 复制、图片全屏、Obsidian 内链接、切标签仍然继续计时；
- fakecard 的 tooltip 改为跟随主题的浅色/次级灰背景，限制最大宽度 260px，悬停 500ms 后才出现；
- tooltip 样式只作用于 fakecard，Obsidian 其他原生提示保持不变。

**请测试**

1. 打开问答编辑页，确认计时停住；关闭编辑后继续；
2. 点建子卡，在确认框和子卡编辑面板期间确认计时停住；取消后继续；
3. 鼠标悬停几个工具栏图标，确认提示是浅色、小宽度，不再大面积遮挡内容；
4. 确认 Obsidian 其他地方的提示没有变色。

## English

This release adds pause-on-edit/child-work for the review clocks and makes fakecard tooltips lighter and smaller.

- Opening a Q&A/cloze editor, image panel or map panel pauses both clocks; closing or cancelling resumes them;
- The child-card flow pauses from the confirmation dialog through the type menu and child editor, and resumes on cancel or close;
- Editing/child pauses share the pause state with blur, recording and playback, so they can stack;
- Copy, image full screen, links and tab switches inside Obsidian keep counting;
- fakecard tooltips now use a theme-aware light/secondary background, a 260px maximum width and a 500ms hover delay;
- Only fakecard tooltips are restyled; Obsidian's native tooltips elsewhere are untouched.

**Please test**

1. Open a Q&A editor and confirm the clocks freeze; close it and confirm they resume;
2. Start the child-card flow and confirm the clocks stay paused through the prompt and child editor; cancel and confirm they resume;
3. Hover a few toolbar icons; the tooltip should be light, narrow and no longer cover a large area;
4. Confirm tooltips elsewhere in Obsidian are unchanged.
