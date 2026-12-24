import type { Card } from "@nexttodo/plugin";
import type { Rec, Settings } from "./model";
import { loadRecords, loadSettings, nextDate } from "./model";
import { daysBetween, lunarAge, lunarDayName, lunarMonthName, parseYmd, solarAge, today } from "./lunar";

/** 卡片在插件里的名字（宿主按「插件 + 名字」记住小组件选中的是哪一张）。 */
export const WIDGET_CARD = "days";

const zh = (): boolean => nt.context.language === "zh";
const t = (cn: string, en: string): string => (zh() ? cn : en);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface WidgetEntry {
  rec: Rec;
  /** 距下一次发生还有几天；已经过去（不重复的记录）时为负；日期无法解析时为 null。 */
  days: number | null;
  /** 从起算日到今天过了几天（用于「已经」正计时）。 */
  since: number;
}

export function daysAheadOn(rec: Rec, now: Date): number | null {
  const next = nextDate(rec, now);
  if (!next) return null;
  const target = parseYmd(next);
  if (!target) return null;
  return daysBetween(now, target);
}

/** 列表与小组件共用的「离今天远近」排序：未来的按由近到远，已经过去的也排在后面、由近到远。 */
function byProximity(a: WidgetEntry, b: WidgetEntry): number {
  const av = a.days ?? Number.MAX_SAFE_INTEGER;
  const bv = b.days ?? Number.MAX_SAFE_INTEGER;
  const aUpcoming = av >= 0;
  const bUpcoming = bv >= 0;
  if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
  if (av !== bv) return aUpcoming ? av - bv : bv - av;
  return a.rec.title.localeCompare(b.rec.title);
}

/**
 * 小组件选哪几条、按什么顺序：
 * - 条数取设置里的 `widgetCount`（1–3 条，默认 3）；
 * - `widgetPinned` 开启：置顶的记录排在最前（置顶内部同样按远近），置顶超过所选条数时只显示置顶的前几条，不够再用其余按远近补足；
 * - `widgetPinned` 关闭：全部按离今天的远近排序。
 */
export function pickWidgetEntries(records: Rec[], settings: Settings, now: Date = today()): WidgetEntry[] {
  const count: number = settings.widgetCount;
  const entries: WidgetEntry[] = records.map((rec) => {
    const base = parseYmd(rec.date);
    return { rec, days: daysAheadOn(rec, now), since: base ? daysBetween(base, now) : 0 };
  });
  entries.sort((a, b) => {
    if (settings.widgetPinned && a.rec.pinned !== b.rec.pinned) return a.rec.pinned ? -1 : 1;
    return byProximity(a, b);
  });
  return entries.slice(0, count);
}

/** 下一次发生的日期：公历写 MM/DD，农历写农历月日（与列表副标题同一口径）。 */
function nextDateLabel(rec: Rec, now: Date): string {
  if (rec.calendar === "lunar" && rec.lunarMonth && rec.lunarDay) {
    return `${lunarMonthName(rec.lunarMonth)}${lunarDayName(rec.lunarDay)}`;
  }
  const next = nextDate(rec, now);
  const d = parseYmd(next ?? rec.date);
  return d ? `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}` : rec.date;
}

interface CountParts {
  lead?: string;
  num: string;
  unit?: string;
  today?: boolean;
  /** 未来（还有 N 天）：窄卡片里可以省掉「还有」，只留「N 天」。 */
  upcoming?: boolean;
}

function countPartsOf(entry: WidgetEntry): CountParts {
  const { rec, days, since } = entry;
  // 与列表行一致：过了起始日且选了「已经」正计时的记录，显示已经过了多少天。
  if (since > 0 && rec.countUp === true) {
    return { lead: t("已经", "since"), num: String(since), unit: t("天", "days") };
  }
  if (days === null) return { num: "—" };
  if (days === 0) return { num: t("今天", "Today"), today: true };
  if (days > 0) return { lead: t("还有", "in"), num: String(days), unit: t("天", "days"), upcoming: true };
  return { lead: t("已过", "ago"), num: String(Math.abs(days)), unit: t("天", "days") };
}

function countTextOf(entry: WidgetEntry): string {
  const parts = countPartsOf(entry);
  const sep = zh() ? "" : " ";
  return parts.lead ? `${parts.lead}${sep}${parts.num}${sep}${parts.unit ?? ""}`.trim() : parts.num;
}

function countHtml(parts: CountParts): string {
  const cls = parts.upcoming ? "w-cd w-cd-up" : "w-cd";
  if (parts.today) return `<div class="${cls}"><span class="w-num w-today">${esc(parts.num)}</span></div>`;
  const lead = parts.lead ? `<span class="w-lead">${esc(parts.lead)}</span>` : "";
  const unit = parts.unit ? `<span class="w-unit">${esc(parts.unit)}</span>` : "";
  return `<div class="${cls}">${lead}<span class="w-num">${esc(parts.num)}</span>${unit}</div>`;
}

