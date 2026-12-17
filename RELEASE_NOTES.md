# 1.0.97

## 中文

这一版重做了笔记里的卡片角标和来源定位：所有类型的卡片都能在笔记中看到角标，点击后打开只读卡片预览，不再进入评分流程；原文改动、移动或删除也有更可靠的定位与提示。

- **笔记角标覆盖全部卡片类型**：
  - 问答卡、挖空卡、思维导图卡和图片卡都会在原文对应段落显示 📇 角标；
  - 同一段落生成的多张卡片合并显示为 `📇 N`；
  - 图片卡的角标贴在图片区块右上角；
  - 原文位置移动或轻微改动后，角标仍会跟随对应段落；
  - 修复长笔记在阅读模式下滚动后角标不显示的问题，并避免来回滚动产生重复角标；
- **思维导图角标更准确**：
  - 导图角标固定落在导图的根标题行（通常是章节标题），不再误标到内层列表或其他题目上；
  - 同一来源的多个导图分组按分组顺序排列，只读预览标题会显示「思维导图 · 第 N 组」；
- **点击角标打开只读卡片预览**：
  - 使用复习卡片相同的渲染方式，可点击「显示答案」；
  - 只读预览没有评分、编辑、暂停牌组等会改变进度的操作；
  - 同一段落有多张卡片时可用 `‹ 1 / N ›` 前后切换；
  - 提供「在原文打开」按钮，直接跳回来源笔记；
- **来源跳转与删除提示**：
  - 「在原文打开」在原文内容移动或轻微修改后仍能近似定位，并显式把光标和滚动位置移到对应行；
  - 卡片被删除时提示「卡片找不到了，可能已被删除。」；
  - 来源笔记被删除时提示「来源笔记找不到了，可能已被删除。」；
  - 来源段落找不到时提示「来源段落找不到了，笔记可能已被修改或删除。」，不再误跳到相似段落；
- **设置文案**：
  - 更新「笔记里的卡片角标」说明，明确点击角标是只读预览。

**请测试**

1. 在已有问答、挖空、思维导图和图片卡的笔记中打开阅读模式，向下滚动到各张卡片对应段落，确认都出现 📇 角标；来回滚动确认不会重复出现；
2. 找到同一段落生成多张卡片的 `📇 N` 角标，点击打开只读预览，确认可以前后切换、显示答案，且没有评分按钮；
3. 打开一张思维导图卡，确认角标在标题/根节点所在行，预览标题显示当前分组编号，翻页能看到不同分组；
4. 点击只读预览中的「在原文打开」，确认光标和滚动位置落在对应来源行；
5. 在测试库中移动或轻微修改对应原文段落，确认角标仍跟随且能近似跳转；删除来源段落、来源笔记或卡片后再点击，确认出现对应提示而非误跳。

## English

This release reworks note card badges and source location: every card type now shows a badge in notes, clicking a badge opens a read-only card preview without entering review, and edited, moved or deleted source blocks have more reliable matching and clear notices.

- **Note badges now cover every card type**:
  - Q&A, cloze, mind map and image cards all show the 📇 badge on the block they were created from;
  - several cards from the same block are grouped as `📇 N`;
  - image badges sit at the top-right of the image block;
  - badges keep following their block after the note is moved or lightly edited;
  - fixed badges not appearing after scrolling long notes in reading mode, and prevented duplicate badges while scrolling back and forth;
- **More accurate mind map badges**:
  - mind map badges are anchored to the map's root/title line (usually its section heading) and no longer land on inner list items or another question;
  - groups from the same map are ordered by group number, and the read-only preview title shows "Mind map · group N";
- **Read-only card preview from badges**:
  - uses the same card renderer as review with a Show answer button;
  - no rating, edit or deck actions that could change the schedule;
  - when a block has several cards, step through them with `‹ 1 / N ›`;
  - an Open at source button jumps back to the source note;
- **Source jumping and missing-source notices**:
  - Open at source locates lightly edited or moved blocks approximately and explicitly moves the cursor and scroll position to the matching line;
  - deleted cards show "Card not found - it may have been deleted.";
  - deleted source notes show "Source note not found - it may have been deleted.";
  - missing source blocks show "Source block not found - the note may have been edited or deleted." instead of jumping to a similar block;
- **Setting text**:
  - the card badge setting description now makes it clear that clicking a badge opens a read-only preview.

**Please test**

1. Open a note containing Q&A, cloze, mind map and image cards in reading mode, scroll to each card's source block and confirm a 📇 badge appears; scroll back and forth and confirm no duplicates;
2. Find a `📇 N` badge for a block with several cards, open the read-only preview and confirm previous/next, Show answer and that there are no rating buttons;
3. Open a mind map card, confirm the badge is on the title/root line, the preview title shows the current group number, and paging shows different groups;
4. Click Open at source in the read-only preview and confirm the cursor and scroll position land on the source line;
5. In the test vault, move or lightly edit the source block and confirm the badge follows and source jumping still works; delete the source block, source note or card and confirm the corresponding notice appears instead of jumping elsewhere.
