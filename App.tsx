import { computed, effect, signal, Text, View, type ViewRef } from "nsh"
import {
  activeDate,
  type AllDayBar,
  Button,
  type CalendarEvent,
  ChevronLeftIcon,
  ChevronRightIcon,
  cn,
  dimmed,
  displaySettings,
  epochDay,
  eventsInRange,
  formatShortDate,
  formatWallclockTime,
  goToDate,
  initialSession,
  layoutAllDay,
  mountView,
  onNavigate,
  openEvent,
  saveSession,
  Temporal,
  today,
  typography,
} from "@rencomputer/rencal-sdk"

import {
  daysInIfcMonthPage,
  gregorianToIfc,
  hostMonthOf,
  IFC_MONTHS,
  IFC_WEEKDAYS,
  type IfcMonthId,
  ifcMonthStartDayOfYear,
  intercalaryForMonth,
  shiftIfcMonth,
} from "./src/ifc"

const WEEKS = [0, 1, 2, 3] as const
const COLUMNS = [0, 1, 2, 3, 4, 5, 6] as const
const MAX_ALL_DAY_LANES = 3
const MAX_TIMED_EVENTS = 3
const LANE_HEIGHT = 20
const LANE_GAP = 3

type SessionState = {
  showGregorian: boolean
}

type WeekRowData = {
  readonly weekStart: Temporal.PlainDate
  readonly visibleBars: readonly AllDayBar<CalendarEvent>[]
  readonly hiddenBars: readonly AllDayBar<CalendarEvent>[]
  readonly reservedLanes: readonly number[]
  readonly timedByCol: readonly (readonly CalendarEvent[])[]
}

const showGregorian = signal<boolean>(true)
let sessionLoaded = false

function loadSessionOnce() {
  if (sessionLoaded) return
  sessionLoaded = true
  const raw = initialSession()
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Partial<SessionState>
    if (typeof parsed.showGregorian === "boolean") {
      showGregorian.set(parsed.showGregorian)
    }
  } catch {
    // Ignore malformed session payload
  }
}

function plainDateFromDayOfYear(year: number, dayOfYear: number): Temporal.PlainDate {
  return Temporal.PlainDate.from({ year, month: 1, day: 1 }).add({ days: dayOfYear - 1 })
}

function SpanningEventBar(props: { bar: () => AllDayBar<CalendarEvent> }) {
  let ref: ViewRef | undefined
  const event = computed(() => props.bar().item)
  const isFaded = computed(() => {
    const ev = event()
    if (ev.transient) return false
    return dimmed() || ev.status === "cancelled" || ev.rsvp === "declined"
  })

  return (
    <View
      class={cn(
        props.bar().isStart && "pl-(--month-padding-inline)",
        props.bar().isEnd && "pr-(--month-padding-inline)",
      )}
      style={{
        position: "absolute",
        top: props.bar().lane * LANE_HEIGHT,
        height: LANE_HEIGHT - LANE_GAP,
        left: `${(props.bar().column / 7) * 100}%`,
        width: `${(props.bar().span / 7) * 100}%`,
      }}
    >
      <View
        ref={(view) => {
          ref = view
        }}
        role="button"
        onPress={() => openEvent(event(), ref)}
        class={cn(
          "flex-1 flex-row items-center px-(--event-padding-inline) overflow-hidden",
          props.bar().isStart && "rounded-l-(--radius-xs)",
          props.bar().isEnd && "rounded-r-(--radius-xs)",
          isFaded() && "opacity-45",
          event().transient && "opacity-75",
        )}
        style={{
          backgroundColor: event().selected ? event().paint.selectedFill : event().paint.fill,
        }}
      >
        <Text
          class={cn(
            typography.caption(),
            "flex-1 truncate",
            event().status === "cancelled" && "line-through",
          )}
          style={{ color: event().paint.foreground }}
        >
          {event().summary || "(No title)"}
        </Text>
      </View>
    </View>
  )
}