/**
 * 2×4 宽卡片里的年龄 / 周年（「34 岁生日」「10 周年」）：与日程标题同一口径，
 * 按这次发生的日期计算；遵循「显示年龄 / 周年」开关，忽略年份的生日不显示。
 * 倒计时、节日没有年龄，返回空串。2×2 窄卡片由 cards.css 隐藏这一段。
 */
function ageLabelOf(rec: Rec, now: Date, showCount: boolean): string {
  if (!showCount || rec.ignoreYear) return "";
  if (rec.kind !== "birthday" && rec.kind !== "anniversary") return "";
  const next = nextDate(rec, now);
  const on = next ? parseYmd(next) : null;
  if (!on) return "";
  const n = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
  if (n == null || n < 1) return "";
  if (rec.kind === "birthday") {
    return zh() ? `${n} 岁生日` : `${n}${n === 1 ? "st" : "th"} birthday`;
  }
  return zh() ? `${n} 周年` : `${n}th anniversary`;
}

function rowHtml(entry: WidgetEntry, now: Date, showCount: boolean): string {
  const { rec } = entry;
  const kind = esc(rec.kind);
  const pin = rec.pinned ? `<span class="w-pin">${t("置顶", "Pin")}</span>` : "";
  const age = ageLabelOf(rec, now, showCount);
  return `<div class="w-row t-${kind}">
  <div class="w-main">
    <span class="w-name"><span class="w-dot"></span><span class="w-t">${esc(rec.title)}</span></span>
    ${age ? `<span class="w-age">${esc(age)}</span>` : ""}
    <span class="w-date">${esc(nextDateLabel(rec, now))}</span>
    ${pin}
  </div>
  ${countHtml(countPartsOf(entry))}
</div>`;
}

/**
 * 生成桌面「插件卡片」小组件显示的内容（纯数据，方便测试）：
 * `html` 用 cards.css 的样式，只用宿主允许的 div / span 标签和 --nt-* 变量。
 */
export function buildCard(records: Rec[], settings: Settings, now: Date = today()): Card {
  const title = t("纪念日", "Anniversaries");
  const entries = pickWidgetEntries(records, settings, now);

  if (!entries.length) {
    const text = t("还没有纪念日，点开添加一个。", "Nothing yet. Tap to add one.");
    const html =
      `<div class="w w-empty">` +
      `<div class="w-head"><span class="w-bar"></span><span>${esc(title)}</span></div>` +
      `<div class="w-empty-main"><div class="w-empty-t">${t("还没有纪念日", "Nothing yet")}</div>` +
      `<div class="w-empty-s">${t("点开添加一个", "Tap to add one")}</div></div>` +
      `</div>`;
    return { title, text, html };
  }

  const rows = entries.map((entry) => rowHtml(entry, now, settings.showCount)).join("");
  const html =
    `<div class="w">` +
    `<div class="w-head"><span class="w-bar"></span><span>${esc(title)}</span></div>` +
    `<div class="w-list">${rows}</div>` +
    `</div>`;

  const lines = entries.map((entry) => `${entry.rec.title} · ${countTextOf(entry)}（${nextDateLabel(entry.rec, now)}）`);
  const text = lines.join("\n").slice(0, 200);
  return { title, text, html };
}

let lastPublished = "";
/** 上次的操作是「撤下卡片」：设置里关闭桌面小组件后，用 null 把它从候选里拿掉。 */
const WITHDRAWN = "\u0000withdrawn";

/**
 * 把最新卡片交给 NextTodo（同步到所有设备；桌面上的「插件卡片」小组件显示它）。
 * 设置里关闭桌面小组件时撤下卡片（`nt.cards.set(name, null)`），重新开启后再发布。
 * 内容没变就不重复写，免得占用每分钟 60 次的写入额度。
 */
export async function publishCard(): Promise<void> {
  try {
    const [records, settings] = await Promise.all([loadRecords(), loadSettings()]);
    if (!settings.widgetEnabled) {
      if (lastPublished === WITHDRAWN) return;
      await nt.cards.set(WIDGET_CARD, null);
      lastPublished = WITHDRAWN;
      return;
    }
    const card = buildCard(records, settings, today());
    const key = `${nt.context.language}\n${JSON.stringify(card)}`;
    if (key === lastPublished) return;
    await nt.cards.set(WIDGET_CARD, card);
    lastPublished = key;
  } catch (error) {
    console.error("[anniversaries] publish widget card failed:", error);
  }
}
