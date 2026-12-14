# 1.0.93

## 中文

这一版统一了文件右键新建卡片，并修复文件级填空的切块范围和分组提示。

- 文件右键菜单改为与选中文字一致的“用这篇笔记新建问答卡 / 独立填空卡 / 分组填空卡 / 思维导图”；
- 文件右键新建问答、独立填空、分组填空都会先打开临时 Markdown；
- 文件问答草稿只提取带标记的标题小节，完成后进入预览，不再把整篇笔记做成一张卡；
- 文件级填空按范围切块：
  - 高亮在列表里：取高亮所在的一级列表项（含子列表和缩进续行），不额外加标题名；
  - 高亮不在列表里：取高亮所在的最低层标题小节，并带上标题名；
  - 列表规则优先，有列表时不再套用标题小节；
  - 临时 Markdown 和生成的卡片都只包含这些范围，不再塞入整篇笔记；
- 修复改组提示重复拼接 `c` 的问题，`c2, c3` 不会再显示成 `cc2, c3`（填空和图片遮罩都修了）；
- 文件生成的独立/分组卡片在改组时，空组和新组只在当前卡片范围内计算，不再受同一临时文件其他卡片影响。

**请测试**

1. 右键文件，确认菜单名称为“用这篇笔记新建…”，点击后先打开临时 Markdown；
2. 在带标题和列表的笔记里，对列表中的高亮生成独立/分组填空卡，确认只取一级列表项且不带标题名；
3. 对标题下非列表段落里的高亮生成填空卡，确认带上最低层标题名；
4. 在独立填空临时 MD 里把第一张卡的 `c1/c2/c3` 全部改成 `c1`，确认提示为 `c2, c3 会变成空组`，且不受下一张卡分组影响；
5. 文件右键新建问答卡，确认只包含带标记的标题小节，完成后预览正常。

## English

This release unifies file right-click card creation and fixes file-level cloze scoping and group-move prompts.

- File right-click entries now match the selection wording: New Q&A card / independent cloze cards / grouped cloze card / mind map from this note;
- File-level Q&A, independent cloze, and grouped cloze all open temporary Markdown first;
- File Q&A drafts include only marked heading sections and enter preview on Done, instead of putting the whole note in one card;
- File-level cloze scoping:
  - Highlight in a list: take the top-level list item (including nested children), with no heading prefix;
  - Highlight outside lists: take the lowest heading section and include its title;
  - Lists take precedence; heading sections are not applied when a list owns the highlight;
  - Temporary Markdown and generated cards contain only these scopes, never the whole note;
- Fixed the duplicated `c` prefix in group-move prompts: `c2, c3` no longer shows as `cc2, c3` (cloze and image masks both fixed);
- For file-created independent/grouped cards, emptied/new group checks now use the current card scope instead of the whole temporary file.

**Please test**

1. Right-click a file and confirm the "new from this note" names; the temporary Markdown editor should open first;
2. In a note with headings and lists, create independent/grouped cloze cards from list highlights; confirm only the top-level list item is used and no heading is prefixed;
3. Create cloze cards from highlighted prose under a heading; confirm the lowest heading title is included;
4. In the independent cloze temporary MD, change a first card's `c1/c2/c3` all to `c1`; confirm the prompt says `c2, c3 will have no holes left` and ignores groups in the next card;
5. Create a Q&A card from file right-click; confirm only marked heading sections are included and preview works.
