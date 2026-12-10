# 1.0.71

## 中文

这一版让复习页更接近编辑时的文本形状，并支持跨行高亮转挖空。

- 复习页保留卡片文本的换行和行首缩进，A/B/C/D 选项不会再跟到题目后面；
- 挖空后面的换行不再被合并；列表、代码块和表格仍保持原有 Markdown 结构；
- 一个双等号包住多行内容时，会按行拆成多个挖空，缩进和列表标记留在洞外；
- 从整篇笔记生成填空卡时，会读取列表项的缩进续行；
- 普通段落里的高亮也会被识别，不再只扫描列表块；
- 跨行高亮不会再提示“没有检测到高亮”。

**请测试**

1. 复习带缩进的 A/B/C/D 选项，确认换行和缩进保留；
2. 在笔记里用一对 `==` 包住多行内容，执行“从整篇笔记生成填空卡”，确认每行都生成挖空；
3. 在列表项的缩进续行里写跨行高亮，确认也能生成；
4. 确认普通代码块、表格和嵌套列表没有被缩进处理破坏。

## English

This release makes review text keep the shape it had while editing and adds multiline highlight conversion.

- Review keeps line breaks and leading indentation, so A/B/C/D options no longer run into the question;
- A newline after a cloze hole is preserved; lists, code blocks and tables keep their Markdown structure;
- A highlight wrapped across several lines is split into one cloze per line, with indentation and list markers kept outside the holes;
- Whole-note cloze generation now reads indented continuation lines of a list item;
- Highlights in ordinary paragraphs are detected too, not only list blocks;
- A multiline highlight no longer reports “no highlights found”.

**Please test**

1. Review a card with indented A/B/C/D options and confirm the line breaks and indentation remain;
2. Wrap several lines in one pair of `==` and run Generate cloze cards from the whole note; each line should become a hole;
3. Put a multiline highlight in an indented list continuation and confirm it is detected;
4. Confirm code blocks, tables and nested lists still render normally.