function TimedEventChip(props: { event: () => CalendarEvent }) {
  let ref: ViewRef | undefined
  const timeLabel = computed(() => {
    const ev = props.event()
    if (ev.spanning || ev.start.kind === "date") return null
    return formatWallclockTime(
      Math.floor(ev.startMinutes / 60),
      ev.startMinutes % 60,
      displaySettings().timeFormat,
    )
  })
  const isFaded = computed(() => {
    const ev = props.event()
    if (ev.transient) return false
    return dimmed() || ev.status === "cancelled" || ev.rsvp === "declined"
  })

  return (
    <View
      ref={(view) => {
        ref = view
      }}
      role="button"
      onPress={() => openEvent(props.event(), ref)}
      class={cn(
        "flex-row items-center gap-1 rounded-(--radius-xs) px-(--event-padding-inline) py-px overflow-hidden",
        isFaded() && "opacity-45",
        props.event().transient && "opacity-75",
      )}
      style={{
        backgroundColor: props.event().selected
          ? props.event().paint.selectedFill
          : props.event().paint.fill,
        borderLeftWidth: 2,
        borderLeftColor: props.event().paint.color,
      }}
    >
      <If when={timeLabel() !== null}>
        <Text
          class={cn(typography.numericalSm(), "shrink-0 truncate")}
          style={{ color: props.event().paint.tinted }}
        >
          {timeLabel()}
        </Text>
      </If>
      <Text
        class={cn(
          typography.caption(),
          "flex-1 truncate",
          props.event().status === "cancelled" && "line-through",
        )}
        style={{ color: props.event().paint.foreground }}
      >
        {props.event().summary || "(No title)"}
      </Text>
    </View>
  )
}

function WeekRow(props: {
  weekIndex: number
  weekNumber: () => number
  data: () => WeekRowData
  showGregorian: () => boolean
}) {
  return (
    <View class="flex-1 flex-row">
      <If when={displaySettings().showWeekNumbers}>
        <View class="w-9 items-center justify-start border-r border-b border-border pt-2">
          <Text class={cn(typography.numericalSm(), "text-muted-foreground")}>
            {props.weekNumber()}
          </Text>
        </View>
      </If>

      <View class="flex-1">
        {/* Day number header row */}
        <View class="flex-row">
          <Each of={COLUMNS}>
            {(colIndex) => {
              const ifcDay = props.weekIndex * 7 + colIndex() + 1
              const isWeekend = colIndex() === 0 || colIndex() === 6
              const cellDate = computed(() => props.data().weekStart.add({ days: colIndex() }))
              const dayEpoch = computed(() => epochDay(cellDate()))
              const isToday = computed(() => dayEpoch() === epochDay(today()))
              const isSelected = computed(() => dayEpoch() === epochDay(activeDate()))

              return (
                <View
                  role="button"
                  onPress={() => goToDate(cellDate())}
                  class={cn(
                    "flex-1 flex-row items-center justify-between gap-1 border-r border-border px-1.5 pt-1 pb-0.5 overflow-hidden",
                    isWeekend && "bg-weekend",
                    isSelected() && "bg-day-selected",
                  )}
                >
                  <View
                    class={cn(
                      "min-w-6 h-6 px-1 items-center justify-center rounded-(--radius-sm)",
                      isToday() && "bg-today",
                    )}
                  >
                    <Text
                      class={cn(
                        typography.dayNumber(),
                        isToday()
                          ? "text-today-foreground font-semibold"
                          : isSelected()
                            ? "text-day-selected-foreground font-medium"
                            : "text-foreground",
                      )}
                    >
                      {ifcDay}
                    </Text>
                  </View>
                  <If when={props.showGregorian()}>
                    <Text class={cn(typography.micro(), "text-muted-foreground truncate")}>
                      {formatShortDate(cellDate())}
                    </Text>
                  </If>
                </View>
              )
            }}
          </Each>
        </View>

        {/* Events body: 7 day columns with spanning bars overlaid across columns */}
        <View class="flex-1 relative">
          <View class="flex-1 flex-row">
            <Each of={COLUMNS}>
              {(colIndex) => {
                const isWeekend = colIndex() === 0 || colIndex() === 6
                const cellDate = computed(() => props.data().weekStart.add({ days: colIndex() }))
                const dayEpoch = computed(() => epochDay(cellDate()))
                const isSelected = computed(() => dayEpoch() === epochDay(activeDate()))
                const reservedPx = computed(
                  () => (props.data().reservedLanes[colIndex()] ?? 0) * LANE_HEIGHT,
                )
                const timed = computed(() => props.data().timedByCol[colIndex()] ?? [])
                const visibleTimed = computed(() => timed().slice(0, MAX_TIMED_EVENTS))
                const overflowCount = computed(() => {
                  const col = colIndex()
                  const hiddenAllDayCount = props
                    .data()
                    .hiddenBars.filter(
                      (bar) => bar.column <= col && col < bar.column + bar.span && !bar.item.transient,
                    ).length
                  const hiddenTimedCount = timed()
                    .slice(MAX_TIMED_EVENTS)
                    .filter((ev) => !ev.transient).length
                  return hiddenAllDayCount + hiddenTimedCount
                })

                return (
                  <View
                    role="button"
                    onPress={() => goToDate(cellDate())}
                    class={cn(
                      "flex-1 border-r border-b border-border px-(--month-padding-inline) pb-1 gap-0.5 overflow-hidden",
                      isWeekend && "bg-weekend",
                      isSelected() && "bg-day-selected",
                    )}
                  >
                    <If when={reservedPx() > 0}>
                      <View style={{ height: reservedPx() }} />
                    </If>
                    <Each of={visibleTimed()} key={(ev) => ev.key}>
                      {(ev) => <TimedEventChip event={ev} />}
                    </Each>
                    <If when={overflowCount() > 0}>
                      <Text class={cn(typography.micro(), "text-muted-foreground px-1")}>
                        +{overflowCount()} more
                      </Text>
                    </If>
                  </View>
                )
              }}
            </Each>
          </View>

          <Each of={props.data().visibleBars} key={(bar) => bar.item.key}>
            {(bar) => <SpanningEventBar bar={bar} />}
          </Each>
        </View>
      </View>
    </View>
  )
}

