# 1.0.117

## 中文

本次更新补齐浏览搜索的阅读卡与笔记检索、全界面图片缩放与记忆，并重写复习界面的延后菜单：

- **浏览搜索补齐阅读卡**：筛选菜单与自动补全新增「类型：阅读卡 `type:read`」，搜索框占位提示同步；
- **路径点 / 鉴别点可搜索**：自由文本搜索现在同时匹配路径点与鉴别点；结果列表在正面下方明确标出命中来源（「命中在路径点」「命中在鉴别点」「命中在答案」，可合并显示并带摘录）；新增 `path:` / `diff:` 专属运算符，补进自动补全与筛选菜单，`front:` / `back:` 语义不变；
- **图片缩放全覆盖**：复习界面的路径点、鉴别点、问题面、答案面、阅读卡正文，以及批量生成预览、填空编辑预览，都支持 `Ctrl+滚轮` 逐格缩放（0.5×–4×）与双击复位；
- **逐步缩放与记忆**：修正 CSS 优先级，缩放按每格 0.15 渐进生效，不再因只解除高度限制而一下跳到原图大小；普通嵌入图的缩放按图片身份存进卡片 `imageZooms`，下次打开自动恢复，复习退出/换卡时也会先落盘，双击复位即清除记录；浏览预览只读展示保存倍率；
- **蒙版同步放大**：修正 Obsidian 默认 `max-width: 100%` 覆盖导致图片遮挡卡放大时蒙版错位的问题，图片、蒙版层与百分比蒙版一起等比例缩放；
- **延后菜单**：原「连点叠加 + 长按」改为点开菜单，可直接选「延后 1 / 2 / 3 / 5 / 10 张」或「自定义张数…」（1–50），设置里的「延后张数」决定默认选项（默认 1）；同时保留「移到今天队尾」和「颠倒今天剩余顺序」（再选一次恢复），均只调整本次会话顺序、不改 FSRS、不写复习日志。

**请测试**

1. 在浏览搜索筛选菜单选「类型：阅读卡」，或直接输入 `type:read` / `type:r` 补全；再搜路径点或鉴别点里的词，确认列表显示「命中在路径点 / 鉴别点」，并试试 `path:` / `diff:`。
2. 在复习界面问题面、答案面、路径点、鉴别点里的图片上用 `Ctrl+滚轮` 逐格缩放、双击复位，关闭复习后重新打开，确认倍率保留。
3. 对图片遮挡卡用 `Ctrl+滚轮` 放大，确认蒙版始终贴合图片；在浏览预览中也能按保存倍率显示。
4. 点复习工具栏「延后」，选 3 张或「自定义张数…」填 7，以及「颠倒今天剩余顺序」，确认排列正确且复习计划未变。

## English

This update completes reading-card and study-note search, brings Ctrl+wheel zoom to every image with saved zoom levels, and replaces the defer gesture with a menu:

- **Reading card in Browse search**: the filter menu and autocompletion now offer "Type: reading card `type:read`", also shown in the search placeholder;
- **Search recall paths and differentiation notes**: free-text search now also matches `pathPoint` and `differentiationPoint`. Result rows say where the hit came from ("matched in the recall path", "matched in the differentiation note", "matched in the answer", or combined with an excerpt). New `path:` / `diff:` operators join autocompletion and the filter menu; `front:` / `back:` keep their strict meaning;
- **Zoom everywhere**: pictures in recall paths, differentiation notes, question and answer sides, reading cards, batch-generation previews and the cloze field preview all support Ctrl+wheel zoom (0.5×–4×) and double-click reset;
- **Gradual, remembered zoom**: fixed CSS specificity so each notch steps by 0.15 instead of jumping straight to natural size when only the height cap was lifted. Embedded markdown pictures save their zoom per image in `imageZooms`, restored on reopen (and flushed on view close or card change); double-click clears the saved value. Browse previews display the saved zoom read-only;
- **Masks scale with occlusion pictures**: fixed Obsidian's default `max-width: 100%` overriding the zoom width, which previously let a zoomed occlusion picture stretch in height while its percentage-based masks drifted out of place;
- **Defer menu**: the tap-stacking / long-press gesture is replaced by a menu offering "Move back 1 / 2 / 3 / 5 / 10 cards" and "Custom count…" (1–50), with the configurable "Defer by how many cards" setting (default 1) marking the default choice. "Move to the end of today's queue" and "Reverse the remaining order" (choose again to restore) stay; all only reorder the current session without touching FSRS or writing review logs.

**Please test**

1. Pick "Type: reading card" from the Browse search menu, or type `type:read` / `type:r`; then search a word from a recall path or differentiation note and check the hit-source hint, plus `path:` / `diff:`.
2. Ctrl+wheel on pictures in the question, answer, recall path and differentiation note; double-click to reset; close and reopen review to confirm the zoom is restored.
3. Ctrl+wheel on an image occlusion card and confirm the masks stay aligned; check that Browse preview shows the saved zoom.
4. Open the Defer menu, choose "Move back 3" or "Custom count…" with 7, and try "Reverse the remaining order"; confirm the order changes without affecting the study schedule.
