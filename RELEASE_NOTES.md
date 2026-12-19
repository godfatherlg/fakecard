# 1.0.109

## 中文

这一版集中修复复习编辑返回、列表缩进渲染和思维导图卡查看体验：

- **临时 Markdown 编辑器完成后回到来源页面**：从复习页点击编辑卡片文本、编辑路径点/鉴别点、创建副卡，或从面板/浏览页打开的临时 Markdown，在点击完成、回到面板或关闭临时标签后，会优先回到打开它的复习页/来源页，不再因为还开着其他笔记而跳转；只有来源页已经关闭时才回退到其他标签。
- **修复嵌套列表续行多出一条竖线**：一级列表项中嵌套有序列表时，4 空格/8 空格或 Tab 缩进的续行会按所在列表项内容起始列计算相对缩进，不再被误判为第二级缩进；续行文字与列表内容对齐，只保留一条原生竖线。
- **思维导图卡居中到实际挖空内容**：复习时不再只居中包含挖空的整个节点，而是按挖空/答案文本的实际范围居中；长节点中的局部挖空也能准确位于视口中央。
- **思维导图揭示答案保留放大和平移**：在导图卡上放大或平移后，揭示答案会保持当前缩放和位置，不再重新缩放到整图适配大小；答案展开变长时仍以挖空/答案内容为锚点保持稳定。
- **每张思维导图卡记忆自己的布局**：手动缩放或平移后，布局会自动保存到该卡片文件中，下次复习这张卡直接恢复上次的缩放和位置，不同卡片互不影响。只有手动调整后才会保存；双击导图画布会恢复默认居中并清除已保存布局；离开复习页前尚未落盘的调整也会立即保存。

**请测试**

1. 打开其他笔记标签后，在复习页分别测试编辑文本、编辑路径点/鉴别点、创建副卡等临时 Markdown：点击完成或关闭临时标签后应回到复习页。
2. 用“一级列表项 → 嵌套有序列表 → 更深缩进续行”的内容制作文字/填空卡：复习时只应显示一条缩进竖线，文字对齐正确。
3. 在思维导图卡中放大/平移后揭示答案：缩放和位置应保持不变；退出后再次复习同一张卡，应恢复上次调整好的布局；双击画布应回到默认居中，之后再次打开也保持默认居中。

## English

This release focuses on review-editing return paths, list indentation rendering and mind-map card viewing:

- **Temporary Markdown editor returns to its origin page**: editing card text, study notes (recall path / differentiation notes), child-card drafts, or editors opened from a panel or Browse now return to the review page (or other origin tab) after Done, Back to panel, or closing the scratch tab. Another open note no longer steals focus; fallback applies only when the origin tab is closed.
- **Fixed the extra indentation guide for nested list continuations**: when a first-level item contains a nested ordered list, 4/8-space or tab-indented continuation lines are measured relative to the list item's content column instead of absolute indentation. Text aligns with the item content and only the native guide line remains.
- **Mind-map cards centre the actual cloze content**: review now centres the masked/answer text span rather than the whole node, so a cloze inside a long node is truly centred.
- **Revealing keeps zoom and pan**: zooming or panning a mind-map card before revealing now keeps the same scale and position instead of fitting the whole map again; expanded answers remain anchored to the cloze/answer content.
- **Per-card mind-map layout memory**: after a manual zoom or pan, the layout is saved to that card's file and restored the next time the card is reviewed; cards stay independent. Default auto-centring is not persisted, double-clicking the map restores the default view and clears the saved layout, and pending adjustments are flushed when leaving review.

**Please test**

1. With other notes open in tabs, try editing text, editing recall-path/differentiation notes and creating a child card from review: Done and closing the scratch tab should return to the review page.
2. Review a text/cloze card whose first-level item contains a nested ordered list and more deeply indented continuation lines: only one indentation guide should appear, with correctly aligned text.
3. On a mind-map card, zoom/pan and reveal: the scale and position should stay the same; leave and review the same card again to restore the saved layout; double-click the map to reset to the default centred view, which should remain the default on later opens.
