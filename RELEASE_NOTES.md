# 1.0.115

## 中文

本次更新新增「阅读卡（母卡）」以及一般卡（父卡）⇄ 阅读卡的无损升降级，同时补齐导图子卡、新建入口与虚拟链接复制清洗：

- **阅读卡（母卡）**：新增 `read` 类型，打开直接看全文、无答案面、不翻面，按 FSRS 间隔定期阅读；底部三档「不熟（Hard）/ 读完了（Good）/ 很熟（Easy）」，读完了记 1 分、很熟记 1.5 分、不熟清零积分，累计满 3 分（可在设置中调整）后升格按钮常亮提示；
- **阅读计时胶囊**：只显示「已读 / 建议阅读时长」（按字数 × 设置的复述遍数推算），不计分、不罚分、不触发超时警告；阅读卡不参与建子卡失败分与慢答罚分；
- **降级为阅读卡**：问答、填空、导图、图片四类一般卡都能在复习界面或浏览预览降级；挖空/答案转 `==高亮==`，图片卡转为纯图片阅读卡（蒙版保留在卡上）；多组填空卡默认连同同组其余卡合并为一张阅读卡（先写备份）；升降级两个方向都重置 FSRS，换标准即重新开始，不留旧排程；
- **升格为一般卡**：默认还原成降级前的原类型（含 c1/c2 分组、`::提示`、同组兄弟卡及各自内容），也可选「按高亮生成填空卡」等类型；高亮未改动则无损还原，改过则按新高亮重编组；转换后打开编辑面板，保存才生效；
- **导图子卡**：子卡菜单补齐「思维导图子卡」，四种子卡（问答/填空/图片/导图）对四种父卡全开放，导图大纲预填后由你编辑并生成新导图卡；
- **入口铺齐**：选中文本右键、文件右键、命令面板（从选中文本/从整篇笔记）、`obsidian://fakecard` 与剪贴板 JSON 导入均支持阅读卡；新增「编辑阅读正文」标题；
- **图标与关联功能**：升格用 `graduation-cap`、降级用 `book-open`、查看来源保持 `arrow-up-right`；补齐 CSV 导出、评分复制类型文案、来源定位、浏览预览升降级按钮；阅读卡隐藏路径点/鉴别点入口；
- **虚拟链接复制清洗**：复习卡片、答案侧笔记、浏览预览和卡片预览里的 fakelink 虚拟链接不再把 `href` 序列化进剪贴板，复制后只留显示文字；真实内部/外部链接保持链接格式，点击虚拟链接仍可正常打开笔记。

**请测试**

1. 新建阅读卡或从一般卡降级为阅读卡，确认打开直接看全文、三档评分与建议阅读时长胶囊正常；「不熟」会清零积分，连续读完/很熟满 3 分后出现常亮升格按钮。
2. 将阅读卡升格回一般卡，确认默认还原原类型、分组与提示保留，FSRS 重新开始；也可选「按高亮生成填空卡」继续编辑。
3. 从导图父卡建「思维导图子卡」，确认大纲预填、保存后生成新导图卡并暂停父卡。
4. 在复习界面选中文本复制，确认 fakelink 虚拟链接只复制文字，真实链接仍为链接，点击虚拟链接照常跳转。

## English

This update adds the **Reading card (mother card)** and lossless promotion/downgrade between regular cards (father cards) and reading cards, alongside mind-map child cards, complete creation entry points, and virtual-link copy cleanup:

- **Reading card (mother card)**: a new `read` type that shows the full text immediately with no answer side or flip, scheduled by FSRS. Three reading statuses — "Not yet" (Hard), "Finished reading" (Good, 1 point), "Very familiar" (Easy, 1.5 points) — with Hard clearing the accumulated score; once the score reaches 3 (configurable), the promote button stays visible;
- **Reading timer capsule**: shows "elapsed / suggested reading time" (estimated from text length × configured passes) as a quiet hint only — never scored, never penalised, no overtime warnings. Reading cards are excluded from slow-answer scoring and child-card failure scores;
- **Downgrade to reading card**: Q&A, cloze, mind-map and image occlusion cards can all be downgraded from review or Browse. Holes and answers become `==highlights==`; image cards become plain image reading cards with masks kept on the record; multi-group cloze cards merge their sibling group cards into one reading card (backed up first). Both downgrade and promotion reset FSRS so each standard starts fresh;
- **Promote to regular card**: defaults to restoring the original type (including c1/c2 groups, `::hint`, and sibling group cards), or choose "Cloze card (from highlights)" and other types. Unchanged highlights restore losslessly; edited highlights are regrouped from the new text. Conversion opens an editor and only takes effect on save;
- **Mind-map child card**: the child-card menu now offers all four child types for every parent type; choosing a mind-map child seeds the full outline in the map panel and creates a new map card linked to the parent;
- **Complete creation entries**: selected-text and file context menus, commands (from selection / from whole note), and `obsidian://fakecard` / clipboard JSON import all support reading cards; the scratch editor title shows "Reading text";
- **Icons and related features**: `graduation-cap` for promotion, `book-open` for downgrade, `arrow-up-right` kept for source navigation; CSV export, grading-copy type labels, source locating and Browse promote/downgrade buttons all updated; reading cards hide the answer-side study-notes button;
- **Virtual-link copy cleanup**: FakeLink virtual links in review cards, answer-side notes, Browse previews and card previews no longer serialise their `href` into the clipboard — copying yields just the displayed text. Real internal and external links keep their link format, and clicking a virtual link still opens its note.

**Please test**

1. Create a reading card or downgrade a regular card to one; confirm the full text shows immediately with the three statuses and suggested reading time. "Not yet" clears the score; after enough "Finished reading" / "Very familiar" ratings (3 points), the promote button stays visible.
2. Promote a reading card back to a regular card; confirm the original type, groups and hints are restored while FSRS starts fresh. Also try "Cloze card (from highlights)" and edit before saving.
3. Build a mind-map child card from a mind-map parent; confirm the outline is prefilled, saving creates a new map card and pauses the parent.
4. Select and copy text in review; confirm FakeLink virtual links copy as plain text, real links stay as links, and clicking a virtual link still navigates.
