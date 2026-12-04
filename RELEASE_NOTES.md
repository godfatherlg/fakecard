# 1.0.58

## 中文

这一版把录音限制在答案面，并让播放录音真正参与答案预算的判断。

- **作答面不再有音频**：复习问题面不显示播放条和录音按钮，录音命令也从命令面板移除；录音和播放只在答案面出现。
- **录音、播放都会暂停答案计时**：停止录音，或暂停/播完录音后，答案时钟立即恢复；音频本身不会把计时撑大。
- **播放会缩短答案预算**：设置新增「播放录音时预算收缩」，默认 30%。开始播放先缩 30%，之后每播放 1 秒再扣 1 秒；黄/红提示和 Again/Hard 的慢速分都使用缩短后的预算，最低保留原预算的 20%。
- **录音不缩预算**：录音是讲解，不当作辅助难度；单纯录音只暂停计时。
- **慢速分仍只在 Again/Hard 时累计**，Good/Easy 清零；FSRS 评分不变。

**请测试**

1. 在问题面确认没有播放条和录音按钮；翻到答案面后播放条和录音按钮应正常出现。
2. 录一段音：录音期间答案时钟应停住；停止后时钟恢复，预算不缩短。
3. 播放一段录音：时钟停住，预算先缩 30%，再按实际播放秒数继续缩短；暂停播放后时钟恢复，黄/红提示和慢速分按缩短后的预算计算。
4. 在设置 → fakecard → 录音中调整「播放录音时预算收缩」，确认默认是 30%。

## English

This release keeps recordings on the answer side and makes playback count towards the answer budget.

- **No audio on the question side**: review questions show neither the player strip nor the Record button, and the recording command is gone from the command palette. Audio appears only after the answer is revealed.
- **Recording and playback pause the answer clock**: stopping a recording, or pausing/finishing a clip, resumes it at once; audio itself never inflates the timer.
- **Playback shrinks the answer budget**: a new setting, Playback budget shrink, defaults to 30%. Starting a clip shrinks the budget by 30% immediately, then every second played removes another second. The yellow/red warning and the slow points added on Again/Hard both use the shrunken budget, with a floor of 20% of the original.
- **Recording never shrinks the budget**: recording is an explanation, not an aid to difficulty; it only pauses the clock.
- **Slow points still accrue only on Again/Hard**, and Good/Easy clears them; the FSRS rating itself is unchanged.

**Please test**

1. Confirm the question side has no player or Record button; both should appear once the answer is revealed.
2. Record a clip: the answer clock should stop while recording; stopping should resume it without shrinking the budget.
3. Play a clip: the clock should stop, the budget should shrink by 30% and then by the actual playback seconds; pausing should resume the clock, and the yellow/red warning and slow points should use the shrunken budget.
4. Change Playback budget shrink under Settings -> fakecard -> Audio recordings; the default should be 30%.
