# 1.0.76

## 中文

这一版修正复习页折叠缩进时的滚动跳动。

- 当复习正文已经滚动到底部，折叠缩进会让内容高度变短；
- 浏览器原本会把滚动位置强制夹到新的底部，导致整个界面跳一下；
- 现在折叠前会记住滚动位置，必要时用不可见的底部占位保持原位置；
- 展开时移除占位；
- 非底部滚动也保持原位置；
- 折叠状态持久化、路径点/鉴别点内容和 FSRS 都不受影响。

**请测试**

1. 打开一张长答案卡，展开鉴别点并滚动到底部；
2. 折叠鉴别点里的一个缩进块，确认画面不跳；
3. 再展开同一块，确认画面仍然不跳；
4. 在页面中部折叠，确认也不跳。

## English

This release fixes the scroll jump when folding indentation in review.

- When the review body is scrolled to the bottom, folding content makes the card shorter;
- The browser used to clamp `scrollTop` to the new bottom, so the whole view jumped;
- The old scroll position is now recorded and, when needed, kept with an invisible bottom spacer;
- Expanding removes the spacer;
- Folding away from the bottom also keeps the scroll position;
- Fold persistence, Recall path / Differentiation notes and FSRS are unchanged.

**Please test**

1. Open a long-answer card, expand Differentiation point and scroll to the bottom;
2. Fold one indented block there and confirm the view does not jump;
3. Expand it again and confirm it still does not jump;
4. Fold a block in the middle of the page and confirm it also stays put.
