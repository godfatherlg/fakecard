# 1.0.73

## 中文

这一版完善了答案面的路径点/鉴别点，并加入「巩固复习」。

### 路径点 / 鉴别点

- 答案面默认折叠显示，点击才展开；
- 答案面工具栏的笔记本按钮会打开一个临时 Markdown 文件；
- 文件里路径点在上、鉴别点在下，使用 Obsidian 原生编辑器；
- 关闭后按标题拆回两个字段，临时文件删除；
- 编辑期间计时暂停，关闭后恢复。

### 巩固复习

- 统计页的困难卡区域新增巩固入口；
- 困难卡、路径卡、鉴别卡按最难到最简单排序；
- 路径卡和鉴别卡只在一个「困难卡池」里筛选，不再各自做全库排名；
- 困难卡池默认 20 张，可在设置中调到 0–200；0 表示全部困难卡；
- 评分按钮下新增「跳过本张（不评分）」：不写日志、不改 FSRS；
- 24 小时内已经评分过的卡，再次巩固时自动进入练习模式，不显示评分按钮；
- 困难卡池设为全部时，列表先显示 100 张，可继续分批展开，避免大库一次渲染过多。

**请测试**

1. 揭示答案，点击笔记本按钮，在临时 Markdown 文件里编辑两段后关闭；
2. 确认答案面折叠区更新，临时文件已删除；
3. 在统计页尝试困难卡/路径卡/鉴别卡巩固；
4. 点「跳过本张（不评分）」，确认没有新增复习记录；
5. 对最近 24 小时内复习过的卡再次巩固，确认进入练习模式。

## English

This release completes the answer-side Recall path / Differentiation notes and adds consolidation review.

### Recall path / Differentiation point

- Collapsed on the answer side until clicked;
- The answer toolbar's notebook button opens one temporary Markdown file;
- Recall path is on top, differentiation point below, in Obsidian's native editor;
- Closing parses both headings back into card fields and removes the scratch file;
- Review clocks pause while editing and resume afterwards.

### Consolidation review

- The hardest-card section now has consolidation entry points;
- Hard, path and differentiation cards are sorted hardest first;
- Path and differentiation cards are filtered inside one hard-card pool instead of being independently ranked across the whole library;
- The pool defaults to 20 and can be set from 0–200; 0 means every hard card;
- A new "Skip this card - no rating" button writes no log and leaves FSRS untouched;
- A card rated within the last 24 hours opens in practice-only mode with no rating buttons;
- With the pool set to all, the list starts at 100 rows and expands in batches to avoid rendering a huge list at once.

**Please test**

1. Reveal the answer, open the notebook button, edit both sections in the temporary Markdown file and close it;
2. Confirm the answer-side sections update and the scratch file is gone;
3. Try hard/path/differentiation consolidation from the stats page;
4. Use "Skip this card - no rating" and confirm no review was logged;
5. Consolidate a card rated in the last 24 hours and confirm practice-only mode.
