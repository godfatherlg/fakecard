# 1.0.104



## 中文

这一版统一了普通挖空、思维导图挖空和图片蒙版的编辑保存规则，并为图片蒙版新增了按参考字框面积估算复习时间的选项：

- **编辑分组不再丢复习进度**：普通挖空、思维导图挖空和图片蒙版在改组号、修改挖空外的文字或提示、调整顺序后，原卡片的 FSRS 会跟着相同的挖空内容/分组继续保留；合并分组时保留复习历史更多的卡片，另一张先备份到 `fakecard/backup/sync-removed-*.json` 再删除；拆分或新增分组的新卡不复制旧 FSRS，从头开始；
- **删除或合并卡片不再被旧快照写回**：编辑面板保存后会重新读取最新卡片，复习和编辑中合并/删除当前分组时，旧快照不会把已移除的卡片重新写回；
- **图片蒙版支持框选参考字计时**：图片蒙版面板新增“框选参考字”按钮。不框选时仍按设置里的默认整图字数 × 遮盖面积计算；框选一个字后，遮盖内容字数改为按“遮盖区域面积 ÷ 参考字框面积”估算，每个蒙版仍保留原来的 3 字固定成本，并在面板中实时显示估算结果；
- **参考字框随图片卡保存**：同一张图片的所有分组卡共享参考字框，重新打开面板、拆分或新增分组时会自动继承；可随时“重选参考字”或“改用默认字数”恢复默认计算，旧卡没有参考字框时继续使用默认逻辑。

**请测试**

1. 分别编辑普通挖空、思维导图挖空和图片蒙版，改组号、改挖空外文字、合并或拆分分组，确认原卡片的 FSRS 没有重置，被删除的卡片能在 `fakecard/backup/` 找到备份；
2. 打开图片蒙版面板，先确认默认计算仍按设置里的整图字数显示；点击“框选参考字”并框住图上一个字，确认面板提示和估算字数切换为按字框面积计算；保存、重新打开、拆分分组后确认参考字框仍在；点击“改用默认字数”并保存后恢复默认计算；
3. 在复习一张分组卡时编辑并合并它的分组，确认复习界面自动跳到下一张，且旧卡不会重新出现。

## English

This release unifies how regular cloze, mind map cloze, and image masks preserve groups when editing, and adds an optional reference-character frame for image-mask review timing:

- **Editing groups no longer loses review progress**: renumbering groups, changing text outside holes or hints, or reordering keeps each surviving card's FSRS attached to the same hidden content/group. When groups merge, the card with more review history survives and the other is backed up to `fakecard/backup/sync-removed-*.json` before removal. Split or newly added groups start fresh without copying old FSRS;
- **Removed or merged cards cannot be written back from stale snapshots**: panels re-read the latest stored card after syncing, and editing/review no longer recreates a card that was removed by a merge or deletion;
- **Image masks can time by a framed reference character**: the image mask panel now has a "Frame a character" button. Without it, timing still uses the default whole-picture character count × covered area. Frame one character to estimate covered content as masked area ÷ framed character area instead (each mask keeps the existing 3-character fixed cost), with a live estimate shown in the panel;
- **The reference character frame is saved with the image card**: all group cards for the same picture share it, and it survives reopening the panel, splitting, or adding groups. You can re-frame it or switch back to the default count at any time; older cards without a frame keep the default behavior.

**Please test**

1. Edit regular cloze, mind map cloze, and image mask cards: renumber groups, change surrounding text, merge and split groups; confirm surviving cards keep their FSRS and removed cards are backed up under `fakecard/backup/`;
2. Open the image mask panel and confirm the default timing still uses the whole-picture count from settings. Click "Frame a character", frame one character, and confirm the panel hint and estimate switch to area-ratio timing. Save, reopen, and split a group to confirm the frame persists. Click "Use default count" and save to confirm the default calculation returns;
3. While reviewing a group card, edit and merge its group; confirm the review view advances to the next card and the removed card does not reappear.
