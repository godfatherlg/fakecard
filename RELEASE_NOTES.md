# 1.0.83

## 中文

这一版把「记混卡标记」改成纯标记，并重新安排建议行布局。

### 记混卡标记

- 按钮现在叫「记混卡标记」，不再叫「记混卡（困难）」；
- 点击只切换标记，不会自动评分；
- 再点一次取消标记；
- 标记后，你仍然自己选择 Again / Hard / Good / Easy；
- 评分时把 `mixed` 标记写入这次日志，评分按你实际按下的按钮走；
- 子卡失败分仍按实际评分计算，`mixed` 本身不额外加分；
- 只在答案面显示。

### 建议行布局

- 记混卡标记放在建议行最左侧的独立网格列；
- 时间建议放在右侧独立列内居中；
- 两列互不重叠，窄屏时建议按钮在各自列内换行；
- 没有时间建议时，这一行只显示记混卡标记；
- 记录按钮仍在最右侧；
- 建议按钮高度已调低，减少对正文区域的挤压。

**请测试**

1. 答案面点「记混卡标记」，确认没有立即跳卡、没有写评分；
2. 再点一次确认取消；
3. 标记后点 Hard 或 Again，确认按你点的评分走；
4. 同时出现时间建议时，确认记混标记与建议按钮不重叠；
5. 窄窗口下确认建议按钮换行而不是互相覆盖。

## English

This release makes the mixed-up mark a pure mark and reworks the suggestion row layout.

### Mixed-up mark

- The button is now called "Mixed-up mark";
- Clicking only toggles the mark; it does not rate the card;
- Clicking again clears it;
- You still choose Again / Hard / Good / Easy yourself;
- The `mixed` flag is attached to the rating you actually press;
- The child-card failure score follows the chosen rating; `mixed` does not add extra points;
- It only appears on the answer side.

### Suggestion row layout

- The mixed-up mark occupies its own grid column on the left;
- Timing suggestions are centered in a separate column on the right;
- The columns never overlap; on narrow screens suggestions wrap inside their column;
- With no timing suggestion, the row shows only the mark;
- The record button stays at the far right;
- Suggestion buttons are shorter, reducing pressure on the card area.

**Please test**

1. On the answer side, click "Mixed-up mark" and confirm the card does not advance and no rating is written;
2. Click it again to clear;
3. Mark the card, then press Hard or Again, and confirm that rating is used;
4. With timing suggestions visible, confirm the mark and suggestions do not overlap;
5. In a narrow window, confirm suggestions wrap instead of overlapping.
