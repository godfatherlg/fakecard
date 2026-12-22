# 1.0.113

## 中文

本次为小版本维护，处理 Obsidian 社区代码审查提示，功能行为不变：

- 列表折叠创建文本包装元素改用 Obsidian 的 `createSpan` 辅助方法，不再直接调用 `document.createElement`，消除 `obsidianmd/prefer-create-el` 警告；
- 列表折叠、路径点/鉴别点查看与编辑等功能行为保持不变。

**请测试**

1. 在复习页或浏览页点击列表项首行应正常折叠/展开，点击下方缩进内容不应折叠。
2. 列表折叠的显示效果与上一版一致。

## English

This maintenance release addresses an Obsidian community code-review warning without changing behaviour:

- The list-folding text wrapper now uses Obsidian's `createSpan` helper instead of `document.createElement`, clearing the `obsidianmd/prefer-create-el` warning;
- List folding and recall path/differentiation note viewing and editing behave the same as before.

**Please test**

1. In review or Browse, clicking a list item's first line should fold/expand normally, and clicking indented content below should not collapse the item.
2. List folding looks and behaves the same as in the previous release.
