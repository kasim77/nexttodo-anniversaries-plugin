import type { Due, Json, PluginOp } from "@nexttodo/plugin";
import { lunarAge, nextLunar, pad2, parseYmd, solarAge, ymd } from "./lunar";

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
  /** Persisted "已经 / 还有" count direction chosen by the user on this record. */
  countUp?: boolean;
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
/** 全局设置：日程提前几天开始。0 = 不设开始时间。 */
const SETTINGS_STORE = "settings";
/** 收纳所有日程的文件夹 id，存在插件自己的数据里，跨设备共用同一个文件夹。 */
const FOLDER_STORE = "anniversariesFolderId";
/** 文件夹的两个名字：中英文界面都认，切换语言后不会重复建一个。 */
const FOLDER_NAMES = ["纪念日", "Anniversaries"] as const;
/** 本次会话已确认过的文件夹 id。 */
let folderIdCache: string | undefined;
/** 并发去重：多个日程同时创建时只解析一次文件夹。 */
let folderInFlight: Promise<string | undefined> | undefined;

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
  // 点击「还有 / 已经」切换后的方向，持久保存在记录里，下次进入不用再切。
  if (o.countUp === true) rec.countUp = true;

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

/* ---------- global settings ---------- */

export interface Settings {
  /** 日程提前几天开始；0 表示不设开始时间。 */
  startDays: number;
  /** 是否在日程标题里显示生日年龄 / 纪念日周年数。 */
  showCount: boolean;
}

export const DEFAULT_SETTINGS: Settings = { startDays: 0, showCount: true };

function asSettings(value: unknown): Settings {
  const o = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const raw = asNumber(o.startDays, 0);
  // 设置页步进器限制 0–30，读取时也夹紧，防止旧数据或手改 storage 带来异常值。
  return {
    startDays: Math.max(0, Math.min(30, Math.round(raw))),
    // 老数据没有这个字段：默认开启，保持升级前后都能看到年龄 / 周年。
    showCount: o.showCount === undefined ? true : o.showCount === true,
  };
}

