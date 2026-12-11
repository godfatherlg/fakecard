# 1.0.77

## 中文

这一版是内部兼容性和 CSS 规范化，界面行为不变。

- 折叠按钮和滚动占位元素改用 Obsidian 的 `createEl` / `createDiv`，不再直接使用 `document.createElement`；
- 折叠按钮使用宿主元素创建，适配弹出窗口的文档上下文；
- 去掉重复的 `border` 声明；
- 折叠按钮样式改用更高的选择器优先级，不再使用 `!important`；
- 折叠隐藏改用 CSS 优先级，不再使用 `!important`；
- 去掉 `:has` 选择器，改在生成折叠控件时移除多余的 `<br>`。

**请测试**

1. 打开路径点/鉴别点，展开后折叠、再展开；
2. 滚动到长答案底部后折叠，确认画面不跳；
3. 确认折叠按钮仍然没有白底、边框或阴影。

## English

This is an internal compatibility and CSS cleanup release; UI behaviour is unchanged.

- Fold buttons and the scroll spacer now use Obsidian's `createEl` / `createDiv` instead of `document.createElement`;
- Fold buttons are created from their host element, so popout windows keep the right document context;
- Removed the duplicate `border` declaration;
- Fold button styles now use higher selector specificity instead of `!important`;
- Fold hiding now uses selector specificity instead of `!important`;
- Removed the `:has` selector; extra `<br>` nodes are removed while building the fold controls.

**Please test**

1. Open Recall path / Differentiation notes, fold and expand an indented block;
2. Scroll a long answer to the bottom, fold a block and confirm the view no longer jumps;
3. Confirm the fold buttons still have no white background, border or shadow.
