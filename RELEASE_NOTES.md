# 1.0.116

## 中文

本次更新完善批量建卡优先级、阅读卡的生成粒度与读熟归宿，并把阅读卡的所有卡片功能补齐到与普通卡一致：

- **批量建卡优先级**：带标记标题的段落只生成问答卡，正文里的 `==高亮==` 原样保留、不再重复抽成 cloze；只有未标记标题下面的高亮才生成 cloze 卡（显式「只生成 cloze」仍扫全文）；
- **阅读卡按普通卡粒度生成**：右键文件、右键选中文本、命令面板及手动新建里有选中内容时，不再把整篇/整段变成一张阅读卡，而是先按普通卡规则生成「标题形式」与「挖空形式」草稿、预览勾选后自动降级为阅读卡；标题形式保留原高亮，挖空形式把 `{{c1::...}}` 还原成高亮，都保留升降级快照；
- **阅读卡两档归宿**：积分满 3 分（可配置）时底部升格按钮常亮；继续读满 10 分（可配置，0 关闭）后同一个按钮变黄，提示「读熟了，收起来（暂停）」，点击即按现有暂停机制收进卡库，可在浏览视图恢复；升格入口仍保留在工具栏；
- **阅读卡功能对齐**：新建/降级/升格弹窗与批量生成预览都补齐牌组下拉（含管理牌组）和标签输入；阅读卡也支持音频录音与播放、路径点/鉴别点笔记（复习界面展示与编辑）、以及建子卡自动提示与预填；
- **阅读评分映射**：阅读卡「不熟」改映射 `Hard`（而非 Again），不拉低统计页的回忆保留率；Good 记 1 分、Easy 记 1.5 分，Hard 清零积分。

**请测试**

1. 用带标记标题（内含 `==高亮==`）和未标记标题（内含 `==高亮==`）的笔记做整篇批量生成，确认标记段落只出问答卡、未标记段落出 cloze 卡。
2. 从文件或选中文本生成阅读卡，确认预览里出现「标题形式」「挖空形式」、按普通卡粒度拆分，且能在新建/预览弹窗里选牌组与标签。
3. 阅读卡连续读满 3 分看红色升格按钮常亮，满 10 分看按钮变黄并可一键暂停；在浏览视图可恢复。
4. 阅读卡里打开音频录音、编辑路径点/鉴别点并在复习界面看到；连续「不熟」后确认子卡提示与预填内容正常。

## English

This update refines batch card-generation priority, gives reading cards the same granularity as regular cards, adds a two-tier reading destination, and brings reading-card features to full parity:

- **Batch generation priority**: sections under a marked heading only produce Q&A cards, keeping their `==highlights==` as plain highlights instead of also creating cloze cards; only highlights under unmarked headings become cloze cards (an explicit "cloze only" run still scans the whole note);
- **Reading cards at regular-card granularity**: the file and selection context menus, commands, and manual creation with selected text no longer turn a whole note into one reading card. Instead they generate "heading form" and "cloze form" drafts with the regular rules, let you preview and pick them, then downgrade the created cards into reading cards. Heading-form cards keep their own highlights; cloze-form cards turn `{{c1::...}}` back into `==highlights==`; both keep the promotion snapshot;
- **Two-tier reading destination**: at 3 points (configurable) the footer promote button stays visible; at 10 points (configurable, 0 disables) that same button turns yellow and offers "Finished reading, archive this card?" — clicking it pauses the card using the existing suspend mechanism, recoverable from Browse. Promotion remains available from the toolbar icon;
- **Reading-card feature parity**: deck dropdown (with Manage decks) and tags input added to the create/downgrade/promote dialog and the batch preview; audio recording and playback, recall-path and differentiation notes (viewed and edited in review), and child-card prompts with prefilled seeds all work on reading cards;
- **Reading rating mapping**: "Not yet" now maps to `Hard` instead of `Again`, so reading cards no longer drag down recall retention in statistics; Good counts 1 point, Easy 1.5, and Hard clears the accumulated score.

**Please test**

1. Generate cards from a note containing a marked heading with `==highlights==` and an unmarked heading with `==highlights==`; confirm the marked section yields only a Q&A card and the unmarked section yields cloze cards.
2. Generate reading cards from a file or a selection; confirm the preview offers "heading form" and "cloze form" at regular-card granularity, and that deck and tags can be chosen in the dialogs.
3. Read a reading card to 3 points to see the red promote button stay visible, then to 10 points to see the yellow button pause the card; resume it from Browse.
4. Try audio recording, editing recall-path / differentiation notes and seeing them in review, and building a child card from a reading card after repeated "Not yet" ratings.
