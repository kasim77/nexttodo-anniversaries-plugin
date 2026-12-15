/**
 * The Chinese lunar calendar.
 *
 * The conversion table comes from `solarlunar`, checked against the dates the State Council
 * publishes: 2027's first lunar month starts on 6 February, and 2025 to 2029 have no 30th of the
 * twelfth month. ICU's own `chinese` calendar is a day off in some of those years, so it is not
 * used here.
 */
import solarlunar from "solarlunar";
import type { SolarLunarResult } from "solarlunar";

export interface LunarParts {
  /** The lunar year, named by the solar year its first day falls in. */
  year: number;
  /** 1 to 12. */
  month: number;
  /** 1 to 30. */
  day: number;
  /** The month that comes twice in a leap year, the later one. */
  leap: boolean;
  /** 干支, such as 丙午. */
  stemBranch: string;
  /** 马, 羊 and so on. */
  animal: string;
}

const CACHE = new Map<string, LunarParts | null>();

function isResult(value: SolarLunarResult | -1): value is SolarLunarResult {
  return typeof value === "object" && value !== null && typeof value.lYear === "number";
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(da)) return null;
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return null;
  const d = new Date(y, mo - 1, da, 12, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return null;
  return d;
}

/** Noon today: day arithmetic then never crosses a daylight-saving change. */
export function today(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0, 0);
}

export function daysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86400000);
}

export function toLunar(dateStr: string): LunarParts | null {
  const hit = CACHE.get(dateStr);
  if (hit !== undefined) return hit;

  const d = parseYmd(dateStr);
  if (!d) {
    CACHE.set(dateStr, null);
    return null;
  }

  let value: LunarParts | null = null;
  try {
    const r = solarlunar.solar2lunar(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (isResult(r)) {
      value = {
        year: r.lYear,
        month: r.lMonth,
        day: r.lDay,
        leap: r.isLeap,
        stemBranch: r.gzYear,
        animal: r.animal,
      };
    }
  } catch {
    value = null;
  }

  CACHE.set(dateStr, value);
  return value;
}

/** The solar day a lunar year's `month`/`day` falls on, or null when that year has no such day. */
export function lunarToSolar(lunarYear: number, month: number, day: number): string | null {
  try {
    const r = solarlunar.lunar2solar(lunarYear, month, day, false);
    if (!isResult(r)) return null;
    if (r.isLeap) return null;
    if (r.lMonth !== month || r.lDay !== day) return null;
    const out = `${r.cYear}-${pad2(r.cMonth)}-${pad2(r.cDay)}`;
    return parseYmd(out) ? out : null;
  } catch {
    return null;
  }
}

/**
 * The first solar day on or after `from` that the lunar calendar calls `month`/`day`, skipping the
 * leap month a date may repeat in.
 */
export function nextLunar(month: number, day: number, from: Date): string | null {
  const origin = ymd(from);
  const first = from.getFullYear() - 1;

  for (let i = 0; i <= 2; i += 1) {
    const candidate = lunarToSolar(first + i, month, day);
    if (candidate && candidate >= origin) return candidate;
  }
  return null;
}

const DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

const MONTH_NAMES = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月",
];

export function lunarDayName(day: number): string {
  return DAY_NAMES[day - 1] ?? `${day}`;
}

export function lunarMonthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? `${month}月`;
}

export function lunarText(parts: LunarParts): string {
  return `${parts.leap ? "闰" : ""}${lunarMonthName(parts.month)}${lunarDayName(parts.day)}`;
}

const ZODIAC_EN: Record<string, string> = {
  鼠: "Rat",
  牛: "Ox",
  虎: "Tiger",
  兔: "Rabbit",
  龙: "Dragon",
  蛇: "Snake",
  马: "Horse",
  羊: "Goat",
  猴: "Monkey",
  鸡: "Rooster",
  狗: "Dog",
  猪: "Pig",
};

export function zodiacOf(lunar: LunarParts | null, chinese: boolean): string {
  if (!lunar || !lunar.animal) return "";
  return chinese ? lunar.animal : (ZODIAC_EN[lunar.animal] ?? lunar.animal);
}

const SIGNS: Array<[number, number, string, string]> = [
  [1, 20, "水瓶座", "Aquarius"],
  [2, 19, "双鱼座", "Pisces"],
  [3, 21, "白羊座", "Aries"],
  [4, 20, "金牛座", "Taurus"],
  [5, 21, "双子座", "Gemini"],
  [6, 22, "巨蟹座", "Cancer"],
  [7, 23, "狮子座", "Leo"],
  [8, 23, "处女座", "Virgo"],
  [9, 23, "天秤座", "Libra"],
  [10, 24, "天蝎座", "Scorpio"],
  [11, 23, "射手座", "Sagittarius"],
  [12, 22, "摩羯座", "Capricorn"],
];

export function constellationOf(month: number, day: number, chinese: boolean): string {
  let current = SIGNS[11];
  for (const sign of SIGNS) {
    const [m, d] = sign;
    if (month > m || (month === m && day >= d)) current = sign;
  }
  return chinese ? current[2] : current[3];
}

/** Whole years from `birth` to `on`; negative before the day. */
export function solarAge(birth: string, on: Date): number | null {
  const b = parseYmd(birth);
  if (!b) return null;
  let age = on.getFullYear() - b.getFullYear();
  const notYet =
    on.getMonth() < b.getMonth() || (on.getMonth() === b.getMonth() && on.getDate() < b.getDate());
  if (notYet) age -= 1;
  return age;
}

/** Whole lunar years from `birth` to `on`. */
export function lunarAge(birth: string, on: Date): number | null {
  const b = toLunar(birth);
  const now = toLunar(ymd(on));
  if (!b || !now) return null;
  let age = now.year - b.year;
  const notYet = now.month < b.month || (now.month === b.month && now.day < b.day);
  if (notYet) age -= 1;
  return age;
}

export interface Span {
  years: number;
  months: number;
  days: number;
  totalDays: number;
}

/** How long it has been, in whole years, months and days. */
export function lifeSpan(birth: string, on: Date): Span | null {
  const b = parseYmd(birth);
  if (!b || b > on) return null;

  let years = on.getFullYear() - b.getFullYear();
  let months = on.getMonth() - b.getMonth();
  let days = on.getDate() - b.getDate();

  if (days < 0) {
    months -= 1;
    const lastOfPrevMonth = new Date(on.getFullYear(), on.getMonth(), 0);
    days += lastOfPrevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { years, months, days, totalDays: daysBetween(b, on) };
}

export function weekdayName(dateStr: string, chinese: boolean): string {
  const d = parseYmd(dateStr);
  if (!d) return "";
  const cn = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const en = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return chinese ? cn[d.getDay()] : en[d.getDay()];
}
