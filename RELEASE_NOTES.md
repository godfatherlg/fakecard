# 1.0.99

## 中文

这一版改进了思维导图卡和挖空卡的来源角标：基于连续选取的内容定位来源，不再要求必须匹配到标题行。

- **导图 / 挖空卡不再限定标题匹配**：
  - 思维导图卡、挖空卡按卡片内容匹配原文中的任意内容块，不再要求目标必须是标题；
  - 只有问答卡保留按标记标题锚定的规则，避免标记到答案段落；
  - 导图根标题与原文标题不完全一致时（例如原文标题多了 `𒋙PDF大纲·` 前缀）也能正常显示角标；
- **连续来源回退**：
  - 如果导图根标题或挖空卡首行在原文中找不到，会用紧接着的下一行内容去定位；
  - 如果该内容上方紧邻一行标题，角标加在标题行末尾；
  - 如果上方没有标题，角标加在第一行内容所在块末尾；
  - 挖空卡首行是标题、或标题文字与原文不一致时，同样能按连续内容定位并挂到原文标题行。

**请测试**

1. 打开 `c_1797264490874_lkir89` 对应的笔记 `2027教资/科一基础/科一500练/02科一学生观.md` 的阅读模式，确认 `马工程版学生观` 导图卡的角标显示在 `### 𒋙PDF大纲·马工程版学生观` 标题行末尾；
2. 打开没有标题、仅有列表内容的思维导图卡，确认角标显示在第一行列表内容末尾；
3. 打开首行是标题的挖空卡，确认角标显示在标题行末尾；若首行标题与原文不一致，确认仍能通过下一行内容定位并把角标显示在原文标题行末尾；
4. 打开问答卡，确认标记标题类的问答卡仍然只标在标题行；
5. 分别用导图卡、挖空卡的「在原文打开」，确认仍能定位到对应段落。

## English

This release improves source badges for mind map and cloze cards: source lookup is based on the contiguous selected content and no longer requires matching a heading line.

- **Mind map / cloze cards no longer restricted to heading matches**:
  - mind map and cloze cards match any content block in the note, not only headings;
  - only Q&A cards keep the marked-heading anchor rule so they never land on an answer paragraph;
  - mind map root titles that differ from the note heading (for example when the note title has a `𒋙PDF大纲·` prefix) now get their badge;
- **Contiguous-source fallback**:
  - if a mind map's root title or a cloze card's first line is missing from the note, the next content line is used to locate the source;
  - when that content has a heading directly above it, the badge is placed at the end of the heading line;
  - otherwise the badge is placed at the end of the content block;
  - cloze cards whose first line is a heading, or whose heading text was edited, also locate the source through the following contiguous content and attach the badge to the heading line.

**Please test**

1. Open its source note `2027教资/科一基础/科一500练/02科一学生观.md` in reading mode and confirm the `马工程版学生观` map card's badge appears at the end of the `### 𒋙PDF大纲·马工程版学生观` heading line;
2. Open a mind map card with no heading and only list content, and confirm the badge appears at the end of the first list line;
3. Open a cloze card whose first line is a heading and confirm the badge appears at the end of the heading; if that heading differs from the note, confirm the next content line still locates the source and places the badge on the note heading line;
4. Open Q&A cards and confirm marked-heading Q&A cards still place their badge only on the heading line;
5. Use "Open in note" on mind map and cloze cards and confirm it still jumps to the corresponding section.
