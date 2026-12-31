# 1.0.119

## 中文

本次更新修复导图卡的滚动与链接点击，并细化相似卡片的比对与设置项：

- **导图卡布局与滚动**：带路径点 / 鉴别点的导图卡，答案面保持与问题面完全一致的导图尺寸，鉴别点排在导图下方、初始视野之外；需要时往下滚即可查看，鉴别点里放大后的图片也能继续滚到底；纯导图卡仍保持全屏画布；
- **导图节点链接可点击**：修复导图里的 `[[笔记]]`、`[[PDF#page=…|pdf]]`、`[[视频#t=…|视频]]` 只有悬停预览、点击无反应的问题，点击现在与正文链接一致（新标签打开，Ctrl/Cmd 分屏）；
- **相似卡片比对范围**：答案、路径点与鉴别点一起纳入相似度比较；
- **相似卡片变红阈值可设置**：新增「相似卡片变红阈值」（0–100，默认 90），最高相似度达到该值按钮变红，不再写死；
- **问答卡权重可选**：新增开关「问答卡按权重匹配」（默认关闭）：
  - 关闭时问答卡题目、答案与路径点/鉴别点全文等权比对；
  - 打开时按「题目相似度 × 题目权重 + 答案/笔记相似度 × (100 − 题目权重)」合成，只需设置「题目权重（%）」（0–100，默认 75，答案侧自动为 100 − 该值），且该设置项仅在开关打开时显示。

**请测试**

1. 打开带鉴别点图片的导图卡：翻到答案面确认导图大小与问题面一致、鉴别点不遮挡导图；往下滚查看鉴别点，放大图片后确认仍能滚到底；点导图节点里的 PDF 页码 / 视频时间链接，确认能打开对应文件。
2. 在设置页确认「相似卡片变红阈值」默认 90，可调低测试按钮变红；「问答卡按权重匹配」默认关闭且「题目权重（%）」隐藏，打开开关后权重项出现，默认 75，改为 60 后相似百分比随之变化。

## English

This update fixes mind-map card scrolling and link clicks, and makes similar-card matching more configurable:

- **Mind-map card layout and scrolling**: for a map card with recall-path / differentiation notes, the answer side keeps the map canvas at exactly the same size as the question side, with the notes placed below the fold. Scroll down when you need them, and zoomed pictures inside the notes can be scrolled to the bottom as well. Plain map cards keep their full-pane canvas.
- **Clickable links in map nodes**: links such as `[[note]]`, `[[file.pdf#page=33|pdf]]` and `[[clip.mp4#t=2920|video]]` previously showed hover preview but did not open on click; they now behave like links in card text (new tab, Ctrl/Cmd to split).
- **Broader similarity input**: answer text, recall paths and differentiation notes are all included when computing card similarity.
- **Configurable red threshold**: new "Similar card red threshold" setting (0-100, default 90) controls when the similar-cards button turns red, replacing the fixed value.
- **Optional weighted Q&A matching**: new "Weighted Q&A similarity" toggle (off by default):
  - off: compare question, answer and study notes together with equal weight;
  - on: `question similarity × question weight + answer/notes similarity × (100 - question weight)`, with a single "Question weight (%)" setting (0-100, default 75; the answer share is the remainder). That setting is only shown while the toggle is on.

**Please test**

1. Open a map card whose differentiation note contains a picture: flip to the answer side and confirm the map keeps its question-side size without being covered; scroll down to the note and confirm a zoomed picture can be scrolled to the bottom; click a PDF page or video timestamp link in a map node and confirm the target opens.
2. In Settings, check "Similar card red threshold" (default 90) and lower it to see the button turn red. Confirm "Weighted Q&A similarity" is off by default with "Question weight (%)" hidden; turn it on to reveal the weight (default 75) and try 60 to see the reported similarity change.