function IntercalaryBar(props: {
  kind: () => "leap-day" | "year-day"
  date: () => Temporal.PlainDate
  events: () => readonly CalendarEvent[]
  showGregorian: () => boolean
}) {
  const dayEpoch = computed(() => epochDay(props.date()))
  const isToday = computed(() => dayEpoch() === epochDay(today()))
  const isSelected = computed(() => dayEpoch() === epochDay(activeDate()))
  const label = computed(() => (props.kind() === "leap-day" ? "Leap Day" : "Year Day"))
  const subtitle = computed(() =>
    props.kind() === "leap-day"
      ? "Intercalary day after June 28 · Outside the week"
      : "Intercalary day after December 28 · Outside the week",
  )

  return (
    <View
      role="button"
      onPress={() => goToDate(props.date())}
      class={cn(
        "border-t border-border px-3 py-2 gap-1.5 bg-card",
        isSelected() && "bg-day-selected",
      )}
    >
      <View class="flex-row items-center justify-between gap-2">
        <View class="flex-row items-center gap-2">
          <View
            class={cn(
              "px-2 py-0.5 rounded-(--radius-sm)",
              isToday() ? "bg-today" : "bg-accent",
            )}
          >
            <Text
              class={cn(
                typography.buttonSm(),
                isToday() ? "text-today-foreground" : "text-accent-foreground",
              )}
            >
              {label()}
            </Text>
          </View>
          <Text class={cn(typography.caption(), "text-muted-foreground")}>{subtitle()}</Text>
        </View>
        <If when={props.showGregorian()}>
          <Text class={cn(typography.numericalSm(), "text-muted-foreground")}>
            {formatShortDate(props.date())}
          </Text>
        </If>
      </View>

      <If when={props.events().length > 0}>
        <View class="flex-row flex-wrap gap-1">
          <Each of={props.events()} key={(ev) => ev.key}>
            {(ev) => (
              <View class="max-w-64">
                <TimedEventChip event={ev} />
              </View>
            )}
          </Each>
        </View>
      </If>
    </View>
  )
}

