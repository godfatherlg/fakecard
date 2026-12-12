# 1.0.78

## 中文

这一版把「时间建议」和「记混标记」拆开，并把混淆卡加入困难卡池筛选。

### 记混卡独立

- 「记混卡（困难）」不再属于时间建议行；
- 它固定在评分按钮下方，始终可用；
- 点击仍然是 Hard + `mixed` 标记；
- 子卡失败分只按 Hard 计算一次，`mixed` 本身不额外加分；
- 子卡建议弹窗仍会显示“记混次数/比例”，用于建议比较卡。

### 时间建议精简

- 作答过快：显示「太容易 / 没思路」；
- 作答过慢：显示「卡思路」；
- 答案面超时：显示「答案超时（困难）」；
- 正常时长不再生成空的建议行；
- 设置里的说明改成「时间建议」，不再把记混卡算进去。

### 混淆卡筛选

统计页的困难卡按钮顺序改为：

```text
[巩固困难卡] [巩固混淆卡] [巩固路径卡] [巩固鉴别卡]
```

规则：

- 混淆卡 = 困难卡池中，历史复习日志至少出现过一次 `mixed` 标记的卡；
- 路径卡/鉴别卡/混淆卡都只在同一个困难卡池里筛选；
- 共用困难卡池上限；
- 不会为混淆卡单独做全库排名。

**请测试**

1. 复习一张卡，答案面下方确认有固定的「记混卡（困难）」；
2. 时间建议行里不再出现记混卡；
3. 统计页确认四个按钮的顺序；
4. 给若干卡写入记混标记，确认「巩固混淆卡」只统计困难卡池内的卡。

## English

This release separates the mixed-up mark from timing suggestions and adds mixed cards to the hard-card pool filter.

### Mixed-up button

- "Mixed up (Hard)" is no longer part of the timing suggestion row;
- It sits permanently below the rating buttons;
- Clicking it still writes Hard + the `mixed` flag;
- The child failing score counts it once as Hard; the flag itself adds no extra point;
- The child prompt still shows the mixed count/percentage for suggesting a comparison card.

### Timing suggestions

- Fast answer: Too easy / No idea;
- Slow answer: Stuck;
- Answer-side overtime: Answer slow (Hard);
- A normal-speed answer no longer creates an empty suggestion row;
- The setting text is now about timing only.

### Mixed-card filter

The consolidation buttons are now ordered:

```text
[Hard] [Mixed] [Path] [Differentiation]
```

- A mixed card is a hard-pool card with at least one `mixed` review log;
- Path, differentiation and mixed cards are all filtered inside the same hard-card pool;
- They share the pool limit;
- Mixed cards never get a separate full-library ranking.

**Please test**

1. Review a card and confirm the fixed Mixed up (Hard) button below the ratings;
2. Confirm the timing row no longer contains Mixed up;
3. Confirm the four consolidation buttons' order;
4. Mark several cards as mixed and confirm the Mixed button only counts cards inside the hard-card pool.
