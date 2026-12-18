# 1.0.106

## 中文

这一版新增了从阅读模式的卡片预览直达浏览页定位，以及按卡片 ID 搜索：

- **卡片预览新增“在浏览中定位”**：在阅读模式下点击来源图标打开“卡片预览”后，底部按钮栏新增“在浏览中定位”。点击后会关闭预览并切换到 FakeCard 的“浏览”标签页，自动清空原有的搜索词和牌组筛选，选中并滚动到当前卡片，右侧直接显示这张卡的内容和编辑按钮（如“✎ 编辑问答”），之后可以继续编辑；这个按钮本身不会修改卡片或影响复习计划；
- **多卡片预览定位当前卡**：如果同一个来源块有多张卡，并且在预览中通过上一张/下一张切到了其中一张，定位的就是当前正在查看的那张卡；
- **浏览页支持按卡片 ID 搜索**：在浏览页搜索框直接输入完整卡片 ID（例如 `c_1766000000000_abc123`）即可精确搜出这一张卡；也支持 `id:卡片ID` 的写法，匹配不区分大小写；搜索框占位提示和搜索条件联想中也加入了卡片 ID 的说明；
- **原有全文搜索保持不变**：卡片 ID 只匹配完整 ID，输入部分 ID 不会误匹配；题目、答案、牌组、标签等全文搜索继续正常工作。

**请测试**

1. 在阅读模式下点击带有卡片的来源图标打开卡片预览，点击底部的“在浏览中定位”，确认预览关闭并跳转到“浏览”标签页，原有搜索词和牌组筛选被清空，目标卡片被选中并滚动到可视位置，右侧显示该卡内容和编辑按钮；点击编辑按钮确认可以进入编辑；
2. 如果同一个来源块有多张卡，在卡片预览中切换到其中一张后点击“在浏览中定位”，确认定位的是当前查看的那张卡；
3. 在浏览页搜索框直接粘贴完整卡片 ID，确认只显示这张卡并选中预览；再尝试 `id:` 前缀和大写 ID，确认同样可以搜到；输入部分 ID 确认不会误匹配；最后测试普通关键词搜索仍然正常。

## English

This release adds a direct jump from the reading-mode card preview to the card in Browse, plus search by card ID:

- **Locate in Browse from the card preview**: after clicking a source badge in reading mode to open the read-only card preview, the footer now has a "Locate in Browse" button. Clicking it closes the preview, switches to the FakeCard Browse tab, clears any existing search text and deck filter, selects and scrolls to the card, and shows its preview with the edit button (such as "Edit Q&A") ready for further editing. The button itself never edits the card or changes its schedule;
- **Multi-card previews locate the shown card**: when a source block has several cards and you navigated to one with the previous/next controls in the preview, Browse locates that currently shown card;
- **Search by card ID in Browse**: paste a full card ID (for example `c_1766000000000_abc123`) straight into the search box to find exactly that card. The `id:<cardId>` form is also supported and matching is case-insensitive. The search placeholder and filter suggestions now mention card IDs as well;
- **Existing full-text search is unchanged**: a card ID only matches the complete ID, so a partial ID will not match. Searching question, answer, deck, tag, and other text continues to work as before.

**Please test**

1. In reading mode, click a source badge with cards to open the card preview, then click "Locate in Browse" at the bottom. Confirm the preview closes, the Browse tab opens, any existing search text and deck filter are cleared, the target card is selected and scrolled into view, and its preview with the edit button appears on the right; click the edit button to confirm editing opens;
2. If one source block has several cards, switch to another card in the preview and click "Locate in Browse"; confirm Browse locates the card currently being viewed;
3. Paste a full card ID directly into the Browse search box and confirm only that card is shown and selected; try the `id:` prefix and an uppercase ID to confirm they also work; enter a partial ID and confirm it does not match; finally confirm normal keyword search still works.
