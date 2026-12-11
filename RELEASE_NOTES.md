# 1.0.75

## 中文

这一版加入复习页缩进折叠，并整理了路径点/鉴别点的外观。

### 缩进折叠

- 每个缩进块左侧新增折叠箭头；
- 列表项/段落左侧可以收起整段缩进内容；
- 缩进块左侧可以单独收起更深一层；
- 再点一次展开；
- 折叠状态按卡片、正面/答案面、路径点、鉴别点分别保存，重新打开卡片后仍然保持；
- 折叠只影响显示，不写复习记录，也不影响 FSRS。

### 路径点 / 鉴别点外观

- 去掉展开内容外的整圈边框，避免外框左边缘看起来像缩进线；
- 只保留标题行的浅色圆角标题条；
- 折叠箭头留在框内，不再被裁掉；
- 列表笔记和普通笔记使用同一左侧装订线，列表符号本身仍保留自己的缩进。

**请测试**

1. 展开路径点，折叠加点左侧箭头，关闭复习页再打开，确认仍是折叠状态；
2. 展开父级后，确认更深一层仍保持各自的折叠状态；
3. 确认展开后的正文不再有一整圈框；
4. 分别测试普通段落和带 `3.` 列表的笔记。

## English

This release adds collapsible indentation in review and cleans up the appearance of Recall path / Differentiation notes.

### Indentation folding

- Every indented block gets a fold arrow on its left;
- A list item/paragraph can collapse its whole indented subtree;
- An indented block can separately collapse its deeper level;
- Click again to expand;
- Fold state is saved per card, card side, Recall path and Differentiation point, and survives reopening the card;
- Folding only affects display: no review log, no FSRS change.

### Recall path / Differentiation point appearance

- Removed the surrounding border from the expanded content so the left edge no longer looks like an indentation guide;
- Only the summary row keeps a subtle rounded header;
- Fold arrows stay inside the note instead of being clipped;
- List notes and plain notes now use the same left gutter; the list marker keeps its own Markdown indent.

**Please test**

1. Expand Recall path, collapse its parent arrow, close and reopen review, and confirm it is still collapsed;
2. Expand the parent and confirm deeper levels keep their own fold state;
3. Confirm expanded content no longer has a full box around it;
4. Test both a plain paragraph note and a note with a `3.` list.