export async function loadSettings(): Promise<Settings> {
  try {
    const value = await nt.storage.get(SETTINGS_STORE);
    return value ? asSettings(value) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await nt.storage.set(SETTINGS_STORE, prune(asSettings(settings)) as unknown as NonNullable<Json>);
}

/**
 * The start day for a task: the due day shifted back `startDays` days. Returns undefined when the
 * feature is off (0) or the date cannot be parsed, so callers simply omit `start`.
 */
export function startDateOf(dueDay: string, startDays: number): string | undefined {
  if (!startDays || startDays <= 0) return undefined;
  const d = parseYmd(dueDay);
  if (!d) return undefined;
  d.setDate(d.getDate() - startDays);
  return ymd(d);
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

/**
 * 日历任务标题：默认只有「图标 + 名称」。开启 showCount 时，生日追加「N 岁生日」、
 * 纪念日追加「N 周年」，数字按该任务当次到期那天计算（不是今天）。忽略年份的生日不加。
 */
export function taskTitle(rec: Rec, on?: Date, showCount = true): string {
  const base = `${KIND_EMOJI[rec.kind]} ${rec.title}`;
  if (!showCount || !on || rec.ignoreYear) return base;
  const zh = nt.context.language === "zh";
  if (rec.kind === "birthday") {
    const age = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
    if (age == null || age < 1) return base;
    return zh ? `${base} ${age} 岁生日` : `${base} ${age}${age === 1 ? "st" : "th"} birthday`;
  }
  if (rec.kind === "anniversary") {
    const years = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
    if (years == null || years < 1) return base;
    return zh ? `${base} ${years} 周年` : `${base} ${years}th anniversary`;
  }
  return base;
}

/**
 * The folder every anniversary task goes into. Looks by the id kept in our own storage first, then
 * by either name, and creates it if none exists. Concurrent calls share one lookup; a folder the
 * user deleted is rebuilt on the next call. Returns undefined only if the API refused (write off),
 * in which case tasks fall back to the root as before.
 */
export async function ensureFolder(): Promise<string | undefined> {
  if (folderIdCache) return folderIdCache;
  if (folderInFlight) return folderInFlight;

  folderInFlight = (async () => {
    try {
      const { folders } = await nt.data();
      const stored = await nt.storage.get(FOLDER_STORE);
      const storedId = typeof stored === "string" && stored ? stored : undefined;

      // A folder we made earlier, still there.
      if (storedId && folders.some((f) => f.id === storedId)) {
        folderIdCache = storedId;
        return storedId;
      }
      // A folder by name (e.g. created on another device before storage synced), both languages.
      const named = folders.find((f) => FOLDER_NAMES.includes(f.name as (typeof FOLDER_NAMES)[number]));
      if (named) {
        folderIdCache = named.id;
        await nt.storage.set(FOLDER_STORE, named.id);
        return named.id;
      }
      // None: make one. Localised name from the device that creates it; both names are recognised.
      const id = nt.id();
      const name = nt.context.language === "zh" ? FOLDER_NAMES[0] : FOLDER_NAMES[1];
      const op: PluginOp = { op: "folder.create", id, name, icon: "heart", description: "" };
      await nt.apply([op]);
      folderIdCache = id;
      await nt.storage.set(FOLDER_STORE, id);
      return id;
    } catch (error) {
      console.error("[anniversaries] ensureFolder failed:", error);
      return undefined;
    } finally {
      folderInFlight = undefined;
    }
  })();

  return folderInFlight;
}

/** Keeps the task behind a record in step with it: made, changed, or left alone. */
export async function syncTask(rec: Rec, from: Date, startDays = 0, showCount = true): Promise<string | undefined> {
  // 待办开关关闭：删掉可能已存在的日程，且不建新的。
  if (!rec.showInTodo) {
    await removeTask(rec);
    return undefined;
  }

  const due = buildDue(rec, from);
  if (!due) return rec.taskId;

  // 年龄 / 周年按这次到期的日期算，任务每次滚动到下个周期时标题也会跟着更新。
  const dueDate = parseYmd(due.date) ?? from;
  const title = taskTitle(rec, dueDate, showCount);
  const description = rec.note.trim();
  // start 跟着 due 一起算：due 每次同步都会滚到下一个未来日期，start 也就跟着走，
  // 不会像写死日期那样留在过去。0 时不写 start（新建）；更新时用 null 清除旧的开始时间。
  const start = startDateOf(due.date, startDays);
  // Every task this plugin writes lives in the anniversaries folder. If the folder API is
  // unavailable the id is undefined and the task simply goes to the root, as before.
  const folderId = await ensureFolder();

  if (rec.taskId) {
    // Also re-homes an old task that was created in the root before this folder existed.
    const op: PluginOp = { op: "task.update", id: rec.taskId, title, due, description };
    if (folderId) op.folder_id = folderId;
    if (start) op.start = start;
    else op.start = null;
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
    if (folderId) op.folder_id = folderId;
    if (start) op.start = start;
    await nt.apply(prune([op]));
    return id;
  } catch {
    return undefined;
  }
}

/**
 * One-time move for records that already have a task in the root: bring each of their tasks into
 * the anniversaries folder. Runs on startup; safe to repeat, since a task already in place is
 * left untouched. Records without a task are left alone (their task is made on next edit/toggle).
 */
export async function migrateRootTasks(records: Rec[]): Promise<void> {
  const withTask = records.filter((r) => r.taskId && r.showInTodo);
  if (!withTask.length) return;
  const folderId = await ensureFolder();
  if (!folderId) return;

  try {
    const { tasks } = await nt.data();
    const inFolder = new Set(tasks.filter((t) => t.folder_id === folderId).map((t) => t.id));
    const ops: PluginOp[] = [];
    for (const rec of withTask) {
      if (!rec.taskId || inFolder.has(rec.taskId)) continue;
      // Only move tasks that still exist in NextTodo; a stale id is left for syncTask to recreate.
      if (!tasks.some((t) => t.id === rec.taskId)) continue;
      ops.push({ op: "task.update", id: rec.taskId, folder_id: folderId });
    }
    if (ops.length) await nt.apply(prune(ops));
  } catch (error) {
    console.error("[anniversaries] migrateRootTasks failed:", error);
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
