# 1.0.90

## 中文

这一版完善临时 Markdown 的编辑流程：补齐独立填空和思维导图大纲，并把“关闭即保存”改成显式提交。

- 独立填空卡现在先在临时 Markdown 中编辑，点“完成”后进入原来的批量预览，再选择要创建的卡片；
- 思维导图卡的“编辑大纲”也会打开临时 Markdown；编辑期间暂时关闭导图面板，完成后带回新大纲和同步后的 c1/c2 分组；
- 临时 Markdown 工具栏新增“完成”按钮。只有“完成”或“返回面板”会写入卡片；
- 直接关闭分栏的叉号现在表示取消：新草稿不会创建卡片，已有卡的文本、牌组和标签都保持原样；
- 临时编辑器不再边输入边自动保存，所有修改都暂存到 scratch 文件，提交时一次写入；
- 分组快捷键从 `Alt+1..9` 改为 `Ctrl+Alt+1..9`，临时编辑器、填空面板和图片遮罩统一使用新组合；
- 子卡创建提示同步改为点“完成”后创建，避免误导为关闭即创建。

**请测试**

1. 新建独立填空卡：点“完成”应进入批量预览并成功创建；点叉应不创建任何卡；
2. 编辑已有卡的文本和标签：点叉后保持原值；点“完成”后正确保存；
3. 在思维导图面板点“编辑大纲”：完成应带着新大纲返回；点叉应恢复旧大纲；
4. 在临时编辑器、填空面板和图片遮罩中分别试 `Ctrl+Alt+2` 改组，同时确认 `Alt+2` 不再触发；
5. 创建子卡时确认提示为点“完成”后创建。

## English

This release completes the temporary Markdown workflow for independent cloze and mind-map outlines, and changes closing a split from an implicit save into an explicit commit.

- Independent cloze cards now open in temporary Markdown first; Done enters the usual batch preview where cards can still be selected;
- A mind-map card's Edit outline also opens temporary Markdown. The map panel closes while editing and returns with the new outline and synced c1/c2 groups;
- The temporary Markdown toolbar now has a Done button. Only Done or Back to panel writes to the card;
- Closing the split with its X now cancels: a new draft creates nothing, and an existing card keeps its text, deck, and tags;
- The temporary editor no longer auto-saves while typing. Changes stay in the scratch file and are written in one commit;
- Group shortcuts move from `Alt+1..9` to `Ctrl+Alt+1..9` in the temporary editor, cloze panel, and image masks;
- The child-card prompt now says to press Done, instead of implying that closing the split creates the child.

**Please test**

1. Create an independent cloze card: Done should open the batch preview and create cards; X should create nothing;
2. Edit an existing card's text and tags: X should keep the old values; Done should save them;
3. In the mind-map panel, choose Edit outline: Done should return with the new outline; X should restore the old one;
4. Try `Ctrl+Alt+2` in the temporary editor, cloze panel, and image masks, and confirm `Alt+2` no longer changes groups;
5. Create a child card and confirm the prompt says Done creates it.
