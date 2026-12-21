# 1.0.111


## 中文

这一版改进“把这张卡移到今天最后”按钮手势、加新卡与学习步骤的衔接，以及整段多行高亮的挖空转换：

- **“移到今天最后”按钮支持累计短按与长按**：
  - 短按不再立刻换卡：在当前卡上连续点按，按钮旁显示“延后 N 张”，累计要把当前卡往后挪几张；
  - 最后一次点按后停顿约 0.75 秒确认，就把这张卡移到后面第 N 张之后并显示下一张（例如 A B C D：点一下 → B A C D，点两下 → B C A D，点到封顶 → B C D A）；
  - 不保存、不评价、不写复习记录、不改 FSRS 排期；做其他操作会取消尚未确认的累计；
  - 按住约 0.55 秒（长按）直接移到今天队列最后，并覆盖尚未确认的短按次数；松手不会额外触发短按。
- **修复复习完成页加新卡相关问题**：
  - 在“加新卡 / 加复习”弹窗里按 Enter 确认后，松键不会再误触发复习页翻面，让新队列第一张卡直接显示答案面；
  - 评价新卡后同步减少牌组“剩余新卡数”（撤销评价时恢复），完成页文案、弹窗上限与实际可加张数一致，不再出现输入张数却不加或加得不对；
  - 开启 1 分钟/10 分钟学习步骤时，从完成页“加新卡”重建队列会把本次新增的新卡排在前面，到期/学习中的旧卡排在新卡之后，不再打断新卡批次。
- **高亮转挖空支持整段多行和内容中的单个等号**：
  - 只有连续两个 `==` 才视为高亮边界，`==` 之间允许出现单个 `=`（如 `#page=4`、`#t=1602` 等链接参数）以及跨多行；
  - Word 整段高亮粘贴成多行 `==...==` 时，会按行拆成逐行挖空，保留缩进和列表/引用/标题前缀，不再把列表标记包进挖空或整段识别失败；
  - 覆盖选区转挖空、列表/分组生成、手动填空面板、分组同步和导图节点行内高亮。

**请测试**

1. 使用“移到今天最后”按钮连续短按 1/2/3 下：应留在当前卡并显示“延后 N 张”，停顿后队列顺序依次为 B A C D / B C A D / B C D A；长按直接到队尾，整个过程不产生卡片修改和复习记录。
2. 复习完新卡后在完成页点“加新卡”，输入数量按 Enter：新卡应停留在问题面；开启学习步骤并等待学习卡到期后再加新卡，应先连续显示新卡，剩余新卡数和弹窗上限与实际一致。
3. 选中包含整段黄色高亮（中间有多行解析和 `#page=4` 等链接）的内容转挖空：每一行高亮都变成自己的挖空，链接完整保留。

## English

This release improves the defer-to-end button gesture, new-card handling around learning steps, and multi-line highlight-to-cloze conversion:

- **Tap counting and long press on the move-to-end button**:
  - A short tap no longer switches cards immediately: repeated taps keep the current card on screen and show “Move back N” beside the button, counting how many places back it should go;
  - After a quiet pause of about 0.75 s following the last tap, the card is committed behind the Nth following card and the next card appears (e.g. A B C D: one tap → B A C D, two taps → B C A D, capped → B C D A);
  - Nothing is saved, rated, logged or rescheduled; other actions cancel an unconfirmed count;
  - Holding for about 0.55 s moves the card straight to the end of today's queue, overriding any pending taps; releasing afterwards does not trigger an extra short tap.
- **Fixes around Add new cards on the finish page**:
  - Confirming the Add new cards / Add reviews dialog with Enter no longer lets the Enter keyup reveal the first card of the rebuilt queue on its answer side;
  - Rating a new card now decrements the deck's remaining unseen count (undo restores it), so finish-page text, dialog max and the number actually added agree; entering a count no longer does nothing or adds the wrong number;
  - With 1m/10m learning steps enabled, rebuilding after Add new cards puts the newly added cards first, with due/learning cards after them, so old learning cards no longer interrupt the new-card batch.
- **Highlight-to-cloze supports whole multi-line highlights and single equals inside them**:
  - Only consecutive `==` pairs delimit a highlight; single `=` characters inside (such as `#page=4` or `#t=1602` URL parameters) and line breaks are allowed;
  - A multi-line Word highlight pasted as one `==...==` is split into per-line clozes, keeping indentation and list/quote/heading prefixes outside the holes instead of failing to match or swallowing list markers;
  - Applied to selection conversion, list/grouped generation, the manual cloze panel, group sync and inline mind-map highlighting.

**Please test**

1. Use the move-to-end button with one/two/three quick taps: “Move back N” should accumulate while staying on the card, then commit to B A C D / B C A D / B C D A; holding moves straight to the end, with no card write or review log throughout.
2. Finish a new card, then Add new cards and confirm with Enter: the new card should stay on its question side; with learning steps enabled and a learning card due, the added new cards should appear first and the remaining/max counts should match.
3. Convert a selection containing a multi-line yellow highlight with links like `#page=4` to cloze: every highlighted line becomes its own hole and the links stay intact.
