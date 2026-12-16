# 1.0.95

## 中文

这一版新增按牌组每日上限，并把复习界面改为更接近 Obsidian 原生的紧凑排版和整行折叠。

- **按牌组每日上限**：
  - 设置 → 复习 → 按牌组每日上限，可为每个牌组分别设置「新卡/天」和「复习/天」；
  - 留空沿用全局上限；单牌组复习和“全部牌组”复习都会分别按牌组上限计算；
  - 今日已复习数量按评分时所在牌组统计，旧日志按卡片当前牌组兼容；
  - 自适应每日负荷按牌组分别计算；上限为 0 时保持为 0；
  - 「今天多学一点」使用共享的额外额度，不会因为牌组数量被放大；
- **复习排版更接近 Obsidian 原生**：
  - 正文使用原生字号和行高、左对齐，不再居中或放大问答题目；
  - 保留卡片中的文字缩进，缩进线与 Obsidian 列表缩进线统一到 3ch 网格，一级/二级线在普通文字和嵌套列表中保持同一水平位置；
  - 三位及以上有序编号（如 `100.`）不会额外多出一条缩进线；无序列表使用 Obsidian 原生圆点和嵌套缩进线；
- **无箭头整行折叠**：
  - 去掉折叠三角和它的占位；
  - 点击可折叠行本身即可展开或收起，包括文字、有序编号和无序圆点；
  - 折叠行只显示淡色背景标记，展开后不显示标记；
  - 折叠状态按卡片和正反面保存，下次再看该卡片仍保持折叠。

**请测试**

1. 在设置里给不同牌组设置不同的新卡/复习上限，分别复习单个牌组和“全部牌组”，确认每个牌组的数量限制正确、留空字段沿用全局值；
2. 把某个牌组的复习上限设为 0，确认该牌组不会进入新复习队列；
3. 复习包含缩进文字和嵌套列表的卡片，确认正文左对齐、字号行高紧凑，一级和二级缩进线在文字与列表下方对齐，`100.` 这类编号不会多出缩进线；
4. 确认界面上没有折叠三角，点击文字、编号或圆点可以折叠/展开，折叠行只显示背景；
5. 折叠某一行后关闭再重新打开复习界面或该卡片，确认折叠状态仍然保留，点该行可以展开。

## English

This release adds per-deck daily limits and brings review rendering closer to Obsidian's native compact layout and line folding.

- **Per-deck daily limits**:
  - Settings → Review → Per-deck daily limits lets you set New/day and Reviews/day separately for each deck;
  - leave a field empty to inherit the global limit; limits apply both to a single-deck session and to All decks;
  - reviews are counted against the deck the card was in when rated; older logs fall back to the card's current deck;
  - adaptive daily load is calculated per deck, and a zero limit stays zero;
  - "Study more today" uses one shared extra pool instead of being multiplied by the number of decks;
- **Review layout closer to Obsidian**:
  - card text uses Obsidian's native font size and line height, left-aligned; Q&A prompts are no longer centred or enlarged;
  - leading indentation in card text is preserved; indentation guides share Obsidian's 3ch list grid so level-1 and level-2 lines align across plain text and nested lists;
  - wide ordered markers such as `100.` no longer create an extra guide line; bullet lists use Obsidian's native bullets and nested guides;
- **Click-to-fold without arrows**:
  - fold triangles and their reserved gutter are gone;
  - click a foldable line itself — text, ordered number or bullet — to collapse or expand it;
  - a collapsed line is marked by a soft background only; expanded lines have no marker;
  - fold state is saved per card and side, so it is remembered next time the card is shown.

**Please test**

1. Set different new/review limits for different decks and review both a single deck and All decks; confirm each deck's counts are respected and empty fields inherit the global values;
2. Set a deck's review limit to 0 and confirm it contributes no cards to the review queue;
3. Review a card with indented text and nested lists; confirm the text is left-aligned and compact, level-1 and level-2 guide lines align across plain text and lists, and markers like `100.` do not add an extra guide line;
4. Confirm there are no fold triangles; clicking text, an ordered number or a bullet folds/expands the line, and a collapsed line shows only a background;
5. Collapse a line, close and reopen the review view or the card; confirm the collapsed state is still there and clicking the line expands it.
