import type { Due, Json, PluginOp } from "@nexttodo/plugin";
import { nextLunar, pad2, parseYmd, ymd } from "./lunar";

export type Kind = "countdown" | "anniversary" | "birthday" | "festival";
export type CalendarKind = "solar" | "lunar";
export type RepeatKind = "yearly" | "monthly" | "none";

/** One day worth keeping. */
export interface Rec {
  id: string;
  /** The task that carries it to the calendar and the notifications, if it has one. */
  taskId?: string;
  title: string;
  kind: Kind;
  /** The solar day it goes by: the day itself, a birth day, or a date worth counting from. */
  date: string;
  calendar: CalendarKind;
  /** The lunar month and day it keeps to, when `calendar` is lunar. */
  lunarMonth?: number;
  lunarDay?: number;
  repeat: RepeatKind;
  remindOn: boolean;
  remindDays: number;
  remindTime: string;
  pinned: boolean;
  /** Whether a to-do / calendar task is created for this day. */
  showInTodo: boolean;
  /** Birthdays whose birth year is unknown: keep only month/day, never show age or zodiac. */
  ignoreYear?: boolean;
  note: string;
  createdAt: number;
}

export const KIND_EMOJI: Record<Kind, string> = {
  countdown: "⏳",
  anniversary: "⭐",
  birthday: "🎂",
  festival: "🎉",
};

export const KINDS: Kind[] = ["countdown", "anniversary", "birthday", "festival"];

const STORE = "records";

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asText(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asRec(value: unknown): Rec | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;

  const id = asText(o.id, "");
  const title = asText(o.title, "");
  const date = asText(o.date, "");
  if (!id || !title || !date) return null;

  const kind = o.kind;
  if (!KINDS.includes(kind as Kind)) return null;

  const calendar = o.calendar === "lunar" ? "lunar" : "solar";
  const repeat = o.repeat === "yearly" || o.repeat === "monthly" ? o.repeat : "none";

  const rec: Rec = {
    id,
    title,
    kind: kind as Kind,
    date,
    calendar,
    repeat,
    remindOn: o.remindOn === true,
    remindDays: Math.max(0, asNumber(o.remindDays, 0)),
    remindTime: asText(o.remindTime, "09:00"),
    pinned: o.pinned === true,
    // 旧记录没有这个字段：默认建日程，保持原有行为。
    showInTodo: o.showInTodo === undefined ? true : o.showInTodo === true,
    note: asText(o.note, ""),
    createdAt: asNumber(o.createdAt, Date.now()),
  };

  // 旧记录没有这个字段：默认按"有年份"处理，保持原有年龄显示。
  if (o.ignoreYear === true) rec.ignoreYear = true;

  if (typeof o.taskId === "string" && o.taskId) rec.taskId = o.taskId;
  if (typeof o.lunarMonth === "number") rec.lunarMonth = o.lunarMonth;
  if (typeof o.lunarDay === "number") rec.lunarDay = o.lunarDay;

  return rec;
}

/**
 * The shape the bridge and the storage take: JSON with not one `undefined` left in it. A key set
 * to `undefined` is not JSON, and goes in an op as "Instances of "undefined" type are not
 * supported".
 */
function prune<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map((item) => prune(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined) continue;
      out[key] = prune(item);
    }
    return out as T;
  }
  return value;
}

export async function loadRecords(): Promise<Rec[]> {
  try {
    const value = await nt.storage.get(STORE);
    if (!Array.isArray(value)) return [];
    const out: Rec[] = [];
    for (const item of value) {
      const rec = asRec(item);
      if (rec) out.push(rec);
    }
    return out;
  } catch {
    return [];
  }
}

export async function saveRecords(items: Rec[]): Promise<void> {
  await nt.storage.set(STORE, prune(items) as unknown as NonNullable<Json>);
}

function clampDay(year: number, month: number, day: number): string {
  const lastOfMonth = new Date(year, month, 0).getDate();
  return `${year}-${pad2(month)}-${pad2(Math.min(day, lastOfMonth))}`;
}

/**
 * The next time this day comes round, today included; the date itself when it does not repeat.
 */
export function nextDate(rec: Rec, from: Date): string | null {
  if (rec.repeat === "none") return parseYmd(rec.date) ? rec.date : null;
  if (!parseYmd(rec.date)) return null;

  if (rec.calendar === "lunar" && rec.lunarMonth && rec.lunarDay) {
    return nextLunar(rec.lunarMonth, rec.lunarDay, from);
  }

  const base = parseYmd(rec.date);
  if (!base) return null;
  const month = base.getMonth() + 1;
  const day = base.getDate();
  const origin = ymd(from);

  if (rec.repeat === "monthly") {
    const thisMonth = clampDay(from.getFullYear(), from.getMonth() + 1, day);
    if (thisMonth >= origin) return thisMonth;
    const nextMonth = from.getMonth() + 2;
    const year = nextMonth > 12 ? from.getFullYear() + 1 : from.getFullYear();
    return clampDay(year, nextMonth > 12 ? 1 : nextMonth, day);
  }

  const thisYear = clampDay(from.getFullYear(), month, day);
  return thisYear >= origin ? thisYear : clampDay(from.getFullYear() + 1, month, day);
}

export function buildDue(rec: Rec, from: Date): Due | null {
  const date = nextDate(rec, from);
  if (!date) return null;

  const due: Due = { date };

  if (rec.remindOn) {
    due.reminders = [{ days: rec.remindDays, time: rec.remindTime || "09:00" }];
  }

  if (rec.repeat === "yearly") {
    due.repeat =
      rec.calendar === "lunar" && rec.lunarDay
        ? { every: 12, unit: "month", from: "due", lunar: true, days: [rec.lunarDay] }
        : { every: 12, unit: "month", from: "due" };
  } else if (rec.repeat === "monthly") {
    due.repeat = { every: 1, unit: "month", from: "due" };
  }

  return due;
}

export function taskTitle(rec: Rec): string {
  return `${KIND_EMOJI[rec.kind]} ${rec.title}`;
}

/** Keeps the task behind a record in step with it: made, changed, or left alone. */
export async function syncTask(rec: Rec, from: Date): Promise<string | undefined> {
  // 待办开关关闭：删掉可能已存在的日程，且不建新的。
  if (!rec.showInTodo) {
    await removeTask(rec);
    return undefined;
  }

  const due = buildDue(rec, from);
  if (!due) return rec.taskId;

  const title = taskTitle(rec);
  const description = rec.note.trim();

  if (rec.taskId) {
    const op: PluginOp = { op: "task.update", id: rec.taskId, title, due, description };
    try {
      await nt.apply(prune([op]));
      return rec.taskId;
    } catch {
      // The task may have been deleted in NextTodo: make a new one.
    }
  }

  const id = nt.id();
  try {
    const op: PluginOp = { op: "task.create", id, title, due, description };
    await nt.apply(prune([op]));
    return id;
  } catch {
    return undefined;
  }
}

export async function removeTask(rec: Rec): Promise<void> {
  if (!rec.taskId) return;
  try {
    const op: PluginOp = { op: "task.delete", id: rec.taskId };
    await nt.apply(prune([op]));
  } catch {
    // Already gone.
  }
}
