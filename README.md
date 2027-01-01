# International Fixed Calendar for renCal

A custom [renCal](https://rencal.org) view that renders your calendars on the [**International Fixed Calendar**](https://en.wikipedia.org/wiki/International_Fixed_Calendar) (Cotsworth Plan): 13 months of exactly 28 days (Sunday–Saturday), including **Sol** (month 7, starting Gregorian June 18), **Leap Day** after June 28 in leap years, and **Year Day** after December 28.

![International Fixed Calendar view in renCal](preview.png)

## Features

- Fixed 4×7 Sunday–Saturday month grid with optional IFC week numbers (`1`–`52`).
- 13-month quick-jump strip (`Jan`–`Sol`–`Dec`) and prev/next IFC month navigation.
- Multi-day spanning event bars matching renCal's Month view, plus native event popovers.
- Dedicated **Leap Day** and **Year Day** intercalary bars below June (leap years) and December.
- Toggleable Gregorian date hints, persisted across view switches.

## Development

Requires Node 22.12+, pnpm, and [NSH](https://nsh.dev) 0.12.

```sh
node --test src/ifc.test.ts
pnpm dlx @rencomputer/rencal-sdk@0.5.0 check
pnpm dlx @rencomputer/rencal-sdk@0.5.0 build
```
