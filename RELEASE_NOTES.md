# 1.0.107

## 中文

这一版修复了子卡毕业后父卡仍显示红色“建子卡”提示的问题：

- **子卡毕业后父卡失败分自动重置**：当最后一张子卡毕业、父卡恢复出现时，会以毕业时间作为父卡失败分的新起点，之前导致创建子卡的旧 Hard/Again 记录不再计入，父卡的子卡按钮不会一恢复就继续标红；
- **兼容已经毕业的旧数据**：对于本次修复前子卡已毕业的父卡，会按已毕业子卡的毕业时间（旧数据使用子卡的更新时间）重新确定失败分起点，现有的问题卡片不需要手动修改或重置；
- **以后重新累计**：重置只清除毕业前的旧失败记录；父卡恢复后再次连续失败达到阈值时，仍会正常重新提示；
- **不影响复习历史与排期**：不会修改 FSRS 状态、到期时间或复习记录，撤销子卡评分时也会正确还原父卡原状态。

**请测试**

1. 打开一张已经历子卡毕业、之前子卡按钮显示红色的父卡（例如 `8120d693-e2ce-4178-97a7-0ff31363ee36`），确认在复习界面中子卡按钮不再显示红色，也不再提示高失败分；
2. 创建一张新的子卡并连续评 Good 使其毕业，确认最后一张子卡毕业、父卡恢复时，父卡子卡按钮不标红；之后如果父卡再次连续失败达到阈值，确认红色提示会正常重新出现；
3. 确认复习排期、到期时间、复习次数和撤销行为没有异常。

## English

This release fixes the parent card still showing the red child-card prompt after its child cards graduate:

- **Parent failing score resets when its children graduate**: when the last child card graduates and the parent returns, graduation time becomes the new starting point for the parent's failing score. The old Hard/Again misses that led to the child flow are no longer counted, so the child button does not stay red the moment the parent comes back;
- **Existing graduated data is handled too**: for parents whose children graduated before this fix, the latest graduated child's graduation time (or the child's update time on older data) is used as the score cutoff, so existing affected cards need no manual reset;
- **Counting starts fresh**: the reset only ignores old misses from before graduation; if the parent fails repeatedly again after returning and crosses the threshold, the red prompt will still come back normally;
- **Review history and schedule are untouched**: FSRS state, due dates, and review logs are not changed, and undoing the child rating still restores the parent's previous state.

**Please test**

1. Open a parent card whose child cards have already graduated and that used to show the red child button (for example `8120d693-e2ce-4178-97a7-0ff31363ee36`); confirm the child button in review is no longer red and no high failing score is reported;
2. Create a new child card and rate it Good until it graduates; confirm the parent returns with its child button not red, and that failing the parent repeatedly again after returning brings the red prompt back normally;
3. Confirm scheduling, due dates, review counts, and undo behavior are unaffected.
