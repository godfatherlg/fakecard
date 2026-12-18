# 1.0.103


## 中文

这一版修复了思维导图卡揭示时的闪烁，统一了整节点挖空的遮盖样式，并防止已被分组编辑删除的卡片在复习中被旧快照写回：

- **思维导图看答案不再闪烁**：揭示答案时导图会在浏览器绘制前同步完成居中与视图恢复，不再先闪出一帧未定位的导图；
- **整节点挖空样式统一**：整节点挖空不再显示独立问号节点和虚线外框，改为与普通挖空一致的 `[___]` 蓝色方块；有提示时显示 `[提示]`，显示答案后使用同样的绿色高亮，遮盖全部组时非提问组显示中性灰色；
- **已删除/合并的分组卡不会复活**：编辑思维导图或挖空卡合并分组后，复习界面会自动移除被删除的当前卡并跳到下一张；评分、编辑和撤销评分前都会检查存储中的最新卡片，不会再用已删除的旧快照写回卡片文件。

**请测试**

1. 复习一张思维导图卡并点击显示答案，确认导图不再在居中前闪烁一帧；
2. 检查整节点挖空（含提示）和节点内局部挖空的遮盖样式是否一致，显示答案后的高亮是否正确；
3. 在复习到某张分组卡时修改导图并合并它的分组，确认复习界面自动跳到下一张，且评分/撤销后旧卡不会重新出现。

## English

This release fixes the one-frame flash when revealing mind map cards, unifies whole-node cloze masking with regular cloze styling, and prevents cards removed by group edits from being written back from stale review snapshots:

- **No more flash when revealing a mind map answer**: the map now centres and restores its view synchronously before the browser paints, instead of showing one frame of the unpositioned canvas first;
- **Whole-node cloze masking matches regular cloze**: a whole-node hole no longer draws a separate question-mark card and dashed box; it uses the same blue `[___]` mask as a regular hole, shows `[提示]` when it has a hint, uses the same green highlight for the answer, and shows neutral grey for other groups when all groups are masked;
- **Deleted or merged group cards cannot come back**: after editing a mind map or cloze card merges groups, the review view drops the removed current card and moves to the next one; rating, editing, and undoing a rating all check the latest stored card, so a stale snapshot can no longer recreate a removed card file.

**Please test**

1. Review a mind map card and reveal the answer; confirm the map no longer flashes one unpositioned frame before centring;
2. Check that whole-node holes (with and without hints) look consistent with inline holes, and that the answer highlight is correct;
3. While reviewing a group card, edit the map and merge its group; confirm the review view moves to the next card and the old card does not reappear after rating or undoing.
