import assert from "node:assert/strict"
import test from "node:test"
import {
  dayOfYearToIfc,
  daysInIfcMonthPage,
  formatIfcDate,
  hostMonthOf,
  IFC_MONTHS,
  ifcMonthStartDayOfYear,
  ifcToDayOfYear,
  intercalaryForMonth,
  isLeapYear,
  shiftIfcMonth,
} from "./ifc.ts"

test("common year (2027) maps all 365 days bijectively", () => {
  assert.equal(isLeapYear(2027), false)
  for (let doy = 1; doy <= 365; doy++) {
    const ifc = dayOfYearToIfc(2027, doy)
    assert.equal(ifcToDayOfYear(ifc), doy)
  }

  // Jan 1 -> Jan 1 (Sunday)
  assert.deepEqual(dayOfYearToIfc(2027, 1), {
    kind: "regular",
    year: 2027,
    month: 1,
    day: 1,
    weekday: 0,
    weekOfYear: 1,
  })

  // June 28 -> day 168 (Gregorian June 17)
  assert.deepEqual(dayOfYearToIfc(2027, 168), {
    kind: "regular",
    year: 2027,
    month: 6,
    day: 28,
    weekday: 6,
    weekOfYear: 24,
  })

  // Sol 1 -> day 169 (Gregorian June 18)
  assert.deepEqual(dayOfYearToIfc(2027, 169), {
    kind: "regular",
    year: 2027,
    month: 7,
    day: 1,
    weekday: 0,
    weekOfYear: 25,
  })

  // Dec 28 -> day 364 (Gregorian Dec 30)
  assert.deepEqual(dayOfYearToIfc(2027, 364), {
    kind: "regular",
    year: 2027,
    month: 13,
    day: 28,
    weekday: 6,
    weekOfYear: 52,
  })

  // Year Day -> day 365 (Gregorian Dec 31)
  const yearDay = dayOfYearToIfc(2027, 365)
  assert.deepEqual(yearDay, { kind: "year-day", year: 2027, hostMonth: 13 })
  assert.equal(formatIfcDate(yearDay), "Year Day, 2027")
})

test("leap year (2028) places Leap Day at day 169 and Sol 1 at day 170", () => {
  assert.equal(isLeapYear(2028), true)
  for (let doy = 1; doy <= 366; doy++) {
    const ifc = dayOfYearToIfc(2028, doy)
    assert.equal(ifcToDayOfYear(ifc), doy)
  }

  // Leap Day -> day 169 (Gregorian June 17)
  const leapDay = dayOfYearToIfc(2028, 169)
  assert.deepEqual(leapDay, { kind: "leap-day", year: 2028, hostMonth: 6 })
  assert.equal(formatIfcDate(leapDay), "Leap Day, 2028")
  assert.deepEqual(hostMonthOf(leapDay), { year: 2028, month: 6 })

  // Sol 1 -> day 170 (Gregorian June 18)
  assert.deepEqual(dayOfYearToIfc(2028, 170), {
    kind: "regular",
    year: 2028,
    month: 7,
    day: 1,
    weekday: 0,
    weekOfYear: 25,
  })

  // Year Day -> day 366 (Gregorian Dec 31)
  assert.deepEqual(dayOfYearToIfc(2028, 366), { kind: "year-day", year: 2028, hostMonth: 13 })
})

test("month pages partition the year without gaps or overlaps", () => {
  for (const year of [2027, 2028, 2000, 1900]) {
    let expectedStart = 1
    for (let month = 1; month <= 13; month++) {
      assert.equal(ifcMonthStartDayOfYear(year, month), expectedStart)
      expectedStart += daysInIfcMonthPage(year, month)
    }
    assert.equal(expectedStart - 1, isLeapYear(year) ? 366 : 365)
  }

  assert.equal(IFC_MONTHS.length, 13)
  assert.equal(IFC_MONTHS[6]?.name, "Sol")
  assert.equal(intercalaryForMonth(2027, 6), null)
  assert.notEqual(intercalaryForMonth(2028, 6), null)
  assert.notEqual(intercalaryForMonth(2027, 13), null)
})

test("shiftIfcMonth wraps cleanly across 13-month year boundaries", () => {
  assert.deepEqual(shiftIfcMonth({ year: 2027, month: 13 }, 1), { year: 2028, month: 1 })
  assert.deepEqual(shiftIfcMonth({ year: 2027, month: 1 }, -1), { year: 2026, month: 13 })
  assert.deepEqual(shiftIfcMonth({ year: 2027, month: 6 }, 1), { year: 2027, month: 7 })
  assert.deepEqual(shiftIfcMonth({ year: 2027, month: 7 }, 13), { year: 2028, month: 7 })
  assert.deepEqual(shiftIfcMonth({ year: 2027, month: 7 }, -13), { year: 2026, month: 7 })
})
