# 1.0.79

## 中文

这一版把复习页的复制按钮改成了「复制给 AI」面板，并补上手写和图片输入。

### 复制面板

- 复制按钮打开面板，自动填入当前卡片内容；
- 恢复「复制面板的内容」设置：
  - 简单：题目框直接是卡片 ID；
  - 完整：题目框是问题面；
- 面板打开后自动聚焦「补充内容或语音转写」，可直接用系统语音输入；
- 参考答案不再显示在面板中，也不会进入剪贴板；
- 挖空卡只显示遮罩后的问题面；
- 图片卡只显示、复制被遮盖的图片。

### 手写和图片

- 手写板展开到接近全屏，左右只留少量边距；
- 手写画布分辨率 `2400×1600`，最终合成图宽 `2560px`；
- 点击「完成」后手写缩成缩略图回填面板，可移除重写；
- 上传照片改为库内图片选择器；
- 记住上一次选择的目录；
- 当前目录内新出现的图片按修改时间排在最前；
- 仍支持拖入、粘贴外部图片。

### 复制结果

- 纯文字：卡片 ID / 问题面 + 补充文字；
- 有手写或上传图片：合成为高分辨率 PNG；
- 图片卡无补充时：只复制遮罩图片；
- 打开复制面板期间计时不暂停，属于作答过程。

**请测试**

1. 分别用简单/完整模式打开复制面板；
2. 确认面板里完全看不到答案；
3. 手写一小段并完成，确认缩略图和最终复制图都清晰；
4. 上传图片后关闭再打开，确认目录被记住且最新图片在最前。

## English

This release turns the review copy button into a "Copy for AI" panel and adds handwriting and image input.

### Copy panel

- The copy button opens a panel prefilled with the current card;
- The "Copy panel content" setting is restored:
  - Simple: the question field contains the card ID;
  - Full: the question field contains the question side;
- The panel focuses the supplementary notes / voice transcription field on open;
- The reference answer is never shown in the panel or copied;
- Cloze cards show only the masked question side;
- Image cards show and copy only the masked picture.

### Handwriting and pictures

- The handwriting pad opens near full screen with small side margins;
- The pad renders at `2400×1600`, and the final composite is `2560px` wide;
- Clicking Done returns a thumbnail to the panel; it can be removed and redrawn;
- Photo upload opens a vault image picker;
- The last folder is remembered;
- Newest pictures in that folder are listed first;
- Drag-and-drop and paste still work.

### Copied result

- Text-only cards: card ID / question side plus supplementary notes;
- Handwriting or uploaded pictures: a high-resolution PNG composite;
- Image card with no additions: only the masked picture;
- The clock keeps running while the panel is open, because copying is part of answering.

**Please test**

1. Open the copy panel in Simple and Full modes;
2. Confirm no answer appears anywhere in the panel;
3. Write a short handwriting sample and finish; confirm both the thumbnail and final copy are sharp;
4. Upload a picture, close and reopen the panel, and confirm the folder is remembered with the newest picture first.
