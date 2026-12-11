# 1.0.74

## 中文

这一版修正复习页多级缩进的排版，让长段和列表的缩进更接近 Obsidian 编辑时的样子。

- 每个缩进行改为块级行，长句换行后仍保持悬挂缩进，不会回到最左边；
- 一级缩进步长调整为 `1.5em`，二级为 `3em`，比原来的 `4ch` 更紧凑；
- 列表项中的第一根缩进线从编号左缘起算，再向右留出一级距离，不再紧贴编号；
- 二级缩进保留第二条竖线；
- 普通段落没有编号时，缩进线从文字内容左侧起算；
- 去掉了缩进块前后的多余空行。

**请测试**

1. 复习一张带有 `3.` 列表和多层 Tab 缩进的卡片；
2. 确认一级、二级缩进线的距离一致；
3. 确认很长的二级内容换行后仍保持缩进；
4. 确认普通段落缩进没有被列表偏移影响。

## English

This release fixes multi-level indentation in review so long wrapped text and list items look closer to Obsidian's editor.

- Each indented line is now a block, so wrapped text keeps its hanging indent instead of falling back to the left edge;
- One indentation level is `1.5em` (was `4ch`), and two levels are `3em`;
- In a list, the first guide starts at the list marker's left edge plus one indentation step, instead of touching the marker;
- Level two keeps its second guide line;
- Plain paragraphs without a marker start their guide from the text content edge;
- Extra blank rows around indented blocks are removed.

**Please test**

1. Review a card with a `3.` list and multiple Tab-indented lines;
2. Confirm the level-one and level-two guide lines are evenly spaced;
3. Confirm a long level-two paragraph keeps its indent when it wraps;
4. Confirm ordinary paragraphs are unaffected by the list offset.
