# 1.0.81

## 中文

这一版收口作答面板和图片输入。

### 作答按钮

- 原来叫复制按钮，现在叫「作答」；
- 图标从铅笔换成对话气泡，和编辑按钮区分；
- 打开后仍是原来的作答/复制面板。

### 复制内容

- 去掉单独的「复制卡片 ID」按钮；
- 复制内容不再包含 `【卡片 ID】`、`【题目】`、`【补充内容】`、`【语音转写】` 这些标签行；
- 简单模式：只复制卡片 ID；
- 完整模式：复制卡片 ID + 题目 + 你填写的作答文字；
- 参考答案仍然不会出现在面板或剪贴板里。

### 图片上传与粘贴

- 「上传照片」改为系统文件选择器，可以选择电脑上任意目录的图片，不再限于 Obsidian 库；
- 支持多选；
- 系统文件对话框的排序和上次目录由操作系统管理，插件不能保证“最新图片置顶”；
- 新增「粘贴图片」按钮；
- 虚线区域可以点击聚焦，然后按 `Ctrl+V` 粘贴；
- 面板内任意位置 `Ctrl+V` 捕获到图片时也会加入上传列表。

**请测试**

1. 确认工具栏作答按钮是对话气泡，编辑仍是铅笔；
2. 简单模式复制只有 ID；完整模式只有 ID、题目和作答文字，没有标签行；
3. 从电脑任意目录选择一张图片；
4. 点「粘贴图片」或点虚线区域后按 Ctrl+V。

## English

This release finishes the answer panel and picture input.

### Answer button

- The former copy button is now called "Answer";
- Its icon is a message bubble instead of a pencil, so it no longer matches the editor button;
- It still opens the same answer/copy panel.

### Copied content

- The separate "Copy card ID" button is removed;
- No more `Card ID`, `Question prompt`, `Supplementary notes` or `Voice transcription` label lines;
- Simple mode: only the card ID;
- Full mode: card ID + question + the answer text you entered;
- The reference answer still never appears in the panel or on the clipboard.

### Upload and paste

- "Upload photo" now opens the system file picker, so pictures from any folder on the computer can be selected;
- Multiple selection is supported;
- The file dialog's sorting and last folder are controlled by the OS; the plugin cannot guarantee newest-first ordering;
- A new "Paste image" button reads the clipboard picture when available;
- The dashed area can be clicked to focus, then `Ctrl+V` pastes;
- Pasting an image anywhere inside the panel also works.

**Please test**

1. Confirm the answer button is a message bubble and the editor button is still a pencil;
2. Simple mode copies only the ID; full mode copies ID, question and answer text with no label lines;
3. Select a picture from any folder on the computer;
4. Use "Paste image" or click the dashed area and press Ctrl+V.
