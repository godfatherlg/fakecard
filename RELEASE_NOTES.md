# 1.0.114

## 中文

本次更新改进列表折叠、每日额度持久化以及多组挖空/图片蒙版的答案定位：

- **列表折叠**：只有列表项首行会触发折叠，点击下方缩进内容、续行空白或嵌套内容不会再误折叠到外层标题；
- **列表缩进线**：有序和无序列表项都会在首行之后绘制连续缩进线，覆盖普通续行与嵌套列表；折叠时缩进线隐藏，展开后恢复，并移除重叠的原生嵌套列表缩进线；
- **每日额度保存**：完成页「加新卡」「加复习」的临时额度按学习日保存，重载插件或重启 Obsidian 后当天仍然有效；进入下一个学习日或修改每日刷新时间后自动清空，提示文案相应改为「今天」；
- **挖空答案定位**：长的多组挖空卡点击显示答案后，会自动定位当前组答案到视野中央或保持可见（同一组有多处时选正面视野中最近的一处），不再跳回卡片顶部；
- **图片蒙版答案定位**：图片蒙版卡点击显示答案后，等图片加载和保存的缩放就绪，会把当前组蒙版定位到视野中央或保持可见（支持水平和垂直滚动）；整图已可见时不滚动。

**请测试**

1. 在长列表卡片或复习页点击列表项首行应正常折叠/展开，点击下方缩进内容不应再折叠；确认无序和有序列表的缩进线从首行之后连续显示。
2. 完成复习后点「加新卡」或「加复习」，重载插件或重启 Obsidian，确认当天的额外额度仍然生效；改变每日刷新时间后旧额度应清空。
3. 在长文本多组挖空卡中滚动到某一组挖空后点击显示答案，确认视图定位到该组答案并居中或保持可见。
4. 在放大或较高的图片蒙版卡中滚动到某个蒙版后点击显示答案，确认当前组蒙版居中或仍在视野内；未放大整图可见时不应无谓跳动。

## English

This update improves list folding, daily allowance persistence, and answer positioning for multi-group cloze and image occlusion cards:

- **List folding**: only a list item's first line toggles its fold. Clicking indented content, blank area beside continuation lines, or nested content below no longer collapses the outer item;
- **List indentation guides**: ordered and unordered list items now draw one continuous guide from the first line of their body through nested lists. The guide hides while collapsed and returns when expanded; overlapping native nested-list guides are removed;
- **Daily allowance persistence**: temporary boosts from "Add new cards" and "Add reviews" on the finish page are saved for the current study day. They survive a plugin reload or Obsidian restart and expire at the next study-day rollover or when the daily rollover hour changes; wording now says "today";
- **Cloze answer positioning**: revealing a long multi-group cloze card now brings the asked group's answer into the centre of the view or keeps it visible (when a group occurs several times, it picks the occurrence closest to the front view), instead of jumping back to the top of the card;
- **Image occlusion answer positioning**: revealing an image occlusion card waits for the image and saved zoom to be ready, then brings the asked mask group into the centre of the view or keeps it visible with both horizontal and vertical scrolling; nothing scrolls when the whole picture is already visible.

**Please test**

1. In a long list card or in review, clicking a list item's first line should fold/expand normally, and clicking indented content below should not collapse it; unordered and ordered lists should show continuous indentation guides from the first body line onward.
2. After finishing a review, click "Add new cards" or "Add reviews", reload the plugin or restart Obsidian, and confirm the extra allowance for today is still active; changing the daily rollover hour should clear the old allowance.
3. In a long multi-group cloze card, scroll to one cloze group and click Show answer; confirm the view lands on that group's answer and keeps it centred or visible.
4. In a zoomed or tall image occlusion card, scroll to a mask and click Show answer; confirm the asked mask group is centred or still visible, and that nothing scrolls when the unzoomed picture already fits.
