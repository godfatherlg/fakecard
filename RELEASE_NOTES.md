# 1.0.68

## 中文

这一版加入失焦暂停计时，并放到复习设置里，默认开启。

- 作答计时和答案面的记忆计时，在焦点离开整个 Obsidian 时暂停，回来继续；
- 切到外部浏览器、AI 平台、WorkBuddy 或其他软件都会暂停；
- 在 Obsidian 内打开链接、切换标签、查看来源笔记继续计时；
- 切到另一个 Obsidian 弹出窗口不算失焦，计时继续；
- 和录音/播放暂停共用同一套状态，多个暂停原因可以叠加；
- 设置位置：设置 → 复习 → 失焦时暂停计时；关闭后 Obsidian 在后台时也继续计时。

**请测试**

1. 答案面开始记忆计时，切到浏览器或 AI 平台停几秒再回来，确认计时没有补上外部停留的时间；
2. 在 Obsidian 内点链接或切标签，确认计时继续；
3. 到设置里关闭「失焦时暂停计时」，再切到外部应用，确认计时继续走。

## English

This release adds pause-on-blur for the review clocks, under Review settings and on by default.

- The answering clock and the answer-side recall clock pause when focus leaves the whole Obsidian app and resume when you return;
- Switching to an external browser, AI platform, WorkBuddy or another program pauses them;
- Opening links, switching tabs or checking a source note inside Obsidian keeps them running;
- Switching to another Obsidian popout window does not count as losing focus;
- It shares the pause state with recording/playback, so multiple pause reasons can stack;
- Location: Settings → Review → Pause the clocks when Obsidian loses focus. Turn it off to keep timing while Obsidian is in the background.

**Please test**

1. Start the answer-side recall clock, switch to a browser or AI platform for a few seconds, then return; the external time should not be added;
2. Open a link or switch tabs inside Obsidian and confirm the clock keeps running;
3. Turn off Pause the clocks when Obsidian loses focus, switch away and confirm the clock keeps running.
