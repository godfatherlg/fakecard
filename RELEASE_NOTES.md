# 1.0.82

## 中文

这一版修正作答面板的简单/完整模式内容。

### 简单模式

最终复制：

```text
卡片 ID
你的作答文字
手写图片 / 上传图片
```

### 完整模式

在简单模式基础上增加题目面：

```text
卡片 ID
题目
你的作答文字
手写图片 / 上传图片
```

### 保持不变

- 不再有 `【卡片 ID】`、`【题目】`、`【补充内容】`、`【语音转写】` 这类标签行；
- 参考答案不会出现在面板或剪贴板；
- 简单和完整模式都会带手写和上传图片；
- 有多个图片时会全部带上；
- 图片卡没有任何文字补充时，仍然只复制遮罩图片。

**请测试**

1. 简单模式填写作答文字，确认复制内容是 ID + 作答文字；
2. 完整模式确认复制内容是 ID + 题目 + 作答文字；
3. 两种模式各加一张手写或上传图片，确认图片也被复制；
4. 确认没有标签行和参考答案。

## English

This release corrects the Simple/Full content of the answer panel.

### Simple mode

Copies:

```text
card ID
your answer text
handwriting / uploaded pictures
```

### Full mode

Adds the question side on top of Simple:

```text
card ID
question
your answer text
handwriting / uploaded pictures
```

### Unchanged

- No section label lines;
- The reference answer never appears in the panel or on the clipboard;
- Both modes include handwriting and uploaded pictures;
- Multiple pictures are all included;
- An image card with no text additions still copies only the masked picture.

**Please test**

1. In Simple mode, enter answer text and confirm the copy is ID + answer;
2. In Full mode, confirm the copy is ID + question + answer;
3. Add handwriting or an uploaded picture in each mode and confirm the image is copied too;
4. Confirm there are no label lines and no reference answer.