function InternationalFixedCalendarView() {
  loadSessionOnce()
  const shown = signal<IfcMonthId>(hostMonthOf(gregorianToIfc(activeDate())))

  effect(() => {
    const target = hostMonthOf(gregorianToIfc(activeDate()))
    const current = shown()
    if (current.year !== target.year || current.month !== target.month) {
      shown.set(target)
    }
  })

  onNavigate((date) => {
    shown.set(hostMonthOf(gregorianToIfc(date)))
  })

  const toggleGregorian = () => {
    const next = !showGregorian()
    showGregorian.set(next)
    saveSession(JSON.stringify({ showGregorian: next } satisfies SessionState))
  }

  const rangeStart = computed(() => {
    const { year, month } = shown()
    return plainDateFromDayOfYear(year, ifcMonthStartDayOfYear(year, month))
  })

  const pageDays = computed(() => daysInIfcMonthPage(shown().year, shown().month))

  const rangeEnd = computed(() => rangeStart().add({ days: pageDays() }))

  const events = eventsInRange(rangeStart, rangeEnd)

  const weekLayouts = computed((): readonly WeekRowData[] => {
    const start = rangeStart()
    const rangeFirst = epochDay(start)
    const allDayByWeek: CalendarEvent[][] = [[], [], [], []]
    const timedByWeek: CalendarEvent[][][] = Array.from({ length: 4 }, () =>
      Array.from({ length: 7 }, () => []),
    )

    for (const ev of events()) {
      const first = epochDay(ev.firstDay)
      if (ev.spanning) {
        const last = epochDay(ev.lastDay)
        const fromWeek = Math.max(0, Math.floor((first - rangeFirst) / 7))
        const toWeek = Math.min(3, Math.floor((last - rangeFirst) / 7))
        for (let w = fromWeek; w <= toWeek; w++) {
          allDayByWeek[w]!.push(ev)
        }
      } else {
        const offset = first - rangeFirst
        if (offset >= 0 && offset < 28) {
          timedByWeek[Math.floor(offset / 7)]![offset % 7]!.push(ev)
        }
      }
    }

    return WEEKS.map((w) => {
      const weekStart = start.add({ days: w * 7 })
      const { bars } = layoutAllDay(allDayByWeek[w]!, weekStart, 7)
      const visibleBars = bars.filter((bar) => bar.lane < MAX_ALL_DAY_LANES)
      const hiddenBars = bars
        .filter((bar) => bar.lane >= MAX_ALL_DAY_LANES)
        .sort((a, b) => a.lane - b.lane)
      const reservedLanes = Array<number>(7).fill(0)
      for (const bar of visibleBars) {
        for (let c = bar.column; c < bar.column + bar.span; c++) {
          reservedLanes[c] = Math.max(reservedLanes[c]!, bar.lane + 1)
        }
      }
      for (const col of timedByWeek[w]!) {
        col.sort((a, b) => a.startMinutes - b.startMinutes)
      }
      return {
        weekStart,
        visibleBars,
        hiddenBars,
        reservedLanes,
        timedByCol: timedByWeek[w]!,
      }
    })
  })

  const currentMonthMeta = computed(() => IFC_MONTHS[shown().month - 1]!)
  const intercalary = computed(() => intercalaryForMonth(shown().year, shown().month))
  const intercalaryDate = computed(() => rangeStart().add({ days: 28 }))
  const intercalaryEvents = computed(() => {
    if (!intercalary()) return []
    const targetEpoch = epochDay(intercalaryDate())
    return events().filter(
      (ev) => epochDay(ev.firstDay) <= targetEpoch && targetEpoch <= epochDay(ev.lastDay),
    )
  })
  const todayMonth = computed(() => hostMonthOf(gregorianToIfc(today())))
  const gregorianSpanLabel = computed(() => {
    const first = rangeStart()
    const last = rangeEnd().subtract({ days: 1 })
    return `${formatShortDate(first)} – ${formatShortDate(last)}`
  })
  const monthEventCount = computed(() => events().filter((ev) => !ev.transient).length)

  const jumpToMonth = (target: IfcMonthId) => {
    shown.set(target)
    const start = plainDateFromDayOfYear(
      target.year,
      ifcMonthStartDayOfYear(target.year, target.month),
    )
    goToDate(start)
  }

  return (
    <View class="flex-1 bg-background">
      {/* Header */}
      <View class="border-b border-border px-3 py-2 gap-2">
        <View class="flex-row items-center justify-between gap-2">
          <View class="flex-row items-center gap-2">
            <View class="flex-row items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                accessibilityLabel="Previous IFC month"
                onPress={() => jumpToMonth(shiftIfcMonth(shown(), -1))}
              >
                <ChevronLeftIcon class="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                accessibilityLabel="Next IFC month"
                onPress={() => jumpToMonth(shiftIfcMonth(shown(), 1))}
              >
                <ChevronRightIcon class="size-4" />
              </Button>
            </View>

            <Text class={cn(typography.title(), "text-foreground")}>
              {currentMonthMeta().name} {shown().year}
            </Text>

            <Text class={cn(typography.numericalSm(), "text-muted-foreground")}>
              {shown().month}/13
            </Text>

            <If when={showGregorian()}>
              <Text class={cn(typography.caption(), "text-muted-foreground")}>
                · {gregorianSpanLabel()}
              </Text>
            </If>
          </View>

          <View class="flex-row items-center gap-1.5">
            <Text class={cn(typography.numericalSm(), "text-muted-foreground pr-1")}>
              {monthEventCount()} {monthEventCount() === 1 ? "event" : "events"}
            </Text>
            <Button
              variant={showGregorian() ? "secondary" : "ghost"}
              size="xs"
              label={showGregorian() ? "Gregorian on" : "Gregorian off"}
              onPress={toggleGregorian}
            />
          </View>
        </View>

        {/* 13-month quick jump strip */}
        <View class="flex-row items-center gap-1">
          <Each of={IFC_MONTHS} key={(m) => String(m.number)}>
            {(m) => {
              const isCurrent = computed(() => shown().month === m().number)
              const isTodayMonth = computed(
                () => todayMonth().year === shown().year && todayMonth().month === m().number,
              )
              const isSol = computed(() => m().number === 7)
              return (
                <View
                  role="button"
                  onPress={() => jumpToMonth({ year: shown().year, month: m().number })}
                  class={cn(
                    "flex-1 h-6 items-center justify-center rounded-(--radius-xs)",
                    isCurrent()
                      ? "bg-selected"
                      : isSol()
                        ? "bg-muted hover:bg-accent"
                        : "hover:bg-hover",
                  )}
                >
                  <Text
                    class={cn(
                      typography.numericalSm(),
                      "truncate",
                      isCurrent()
                        ? "text-selected-foreground font-semibold"
                        : isTodayMonth()
                          ? "text-today font-medium"
                          : isSol()
                            ? "text-foreground"
                            : "text-muted-foreground",
                    )}
                  >
                    {m().short}
                  </Text>
                </View>
              )
            }}
          </Each>
        </View>
      </View>

      {/* Weekday header (always Sun–Sat in IFC) */}
      <View class="flex-row border-b border-border">
        <If when={displaySettings().showWeekNumbers}>
          <View class="w-9 items-center justify-center border-r border-border py-1.5">
            <Text class={cn(typography.weekday(), "text-muted-foreground")}>WK</Text>
          </View>
        </If>
        <Each of={IFC_WEEKDAYS}>
          {(weekday) => (
            <View class="flex-1 items-center justify-center border-r border-border py-1.5">
              <Text class={cn(typography.weekday(), "text-weekday-foreground")}>{weekday()}</Text>
            </View>
          )}
        </Each>
      </View>

      {/* Fixed 4x7 month grid */}
      <View class="flex-1">
        <Each of={WEEKS}>
          {(weekIndex) => (
            <WeekRow
              weekIndex={weekIndex()}
              weekNumber={() => (shown().month - 1) * 4 + weekIndex() + 1}
              data={() => weekLayouts()[weekIndex()]!}
              showGregorian={showGregorian}
            />
          )}
        </Each>
      </View>

      {/* Intercalary Day (Leap Day after June 28 in leap years; Year Day after December 28 every year) */}
      <If when={intercalary() !== null}>
        <IntercalaryBar
          kind={() => intercalary()!.kind}
          date={intercalaryDate}
          events={intercalaryEvents}
          showGregorian={showGregorian}
        />
      </If>
    </View>
  )
}

mountView(InternationalFixedCalendarView)
