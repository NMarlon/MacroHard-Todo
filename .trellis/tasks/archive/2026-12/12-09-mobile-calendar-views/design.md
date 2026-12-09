# 技术设计：Mobile Calendar Month Chips & Week Timeline

## 1. 组件结构（`apps/mobile/src/components/CalendarPanel.tsx`）

```
CalendarPanel
├── Toolbar（现有：上一周期/今天/下一周期/年月选择 + 月/周切换）
├── MonthPickerCard（现有）
├── mode === "month"
│   ├── MonthGrid
│   │   └── MonthCell × 35/42
│   │       └── TaskChip × ≤3 + "+N"
│   └── Agenda（现有：标题 + 显示已完成 + FlatList<SwipeableTaskCard>）
└── mode === "week"
    ├── WeekHeader（7 天：周几 + 日期，今天/选中高亮）
    ├── AllDayStrip（7 列 + 全天/跨天条）
    └── WeekTimeline（ScrollView vertical, 24h）
        └── TimeGutter + 7 × DayColumn
            └── TimeBlock × n（绝对定位）
```

- 月视图与周视图共用现有 `CalendarPanel` props（`onOpenTask` / `onLongPressTask` / `onToggleComplete` / `accentColor` 等）。
- 周视图不再渲染底部 Agenda（时间轴本身承载任务）；月视图保留 Agenda。

## 2. 数据与计算

- `tasksByDate = groupTasksByCalendarDate(db, { includeCompleted: showCompleted })`（现有）。
- `monthCells` / `weekCells`（现有 `calendarMonthGrid` / `calendarWeekDays`）。
- 周视图：
  - `allDayLanes = buildWeekSpanLanes(visibleTasks.filter(t => isTaskAllDay(t) || isMultiDaySpan(t)), weekDates)`
  - 每天 `buildDayTimeBlocks(visibleTasks, iso)`（`useMemo` 按 `[visibleTasks, weekCells]` 缓存）。
- 月视图：`items = tasksByDate.get(cell.iso) ?? []`，已按 `compareCalendarTasks` 排序；`chipLimit = windowHeight < 720 ? 2 : 3`，`shown = items.slice(0, chipLimit)`。

## 3. 颜色与状态

新增本地辅助：

```ts
/** #RRGGBB + 两位 alpha → #RRGGBBAA（RN 支持 8 位 hex） */
const alpha = (hex: string, a: string) => `${hex}${a}`;

const CHIP_BG_ALPHA = "1F";   // 12%
const CHIP_BORDER_ALPHA = "3D"; // 24%
```

| 状态 | 样式 |
|---|---|
| 普通 | 背景 `alpha(accentColor, "1F")`，边框 `alpha(accentColor, "3D")`，文字 `accentColor` |
| 逾期 | 背景 `rgba(209,52,56,0.16)`，边框 `rgba(209,52,56,0.55)`，文字 `palette.danger` |
| 已完成 | 背景 `rgba(128,128,128,0.10)`，边框 `palette.border`，文字 `palette.textMuted`，`textDecorationLine: "line-through"`，`opacity: 0.72` |
| 重要 | 移动端日历卡/块不显示星标（空间不足；Agenda 卡片仍显示） |

重复图标：`Repeat`（lucide-react-native）size 9、`strokeWidth={2.2}`、颜色跟随文字。

## 4. 月视图任务卡

```tsx
<Pressable
  style={[styles.chip, { backgroundColor, borderColor }]}
  onPress={() => onOpenTask(task)}
  onLongPress={() => onLongPressTask(task)}
  delayLongPress={320}
  accessibilityRole="button"
  accessibilityLabel={`${time ? time + " " : ""}${task.title}`}
>
  {time ? <Text style={[styles.chipTime, { color }]}>{time}</Text> : null}
  <Text numberOfLines={1} style={[styles.chipTitle, { color }]}>{task.title}</Text>
  {task.recurrence ? <Repeat size={9} strokeWidth={2.2} color={color} /> : null}
</Pressable>
```

- `time = isTaskAllDay(task) ? undefined : (task.startTime ?? task.dueTime)`。
- 单元格：`minHeight: 72`，`paddingVertical: 4`；任务卡 `height: 16`、`marginTop: 1`、`borderRadius: 3`、`paddingHorizontal: 3`、`gap: 2`。
- 超出：`<Text style={styles.chipMore}>+{items.length - 3}</Text>`。
- 选中日期仍用现有主题色背景 + 白字；今天数字加粗。

## 5. 周视图时间轴

- 常量：`HOUR_HEIGHT = 40`、`GUTTER_WIDTH = 44`、`TIMELINE_HEIGHT = 24 * HOUR_HEIGHT`。
- 顶部 `WeekHeader`：`flexDirection: row`，左侧 gutter 占位，7 列各 `flex: 1`；显示周几（11px）与日期（13px）；今天/选中用主题色。
- 全天区：左侧「全天」标签 + 7 列网格；`AllDayBar` 绝对定位（`gridColumn` 用 left/width 计算），高度 18、圆角 3、主题色浅底。
- 时间轴：
  - `ScrollView ref` + `onLayout` 后 `scrollTo({ y: 8 * HOUR_HEIGHT - 16 })`（仅首次进入周视图）。
  - 左列 `TimeGutter` 渲染 24 个 `HH:00`（除 00:00）。
  - 每天 `DayColumn`：`position: relative; width: 1/7`，内部 24 个虚线小时槽 + 任务块 + 今天当前时间线。
  - `TimeBlock`：`top = startMinutes/60*HOUR_HEIGHT`，`height = max(18, (end-start)/60*HOUR_HEIGHT - 1)`；`left: 1px, right: 1px`（单列内 1 列宽）；标题 `numberOfLines={1}`，高度 ≥ 26 时显示时间。
  - 当前时间线：`position: absolute; left/right: 0; height: 1; backgroundColor: palette.danger`，仅今天。
- 任务块点击 `onOpenTask`、长按 `onLongPressTask`、左侧圆形勾选 `onToggleComplete`。

## 6. i18n

复用现有 key：`calendar.month` / `calendar.week` / `calendar.today` / `calendar.prev` / `calendar.next` / `calendar.allDay` / `calendar.showCompleted` / `calendar.noTasksOnDay`。不新增硬编码文案。

## 7. 性能

- `tasksByDate`、`weekLanes`、`weekBlocks` 全部 `useMemo`。
- 月视图单元格 `React.memo`（`MonthCell`），仅依赖 `items`、`selected`、`today` 等。
- 周视图仅渲染 7×N 个块，无虚拟化需求；`ScrollView` 内块数量有限。

## 8. 测试与验证

- 移动端无 Vitest 项目，验证以 `npm run mobile:typecheck` + `npm run verify` + 手动回归为主。
- 手动矩阵：月视图 3 条/溢出、全天/定时/跨天/逾期/完成/重复；周视图 7 列、全天区、滚动到 08:00、当前时间线、块点击/长按/勾选；浅色/深色；小屏（375）与大屏（430）。

## 9. 风险与回滚

- 风险：月视图 7 列在 375dp 下文字截断严重 → 字号 9–10、单行、`+N`；必要时把月视图上限降为 2 条。
- 周视图 7 列过窄 → 块内只显示标题首行，时间只在高度足够时显示；不做横向滚动。
- 回滚：两种视图为独立渲染分支，恢复原圆点/网格 + Agenda 即可。
