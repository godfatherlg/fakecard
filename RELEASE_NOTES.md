# 1.0.112

## 中文

这一版修复列表折叠点击范围，并补齐路径点/鉴别点在浏览页和编辑页的查看与编辑入口：

- **列表折叠只响应首行点击**：
  - 点击列表项第一行的文字或列表标记才会收起/展开下方内容；点击缩进的续行段落、子列表、图片或表格不会再误折叠上一行；
  - 列表项首行之后的内容会一起折叠和恢复，包括续行文本、子列表、图片、段落与表格。
- **路径点/鉴别点可在浏览页和编辑页查看、编辑**：
  - 浏览页卡片预览会显示已有的路径点、鉴别点折叠块，并新增“✎ 编辑路径点 / 鉴别点”按钮；
  - 卡片编辑页（问答/填空/图片/导图编辑面板，以及编辑文字时的顶部工具栏）也提供编辑入口，保存笔记不会覆盖卡片其他内容。

**请测试**

1. 在复习页或浏览页点击列表项首行：应只折叠/展开下方内容；再点击下方缩进的续行文字、子列表、图片或表格，不应收起整个列表项。
2. 在浏览页选中卡片：查看路径点/鉴别点折叠块，用编辑按钮修改并保存后预览应更新；进入问答/填空/图片/导图编辑页也应能编辑并保存。

## English

This release fixes list-folding click scope and adds viewing and editing for recall path and differentiation notes in Browse and card editors:

- **List folding only toggles from the first line**:
  - Clicking the text or marker on a list item's first line collapses or expands its content; clicking indented continuation paragraphs, nested lists, images or tables no longer collapses the line above;
  - Everything after a list item's first line now hides and restores together, including continuation text, nested lists, images, paragraphs and tables.
- **Recall path and differentiation notes in Browse and editors**:
  - The Browse card preview now shows the existing collapsible recall path / differentiation blocks and adds an “Edit recall path and differentiation notes” button;
  - Card editor screens (Q&A/cloze/image/map edit panels and the text-editing toolbar) expose the same entry; saving notes does not overwrite the rest of the card.

**Please test**

1. Click the first line of a list item in review or Browse: only the content below should hide/restore; clicking indented continuation text, sub-lists, images or tables below should not collapse the item.
2. Open a card in Browse: view the recall path/differentiation blocks, edit them via the button and confirm the preview updates; also edit and save them from the Q&A/cloze/image/map edit screens.
