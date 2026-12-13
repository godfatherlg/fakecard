# 1.0.86

## 中文

这一版补上了新建牌组入口，并修复逐行挖空被渲染成一行的问题。

- 问答卡、填空卡的牌组下拉框旁新增「新建牌组」；
- 浏览页卡片的牌组栏也新增「新建牌组」；
- 输入名称后创建，立即写入 `decks.json` 并自动选中；
- 已存在的牌组不会重复创建，直接选中；
- 逐行包裹的挖空不再被拼成一段；
- 每行保留原来的换行和缩进；
- 问题面、答案面以及填空预览使用同一套修复；
- 普通单行挖空不受影响。

**请测试**

1. 在问答卡面板点「新建牌组」，创建后确认下拉框自动选中；
2. 在填空卡和浏览页重复一次；
3. 用「包裹选中」包裹多行文字，确认渲染按行分开且缩进保留；
4. 翻到答案面，确认同样分行显示；
5. 检查普通单行挖空仍正常。

## English

This release adds a deck-creation entry point and fixes per-line cloze holes being rendered as one line.

- "New deck" beside the deck dropdown in Q&A and cloze panels;
- "New deck" in the Browse card deck field;
- A created name is written to `decks.json` and selected immediately;
- Existing names are selected instead of duplicated;
- Per-line wrapped holes no longer collapse into one paragraph;
- Each line keeps its original break and indentation;
- The question side, answer side and cloze preview share the fix;
- Ordinary single-line holes are unchanged.

**Please test**

1. Create a deck in the Q&A panel and confirm it is selected;
2. Repeat in the cloze panel and Browse;
3. Wrap several lines with "Wrap selection" and confirm each line renders separately with its indent;
4. Reveal the answer and confirm the same line breaks;
5. Check an ordinary single-line hole still renders correctly.
