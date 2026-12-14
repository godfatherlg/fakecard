# 1.0.92

## 中文

这一版彻底修复关闭临时 Markdown 后 Obsidian Linter 报 `ENOENT` 的问题。

- 关闭临时 Markdown 分栏后不再立即删除 scratch 文件；
- scratch 文件保留到插件启动时的清理，或在设置页点击“立即清理”手动删除；
- Linter 等插件异步读取刚关闭的 `fakecard/editing/...-cloze.md` 时文件仍然存在，不再报 `ENOENT`；
- “编辑临时文件”的设置说明同步改为“启动时自动清理，或点按钮立即清理”。

**请测试**

1. 编辑已有填空卡或新建填空卡，点“完成”或点叉关闭后查看控制台，确认不再出现 `fakecard/editing/...-cloze.md` 的 `ENOENT`；
2. 打开 fakecard 设置页的维护区域，点击“立即清理”，确认 `fakecard/editing` 里的临时代码文件被删除；
3. 重启 Obsidian，确认启动清理会处理遗留的临时文件。

## English

This release fully fixes Obsidian Linter reporting `ENOENT` after a temporary Markdown split closes.

- Closing a temporary Markdown split no longer deletes the scratch file immediately;
- Scratch files remain until the startup sweep, or until Clean up is clicked in settings;
- Linter-style plugins can still read the just-closed `fakecard/editing/...-cloze.md` asynchronously without hitting `ENOENT`;
- The Editing scratch files description now explains that cleanup runs on startup or from the button.

**Please test**

1. Edit an existing or new cloze card and close it with Done or X; check the console and confirm the `fakecard/editing/...-cloze.md` `ENOENT` error is gone;
2. Open fakecard's maintenance settings and click Clean up; confirm scratch files in `fakecard/editing` are removed;
3. Restart Obsidian and confirm the startup sweep handles leftover scratch files.
