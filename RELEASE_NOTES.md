# 1.0.89

## 中文

这一版把新建文字卡统一到临时 Markdown，并补上牌组/标签控件和快捷键改组。

- 从选中文本新建 Q&A、分组填空，以及“新建卡片”里的对应入口，现在都会打开临时 Markdown 编辑器，带实时预览、链接、公式和嵌入；
- 临时 Markdown 工具栏新增牌组下拉框和标签输入：已有卡可直接修改，新建草稿关闭时把选择带入卡片；
- 选中普通文字按 `Alt+1` 到 `Alt+9` 会直接包成对应挖空组；已有挖空仍用同一组快捷键改组；
- 图片遮罩也支持 `Alt+1` 到 `Alt+9` 改组；移动到新组或导致旧组变空时，会先说明对复习卡的影响再确认；
- 评分后刚跨过失败阈值的卡片会立即询问是否创建子卡，不用等下次出现；
- 子卡草稿继承父卡标签，并可使用工具栏选定的牌组和标签；
- 新建卡类型提示更新为打开编辑器，不再指向旧的手动面板。

**请测试**

1. 从选中文本新建 Q&A、分组填空，确认打开的是临时 Markdown 编辑器，关闭后正确落库；
2. 在临时编辑器工具栏改牌组和标签，确认已有卡保存，新建卡带入；
3. 选中普通文字按 `Alt+2`，确认变成 `{{c2::...}}`；再对已有挖空按 `Alt+1`，确认改组；
4. 在图片卡里选中遮罩按 `Alt+3`，确认改组并出现新组提示；
5. 让一张卡这次评分后跨过失败阈值，确认当场出现子卡提示。

## English

This release unifies text-card creation in temporary Markdown and adds deck/tag controls plus group shortcuts.

- New Q&A and grouped cloze cards, including the corresponding New card entries, now open in a temporary Markdown editor with live preview, links, math, and embeds;
- The temporary Markdown toolbar now includes a deck picker and a tags field: existing cards can be changed there, and new drafts carry the selections into the card when the split closes;
- With plain text selected, `Alt+1` to `Alt+9` wraps it into that cloze group; existing holes still move between groups with the same keys;
- Image masks also support group moves with `Alt+1` to `Alt+9`; moving into a new group or emptying an old one explains the effect on review cards before applying;
- A card that just crossed the failing threshold after a rating now offers a child card immediately, instead of waiting for its next appearance;
- Child-card drafts inherit the parent tags and use the deck and tags selected in the toolbar;
- The New card hint now points to the editor instead of the old manual panel.

**Please test**

1. Create Q&A and grouped cloze cards from a selection; confirm the temporary Markdown editor opens and the cards are saved when it closes;
2. Change deck and tags in the temporary editor toolbar; confirm existing cards save and new cards inherit them;
3. Select plain text and press `Alt+2`; confirm it becomes `{{c2::...}}`, then press `Alt+1` on an existing hole and confirm it moves;
4. Select masks in an image card and press `Alt+3`; confirm the group move and the new-group confirmation;
5. Make a card cross the failing threshold on this rating; confirm the child-card prompt appears immediately.
