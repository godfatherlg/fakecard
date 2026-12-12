# 1.0.80

## 中文

这一版把复制面板的最终结果改成「文字 + 图片」混排，不再合成整张截图。

- 题目、卡片 ID、语音转写和补充文字保持纯文本；
- 手写和上传的图片作为独立图片一起写入剪贴板；
- 剪贴板同时提供 `text/plain` 和 `text/html`；
- 支持富文本粘贴的 AI 平台会同时收到文字和图片；
- 只支持纯文本的目标会退化为文字；
- 图片卡的遮罩图仍只在没有文字补充时单独复制；
- 答案仍然不会出现在面板、文字或图片里。

实测剪贴板类型为 `text/plain`、`text/html`，HTML 中包含题目、语音转写文字和 `data:image/png` 手写图片，且不含答案。

**请测试**

1. 手写一段并填写语音转写，完成复制；
2. 粘贴到支持富文本的 AI 平台，确认文字和手写图片都出现；
3. 粘贴到纯文本框，确认至少保留文字；
4. 确认答案没有出现在复制内容中。

## English

This release changes the copy panel's final result to a mixed text + image clipboard instead of a single composite screenshot.

- The question, card ID, voice transcription and supplementary notes stay plain text;
- Handwriting and uploaded pictures are written as separate images alongside the text;
- The clipboard provides both `text/plain` and `text/html`;
- Rich-paste AI platforms receive both the text and the pictures;
- Plain-text-only targets fall back to the text;
- An image card's masked picture is still copied alone when there is no text addition;
- The answer never appears in the panel, the text or the images.

Measured clipboard types are `text/plain` and `text/html`; the HTML contains the question, voice transcription and a `data:image/png` handwriting image, with no answer.

**Please test**

1. Write a handwriting sample, add voice transcription text, and finish copying;
2. Paste into a rich-text AI platform and confirm both text and handwriting appear;
3. Paste into a plain-text field and confirm the text is still there;
4. Confirm no answer appears in the copied content.
