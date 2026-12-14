# 1.0.91

## 中文

这一版修复独立填空的编辑转换和预览渲染，并消除关闭临时草稿时的 Linter 报错。

- 用选中内容新建独立填空卡时，临时 Markdown 现在会把 `==高亮==` 转成 `{{c1::...}}`、`{{c2::...}}`，不再保留高亮源码；
- 独立填空预览改为真正渲染 Markdown：加粗、链接、公式、列表和 Wiki 链接都按笔记样式显示，不再打印源码；
- 预览正面使用复习界面的蓝色挖空遮罩，背面使用绿色答案样式，内部链接可以点击；
- 关闭临时 Markdown 分栏前先切回源笔记或评审页，并延迟清理 scratch 文件，修复 Obsidian Linter 的 `draft_...-cloze.md` `ENOENT` 报错。

**请测试**

1. 选中带高亮的列表，新建独立填空卡，确认临时 Markdown 里显示的是 `{{c1::...}}` / `{{c2::...}}`；
2. 点“完成”进入预览，确认加粗、链接、公式和 Wiki 链接正常渲染，正面是遮罩、背面是答案；
3. 点击预览里的内部链接，确认能打开对应笔记；
4. 关闭临时分栏后查看控制台，确认不再出现 `draft_...-cloze.md` 的 `ENOENT`。

## English

This release fixes independent cloze conversion and preview rendering, and removes the Linter error when closing a temporary draft.

- Creating independent cloze cards from a selection now converts `==highlights==` into `{{c1::...}}` / `{{c2::...}}` in temporary Markdown instead of leaving highlight source visible;
- The independent cloze preview now renders Markdown: bold text, links, math, lists, and wiki links appear as they do in a note instead of as source;
- The preview shows the review-style blue mask on the front and the green answer style on the back, with clickable internal links;
- Closing a temporary Markdown split now returns to the source note or review page first and delays scratch cleanup, fixing Obsidian Linter's `ENOENT` error for the closed `draft_...-cloze.md`.

**Please test**

1. Select a highlighted list and create independent cloze cards; confirm temporary Markdown shows `{{c1::...}}` / `{{c2::...}}`;
2. Press Done to open the preview and confirm bold, links, math, and wiki links render, with a mask on the front and answers on the back;
3. Click an internal link in the preview and confirm it opens the note;
4. Close the temporary split and check the console; the `draft_...-cloze.md` `ENOENT` error should be gone.
