# 技术设计：Immersive Mobile Calendar Header

## 1. 屏幕层（`apps/mobile/app/list/[id].tsx`）

- `isCalendar` 时：
  - 不渲染标准头部（返回栏 + 大标题 + 选项）与标题区，改由 `CalendarPanel` 渲染紧凑头部。
  - 传入：`immersive`、`topInset={insets.top}`、`onBack={() => router.back()}`、`onAdd={() => openQuickAdd()}`、`onCreateAt={(iso, hour) => { setCalendarDate(iso); setCalendarAddTime(minutesToHHmm(hour * 60)); setQuickOpen(true); }}`。
- 新增状态 `calendarAddTime?: string`，传给 `QuickAddBar` 的 `defaultDueTime`；关闭/提交后清空。
- `QuickAddBar` 增加 `hideClosedBar={isCalendar}`，日历页不显示底部收起态；`open` 仍由顶部加号/空白格控制。
- 其他视图保持现有头部与 QuickAddBar 行为。

## 2. 日历面板（`apps/mobile/src/components/CalendarPanel.tsx`）

### Props

```ts
interface CalendarPanelProps {
  // 现有 props...
  immersive?: boolean;
  topInset?: number;
  onBack?: () => void;
  onAdd?: () => void;
  onCreateAt?: (dateISO: string, hour: number) => void;
}
```

### 紧凑头部（替代原 toolbar）

一行：`返回图标`、`‹`、`周期标题`（点开月选择）、`›`、`月/周`、`+`。

- 返回：`ChevronLeft` + `accessibilityLabel={t("list.backToLists")}`。
- 周期：`formatYearMonth` / `formatCalendarWeekRange`；点击切换 `monthPickerOpen`。
- 月/周：现有 `modeSwitch`。
- 加号：`Plus`，`accessibilityLabel={t("calendar.addTaskForDate", { date })}`，点击 `onAdd`。
- 移除独立「今天」按钮；在 `monthPickerCard` 底部加一行「今天」按钮（`jumpToday`）。
- 容器 `paddingTop: (topInset ?? 0) + 6`。

### 月视图

- 删除 `agendaHead` 与 `FlatList`（当日列表）。
- `MonthCell` 的 `onSelectDate` 改为：
  ```ts
  onSelectDate={() => {
    onSelectDate(cell.iso);
    setCursorISO(cell.iso);
    setMode("week");
  }}
  ```
- 月网格占满剩余高度（`calendarCard` 不再与列表竞争）。

### 周视图

- 小时格改为 `Pressable`：
  ```tsx
  <Pressable
    style={styles.hourSlot}
    onPress={() => onCreateAt?.(cell.iso, hour)}
    accessibilityRole="button"
    accessibilityLabel={t("calendar.addTaskForDate", { date: `${cell.iso} ${hour}:00` })}
  />
  ```
- 初始滚动：
  ```ts
  const focusMinutes = selectedDate === today ? nowMinutes : 8 * 60;
  scrollTo({ y: Math.max(0, (focusMinutes / 60) * HOUR_HEIGHT - 16), animated: false });
  ```
- 任务块点击/长按/勾选保持现状。

### 月选择器

- 卡片底部新增「今天」按钮（`Pressable` + `styles.mpToday`），点击 `jumpToday()` 并关闭选择器。

## 3. 快速添加（`apps/mobile/src/components/QuickAddBar.tsx`）

- Props 增加 `defaultDueTime?: string`、`hideClosedBar?: boolean`。
- 重置 effect 依赖加入 `defaultDueTime`：
  ```ts
  setQuickDueTime(defaultDueTime);
  ```
- `hideClosedBar && !open` 时 `return null`（不渲染底部收起条）。
- 提交逻辑不变：`dueTime` 在创建后通过 `updateTask` 写入。

## 4. i18n

复用：`list.backToLists`、`calendar.today`、`calendar.addTaskForDate`、`calendar.month`、`calendar.week`、`calendar.allDay`。不新增硬编码文案。

## 5. 安全区与布局

- 屏幕层把 `insets.top` 传给面板；面板头部 `paddingTop = topInset + 6`。
- 面板根 `flex:1`，月/周内容占满；不再有底部快捷栏挤压。
- 周视图时间轴 `flex:1`，保持 08:00 初始滚动。

## 6. 测试与验证

- `npm run mobile:typecheck`、`npx tsc --noEmit`、`npm run build`、`npm run verify`。
- 手动：月视图点日期下钻、周视图空白格新建（预填时间）、顶部 + 新建（仅日期）、返回、月选择器「今天」、375/430 宽度、浅色/深色。
- 已有测试数据（12 条）可用于验证时间块/跨天条/重复标记。

## 7. 风险与回滚

- 风险：7 列周视图在 360dp 下点击空白格误触任务块 → 任务块 `zIndex` 高于小时格，点击优先命中任务块；空白格仅在未被块覆盖区域可点。
- 回滚：`immersive` 为可选 prop，恢复标准头部与底部 QuickAddBar 即可；月视图恢复当日列表。
