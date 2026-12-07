# 1.0.67

## 中文

这一版修复空格评分「良好」后，下一张答案被意外揭示的问题。

- 空格在作答面揭示答案，在答案面默认评分「良好」；这是同一次按键的 keydown 和 keyup；
- 现在配对按键只处理一次：keydown 已经评分并进入下一张，配对的 keyup 会被消费，不再触发下一张的揭示；
- 只有没有对应 keydown 的孤立 keyup 才继续作为输入法兜底；
- 这个配对与自定义评分键无关：把 Good 改成 Space、Enter、G 或其他键，都不会产生双触发；
- 其他评分键、焦点恢复和 loading 兜底保持不变。

**请测试**

1. 作答面按空格揭示答案；
2. 答案面再按空格评分「良好」，确认直接进入下一张，且下一张答案没有被自动揭示；
3. 如果改过评分键，再按你的自定义键测试一次。

## English

This release fixes the next answer being revealed after rating Good with Space.

- Space reveals on the question side and rates Good on the answer side; both events belong to the same physical key press;
- A paired keydown/keyup is now handled only once: if keydown rated and moved to the next card, the matching keyup is consumed and does not reveal its answer;
- Only an unpaired keyup still acts as the IME fallback;
- The pairing is independent of custom rating keys: Space, Enter, G or any other Good key cannot double-trigger;
- Other rating keys, focus recovery and the loading fallback are unchanged.

**Please test**

1. Press Space on the question side to reveal;
2. Press Space again to rate Good; the next card should appear without its answer being revealed;
3. If you customized a rating key, repeat with your custom key.
