# 1.0.110

## 中文

这一版集中改进复习完成后的操作、计时胶囊封顶、缩进渲染、中文默认牌组显示和 AI 建卡来源标记：

- **复习完成后可切换牌组继续复习**：完成页标题下方新增牌组下拉选择器，可选择“全部牌组”或任意牌组并立即重建队列继续；目标牌组为空时仍停留在完成页，可继续换其他牌组，不会卡在“还没有卡片”页面。
- **作答与记忆胶囊不再无限计时**：作答胶囊固定以 2 倍一遍预算为上限，到达上限后显示、内部记录的作答时间以及评分提示都按封顶值计算；答案面的记忆胶囊内部计时也在原有超时冻结点同步封顶。不新增设置项。
- **缩进渲染进一步贴近 Obsidian 原生列表**：列表项内部的续行完全交给 Obsidian 原生渲染，不再叠加自定义缩进竖线；填空卡列表内的行首挖空续行也不再追加 `&nbsp;` 缩进；列表外普通缩进步落仍保留自定义缩进线，并修正 Tab 列宽与空列表标记识别。
- **中文界面下默认牌组显示为“默认”**：仅内置默认牌组的显示名本地化，内部键名仍为 `default`，不影响已有卡片和设置；复习/浏览/编辑面板/牌组管理/设置页与搜索建议等位置统一显示，搜索也支持 `deck:默认`。
- **AI 建卡保留来源并可显示 📇 预览标记**：
  - 兼容 `sourcePath` / `sourceText`、导出卡片的 `source: { path, snapshot }` 以及常见别名和 `[[笔记|别名]]`、裸文件名等路径写法；
  - 缺少来源路径时先尝试当前笔记，再按卡片内容或原文摘录在库中匹配真正的来源笔记并补全快照；
  - 来源快照匹配忽略标点、强调和空白差异，支持检查问答答案多行、中文序号和多行原文摘录定位改写后的卡片；
  - 保存/导入卡片后自动刷新打开的来源笔记阅读视图，无需手动重新渲染即可看到 `📇` 标记。

**请测试**

1. 复习完一个牌组后，在完成页切换其他牌组：有卡时直接继续复习，切到空牌组时仍能再切回其他牌组。
2. 让作答胶囊计时超过 2 倍预算：数字和揭示后的作答时间应停止增长；记忆胶囊到冻结点后也不再累计。
3. 用嵌套列表和缩进续行制作文字/填空卡：列表内部只保留原生竖线且文字对齐，列表外的普通缩进仍显示缩进线。
4. 中文界面查看牌组下拉框、浏览页和牌组管理：内置默认牌组应显示为“默认”，搜索 `deck:默认` 能匹配卡片。
5. 用 AI 导入卡片时分别测试带 `sourcePath` / `sourceText`、省略来源字段、以及改写后的问答：打开来源笔记应能看到对应段落的 `📇` 预览标记。

## English

This release improves the review finish page, timer caps, indentation rendering, Chinese default-deck labels and source badges for AI-created cards:

- **Switch decks from the finish page and keep reviewing**: the finish page now shows a deck selector under its heading. Choosing All decks or another deck rebuilds the queue immediately; an empty target deck still keeps the finish page open so another deck can be picked.
- **Bounded answering and memory capsules**: the question-side answering capsule is capped at twice its one-pass budget, and the displayed time, recorded answer time and rating hints freeze at that cap. The answer-side memory clock also stops its internal count at the existing overtime freeze point. No new setting is added.
- **Closer to Obsidian-native list indentation**: continuation lines inside list items are now left entirely to Obsidian's native rendering instead of drawing a second custom guide line; cloze continuations inside lists no longer get extra `&nbsp;` indentation; plain non-list indentation keeps its custom guides, with corrected tab stops and empty list-marker handling.
- **Default deck shown as “默认” in Chinese UI**: only the built-in default deck's display label is localised while its internal key stays `default`, so existing cards and settings are unaffected. All deck pickers, Browse, card panels, deck manager, settings and search suggestions use the label; `deck:默认` also works in search.
- **AI-created cards keep their source and 📇 preview badges**:
  - accepts `sourcePath` / `sourceText`, exported `source: { path, snapshot }` objects, common aliases, wikilinks, bare note names and relative paths;
  - when no source path is given, tries the active note first and then matches the card or source excerpt against Markdown notes in the vault to recover the real source note and snapshot;
  - snapshot matching tolerates punctuation, emphasis and whitespace differences, checks all Q&A answer lines, Chinese numbering and multi-line source excerpts for paraphrased cards;
  - saving/importing cards now refreshes open source-note reading views automatically, so the `📇` badge appears without a manual re-render.

**Please test**

1. Finish one deck and switch decks on the finish page: a deck with cards should continue immediately, while an empty deck should stay on the finish page and allow switching again.
2. Let the answering capsule run past twice its budget: its display and recorded answer time should stop growing; the memory clock should also stop at its freeze point.
3. Review a text/cloze card with nested lists and indented continuations: only native list guides should remain inside lists with aligned text, while plain indented text keeps its guides.
4. In Chinese UI, check deck dropdowns, Browse and the deck manager: the built-in default deck should read “默认”, and `deck:默认` should find its cards.
5. Import AI cards with `sourcePath` / `sourceText`, without source fields, and with paraphrased Q&A: opening the source note should show `📇` preview badges on the matching block.
