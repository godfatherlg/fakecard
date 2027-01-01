# 1.0.121

## 中文

本次更新重做导图的分支布局：分支很多时改用紧凑的淡色背景框，框内不再出现连线，改由淡色一一对应上下级：

- **分列背景框**：直接子节点 **超过 5 条**才画背景框，≤5 条仍是普通向右生长树；背景框内**每列 3 个条目**，列内从上到下、列间从左到右按大纲顺序排列，框本身在右侧各子块的**纵向居中**，父节点到框的入口线水平接入；
- **框内零连线 + 淡色对应**：背景框内部不再画任何连线；框里有下级的条目加一个很淡的半透明背景色（共 6 种区分明显的柔和色相：蓝、橙、绿、紫、金黄、粉，不加粗、不改动原有文字格式），它对应出去的右侧子块/子框、子框内的节点与连线沿用同一淡色，靠颜色配对而不靠密密麻麻的线；
- **框边连线**：子块连线从**背景框的右边框上**出发、平滑接到对应子块；线的颜色取左侧来源条目的颜色，第一根线（根节点到根框）来源无淡色，保持默认黑色；连线加粗提亮为 `2px --text-muted`，节点自身边框也改为 `1px --text-muted`（比背景框细一档，清晰可见）；
- 导图节点里的 `[[笔记]]`、`[[PDF#page=…|pdf]]`、`[[视频#t=…|视频]]` 链接仍可点击打开。

**请测试**

1. 打开一张分支很多（>5）的导图卡：确认多出来的分支收在每列 3 个的背景框里、框在子块中间，框内没有连线；
2. 找到框里带下级的条目（如 1、2、3 或 2.1、2.2）：确认它和右侧对应的子块/子框是同一种很淡的背景色，相邻颜色能分清，文字原有的加粗/高亮没有被改动；
3. 确认从框右边框射出的线都真正接在框边上、并按来源条目着色，而根节点到第一层框的线是默认黑色。

## English

This update reworks mind-map branch layout: crowded branches now live in compact, softly tinted frames with no lines inside them, using colour instead of wires to pair each item with its sub-block:

- **3-per-column frames**: only nodes with **more than 5 direct children** get a background frame; ≤5 children stay a normal right-growing tree. A frame holds **3 items per column** in outline order (top to bottom within a column, left to right across columns) and is centred vertically among its sub-blocks, so the entry line from the parent lands level with it;
- **No wires inside frames, pale tone pairing**: a frame's interior contains no connector lines at all. An item inside a frame with children gets a very pale translucent background (six well-separated soft hues: blue, orange, green, purple, gold, pink; no bolding, so your own text formatting stays intact), and the sub-block / sub-frame it leads to — including its nodes and lines — uses the same tone so the pair is obvious at a glance;
- **Links from the frame border**: sub-block links start on the frame's **right border** and curve smoothly into the matching sub-block. Line colour follows the tinted source item on the left, while the first line (root node to root frame) stays the default dark colour. Connectors are now `2px --text-muted`, and node borders `1px --text-muted` — one step lighter than the `2px` frame border;
- Clickable links in map nodes (`[[note]]`, `[[file.pdf#page=33|pdf]]`, `[[clip.mp4#t=2920|video]]`) keep working as before.

**Please test**

1. Open a mind map with many (>5) branches: check that the crowded level is collected into a frame of 3 items per column, centred among its sub-blocks, with no lines inside the frame.
2. Find framed items that have children (e.g. 1, 2, 3 or 2.1, 2.2): confirm each item and its right-hand sub-block / sub-frame share the same very pale background, adjacent colours are easy to tell apart, and any bold or highlighted text inside nodes is untouched.
3. Confirm links leaving the frame really start on its right border and take the source item's colour, while the root node's first line stays the default dark colour.
