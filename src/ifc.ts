export interface PlainDateLike {
  readonly year: number
  readonly month: number
  readonly day: number
  readonly dayOfYear: number
  readonly inLeapYear: boolean
}

export const IFC_MONTHS = [
  { number: 1, name: "January", short: "Jan" },
  { number: 2, name: "February", short: "Feb" },
  { number: 3, name: "March", short: "Mar" },
  { number: 4, name: "April", short: "Apr" },
  { number: 5, name: "May", short: "May" },
  { number: 6, name: "June", short: "Jun" },
  { number: 7, name: "Sol", short: "Sol" },
  { number: 8, name: "July", short: "Jul" },
  { number: 9, name: "August", short: "Aug" },
  { number: 10, name: "September", short: "Sep" },
  { number: 11, name: "October", short: "Oct" },
  { number: 12, name: "November", short: "Nov" },
  { number: 13, name: "December", short: "Dec" },
] as const

export const IFC_WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const

export type IfcDate =
  | {
      readonly kind: "regular"
      readonly year: number
      /** 1..13 (7 = Sol) */
      readonly month: number
      /** 1..28 */
      readonly day: number
      /** 0 = Sunday .. 6 = Saturday */
      readonly weekday: number
      /** 1..52 */
      readonly weekOfYear: number
    }
  | {
      readonly kind: "leap-day"
      readonly year: number
      /** Shown after June 28 on the June page */
      readonly hostMonth: 6
    }
  | {
      readonly kind: "year-day"
      readonly year: number
      /** Shown after December 28 on the December page */
      readonly hostMonth: 13
    }

export interface IfcMonthId {
  readonly year: number
  /** 1..13 */
  readonly month: number
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

/** Convert a Gregorian day-of-year (1..365/366) in `year` to an International Fixed Calendar date. */
export function dayOfYearToIfc(year: number, dayOfYear: number): IfcDate {
  const leap = isLeapYear(year)
  const yearDays = leap ? 366 : 365

  if (dayOfYear < 1 || dayOfYear > yearDays) {
    throw new RangeError(`dayOfYear ${dayOfYear} out of range 1..${yearDays} for year ${year}`)
  }

  if (dayOfYear === yearDays) {
    return { kind: "year-day", year, hostMonth: 13 }
  }

  if (leap) {
    if (dayOfYear === 169) {
      return { kind: "leap-day", year, hostMonth: 6 }
    }
    const adjusted = dayOfYear > 169 ? dayOfYear - 1 : dayOfYear
    return regularIfcFromOrdinal(year, adjusted)
  }

  return regularIfcFromOrdinal(year, dayOfYear)
}

function regularIfcFromOrdinal(year: number, ordinal: number): Extract<IfcDate, { kind: "regular" }> {
  const zeroBased = ordinal - 1
  const month = Math.floor(zeroBased / 28) + 1
  const day = (zeroBased % 28) + 1
  const weekday = (day - 1) % 7
  const weekOfYear = (month - 1) * 4 + Math.floor((day - 1) / 7) + 1
  return { kind: "regular", year, month, day, weekday, weekOfYear }
}

/** Convert a Temporal.PlainDate (or compatible shape) to an International Fixed Calendar date. */
export function gregorianToIfc(date: PlainDateLike): IfcDate {
  return dayOfYearToIfc(date.year, date.dayOfYear)
}

/** Convert an IFC date back to its 1-based Gregorian day-of-year. */
export function ifcToDayOfYear(ifc: IfcDate): number {
  const leap = isLeapYear(ifc.year)
  if (ifc.kind === "year-day") {
    return leap ? 366 : 365
  }
  if (ifc.kind === "leap-day") {
    if (!leap) throw new RangeError(`Year ${ifc.year} is not a leap year`)
    return 169
  }
  const base = (ifc.month - 1) * 28 + ifc.day
  return leap && ifc.month >= 7 ? base + 1 : base
}

/** Which IFC month page (1..13) hosts a given IFC date. */
export function hostMonthOf(ifc: IfcDate): IfcMonthId {
  return {
    year: ifc.year,
    month: ifc.kind === "regular" ? ifc.month : ifc.hostMonth,
  }
}

/** Step an IFC (year, month) pair by `delta` months across 13-month years. */
export function shiftIfcMonth(current: IfcMonthId, delta: number): IfcMonthId {
  const total = current.year * 13 + (current.month - 1) + delta
  const year = Math.floor(total / 13)
  const month = ((total % 13) + 13) % 13 + 1
  return { year, month }
}

/** Whether the given IFC month page has an intercalary day appended after day 28. */
export function intercalaryForMonth(
  year: number,
  month: number,
): Extract<IfcDate, { kind: "leap-day" | "year-day" }> | null {
  if (month === 6 && isLeapYear(year)) {
    return { kind: "leap-day", year, hostMonth: 6 }
  }
  if (month === 13) {
    return { kind: "year-day", year, hostMonth: 13 }
  }
  return null
}

/** Total Gregorian days covered by an IFC month page (28, or 29 when hosting Leap Day or Year Day). */
export function daysInIfcMonthPage(year: number, month: number): 28 | 29 {
  return intercalaryForMonth(year, month) ? 29 : 28
}

/** 1-based Gregorian day-of-year for the 1st of the given IFC month. */
export function ifcMonthStartDayOfYear(year: number, month: number): number {
  return ifcToDayOfYear({
    kind: "regular",
    year,
    month,
    day: 1,
    weekday: 0,
    weekOfYear: (month - 1) * 4 + 1,
  })
}

export function formatIfcDate(ifc: IfcDate): string {
  if (ifc.kind === "leap-day") return `Leap Day, ${ifc.year}`
  if (ifc.kind === "year-day") return `Year Day, ${ifc.year}`
  const month = IFC_MONTHS[ifc.month - 1]!
  return `${month.name} ${ifc.day}, ${ifc.year}`
}
