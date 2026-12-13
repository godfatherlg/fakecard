# 1.0.88

## 中文

这一版统一了列表建卡逻辑，并让作答复制成功后直接关闭面板。

- 列表自动生成默认每个列表项一张独立卡；
- 每张独立卡只带自己的文本、自己的 ID 和独立调度；
- 需要时可用明确的分组入口：一份填空文本 c1/c2/c3，每组一张复习卡；
- 分组卡共享同一段文本和 `clozeGroupId`；
- 右键、选中生成、整篇笔记生成、统计页新建都提供独立/分组两种入口；
- 作答面板复制成功后自动关闭，不再弹“已复制到剪贴板”；
- 图片或富文本复制失败时保留面板并提示。

**请测试**

1. 右键选中三行高亮列表，使用“新建独立填空卡”，确认预览 3 张卡；
2. 再使用“新建分组填空卡”，确认 c1/c2/c3 每组一张卡，共享同一段文本；
3. 从整篇笔记和选中行分别试一次默认生成与分组生成；
4. 统计页“新建卡片”里确认出现独立和分组两个填空入口；
5. 点“完成并复制到剪贴板”，确认成功后面板关闭，失败时面板保留。

## English

This release unifies list card creation and closes the answer-copy panel after a successful copy.

- Automatic list generation now defaults to one independent card per list item;
- Each independent card carries only its own text, ID and schedule;
- Grouped generation remains available explicitly: one cloze text with c1/c2/c3, one review card per group;
- Grouped cards share the same text and `clozeGroupId`;
- Right-click, selection generation, whole-note generation and the stats "New card" dialog all expose independent/grouped entries;
- The answer panel closes after a successful copy, with no "copied" notice;
- If image or rich-text copying fails, the panel stays open and explains why.

**Please test**

1. Right-click a three-line highlighted list and choose independent cloze; confirm three preview cards;
2. Then choose grouped cloze; confirm c1/c2/c3 produce one card each and share the text;
3. Try default and grouped generation from both the whole note and a selection;
4. Confirm both cloze entries appear in the stats "New card" dialog;
5. Copy from the answer panel: it should close on success and stay open on failure.
