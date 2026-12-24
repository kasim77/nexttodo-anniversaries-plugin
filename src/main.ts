import "./style.css";
import { animate } from "animejs";
import type { Rec, Settings } from "./model";
import {
  DEFAULT_SETTINGS,
  WIDGET_COUNTS,
  loadRecords,
  loadSettings,
  nextDate,
  removeTask,
  saveRecords,
  saveSettings,
  syncTask,
} from "./model";
import { publishCard } from "./card";
import {
  constellationOf,
  daysBetween,
  lunarAge,
  lunarDayName,
  lunarMonthName,
  lunarText,
  lunarToSolar,
  nextLunar,
  parseYmd,
  solarAge,
  toLunar,
  today,
  weekdayName,
  ymd,
} from "./lunar";
import { fdAnimate, fdExit, fdMeasure, fdReduced, fdViewIn } from "./family-drawer";
import { SOLAR_PIN_PATH } from "./solar-pin";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("no app");
const app: HTMLElement = root;

/* ---------- words ---------- */

const zh = (): boolean => nt.context.language === "zh";
const t = (cn: string, en: string): string => (zh() ? cn : en);

/* 主题完全由宿主注入的 --nt-* 公共变量驱动：深浅色、四种 base、玻璃磨砂都已编码进变量值
   （见 NextTodo 的 look()/frame.css：--nt-group、--nt-card-edge、--nt-card-backdrop 等），
   插件只引用即可，不探测 theme.base。页面铺底统一透明、浮层用实色+磨砂，均由 CSS 变量完成，
   无需 JS 参与主题判断。 */

interface KindMeta {
  id: Rec["kind"];
  zh: string;
  en: string;
  icon: string;
  tone: string;
}

const META: KindMeta[] = [
  { id: "countdown", zh: "倒计时", en: "Countdown", tone: "success", icon: "hourglass" },
  { id: "anniversary", zh: "纪念日", en: "Anniversary", tone: "primary", icon: "heart" },
  { id: "birthday", zh: "生日", en: "Birthday", tone: "warn", icon: "cake" },
  { id: "festival", zh: "节日", en: "Festival", tone: "info", icon: "star" },
];

const metaOf = (kind: Rec["kind"]): KindMeta => META.find((m) => m.id === kind) ?? META[0];

/**
 * 图标规范对齐 Docket To-Do List UI Kit 的 Style Guide：
 * 24×24 网格、单色细线描边（1.75px）、圆角端点与连接、无填充，
 * 颜色一律 currentColor 跟随宿主主题变量。
 */
const PATHS: Record<string, string> = {
  // 倒计时：Docket 的 clock（圆 + 指针）替代沙漏
  hourglass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2",
  // 纪念日：克制的细线心形
  heart: "M12 20.2S4.5 15.6 4.5 10.7a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 4.9-7.5 9.5-7.5 9.5z",
  // 生日：简洁蛋糕轮廓
  cake: "M4.5 20.5h15M6 20.5v-6a1.7 1.7 0 0 1 1.7-1.7h8.6a1.7 1.7 0 0 1 1.7 1.7v6M12 12.8V9.5M12 7.4v-.4M9.2 10.4V9M14.8 10.4V9",
  // 节日：与其余分类一致的细线五角星
  star: "M12 2.8l2.23 6.13 6.52.23-5.14 4.01 1.61 6.27L12 15.8l-5.22 3.64 1.61-6.27-5.14-4.01 6.52-.23z",
  sprout: "M12 21v-8M12 13.2C12 10 9.8 8 6.8 8c0 3.2 2.2 5.2 5.2 5.2zM12 13.2c0-3.2 2.2-5.2 5.2-5.2 0 3.2-2.2 5.2-5.2 5.2z",
  plus: "M12 5v14M5 12h14",
  back: "M15 5l-7 7 7 7",
  trash: "M5 7h14M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M6.5 7l.8 12.1A1.5 1.5 0 0 0 8.8 20.5h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7",
  edit: "M4.5 19.5h3.2L18 9.2a1.6 1.6 0 0 0 0-2.3l-.9-.9a1.6 1.6 0 0 0-2.3 0L4.5 16.3z",
  swap: "M4 9h15l-3-3M20 15H5l3 3",
  chevron: "M6 9l6 6 6-6",
  check: "M5 12.5l4.4 4.4L19 7.2",
  empty: "M12 8.2v4.6M12 16.4v.3M3.6 12a8.4 8.4 0 1 0 16.8 0 8.4 8.4 0 0 0-16.8 0z",
  widget: "M5 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM14 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 13h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM14 13h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z",
};

function icon(name: string, size = 20): string {
  // 内联 style 锁定尺寸：ic-svg 类名会被宿主全局 CSS 覆盖成 16px，只用 width 属性无效
  const box = `viewBox="0 0 24 24" width="${size}" height="${size}" style="width:${size}px;height:${size}px;flex:0 0 auto"`;
  if (name === "more") {
    return `<svg ${box} fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>`;
  }
  // Solar pin-circle（Solar Icon Set by 480 Design, CC BY 4.0）：
  // 圆环 + 实心斜图钉，图钉几何为原 pin 路径的 translate(6.5 5.5) scale(0.5)，无需额外裁剪
  if (name === "pin") {
    return `<svg ${box} fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="1.5"/><path d="${SOLAR_PIN_PATH}" fill="currentColor" transform="translate(6.5 5.5) scale(0.5)"/></svg>`;
  }
  const d = PATHS[name] ?? PATHS["heart"];
  return `<svg ${box} fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

/** 生肖 / 星座 emoji，与图标对照原型同一套。 */
const ZODIAC_EMOJI: Record<string, string> = {
  鼠: "🐭", 牛: "🐮", 虎: "🐯", 兔: "🐰", 龙: "🐲", 蛇: "🐍",
  马: "🐴", 羊: "🐑", 猴: "🐵", 鸡: "🐔", 狗: "🐶", 猪: "🐷",
};
const STAR_EMOJI: Record<string, string> = {
  白羊座: "♈", 金牛座: "♉", 双子座: "♊", 巨蟹座: "♋", 狮子座: "♌", 处女座: "♍",
  天秤座: "♎", 天蝎座: "♏", 射手座: "♐", 摩羯座: "♑", 水瓶座: "♒", 双鱼座: "♓",
};

function esc(s: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return s.replace(/[&<>"']/g, (c) => map[c] ?? c);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/* ---------- state ---------- */

let records: Rec[] = [];
let filter: Rec["kind"] | null = null;
let view: "list" | "detail" | "form" | "settings" = "list";
/** 全局设置：日程提前几天开始；设置页里改动的是草稿，返回时统一保存并批量重建日程。 */
let settings: Settings = { ...DEFAULT_SETTINGS };
let settingsDraft: Settings = { ...DEFAULT_SETTINGS };
/** 设置页里的「添加桌面小组件」步骤弹层是否打开。 */
let widgetGuideOpen = false;
let currentId: string | null = null;
let countingUp = false;
/** 列表页底部弹出小框的那一条（手风琴，同时只开一条）。 */
let expandedId: string | null = null;
/** 置顶/取消置顶三段动画（收起 → 移动 → 展开）进行中，避免重复点击打断。 */
let pinAnimating = false;
let filterOpen = false;
let moreOpen = false;
let draft: Rec | null = null;
/* ---- 新增/编辑表单的弹层状态 ---- */
/** 表单阶段：先选类型，再进表单；编辑时直接进入 form。 */
let formStage: "picker" | "form" = "picker";
/** 正在编辑的是新建还是编辑（决定取消时回退位置）。 */
let formIsNew = true;
/** 从已选分类直接进入表单（跳过类型选择弹层），取消时直接回列表。 */
let formSkipPicker = false;
/** 滚轮日期弹层是否打开。 */
let dateOpen = false;
/** 提醒时间的时/分滚轮弹层是否打开（复用日期滚轮的拖拽机制，避免原生 time picker 在桌面 WebView 里定位错乱）。 */
let timeOpen = false;
/** 滚轮里临时选择的历法（公历/农历），确定时才写回 draft。 */
let pickCal: "solar" | "lunar" = "solar";
/** 滚轮里临时选择的"忽略年份"（仅生日），确定时才写回 draft。 */
let pickIgnoreYear = false;
/** 滚轮当前选中索引：读取只认这份状态，不依赖 scrollTop（WebView 里 scrollTop 可能赋值失效）。 */
/** y/m/d 供日期滚轮；h/mi 供提醒时间的时/分滚轮。 */
let wheelPick: { y: number; m: number; d: number; h: number; mi: number } = { y: 0, m: 0, d: 0, h: 9, mi: 0 };
/**
 * 自绘转轮的拖动状态。用 transform 位移代替原生滚动——原生 overflow-y:auto 在插件 iframe 里
 * 会被宿主吃掉/撑破容器（内容溢出到弹层外），所以改成指针拖动 + transform + 吸附。
 */
interface WheelDrag {
  col: HTMLElement;
  track: HTMLElement;
  key: keyof typeof wheelPick;
  startY: number;
  startOffset: number;
  moved: boolean;
  pointerId: number;
}
let wheelDrag: WheelDrag | null = null;
/** 提醒 / 重复的底部选项弹层。 */
let optOpen: "remind" | "repeat" | null = null;
/** 节日库弹层是否打开。 */
let festLibOpen = false;
let festCat = "传统";
const festChecked = new Set<string>();

/* ---------- dates ---------- */

/** Days from today to the next time it comes round; negative once it is behind us. */
function daysAhead(rec: Rec): number | null {
  const next = nextDate(rec, today());
  if (!next) return null;
  const target = parseYmd(next);
  if (!target) return null;
  return daysBetween(today(), target);
}

/** `2026/12/31` style for the compact list rows. */
function slashDate(dateStr: string): string {
  const d = parseYmd(dateStr);
  if (!d) return dateStr;
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

/** `10/12` style for birthdays whose birth year is unknown. */
function monthDayText(dateStr: string): string {
  const d = parseYmd(dateStr);
  return d ? `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}` : dateStr;
}

/** A date's display text, hiding the year when the birthday ignores it. */
function dateTextOf(rec: Rec): string {
  const lunar = rec.calendar === "lunar";
  if (lunar && rec.lunarMonth && rec.lunarDay) {
    return `${lunarMonthName(rec.lunarMonth)}${lunarDayName(rec.lunarDay)}`;
  }
  return rec.ignoreYear ? monthDayText(rec.date) : slashDate(rec.date);
}

/** The day the row counts down to, so the label matches the number on the right. */
function rowDate(rec: Rec): string {
  return nextDate(rec, today()) ?? rec.date;
}

/**
 * 按记录本身选择的历法显示日期：农历记录只显示农历，公历记录只显示公历。
 * 不再把另一种历法塞进括号，避免「记录的是农历却先显示公历」。
 */
function primaryDateText(rec: Rec, dateStr: string, hideYear = false): string {
  if (rec.calendar === "lunar") {
    if (rec.lunarMonth && rec.lunarDay) {
      return `${lunarMonthName(rec.lunarMonth)}${lunarDayName(rec.lunarDay)}`;
    }
    const l = toLunar(dateStr);
    return l ? lunarText(l) : dateStr;
  }
  return hideYear ? monthDayText(dateStr) : slashDate(dateStr);
}

/** 列表行副标题：按记录历法显示下一次发生的日期。 */
function subtitleOf(rec: Rec): string {
  return primaryDateText(rec, rowDate(rec), rec.kind === "birthday" && rec.ignoreYear);
}

/**
 * 下一次即将到的周年数（按即将到来的纪念日日期算，与详情页横线中间一致）。
 * 例如 2019-03-22 在 2026-12-23 → 下一次 2027-03-22 为 8 周年。
 * 起始日在未来（还没到）或不足一年时不显示。农历纪念日按农历算。
 */
function upcomingYears(rec: Rec): number | null {
  if (rec.kind !== "anniversary") return null;
  const base = parseYmd(rec.date);
  if (!base) return null;
  const now = today();
  if (daysBetween(base, now) <= 0) return null;
  const on = parseYmd(nextDate(rec, now) ?? "");
  if (!on) return null;
  const years = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
  return years !== null && years > 0 ? years : null;
}

/** Birthday rows carry the age they will turn on the upcoming birthday; anniversaries carry the upcoming anniversary year. */
function titleOf(rec: Rec): string {
  if (rec.kind === "anniversary") {
    const years = upcomingYears(rec);
    return years !== null ? `${rec.title} ${years}${t("周年", "th anniversary")}` : rec.title;
  }
  if (rec.kind !== "birthday") return rec.title;
  if (rec.ignoreYear) return rec.title;
  const base = parseYmd(rec.date);
  if (!base) return rec.title;
  const on = parseYmd(rowDate(rec)) ?? today();
  const age = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
  if (age === null || age < 0) return rec.title;
  return `${rec.title} ${age}${t("岁生日", "th birthday")}`;
}

/** Chinese zodiac name (always Chinese so the emoji lookup works) plus its emoji. */
function zodiacEmojiOf(dateStr: string): { text: string; emoji: string } {
  const lunar = toLunar(dateStr);
  const animal = lunar?.animal ?? "";
  return { text: animal ? `${t("属", "")}${animal}` : "", emoji: ZODIAC_EMOJI[animal] ?? "" };
}

function starEmojiOf(dateStr: string): { text: string; emoji: string } {
  const d = parseYmd(dateStr);
  if (!d) return { text: "", emoji: "" };
  const text = constellationOf(d.getMonth() + 1, d.getDate(), zh());
  const cn = constellationOf(d.getMonth() + 1, d.getDate(), true);
  return { text, emoji: STAR_EMOJI[cn] ?? "" };
}

/* ---------- list ---------- */

/**
 * 列表行下方弹出的小框（手风琴展开内容）：倒计时 + 标题 + 日期 + 事实行 + 编辑/删除。
 * 与详情页同口径：纪念日显示「下一次即将到的周年」，生日显示年龄/生肖/星座。
 * 类名统一用 nta-ep-* 独特前缀，避免宿主全局 CSS 覆盖。
 */
/** 展开小框的大号倒计时内容（供初次渲染与「还有/已经」就地同步共用）。 */
function panelCountHtml(rec: Rec): string {
  const now = today();
  const base = parseYmd(rec.date);
  const next = nextDate(rec, now);
  const nextD = next ? parseYmd(next) : null;
  const ahead = nextD ? daysBetween(now, nextD) : null;
  const since = base ? daysBetween(base, now) : 0;
  const canFlip = since > 0;
  const flipped = canFlip && rec.countUp === true;

  const big = flipped ? since : Math.abs(ahead ?? 0);
  const lead = flipped
    ? t("已经", "since")
    : ahead !== null && ahead < 0
      ? t("已过", "ago")
      : t("还有", "in");
  const arrow = canFlip
    ? `<span class="nta-ep-arrow" data-act="flip" data-id="${esc(rec.id)}" role="button" aria-label="${t("切换正计时与倒计时", "Toggle count up / down")}">${icon("swap", 16)}</span>`
    : "";
  const upClass = lead === t("已过", "ago") || lead === t("已经", "since") ? " nta-ep-num-up" : "";
  return ahead === 0 && !flipped
    ? `<b>${t("今天", "Today")}</b>${arrow}`
    : `<span class="nta-ep-lead">${lead}</span><b class="${upClass.trim()}">${big}</b><span class="nta-ep-unit">${t("天", "days")}</span>${arrow}`;
}

/** 列表行与展开小框共用同一份 rec 状态：置顶标记与「还有/已经」切换就地同步，
    不替换整个 .nta-panel，避免打断它的展开/收起过渡。 */
function syncItemState(rec: Rec): void {
  const item = app.querySelector<HTMLElement>(`.nta-item[data-id="${CSS.escape(rec.id)}"]`);
  if (!item) return;
  const cd = item.querySelector<HTMLElement>(".nta-cd");
  if (cd) cd.innerHTML = rowCountOf(rec, daysAhead(rec));
  const count = item.querySelector<HTMLElement>(".nta-ep-count");
  if (count) count.innerHTML = panelCountHtml(rec);
  const pin = item.querySelector<HTMLElement>(".nta-ep-pin");
  if (pin) {
    pin.classList.toggle("on", rec.pinned);
    pin.setAttribute("aria-checked", String(rec.pinned));
  }
  const badge = item.querySelector<HTMLElement>(".pin-corner");
  if (rec.pinned && !badge) {
    item.querySelector<HTMLElement>(".nta-row")?.insertAdjacentHTML(
      "beforeend",
      `<span class="pin-corner" aria-label="${t("已置顶", "Pinned")}">${icon("pin", 20)}</span>`,
    );
  } else if (!rec.pinned && badge) {
    badge.remove();
  }
}

function expandedPanelOf(rec: Rec): string {
  const meta = metaOf(rec.kind);
  const now = today();
  const next = nextDate(rec, now);
  const nextD = next ? parseYmd(next) : null;
  const count = panelCountHtml(rec);
  const panelDate = `${primaryDateText(rec, rec.date, rec.kind === "birthday" && rec.ignoreYear)} ${weekdayName(rec.date, zh())}`;

  const facts: string[] = [];
  if (rec.kind === "birthday" && !rec.ignoreYear) {
    const ageOn = nextD ?? now;
    const age = rec.calendar === "lunar" ? lunarAge(rec.date, ageOn) : solarAge(rec.date, ageOn);
    if (age !== null && age >= 0) facts.push(`<span class="nta-ep-fact"><b>${age}${t("岁", "")}</b></span>`);
    const zodiac = zodiacEmojiOf(rec.date);
    if (zodiac.text) facts.push(`<span class="nta-ep-fact"><span class="nta-ep-emoji">${zodiac.emoji}</span>${esc(zodiac.text)}</span>`);
    const star = starEmojiOf(rec.date);
    if (star.text) facts.push(`<span class="nta-ep-fact"><span class="nta-ep-emoji">${star.emoji}</span>${esc(star.text)}</span>`);
  } else if (rec.kind === "anniversary") {
    const years = upcomingYears(rec);
    if (years !== null) facts.push(`<span class="nta-ep-fact"><b>${years} ${t("周年", "years")}</b></span>`);
  }
  const factsHtml = facts.length
    ? `<div class="nta-ep-rule"></div><div class="nta-ep-facts">${facts.join("")}</div><div class="nta-ep-rule"></div>`
    : `<div class="nta-ep-rule"></div>`;

  return `<div class="nta-panel tone-${meta.tone}" data-panel="${esc(rec.id)}">
  <span class="nta-ep-pin${rec.pinned ? " on" : ""}" data-act="pin" data-id="${esc(rec.id)}" role="switch" aria-checked="${rec.pinned}" aria-label="${t("置顶", "Pin to top")}" title="${t("置顶", "Pin to top")}"><span class="nta-ep-pin-label">${t("置顶", "Pin")}</span><i></i></span>
  <div class="nta-ep-count">${count}</div>
  <div class="nta-ep-title">${esc(rec.title)}</div>
  <div class="nta-ep-date">${esc(panelDate)}</div>
  ${factsHtml}
  <div class="nta-ep-actions">
    <button class="nta-ep-btn" data-act="edit" data-id="${esc(rec.id)}">${t("编辑", "Edit")}</button>
    <button class="nta-ep-btn danger" data-act="remove" data-id="${esc(rec.id)}">${t("删除", "Delete")}</button>
  </div>
</div>`;
}

/** 列表行右侧天数块（「还有 / 已经 / 已过 + 数字 + 天」）。与展开小框共用 rec.countUp。 */
function rowCountOf(rec: Rec, days: number | null): string {
  const base = parseYmd(rec.date);
  const since = base ? daysBetween(base, today()) : 0;
  const flipped = since > 0 && rec.countUp === true;
  const numText = days === null
    ? "—"
    : days === 0
      ? t("今天", "Today")
      : String(flipped ? since : Math.abs(days));
  const lead = flipped
    ? t("已经", "since")
    : days === null
      ? ""
      : days === 0
        ? ""
        : days > 0
          ? t("还有", "in")
          : t("已过", "ago");
  const upClass = lead === t("已过", "ago") || lead === t("已经", "since") ? " nta-cd-num-up" : "";
  // 用独特类名 nta-cd-* 而非通用类名 .count/.lead/.num/.unit：
  // 宿主 App 全局 CSS 会给通用类名注入 justify-content:space-between 把三段推散，
  // margin/gap 的 !important 都压不住 space-between。独特类名宿主选择器匹配不到，从根本免疫。
  return days === 0
    ? `<span class="nta-cd-box">${t("今天", "Today")}</span>`
    : `<span class="nta-cd-lead">${lead}</span><span class="nta-cd-num${upClass}">${numText}</span><span class="nta-cd-box">${t("天", "days")}</span>`;
}

function renderList(): void {
  const shown = filter ? records.filter((r) => r.kind === filter) : records.slice();
  const rows = shown.map((rec) => ({ rec, days: daysAhead(rec) }));

  rows.sort((a, b) => {
    if (a.rec.pinned !== b.rec.pinned) return a.rec.pinned ? -1 : 1;
    const av = a.days ?? Number.MAX_SAFE_INTEGER;
    const bv = b.days ?? Number.MAX_SAFE_INTEGER;
    const aUpcoming = av >= 0;
    const bUpcoming = bv >= 0;
    if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
    if (av !== bv) return aUpcoming ? av - bv : bv - av;
    return a.rec.title.localeCompare(b.rec.title);
  });

  const allLabel = t("全部", "All");

  const filters: Array<{ id: Rec["kind"] | ""; label: string }> = [
    { id: "", label: allLabel },
    ...META.map((m) => ({ id: m.id as Rec["kind"], label: t(m.zh, m.en) })),
  ];
  // Pilo 分段控件：灰胶囊轨道 + 白色选中块，替代旧下拉菜单。
  const segHtml = filters
    .map((f) => {
      const on = (f.id || null) === filter;
      return `<button class="seg-b${on ? " on" : ""}" role="tab" aria-selected="${on}" data-act="filter" data-val="${f.id}">${f.label}</button>`;
    })
    .join("");

  const rowsHtml = rows
    .map(({ rec, days }) => {
      const meta = metaOf(rec.kind);
      const count = rowCountOf(rec, days);
      const isOpen = expandedId === rec.id;
      return `<div class="nta-item${isOpen ? " active" : ""} tone-${meta.tone}" data-id="${esc(rec.id)}">
  <button type="button" class="nta-row" data-act="open" data-id="${esc(rec.id)}" aria-expanded="${isOpen}">
    <span class="badge">${icon(meta.icon, 25)}</span>
    <span class="info">
      <span class="title">${esc(titleOf(rec))}</span>
      <span class="sub">${esc(subtitleOf(rec))}</span>
    </span>
    <span class="nta-cd">${count}</span>
    <span class="row-caret">${icon("chevron", 16)}</span>
    ${rec.pinned ? `<span class="pin-corner" aria-label="${t("已置顶", "Pinned")}">${icon("pin", 20)}</span>` : ""}
  </button>
  <div class="nta-space" aria-hidden="${!isOpen}">
    <div class="nta-clip">${expandedPanelOf(rec)}</div>
  </div>
</div>`;
    })
    .join("");

  const empty = `<div class="empty">
  <div class="empty-ic">${icon("empty", 30)}</div>
  <p>${t("还没有纪念日。生日、纪念日、考试倒计时，都可以记在这里。", "Nothing yet. Birthdays, anniversaries and countdowns all live here.")}</p>
</div>`;

  // 筛选 + 列表整体装进一个圆角矩形卡片：玻璃主题时只有这张卡片是毛玻璃，
  // 页面其他区域透出壁纸，形状与 NextTodo 原生分组列表一致。
  // 标题由宿主渲染，设置齿轮也在标题右侧由宿主原生提供（plugin.json 的 settings 扩展点）。
  // 这里不再自绘标题栏，避免与宿主标题重复。
  const listCard = `<section class="nta-listcard">
    <div class="filterbar"><div class="seg-bar" role="tablist">${segHtml}</div></div>
    ${rows.length ? `<div class="rows">${rowsHtml}</div>` : empty}
  </section>`;
  app.innerHTML = `<div class="page">
  ${listCard}
  <button class="fab" data-act="new" aria-label="${t("添加纪念日", "Add a day")}">${icon("plus", 28)}</button>
</div>`;
  syncListFade(true);
}

/* ---------- settings ---------- */

function startDaysLabel(days: number): string {
  return days === 0
    ? t("不设置开始时间（日程当天开始）", "No start (task begins on the day)")
    : t(`提前 ${days} 天开始日程`, `Start ${days} day${days === 1 ? "" : "s"} early`);
}

function renderSettings(): void {
  const days = settingsDraft.startDays;
  const showCount = settingsDraft.showCount;
  const widgetEnabled = settingsDraft.widgetEnabled;
  const widgetCount = settingsDraft.widgetCount;
  const widgetPinned = settingsDraft.widgetPinned;
  // 在宿主的 settings 对话框里，标题与关闭按钮由宿主提供；
  // 仅当被当作普通页面打开时才自绘返回栏（兼容旧路径）。
  const standalone = nt.context.place !== "settings";
  const topbar = standalone
    ? `<header class="nts-topbar">
    <button class="nts-back" data-act="settings-back" aria-label="${t("返回", "Back")}">${icon("back", 24)}</button>
    <span class="nts-title">${t("设置", "Settings")}</span>
    <span class="nts-spacer"></span>
  </header>`
    : "";
  app.innerHTML = `<div class="page nts-page">
  ${topbar}
  <div class="nts-group-title">${t("日程", "Tasks")}</div>
  <section class="nts-group">
    <div class="nts-row">
      <div class="nts-row-main">
        <span class="nts-row-label">${t("日程开始时间", "Task start")}</span>
        <span class="nts-row-desc">${t("提前几天开始日程，0 是不设置开始时间", "Days before the day to start; 0 = no start")}</span>
      </div>
      <div class="nts-stepper">
        <button data-act="start-minus" ${days <= 0 ? "disabled" : ""} aria-label="${t("减少", "Decrease")}">−</button>
        <span class="nts-val">${days}</span>
        <button data-act="start-plus" ${days >= 30 ? "disabled" : ""} aria-label="${t("增加", "Increase")}">+</button>
        <span class="nts-unit">${t("天", "d")}</span>
      </div>
    </div>
    <div class="nts-row">
      <div class="nts-row-main">
        <span class="nts-row-label">${t("显示年龄 / 周年", "Show age / years")}</span>
        <span class="nts-row-desc">${t("生日显示「34 岁生日」，纪念日显示「10 周年」；日程和 2×4 小组件都生效", "Birthdays show \"34th birthday\", anniversaries show \"10th anniversary\"; applies to tasks and the 2×4 widget")}</span>
      </div>
      <span class="ntf-switch${showCount ? " on" : ""}" data-act="show-count" role="switch" aria-checked="${showCount}" aria-label="${t("显示年龄 / 周年", "Show age / years")}"><i></i></span>
    </div>
  </section>
  <div class="nts-group-title">${t("桌面小组件", "Desktop widget")}</div>
  <section class="nts-group">
    <div class="nts-row">
      <div class="nts-row-main">
        <span class="nts-row-label">${t("启用桌面小组件", "Home screen widget")}</span>
        <span class="nts-row-desc">${t("开启后发布「纪念日」卡片，桌面小组件里才选得到它；关闭后从小组件里撤下", "On: publish the Anniversaries card so the widget can pick it. Off: withdraw it.")}</span>
      </div>
      <span class="ntf-switch${widgetEnabled ? " on" : ""}" data-act="widget-enabled" role="switch" aria-checked="${widgetEnabled}" aria-label="${t("启用桌面小组件", "Home screen widget")}"><i></i></span>
    </div>
    <div class="nts-row">
      <div class="nts-row-main">
        <span class="nts-row-label">${t("显示条数", "Days shown")}</span>
        <span class="nts-row-desc">${t("桌面小组件显示最近 1–3 条记录", "The widget shows the nearest 1–3 days")}</span>
      </div>
      <div class="nts-seg" role="radiogroup" aria-label="${t("显示条数", "Days shown")}">
        ${WIDGET_COUNTS.map(
          (n) =>
            `<button type="button" class="nts-seg-item${widgetCount === n ? " on" : ""}" role="radio" aria-checked="${widgetCount === n}" data-act="widget-count" data-val="${n}">${t(`${n} 条`, `${n}`)}</button>`,
        ).join("")}
      </div>
    </div>
    <div class="nts-row">
      <div class="nts-row-main">
        <span class="nts-row-label">${t("优先显示置顶", "Pinned first")}</span>
        <span class="nts-row-desc">${t(`开启后置顶的排在小组件最前，置顶超过 ${widgetCount} 条时只显示置顶的；关闭后全部按离今天的远近排序`, `On: pinned days come first, and crowd out the rest when there are more than ${widgetCount}. Off: nearest days first.`)}</span>
      </div>
      <span class="ntf-switch${widgetPinned ? " on" : ""}" data-act="widget-pinned" role="switch" aria-checked="${widgetPinned}" aria-label="${t("优先显示置顶", "Pinned first")}"><i></i></span>
    </div>
  </section>
  <p class="nts-note">${t("在桌面添加 NextTodo 的「插件卡片」小组件并拉到 2×4（或 2×2），再选择「纪念日」卡片即可。", "Add NextTodo's \"Plugin card\" widget to the home screen, resize it to 2×4 (or 2×2), then pick the Anniversaries card.")}</p>
  <div class="nts-info">${t("当前：", "Now: ")}<b>${startDaysLabel(days)}</b></div>
</div>`;
  renderWidgetGuide();
}

/**
 * 开启桌面小组件时自动弹出的步骤弹层（设置里没有单独入口，可关闭再开启复看）：
 * 插件没有把小组件直接放上桌面的能力（Android 只允许从桌面长按添加），
 * 所以给出桌面路径、卡片名和尺寸，避免在手机里找不到「纪念日」小组件。
 */
function renderWidgetGuide(): void {
  app.querySelector(".nts-guide-layer")?.remove();
  if (!widgetGuideOpen) return;
  const steps = zh()
    ? [
        "桌面双指捏合（或长按空白处）进入编辑，点底部「小组件」或「卡片」。",
        "搜索「NextTodo」，或滑到最底部「插件」分组找到 NextTodo。",
        "把「插件卡片」放到桌面，再选择「纪念日」卡片。",
        "拖动边框调大小：2×4 显示名称、岁数 / 周年、日期和天数；2×2 只显示名称和天数。",
      ]
    : [
        "Pinch the home screen (or press and hold an empty spot), then tap Widgets or Cards at the bottom.",
        "Search NextTodo, or scroll to the Plugins group at the very bottom and look for NextTodo.",
        "Drop Plugin card on the home screen, then pick the Anniversaries card.",
        "Drag its frame to resize: 2×4 shows name, age / years, date and days; 2×2 shows only name and days left.",
      ];
  const layer = document.createElement("div");
  layer.className = "nts-guide-layer";
  layer.innerHTML = `<div class="nts-guide-mask" data-act="widget-guide-close" aria-hidden="true"></div>
  <div class="nts-guide-card" role="dialog" aria-modal="true" aria-label="${t("添加桌面小组件", "Add the home screen widget")}">
    <div class="nts-guide-head">${icon("widget", 20)}<span>${t("添加桌面小组件", "Add the home screen widget")}</span></div>
    <ol class="nts-guide-steps">${steps.map((line, i) => `<li><b>${i + 1}</b><span>${esc(line)}</span></li>`).join("")}</ol>
    <button type="button" class="nts-guide-ok" data-act="widget-guide-close">${t("知道了", "Got it")}</button>
  </div>`;
  app.appendChild(layer);
}

/**
 * 保存设置并把新天数应用到全部日程：逐条重算 start（task.update），
 * 由于 syncTask 用 nextDate 动态算 due，start 也自动跟着滚到下一个周期。
 */
async function applySettings(): Promise<void> {
  settings = { ...settingsDraft };
  try {
    await saveSettings(settings);
  } catch (error) {
    console.error("[anniversaries] save settings failed:", error);
  }
  const from = today();
  for (const rec of records) {
    if (!rec.taskId && !rec.showInTodo) continue;
    try {
      const taskId = await syncTask(rec, from, settings.startDays, settings.showCount);
      if (taskId) rec.taskId = taskId;
    } catch (error) {
      console.error("[anniversaries] resync failed:", rec.id, error);
    }
  }
  try {
    await saveRecords(records);
  } catch (error) {
    console.error("[anniversaries] save records after settings failed:", error);
  }
  await publishCard();
}

/** 只改小组件设置：保存并重发卡片，不用重算所有日程。 */
async function applyWidgetSettings(): Promise<void> {
  settings = { ...settingsDraft };
  try {
    await saveSettings(settings);
  } catch (error) {
    console.error("[anniversaries] save widget settings failed:", error);
  }
  await publishCard();
}

/** 保存记录后重发小组件卡片（卡片内容来自存储，必须在写入完成后再读）。 */
async function saveRecordsAndPublish(items: Rec[]): Promise<void> {
  try {
    await saveRecords(items);
  } catch (error) {
    console.error("[anniversaries] save records failed:", error);
  }
  await publishCard();
}

/* ---------- detail ---------- */

function renderDetail(): void {
  const rec = records.find((r) => r.id === currentId);
  if (!rec) {
    view = "list";
    renderList();
    return;
  }

  const meta = metaOf(rec.kind);
  const now = today();
  const base = parseYmd(rec.date);
  const next = nextDate(rec, now);
  const nextDate2 = next ? parseYmd(next) : null;

  const ahead = nextDate2 ? daysBetween(now, nextDate2) : null;
  const since = base ? daysBetween(base, now) : 0;
  const canFlip = since > 0;
  const flipped = countingUp && canFlip;

  const big = flipped ? since : Math.abs(ahead ?? 0);
  const lead = flipped
    ? t("已经", "since")
    : ahead !== null && ahead < 0
      ? t("已过", "ago")
      : t("还有", "in");

  const isBirthday = rec.kind === "birthday";

  // 生日详情：年龄 / 生肖 / 星座 一行（按此顺序，生肖星座用 emoji）
  let birthdayLine = "";
  // 忽略出生年：整行年龄/生肖/星座都不显示，与纪念日等类型保持一致。
  if (isBirthday && base && !rec.ignoreYear) {
    // 年龄按即将到来的生日算，和列表标题一致（与倒计时天数对应）
    const ageOn = nextDate2 ?? now;
    const age = rec.calendar === "lunar" ? lunarAge(rec.date, ageOn) : solarAge(rec.date, ageOn);
    const zodiac = zodiacEmojiOf(rec.date);
    const star = starEmojiOf(rec.date);
    const parts: string[] = [];
    if (age !== null && age >= 0) parts.push(`<span class="bf"><b>${age}${t("岁", "")}</b></span>`);
    if (zodiac.text) parts.push(`<span class="bf"><span class="bf-emoji">${zodiac.emoji}</span>${esc(zodiac.text)}</span>`);
    if (star.text) parts.push(`<span class="bf"><span class="bf-emoji">${star.emoji}</span>${esc(star.text)}</span>`);
    birthdayLine = `<div class="bday-facts">${parts.join("")}</div>`;
  }

  // 纪念日详情：与生日同款「两条横线中间一行」，填下一次即将到的周年（与列表行共用 upcomingYears）
  const isAnniversary = rec.kind === "anniversary";
  let anniversaryLine = "";
  if (isAnniversary) {
    const years = upcomingYears(rec);
    if (years !== null) {
      anniversaryLine = `<div class="bday-facts"><span class="bf"><b>${years} ${t("周年", "years")}</b></span></div>`;
    }
  }

  // 倒计时 / 节日仍保留事实列表
  const facts: string[] = [];
  if (!isBirthday && !isAnniversary) {
    const nextLabel = rec.repeat === "none" ? t("日期", "Date") : t("下一次", "Next");
    facts.push(`<div class="fact"><span>${nextLabel}</span><b>${next ? primaryDateText(rec, next) : "—"}</b></div>`);
    if (next) {
      facts.push(`<div class="fact"><span>${t("星期", "Weekday")}</span><b>${weekdayName(next, zh())}</b></div>`);
    }
    if (rec.remindOn) {
      const grade = rec.remindDays === 0 ? t("当天", "on the day") : t(`提前 ${rec.remindDays} 天`, `${rec.remindDays} days before`);
      facts.push(`<div class="fact"><span>${t("提醒", "Remind")}</span><b>${grade} ${esc(rec.remindTime)}</b></div>`);
    }
  }

  const note = rec.note
    ? `<div class="note-box"><div class="note-h">${t("备注", "Note")}</div><div class="note-b">${esc(rec.note)}</div></div>`
    : "";

  const heroDate = `${primaryDateText(rec, rec.date, rec.ignoreYear)} ${weekdayName(rec.date, zh())}`;

  const arrow = `<span class="flip-arrow">${icon("swap", 18)}</span>`;
  const numInner = flipped
    ? `<span class="lead">${t("已经", "since")}</span><b>${big}</b><span class="unit">${t("天", "days")}</span>${arrow}`
    : `<span class="lead">${lead}</span><b>${big}</b><span class="unit">${t("天", "days")}</span>${arrow}`;
  const simpleHero = isBirthday || isAnniversary;
  const numberBlock = canFlip
    ? `<button class="${simpleHero ? "bday-count" : "flip"}" data-act="flip">${numInner}</button>`
    : `<div class="${simpleHero ? "bday-count" : "flip"} static"><span class="lead">${lead}</span><b>${big}</b><span class="unit">${t("天", "days")}</span></div>`;

  const body = simpleHero
    ? `<div class="hero birthday">
    <div class="hero-num">${numberBlock}</div>
    <h1 class="hero-title">${esc(rec.title)}</h1>
    <div class="hero-date">${heroDate}</div>
  </div>
  ${isBirthday ? birthdayLine : anniversaryLine}`
    : `<div class="hero">
    <div class="hero-badge">${icon(meta.icon, 25)}</div>
    <h1 class="hero-title">${esc(rec.title)}</h1>
    <div class="hero-date">${heroDate}</div>
    <div class="hero-num">${numberBlock}</div>
    ${canFlip ? `<div class="hero-tip">${t("点数字切换正计时与倒计时", "Tap the number to count up or down")}</div>` : ""}
  </div>
  <div class="facts">${facts.join("")}</div>`;

  app.innerHTML = `<div class="page detail tone-${meta.tone}">
  <div class="topbar">
    <button class="icon-btn" data-act="back" aria-label="${t("返回", "Back")}">${icon("back", 26)}</button>
    <span class="topbar-t">${t(meta.zh, meta.en)}</span>
    <span class="more-wrap">
      <button class="more-btn${moreOpen ? " on" : ""}" data-act="more" aria-label="${t("更多", "More")}" aria-expanded="${moreOpen}">${icon("more", 24)}</button>
      <div class="more-menu"${moreOpen ? "" : " hidden"}>
        <button class="more-item" data-act="edit">${icon("edit", 21)}<span>${t("编辑", "Edit")}</span></button>
        <button class="more-item danger" data-act="remove">${icon("trash", 21)}<span>${t("删除", "Delete")}</span></button>
      </div>
    </span>
  </div>
  ${body}
  ${note}
</div>`;
}

/**
 * 点击数字切换「还有 / 已经」时的弹性过渡（anime.js 驱动）。
 * 只动 transform / opacity，避免宿主全局 CSS 覆盖；尊重系统「减少动态效果」设置。
 */
function animateFlipNumber(id?: string): void {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const scope = id ? `.nta-item[data-id="${CSS.escape(id)}"] .nta-panel` : ".page.detail";
  const num = app.querySelector<HTMLElement>(
    `${scope} .nta-ep-count b, ${scope} .bday-count b, ${scope} .flip b`,
  );
  if (!num) return;
  const lead = app.querySelector<HTMLElement>(
    `${scope} .nta-ep-lead, ${scope} .bday-count .lead, ${scope} .flip .lead`,
  );
  const arrow = app.querySelector<HTMLElement>(`${scope} .nta-ep-arrow, ${scope} .flip-arrow`);

  // 透明度单独走缓出，避免弹性缓动让 opacity 超过 1
  animate(num, { opacity: [0.2, 1], duration: 220, ease: "outQuad" });
  animate(num, {
    scale: [0.82, 1],
    translateY: [12, 0],
    duration: 420,
    ease: "outElastic(1, 0.65)",
  });
  if (lead) {
    animate(lead, { opacity: [0, 1], translateY: [4, 0], duration: 220, ease: "outQuad", delay: 40 });
  }
  if (arrow) {
    animate(arrow, { rotate: [-35, 0], duration: 320, ease: "outBack(1.4)", delay: 40 });
  }
  // 列表行的大数字同步弹性切换（与展开小框同口径同节奏）
  if (id) {
    const rowScope = `.nta-item[data-id="${CSS.escape(id)}"] .nta-row`;
    const rowNum = app.querySelector<HTMLElement>(`${rowScope} .nta-cd-num`);
    const rowLead = app.querySelector<HTMLElement>(`${rowScope} .nta-cd-lead`);
    if (rowNum) {
      animate(rowNum, { opacity: [0.2, 1], duration: 220, ease: "outQuad" });
      animate(rowNum, { scale: [0.82, 1], translateY: [12, 0], duration: 420, ease: "outElastic(1, 0.65)" });
    }
    if (rowLead) animate(rowLead, { opacity: [0, 1], translateY: [4, 0], duration: 220, ease: "outQuad", delay: 40 });
  }
}

/* ---------- form ---------- */

interface FestItem {
  name: string;
  en: string;
  /** 公历时 month 1-12 / day 1-31；农历时 lunarMonth / lunarDay。 */
  month: number;
  day: number;
  lunar: boolean;
  display: string;
  /** 浮动节日：第 nth 个 weekday（0=周日..6=周六），计算当年真实日期，忽略 day。 */
  nthWeek?: { weekday: number; nth: number };
  /** 复活节：按教会算法算当年春分后满月后的周日，忽略 month/day。 */
  easter?: boolean;
}

/** 复活节日期（Anonymous Gregorian algorithm）。 */
function easterOf(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** 浮动节日的当年公历日期：第 nth 个星期几。 */
function nthWeekdayOf(year: number, month: number, weekday: number, nth: number): string {
  const first = new Date(year, month - 1, 1, 12);
  const offset = (weekday - first.getDay() + 7) % 7;
  const day = 1 + offset + (nth - 1) * 7;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}
/** 节日库：按分类分组，供节日表单底部弹出批量添加。 */
const FEST_LIB: Record<string, FestItem[]> = {
  "传统": [
    { name: "春节", en: "Spring Festival", month: 1, day: 1, lunar: true, display: "正月初一" },
    { name: "元宵节", en: "Lantern Festival", month: 1, day: 15, lunar: true, display: "正月十五" },
    { name: "龙抬头", en: "Dragon Head Raising", month: 2, day: 2, lunar: true, display: "二月初二" },
    { name: "上巳节", en: "Shangsi Festival", month: 3, day: 3, lunar: true, display: "三月初三" },
    { name: "端午节", en: "Dragon Boat", month: 5, day: 5, lunar: true, display: "五月初五" },
    { name: "七夕", en: "Qixi", month: 7, day: 7, lunar: true, display: "七月初七" },
    { name: "中元节", en: "Ghost Festival", month: 7, day: 15, lunar: true, display: "七月十五" },
    { name: "中秋节", en: "Mid-Autumn", month: 8, day: 15, lunar: true, display: "八月十五" },
    { name: "重阳节", en: "Double Ninth", month: 9, day: 9, lunar: true, display: "九月初九" },
    { name: "寒衣节", en: "Winter Clothes", month: 10, day: 1, lunar: true, display: "十月初一" },
    { name: "腊八节", en: "Laba Festival", month: 12, day: 8, lunar: true, display: "腊月初八" },
    { name: "小年", en: "Little New Year", month: 12, day: 23, lunar: true, display: "腊月廿三" },
    { name: "除夕", en: "New Year's Eve", month: 12, day: 29, lunar: true, display: "腊月廿九" },
  ],
  "节气": [
    { name: "小寒", en: "Minor Cold", month: 1, day: 5, lunar: false, display: "约1月5日" },
    { name: "大寒", en: "Major Cold", month: 1, day: 20, lunar: false, display: "约1月20日" },
    { name: "立春", en: "Start of Spring", month: 2, day: 4, lunar: false, display: "约2月4日" },
    { name: "雨水", en: "Rain Water", month: 2, day: 18, lunar: false, display: "约2月18日" },
    { name: "惊蛰", en: "Awakening of Insects", month: 3, day: 5, lunar: false, display: "约3月5日" },
    { name: "春分", en: "Spring Equinox", month: 3, day: 20, lunar: false, display: "约3月20日" },
    { name: "清明", en: "Pure Brightness", month: 4, day: 5, lunar: false, display: "约4月5日" },
    { name: "谷雨", en: "Grain Rain", month: 4, day: 20, lunar: false, display: "约4月20日" },
    { name: "立夏", en: "Start of Summer", month: 5, day: 5, lunar: false, display: "约5月5日" },
    { name: "小满", en: "Grain Buds", month: 5, day: 21, lunar: false, display: "约5月21日" },
    { name: "芒种", en: "Grain in Ear", month: 6, day: 5, lunar: false, display: "约6月5日" },
    { name: "夏至", en: "Summer Solstice", month: 6, day: 21, lunar: false, display: "约6月21日" },
    { name: "小暑", en: "Minor Heat", month: 7, day: 7, lunar: false, display: "约7月7日" },
    { name: "大暑", en: "Major Heat", month: 7, day: 23, lunar: false, display: "约7月23日" },
    { name: "立秋", en: "Start of Autumn", month: 8, day: 7, lunar: false, display: "约8月7日" },
    { name: "处暑", en: "End of Heat", month: 8, day: 23, lunar: false, display: "约8月23日" },
    { name: "白露", en: "White Dew", month: 9, day: 7, lunar: false, display: "约9月7日" },
    { name: "秋分", en: "Autumn Equinox", month: 9, day: 23, lunar: false, display: "约9月23日" },
    { name: "寒露", en: "Cold Dew", month: 10, day: 8, lunar: false, display: "约10月8日" },
    { name: "霜降", en: "Frost's Descent", month: 10, day: 23, lunar: false, display: "约10月23日" },
    { name: "立冬", en: "Start of Winter", month: 11, day: 7, lunar: false, display: "约11月7日" },
    { name: "小雪", en: "Minor Snow", month: 11, day: 22, lunar: false, display: "约11月22日" },
    { name: "大雪", en: "Major Snow", month: 12, day: 7, lunar: false, display: "约12月7日" },
    { name: "冬至", en: "Winter Solstice", month: 12, day: 22, lunar: false, display: "约12月22日" },
  ],
  "国际": [
    { name: "元旦", en: "New Year's Day", month: 1, day: 1, lunar: false, display: "1月1日" },
    { name: "世界湿地日", en: "World Wetlands Day", month: 2, day: 2, lunar: false, display: "2月2日" },
    { name: "情人节", en: "Valentine's Day", month: 2, day: 14, lunar: false, display: "2月14日" },
    { name: "国际母语日", en: "International Mother Language Day", month: 2, day: 21, lunar: false, display: "2月21日" },
    { name: "妇女节", en: "Women's Day", month: 3, day: 8, lunar: false, display: "3月8日" },
    { name: "植树节", en: "Arbor Day", month: 3, day: 12, lunar: false, display: "3月12日" },
    { name: "世界水日", en: "World Water Day", month: 3, day: 22, lunar: false, display: "3月22日" },
    { name: "愚人节", en: "April Fools' Day", month: 4, day: 1, lunar: false, display: "4月1日" },
    { name: "世界卫生日", en: "World Health Day", month: 4, day: 7, lunar: false, display: "4月7日" },
    { name: "世界地球日", en: "Earth Day", month: 4, day: 22, lunar: false, display: "4月22日" },
    { name: "世界读书日", en: "World Book Day", month: 4, day: 23, lunar: false, display: "4月23日" },
    { name: "劳动节", en: "Labour Day", month: 5, day: 1, lunar: false, display: "5月1日" },
    { name: "青年节", en: "Youth Day", month: 5, day: 4, lunar: false, display: "5月4日" },
    { name: "护士节", en: "Nurses Day", month: 5, day: 12, lunar: false, display: "5月12日" },
    { name: "国际家庭日", en: "International Family Day", month: 5, day: 15, lunar: false, display: "5月15日" },
    { name: "世界无烟日", en: "World No Tobacco Day", month: 5, day: 31, lunar: false, display: "5月31日" },
    { name: "儿童节", en: "Children's Day", month: 6, day: 1, lunar: false, display: "6月1日" },
    { name: "世界环境日", en: "World Environment Day", month: 6, day: 5, lunar: false, display: "6月5日" },
    { name: "建党节", en: "Party Founding Day", month: 7, day: 1, lunar: false, display: "7月1日" },
    { name: "建军节", en: "Army Day", month: 8, day: 1, lunar: false, display: "8月1日" },
    { name: "教师节", en: "Teachers' Day", month: 9, day: 10, lunar: false, display: "9月10日" },
    { name: "国庆节", en: "National Day", month: 10, day: 1, lunar: false, display: "10月1日" },
    { name: "世界粮食日", en: "World Food Day", month: 10, day: 16, lunar: false, display: "10月16日" },
    { name: "万圣夜", en: "Halloween", month: 10, day: 31, lunar: false, display: "10月31日" },
    { name: "世界艾滋病日", en: "World AIDS Day", month: 12, day: 1, lunar: false, display: "12月1日" },
    { name: "国家公祭日", en: "National Memorial Day", month: 12, day: 13, lunar: false, display: "12月13日" },
    { name: "平安夜", en: "Christmas Eve", month: 12, day: 24, lunar: false, display: "12月24日" },
    { name: "圣诞节", en: "Christmas", month: 12, day: 25, lunar: false, display: "12月25日" },
  ],
  "宗教": [
    { name: "复活节", en: "Easter", month: 4, day: 1, lunar: false, display: "春分后首个满月后的周日", easter: true },
    { name: "佛诞节", en: "Buddha's Birthday", month: 4, day: 8, lunar: true, display: "四月初八" },
    { name: "圣诞节", en: "Christmas", month: 12, day: 25, lunar: false, display: "12月25日" },
  ],
  "新型": [
    { name: "白色情人节", en: "White Day", month: 3, day: 14, lunar: false, display: "3月14日" },
    { name: "母亲节", en: "Mother's Day", month: 5, day: 0, lunar: false, display: "5月第2个周日", nthWeek: { weekday: 0, nth: 2 } },
    { name: "520网络情人节", en: "520 Love Day", month: 5, day: 20, lunar: false, display: "5月20日" },
    { name: "父亲节", en: "Father's Day", month: 6, day: 0, lunar: false, display: "6月第3个周日", nthWeek: { weekday: 0, nth: 3 } },
    { name: "感恩节", en: "Thanksgiving", month: 11, day: 0, lunar: false, display: "11月第4个周四", nthWeek: { weekday: 4, nth: 4 } },
    { name: "双十一", en: "Double Eleven", month: 11, day: 11, lunar: false, display: "11月11日" },
  ],
};
const FEST_CATS = Object.keys(FEST_LIB);

/** 每种类型表单的文案与字段开关。 */
interface FormConf {
  title: string;
  namePh: string;
  dateLb: string;
  repeat: Rec["repeat"];
  lunar: boolean;
  lib: boolean;
}
const FORM: Record<Rec["kind"], FormConf> = {
  birthday: {
    title: "添加生日", namePh: "TA的名字", dateLb: "出生日", repeat: "yearly",
    lunar: true, lib: false,
  },
  anniversary: {
    title: "添加纪念日", namePh: "纪念日名称", dateLb: "纪念日", repeat: "none",
    lunar: true, lib: false,
  },
  countdown: {
    title: "添加倒计时", namePh: "倒计时名称", dateLb: "目标日", repeat: "none",
    lunar: false, lib: false,
  },
  festival: {
    title: "添加节日", namePh: "节日名称", dateLb: "节日", repeat: "yearly",
    lunar: true, lib: true,
  },
};

function newDraft(): Rec {
  return {
    id: "",
    title: "",
    kind: "birthday",
    date: ymd(today()),
    calendar: "solar",
    repeat: "yearly",
    remindOn: true,
    remindDays: 0,
    remindTime: "09:00",
    pinned: false,
    showInTodo: true,
    note: "",
    createdAt: Date.now(),
    ignoreYear: false,
  };
}

/* ---------- form: bottom-sheet, iOS list style ---------- */

const WHEEL_H = 40;          // 每行高度
const YEARS = Array.from({ length: 86 }, (_, i) => 1950 + i); // 1950-2035
const GAN = "甲乙丙丁戊己庚辛壬癸";
const ZHI = "子丑寅卯辰巳午未申酉戌亥";
/** 公历年份对应的干支（如 2025 → 乙巳），农历滚轮年份列在数字前显示。 */
function ganZhi(year: number): string {
  return GAN[(((year - 4) % 10) + 10) % 10] + ZHI[(((year - 4) % 12) + 12) % 12];
}
const LMON = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
const LDAY = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];
const SMON = Array.from({ length: 12 }, (_, i) => `${i + 1}${t("月", "M")}`);
const SDAY = Array.from({ length: 31 }, (_, i) => `${i + 1}${t("日", "D")}`);
/** 提醒时间滚轮：小时 00-23、分钟 00-59，补零保持 HH:MM 定宽。 */
const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINS = Array.from({ length: 60 }, (_, i) => pad2(i));

/** 当前表单类型的滚轮初始索引。h/mi 从提醒时间解析，日期滚轮不用但需保持 wheelPick 结构完整。 */
function wheelInit(): { y: number; m: number; d: number; h: number; mi: number } {
  const rec = draft;
  const [rh, rm] = (rec?.remindTime ?? "09:00").split(":").map(Number);
  const base = parseYmd(rec?.date ?? "") ?? today();
  const lunar = rec?.calendar === "lunar";
  // 农历记录里 date 存的是换算后的阳历日期，腊月会落到下一个阳历年。
  // 滚轮的「年」必须是农历年本身：用阳历年份会让每次编辑原样保存都把农历年 +1。
  // 用 toLunar 从阳历日期反推真正的农历年；新记录或非农历时才退回阳历年。
  const year = lunar && rec?.date ? toLunar(rec.date)?.year ?? base.getFullYear() : base.getFullYear();
  const yi = YEARS.indexOf(year);
  return {
    y: yi >= 0 ? yi : YEARS.indexOf(today().getFullYear()),
    m: lunar ? Math.max(0, Math.min(11, (rec?.lunarMonth ?? 1) - 1)) : base.getMonth(),
    d: lunar ? Math.max(0, Math.min(29, (rec?.lunarDay ?? 1) - 1)) : base.getDate() - 1,
    h: Math.max(0, Math.min(23, Number.isFinite(rh) ? rh : 9)),
    mi: Math.max(0, Math.min(59, Number.isFinite(rm) ? rm : 0)),
  };
}

/**
 * 切换公历/农历时，把滚轮当前选中的"那一天"换算到目标历法，保持是同一天
 * （时光序式：农历 2025 腊月廿五 ⇄ 公历 2026-02-12）。
 * 直接改 wheelPick 的索引，而不是重新 wheelInit()——后者只会读 rec.date，
 * 导致切过去仍显示旧数字、农历公历对不上。
 */
function convertWheelCalendar(to: "solar" | "lunar"): void {
  const rec = draft;
  const isBirthday = rec?.kind === "birthday";
  const noYear = rec?.kind === "festival" || (isBirthday && pickIgnoreYear);
  const from = pickCal;
  if (from === to) return;

  // 当前滚轮选中的年月日（索引 -> 实际值）；无年份列时用今年占位。
  const curYear = noYear ? today().getFullYear() : YEARS[wheelPick.y] ?? today().getFullYear();
  const curMonth = wheelPick.m + 1;
  const curDay = wheelPick.d + 1;

  let solarDate: string | null = null;
  let lunarParts: { year: number; month: number; day: number } | null = null;

  if (from === "lunar") {
    // 农历 -> 公历：先把农历年月日换成阳历字符串。
    solarDate = lunarToSolar(curYear, curMonth, curDay);
    if (!solarDate) return; // 该农历日期不存在（如无腊月三十），保持原样不切。
  } else {
    // 公历 -> 农历：先拼成合法阳历日期。
    const last = new Date(curYear, curMonth, 0).getDate();
    solarDate = `${curYear}-${pad2(curMonth)}-${pad2(Math.min(curDay, last))}`;
  }

  if (to === "lunar") {
    lunarParts = toLunar(solarDate!);
    if (!lunarParts) return;
  }

  if (to === "solar") {
    const d = parseYmd(solarDate!) ?? today();
    wheelPick = {
      ...wheelPick,
      y: noYear ? wheelPick.y : idxOfYear(d.getFullYear()),
      m: d.getMonth(),
      d: d.getDate() - 1,
    };
  } else {
    const l = lunarParts!;
    wheelPick = {
      ...wheelPick,
      y: noYear ? wheelPick.y : idxOfYear(l.year),
      m: Math.max(0, Math.min(11, l.month - 1)),
      d: Math.max(0, Math.min(29, l.day - 1)),
    };
  }
}

/** YEARS 里某年份的索引；越界时回退到今年。 */
function idxOfYear(year: number): number {
  const i = YEARS.indexOf(year);
  return i >= 0 ? i : YEARS.indexOf(today().getFullYear());
}

function wheelCol(items: string[], init: number, key: string): string {
  const offset = -init * WHEEL_H;
  return `<div class="ntf-wcol" data-key="${key}" data-init="${init}"><div class="ntf-wtrack" style="transform:translateY(${offset}px)"><div class="ntf-wpad"></div>${items
    .map((x, i) => `<div class="ntf-witem${i === init ? " on" : ""}" data-i="${i}">${esc(x)}</div>`)
    .join("")}<div class="ntf-wpad"></div></div></div>`;
}

/** 日期滚轮弹层：节日只有月/日两列，其余有年/月/日三列。 */
function dateWheelSheet(): string {
  const rec = draft;
  if (!rec) return "";
  const isBirthday = rec.kind === "birthday";
  // 节日天生无年份；生日可在开关里选"忽略年份"，二者都只显示月/日两列。
  const noYear = rec.kind === "festival" || (isBirthday && pickIgnoreYear);
  const lunar = pickCal === "lunar";
  const mons = lunar ? LMON : SMON;
  const days = lunar ? LDAY : SDAY;
  const igRow = isBirthday
    ? `<div class="ntf-ig-row"><span class="ntf-ig-lb">${t("忽略年份", "Skip year")}</span><span class="ntf-switch${pickIgnoreYear ? " on" : ""}" data-act="wheel-ig" role="switch" aria-checked="${pickIgnoreYear}" aria-label="${t("忽略年份", "Skip year")}"><i></i></span></div>`
    : "";
  return `<div class="ntf-ov-mask" data-act="wheel-close"></div>
  <div class="ntf-wheel-sheet">
    <div class="ntf-wheel-head">
      <span class="ntf-wheel-cancel" data-act="wheel-close">${t("取消", "Cancel")}</span>
      <span class="ntf-cal-switch"><span class="ntf-pill${lunar ? "" : " on"}" data-act="wheel-cal" data-val="solar">${t("公历", "Solar")}</span><span class="ntf-pill${lunar ? " on" : ""}" data-act="wheel-cal" data-val="lunar">${t("农历", "Lunar")}</span></span>
      <span class="ntf-wheel-ok" data-act="wheel-ok">${t("确定", "OK")}</span>
    </div>
    ${igRow}
    <div class="ntf-wheel">
      <div class="ntf-wcols${noYear ? " no-year" : ""}">
        ${noYear ? "" : wheelCol(lunar ? YEARS.map((y) => `${ganZhi(y)}${y}`) : YEARS.map(String), wheelPick.y, "y")}
        ${noYear ? "" : `<span class="ntf-wslash">/</span>`}
        ${wheelCol(mons, wheelPick.m, "m")}
        <span class="ntf-wslash">/</span>
        ${wheelCol(days, wheelPick.d, "d")}
      </div>
      <div class="ntf-wsel"></div>
      <div class="ntf-wfade top"></div><div class="ntf-wfade bot"></div>
    </div>
  </div>`;
}

/** 提醒时间滚轮弹层：时/分两列，位置固定在底部，与日期滚轮同一套拖动机制。 */
function timeWheelSheet(): string {
  return `<div class="ntf-ov-mask" data-act="time-close" style="z-index:31"></div>
  <div class="ntf-wheel-sheet" style="z-index:32">
    <div class="ntf-wheel-head">
      <span class="ntf-wheel-cancel" data-act="time-close">${t("取消", "Cancel")}</span>
      <span class="ntf-wheel-title">${t("提醒时间", "Reminder time")}</span>
      <span class="ntf-wheel-ok" data-act="time-ok">${t("确定", "OK")}</span>
    </div>
    <div class="ntf-wheel">
      <div class="ntf-wcols">
        ${wheelCol(HOURS, wheelPick.h, "h")}
        <span class="ntf-wslash">:</span>
        ${wheelCol(MINS, wheelPick.mi, "mi")}
      </div>
      <div class="ntf-wsel"></div>
      <div class="ntf-wfade top"></div><div class="ntf-wfade bot"></div>
    </div>
  </div>`;
}

/** 节日库弹层：分类切换 + 勾选 + 批量添加。 */
function festLibSheet(): string {
  const items = FEST_LIB[festCat] ?? [];
  return `<div class="ntf-ov-mask" data-act="festlib-close"></div>
  <div class="ntf-fest-sheet">
    <div class="ntf-fest-head"><span class="cancel" data-act="festlib-close">${t("取消", "Cancel")}</span><span class="ttl">${t("批量添加节日", "Add festivals")}</span><span class="save" data-act="festlib-ok">${t("保存", "Save")}</span></div>
    <div class="ntf-fest-tabs">${FEST_CATS.map((c) => `<span class="tab${festCat === c ? " on" : ""}" data-act="festcat" data-val="${esc(c)}">${t(c, c)}</span>`).join("")}</div>
    <div class="ntf-fest-body">${items.map((it) => `<div class="fi" data-act="festcheck" data-val="${esc(it.name)}">
      <span class="nm">${t(it.name, it.en)}</span><span class="dt">${esc(it.display)}</span><span class="chk${festChecked.has(it.name) ? " on" : ""}">${festChecked.has(it.name) ? "✓" : ""}</span>
    </div>`).join("")}</div>
  </div>`;
}

/** 提醒天数选项：不提醒 / 当天 / 提前 1 / 3 / 7 天。 */
const REMIND_OPTS: Array<{ days: number | null; cn: string; en: string }> = [
  { days: null, cn: "不提醒", en: "Off" },
  { days: 0, cn: "当天", en: "Same day" },
  { days: 1, cn: "提前 1 天", en: "1 day before" },
  { days: 3, cn: "提前 3 天", en: "3 days before" },
  { days: 7, cn: "提前 7 天", en: "7 days before" },
];
/** 重复选项。 */
const REPEAT_OPTS: Array<{ id: Rec["repeat"]; cn: string; en: string }> = [
  { id: "yearly", cn: "每年重复", en: "Yearly" },
  { id: "monthly", cn: "每月重复", en: "Monthly" },
  { id: "none", cn: "不重复", en: "Once" },
];

/** 提醒 / 重复的通用底部选项弹层（iOS Action Sheet 风格）。 */
function optionSheet(): string {
  const rec = draft;
  if (!rec || !optOpen) return "";
  const isRemind = optOpen === "remind";
  const opts = isRemind
    ? REMIND_OPTS.map((o) => ({
        val: o.days === null ? "off" : String(o.days),
        label: t(o.cn, o.en),
        on: o.days === null ? !rec.remindOn : rec.remindOn && rec.remindDays === o.days,
      }))
    : REPEAT_OPTS.map((o) => ({ val: o.id, label: t(o.cn, o.en), on: rec.repeat === o.id }));
  const title = isRemind ? t("提醒", "Remind") : t("重复", "Repeat");
  return `<div class="ntf-ov-mask" data-act="opt-close" style="z-index:29"></div>
  <div class="ntf-opt-sheet">
    <div class="ntf-opt-head"><span class="ttl">${title}</span></div>
    <div class="ntf-opt-list">${opts
      .map((o) => `<div class="ntf-opt${o.on ? " on" : ""}" data-act="opt-pick" data-val="${esc(o.val)}"><span>${esc(o.label)}</span>${o.on ? icon("check", 18) : ""}</div>`)
      .join("")}</div>
    <div class="ntf-opt-cancel" data-act="opt-close">${t("取消", "Cancel")}</div>
  </div>`;
}

/** 类型选择底部弹层。背景是未被销毁的真实列表，这里只放遮罩与面板。 */
function kindPickerSheet(): string {
  return `<div class="ntf-ov-mask" data-act="form-close"></div>
  <div class="ntf-picker-sheet">
    <div class="ntf-picker-head"><span class="cancel" data-act="form-close">${t("取消", "Cancel")}</span><span class="ttl">${t("添加倒数纪念日", "Add a day")}</span></div>
    <div class="ntf-kinds">${META.map((m) => `<button class="ntf-kind" data-act="pick" data-val="${m.id}">
      <span class="circ ${m.tone}">${icon(m.icon, 30)}</span><span class="lab">${t(m.zh, m.en)}</span>
    </button>`).join("")}</div>
  </div>`;
}

/** 新建/编辑表单：从底部弹出，iOS 设置列表风格。 */
function renderForm(): void {
  const rec = draft;
  if (!rec) return;
  syncScrollLock();
  // 弹层叠加在真实列表 DOM 之上，不销毁列表：这样背景仍是当前页面真正的列表
  // （手机/PC 样式天然一致，无需复制假列表），上面只盖一层半透明遮罩做分隔。
  // 用固定的 .ntf-layer 容器承载弹层，滚轮交互反复重建时只替换该容器内容。
  // 替换前测量当前弹层高度（Family Drawer 的 previousHeight），首次打开为 0。
  let layer = app.querySelector<HTMLElement>(".ntf-layer");
  const prevHeight = fdMeasure(layer);
  const firstOpen = prevHeight === 0;
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "ntf-layer";
    app.appendChild(layer);
  }
  if (formStage === "picker") {
    layer.innerHTML = `<div class="ntf-root">${kindPickerSheet()}</div>`;
    fdAnimate(layer, prevHeight, firstOpen);
    return;
  }

  const conf = FORM[rec.kind];
  const isNew = !rec.id;
  const lunar = rec.calendar === "lunar";
  const dateText = rec.date ? dateTextOf(rec) : t("未设置", "Not set");
  const repeatLabel = REPEAT_OPTS.find((o) => o.id === rec.repeat)
    ? t(REPEAT_OPTS.find((o) => o.id === rec.repeat)!.cn, REPEAT_OPTS.find((o) => o.id === rec.repeat)!.en)
    : t("不重复", "Once");
  const remindLabel = rec.remindOn
    ? `${rec.remindDays === 0 ? t("当天", "Same day") : t("提前", "") + rec.remindDays + t("天", "")}`
    : t("不提醒", "Off");

  const title = isNew ? t(conf.title, "Add") : t(conf.title.replace("添加", "编辑"), "Edit");
  const libBtn = conf.lib
    ? `<span class="ntf-lib-btn" data-act="festlib">${icon("star", 20)}<span>${t("节日库", "Festivals")}</span></span>`
    : "";
  // 提醒行在「提醒时间」上方；只要开启了提醒（非「不提醒」）就显示提醒时间行。
  // 不再按类型区分：倒计时/纪念日/节日与生日一样都能设置提醒时间。
  const showTime = rec.remindOn;

  layer.innerHTML = `<div class="ntf-root">
    <div class="ntf-ov-mask" data-act="form-close"></div>
    <div class="ntf-form-sheet">
      <div class="ntf-nav"><span class="cancel" data-act="form-cancel">${t("取消", "Cancel")}</span><span class="ttl">${title}</span><span class="save" data-act="save">${t("保存", "Save")}</span></div>
      <div class="ntf-scroll">
        <div class="ntf-list">
          <div class="ntf-name-row"><input class="ntf-name" type="text" value="${esc(rec.title)}" placeholder="${t(conf.namePh, "")}" data-act="title" aria-label="${t("名称", "Name")}" />${libBtn}</div>
          <div class="ntf-row" data-act="wheel-open"><span class="lb">${t(conf.dateLb, "Date")}</span><span class="ntf-seg" role="group" aria-label="${t("历法", "Calendar")}"><span class="ntf-seg-item${lunar ? "" : " on"}" data-act="cal-set" data-val="solar">${t("公历", "Solar")}</span><span class="ntf-seg-item${lunar ? " on" : ""}" data-act="cal-set" data-val="lunar">${t("农历", "Lunar")}</span></span><span class="val${dateText === t("未设置", "Not set") ? " hint" : ""}">${esc(dateText)}</span><span class="arrow">${icon("chevron", 18)}</span></div>
          <div class="ntf-row" data-act="remind-open"><span class="lb">${t("提醒", "Remind")}</span><span class="val">${esc(remindLabel)}</span><span class="arrow">${icon("chevron", 18)}</span></div>
          ${showTime ? `<div class="ntf-row" data-act="time-open"><span class="lb">${t("提醒时间", "Time")}</span><span class="val">${esc(rec.remindTime)}</span><span class="arrow">${icon("chevron", 18)}</span></div>` : ""}
          <div class="ntf-row" data-act="repeat-open"><span class="lb">${t("重复", "Repeat")}</span><span class="val">${esc(repeatLabel)}</span><span class="arrow">${icon("chevron", 18)}</span></div>
          <div class="ntf-row no-arrow"><span class="lb">${t("在待办事项中显示", "Show in to-dos")}</span><span class="ntf-switch${rec.showInTodo ? " on" : ""}" data-act="todo" role="switch" aria-checked="${rec.showInTodo}" aria-label="${t("在待办事项中显示", "Show in to-dos")}"><i></i></span></div>
        </div>
      </div>
    </div>
    ${dateOpen ? dateWheelSheet() : ""}
    ${timeOpen ? timeWheelSheet() : ""}
    ${festLibOpen ? festLibSheet() : ""}
    ${optOpen ? optionSheet() : ""}
  </div>`;

  // 渲染后把滚轮列滚到初始选中位置并高亮（rAF 延后，等 WebView 布局完成后再滚动）。
  if (dateOpen || timeOpen) syncWheels();
  // Family Drawer 式过渡：高度平滑伸缩 + 内容按高度差淡入缩放。
  fdAnimate(layer, prevHeight, firstOpen);
}

/** 只更新高亮，不回写状态。 */
function highlightWheel(col: HTMLElement, idx: number): void {
  const items = Array.from(col.querySelectorAll<HTMLElement>(".ntf-witem"));
  items.forEach((it, i) => it.classList.toggle("on", i === idx));
}

/** 把某列轨道平移到指定索引（transform），并同步高亮。 */
function setWheelOffset(col: HTMLElement, idx: number, animate: boolean): void {
  const track = col.querySelector<HTMLElement>(".ntf-wtrack");
  if (!track) return;
  track.style.transition = animate ? "transform 0.16s ease-out" : "none";
  track.style.transform = `translateY(${-idx * WHEEL_H}px)`;
  highlightWheel(col, idx);
}

/** 一次性把三列定位到 wheelPick 指定的索引。 */
function syncWheels(): void {
  for (const col of Array.from(app.querySelectorAll<HTMLElement>(".ntf-wcol"))) {
    const key = col.dataset.key as keyof typeof wheelPick | undefined;
    const items = col.querySelectorAll<HTMLElement>(".ntf-witem").length;
    const idx = key ? wheelPick[key] : Number(col.dataset.init ?? "0");
    setWheelOffset(col, Math.max(0, Math.min(items - 1, idx)), false);
  }
}

/** 从当前位移反算最接近的索引，并夹在合法范围。 */
function wheelIndexFromOffset(col: HTMLElement, offset: number): number {
  const count = col.querySelectorAll<HTMLElement>(".ntf-witem").length;
  return Math.max(0, Math.min(count - 1, Math.round(-offset / WHEEL_H)));
}

/* ---------- data actions ---------- */

async function commit(rec: Rec): Promise<void> {
  const taskId = await syncTask(rec, today(), settings.startDays, settings.showCount);
  const saved: Rec = { ...rec };
  if (taskId) saved.taskId = taskId;
  else delete saved.taskId;

  const index = records.findIndex((r) => r.id === saved.id);
  if (index >= 0) records[index] = saved;
  else records.push(saved);

  await saveRecordsAndPublish(records);
}

/**
 * 待办开关即时生效：立刻把已存记录对应的日历任务建好或删掉，并持久化 taskId / showInTodo。
 * 新建草稿还没有 id 和名称，无从建任务，等点保存时由 commit 统一处理。
 * 用序号防止快速来回切换时旧的异步结果覆盖新状态。
 */
let todoSyncGen = 0;
function syncTodoImmediately(rec: Rec): void {
  if (!rec.id) return;
  const gen = ++todoSyncGen;
  const want = rec.showInTodo;
  void (async () => {
    try {
      const taskId = await syncTask(rec, today(), settings.startDays, settings.showCount);
      // 期间又被切换过，丢弃过期结果。
      if (gen !== todoSyncGen || want !== rec.showInTodo) return;
      const idx = records.findIndex((r) => r.id === rec.id);
      if (idx < 0) return;
      const stored = records[idx];
      stored.showInTodo = want;
      if (taskId) stored.taskId = taskId;
      else delete stored.taskId;
      // 同步草稿上回写的 taskId，供随后保存沿用。
      if (taskId) rec.taskId = taskId;
      else delete rec.taskId;
      await saveRecords(records);
    } catch (error) {
      console.error("[anniversaries] todo toggle sync failed:", error);
    }
  })();
}

async function handleSave(): Promise<void> {
  const rec = draft;
  if (!rec) return;

  if (!rec.title.trim()) {
    await nt.ui.toast(t("请先填写名称", "Give it a name first"));
    return;
  }

  if (!rec.id) rec.id = nt.id();
  rec.title = rec.title.trim();

  try {
    await commit(rec);
  } catch (error) {
    console.error("[anniversaries] save failed:", error);
    await nt.ui.toast(t("保存失败，请重试", "Could not save, try again"));
    return;
  }

  currentId = rec.id;
  draft = null;
  countingUp = false;
  dateOpen = false;
  festLibOpen = false;
  formStage = "picker";
  formSkipPicker = false;
  // 保存后回列表并展开刚保存的这一条。
  expandedId = rec.id;
  view = "list";
  render();
}

/** 节日库勾选的节日批量创建为节日记录。 */
async function handleFestlibAdd(): Promise<void> {
  const all = FEST_LIB[festCat] ?? [];
  const picked = all.filter((it) => festChecked.has(it.name));
  for (const it of picked) {
    const rec = newDraft();
    rec.title = zh() ? it.name : it.en;
    rec.kind = "festival";
    rec.repeat = "yearly";
    rec.calendar = it.lunar ? "lunar" : "solar";
    const year = today().getFullYear();
    if (it.lunar) {
      rec.lunarMonth = it.month;
      rec.lunarDay = it.day;
      const found = nextLunar(it.month, it.day, new Date(year, 0, 1, 12));
      rec.date = found ?? ymd(today());
    } else if (it.easter) {
      // 复活节：按当年算法算，逐年准确。
      rec.date = easterOf(year);
    } else if (it.nthWeek) {
      // 浮动节日：当年第 n 个星期几。
      rec.date = nthWeekdayOf(year, it.month, it.nthWeek.weekday, it.nthWeek.nth);
    } else {
      rec.date = `${year}-${pad2(it.month)}-${pad2(it.day)}`;
    }
    rec.id = nt.id();
    try {
      await commit(rec);
    } catch (error) {
      console.error("[anniversaries] festival add failed:", error);
    }
  }
  festChecked.clear();
  festLibOpen = false;
  dateOpen = false;
  draft = null;
  formStage = "picker";
  view = "list";
  render();
}

/** 删除确认弹窗打开中；同时参与滚动锁与 Escape 处理。 */
let confirmOpen = false;
let confirmResolve: ((ok: boolean) => void) | null = null;

function syncScrollLock(): void {
  const locked = view === "form" || view === "settings" || confirmOpen;
  document.documentElement.classList.toggle("nta-scroll-locked", locked);
}

/** 插件内删除确认：0.95→1 放大 180ms，避免宿主对话框动效过长。 */
function confirmDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    confirmOpen = true;
    confirmResolve = resolve;
    syncScrollLock();
    let layer = app.querySelector<HTMLElement>(".nta-confirm-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "nta-confirm-layer";
      app.appendChild(layer);
    }
    layer.innerHTML = `<div class="nta-confirm-mask" aria-hidden="true"></div>
      <div class="nta-confirm-card" role="alertdialog" aria-modal="true">
        <p class="nta-confirm-msg">${message}</p>
        <div class="nta-confirm-actions">
          <span class="nta-confirm-cancel" data-act="confirm-cancel">${t("取消", "Cancel")}</span>
          <span class="nta-confirm-ok" data-act="confirm-ok">${t("删除", "Delete")}</span>
        </div>
      </div>`;
  });
}

function closeConfirm(ok: boolean): void {
  if (!confirmOpen) return;
  confirmOpen = false;
  app.querySelector(".nta-confirm-layer")?.remove();
  syncScrollLock();
  const r = confirmResolve;
  confirmResolve = null;
  r?.(ok);
}

/** 弹层打开时，阻断非弹层区域的 wheel/touchmove 向宿主外层列表传导。 */
const SCROLLABLE_IN_OVERLAY = ".ntf-scroll, .ntf-fest-body, .ntf-wcol, .nts-page";
const blockOutsideScroll = (event: Event): void => {
  if (!document.documentElement.classList.contains("nta-scroll-locked")) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest(SCROLLABLE_IN_OVERLAY)) return;
  event.preventDefault();
};
window.addEventListener("wheel", blockOutsideScroll, { passive: false });
window.addEventListener("touchmove", blockOutsideScroll, { passive: false });

async function handleRemove(): Promise<void> {
  const rec = records.find((r) => r.id === currentId);
  if (!rec) return;

  const ok = await confirmDelete(
    t("删除这条纪念日？日历上对应的事项也会一并删除。", "Delete this day? Its task on the calendar goes too."),
  );
  if (!ok) return;

  await removeTask(rec);
  records = records.filter((r) => r.id !== rec.id);
  await saveRecordsAndPublish(records);

  currentId = null;
  expandedId = null;
  view = "list";
  render();
}

function render(): void {
  syncScrollLock();
  // 离开底部弹层时，把旧弹层挂回新页面上方播底部退场动画（对应 AnimatePresence exit），
  // 避免直接消失；页面内容已同步更新，退场不阻塞业务。
  const exitingLayer = view !== "form" ? app.querySelector<HTMLElement>(".ntf-layer") : null;
  if (view === "list") renderList();
  else if (view === "detail") renderDetail();
  else if (view === "settings") {
    renderSettings();
    const page = app.querySelector<HTMLElement>(".nts-page");
    if (page) fdViewIn(page);
  } else renderForm();
  if (exitingLayer) {
    app.appendChild(exitingLayer);
    fdExit(exitingLayer, () => exitingLayer.remove());
  }
}

// 与 Vaul / Family Drawer 一致：Escape 逐层关闭当前弹层（先子弹层，后主弹层）。
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (confirmOpen) {
    event.preventDefault();
    closeConfirm(false);
    return;
  }
  if (view === "settings" && widgetGuideOpen) {
    event.preventDefault();
    widgetGuideOpen = false;
    renderSettings();
    return;
  }
  if (view !== "form") return;
  const closeActs = ["opt-close", "time-close", "wheel-close", "festlib-close", "form-cancel", "form-close"];
  for (const act of closeActs) {
    const target = app.querySelector<HTMLElement>(`[data-act="${act}"]`);
    if (target) {
      event.preventDefault();
      target.click();
      return;
    }
  }
});

/* ---------- events ---------- */

app.addEventListener("click", (event) => {
  // 刚拖动结束时浏览器补发的 click 不处理，避免吸附后又跳到被点中的项。
  if (wheelDragEndAt && Date.now() - wheelDragEndAt < 250) return;
  // 点击滚轮项：直接把该项吸附到中心并写入 wheelPick（点选仍可用，拖动是主要方式）。
  const witem = (event.target as HTMLElement).closest<HTMLElement>(".ntf-witem");
  if (witem) {
    const col = witem.closest<HTMLElement>(".ntf-wcol");
    if (col) {
      const idx = Number(witem.dataset.i ?? "0");
      const key = col.dataset.key as keyof typeof wheelPick | undefined;
      if (key) wheelPick[key] = idx;
      setWheelOffset(col, idx, true);
    }
    return;
  }
  const el = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el) return;

  const act = el.dataset.act ?? "";
  const val = el.dataset.val ?? "";

  if (act === "confirm-cancel" || act === "confirm-ok") {
    closeConfirm(act === "confirm-ok");
    return;
  }
  if (confirmOpen) return;

  if (act === "filter-toggle") {
    filterOpen = !filterOpen;
    renderList();
    return;
  }
  // 设置：齿轮进入；返回时保存并把新天数应用到所有日程；步进器只改草稿做局部更新。
  if (act === "settings-open") {
    settingsDraft = { ...settings };
    widgetGuideOpen = false;
    filterOpen = false;
    view = "settings";
    render();
    return;
  }
  if (act === "settings-back") {
    const taskChanged = settingsDraft.startDays !== settings.startDays || settingsDraft.showCount !== settings.showCount;
    const widgetChanged =
      settingsDraft.widgetPinned !== settings.widgetPinned ||
      settingsDraft.widgetEnabled !== settings.widgetEnabled ||
      settingsDraft.widgetCount !== settings.widgetCount;
    widgetGuideOpen = false;
    view = "list";
    render();
    if (taskChanged) {
      void applySettings().then(() => {
        void nt.ui.toast(t("已更新所有日程", "Updated all tasks"));
      });
    } else if (widgetChanged) {
      void applyWidgetSettings().then(() => {
        void nt.ui.toast(t("已更新小组件", "Updated widget"));
      });
    }
    return;
  }
  if (act === "start-minus" || act === "start-plus") {
    const next = Math.max(0, Math.min(30, settingsDraft.startDays + (act === "start-plus" ? 1 : -1)));
    if (next === settingsDraft.startDays) return;
    settingsDraft.startDays = next;
    renderSettings();
    // 宿主设置对话框里没有"返回"按钮来触发保存，调整为即时保存并应用到全部日程。
    if (nt.context.place === "settings") {
      void applySettings().then(() => {
        void nt.ui.toast(t("已更新所有日程的开始时间", "Updated all task start dates"));
      });
    }
    return;
  }
  if (act === "show-count") {
    settingsDraft.showCount = !settingsDraft.showCount;
    renderSettings();
    // 对话框模式即时保存并把新标题应用到全部日程。
    if (nt.context.place === "settings") {
      void applySettings().then(() => {
        void nt.ui.toast(t("已更新所有日程标题", "Updated all task titles"));
      });
    }
    return;
  }
  if (act === "widget-enabled") {
    const on = !settingsDraft.widgetEnabled;
    settingsDraft.widgetEnabled = on;
    // 打开时顺手弹出添加步骤：开启后卡片才会发布，桌面小组件的候选里才选得到「纪念日」。
    widgetGuideOpen = on;
    renderSettings();
    // 宿主设置对话框里没有「返回」来保存，改动即时落盘并发布 / 撤下卡片。
    if (nt.context.place === "settings") {
      void applyWidgetSettings().then(() => {
        void nt.ui.toast(on ? t("已开启桌面小组件", "Widget turned on") : t("已关闭桌面小组件", "Widget turned off"));
      });
    }
    return;
  }
  if (act === "widget-guide-close") {
    widgetGuideOpen = false;
    renderSettings();
    return;
  }
  if (act === "widget-pinned") {
    settingsDraft.widgetPinned = !settingsDraft.widgetPinned;
    renderSettings();
    if (nt.context.place === "settings") {
      void applyWidgetSettings().then(() => {
        void nt.ui.toast(t("已更新小组件", "Updated widget"));
      });
    }
    return;
  }
  if (act === "widget-count") {
    const count = Number(val);
    if (count !== 1 && count !== 2 && count !== 3) return;
    if (count === settingsDraft.widgetCount) return;
    settingsDraft.widgetCount = count;
    renderSettings();
    // 宿主设置对话框里没有「返回」来保存，改动即时落盘并重发卡片。
    if (nt.context.place === "settings") {
      void applyWidgetSettings().then(() => {
        void nt.ui.toast(t("已更新小组件", "Updated widget"));
      });
    }
    return;
  }
  if (act === "more") {
    moreOpen = !moreOpen;
    renderDetail();
    return;
  }
  if (act === "filter") {
    filter = val ? (val as Rec["kind"]) : null;
    filterOpen = false;
    expandedId = null;
    renderList();
    return;
  }
  if (act === "open") {
    // 堆叠卡片手风琴：切换该行下方小框，不整块重绘以保留 CSS 过渡。
    const id = el.dataset.id ?? null;
    expandedId = expandedId === id ? null : id;
    filterOpen = false;
    app.querySelectorAll<HTMLElement>(".nta-item").forEach((item) => {
      const on = item.dataset.id === expandedId;
      item.classList.toggle("active", on);
      item.querySelector<HTMLElement>(".nta-row")?.setAttribute("aria-expanded", String(on));
      item.querySelector<HTMLElement>(".nta-space")?.setAttribute("aria-hidden", String(!on));
    });
    return;
  }
  if (act === "new") {
    draft = newDraft();
    currentId = null;
    filterOpen = false;
    formIsNew = true;
    dateOpen = false;
    timeOpen = false;
    festLibOpen = false;
    optOpen = null;
    // 已切到某个分类时，点击加号直接新建该类型（套用其默认重复/历法），跳过类型选择弹层；
    // 「全部」下仍保留类型选择。
    formSkipPicker = filter !== null;
    if (filter) {
      const conf = FORM[filter];
      draft.kind = filter;
      draft.repeat = conf.repeat;
      draft.calendar = "solar";
      delete draft.lunarMonth;
      delete draft.lunarDay;
      pickCal = "solar";
      formStage = "form";
    } else {
      formStage = "picker";
    }
    view = "form";
    render();
    return;
  }
  if (act === "back") {
    moreOpen = false;
    view = "list";
    render();
    return;
  }
  if (act === "cancel") {
    // 编辑取消后回到列表，并保持该条展开。
    draft = null;
    expandedId = currentId;
    view = "list";
    render();
    return;
  }
  if (act === "flip") {
    const id = el.dataset.id ?? currentId;
    const rec = id ? records.find((r) => r.id === id) : null;
    if (rec) {
      // 方向写回记录并落盘：编辑日期后保存、重进插件都保持「还有 / 已经」的选择。
      if (rec.countUp) delete rec.countUp;
      else rec.countUp = true;
      void saveRecordsAndPublish(records);
      // 列表行与展开小框就地同步（含置顶状态），不重建整个小框。
      syncItemState(rec);
      animateFlipNumber(rec.id);
    } else {
      countingUp = !countingUp;
      renderDetail();
      animateFlipNumber();
    }
    return;
  }
  if (act === "pin") {
    const rec = records.find((r) => r.id === (el.dataset.id ?? ""));
    if (!rec || pinAnimating) return;
    rec.pinned = !rec.pinned;
    void saveRecordsAndPublish(records);
    if (!fdReduced()) {
      // 置顶与取消置顶用同一组三段动画：收起 → 移动到新位置 → 再展开。
      void animatePinReorder(rec);
    } else {
      renderList();
    }
    return;
  }
  if (act === "edit") {
    const id = el.dataset.id ?? currentId;
    const rec = records.find((r) => r.id === id);
    if (rec) {
      currentId = rec.id;
      draft = { ...rec };
      formStage = "form";
      formIsNew = false;
      formSkipPicker = false;
      dateOpen = false;
      festLibOpen = false;
      optOpen = null;
          pickCal = rec.calendar;
      view = "form";
      render();
    }
    return;
  }
  if (act === "remove") {
    const id = el.dataset.id;
    if (id) currentId = id;
    void handleRemove();
    return;
  }
  if (act === "save") {
    void handleSave();
    return;
  }

  const rec = draft;
  if (!rec) return;

  // 关闭整个弹层（遮罩 / 类型选择取消）回到列表。
  if (act === "form-close") {
    draft = null;
    dateOpen = false;
    timeOpen = false;
    festLibOpen = false;
    formStage = "picker";
    formSkipPicker = false;
    view = "list";
    render();
    return;
  }
  // 表单取消：从类型选择进入的新建回类型选择；直接新建或编辑则回列表（编辑保持该条展开）。
  if (act === "form-cancel") {
    dateOpen = false;
    timeOpen = false;
    festLibOpen = false;
    if (formIsNew && !formSkipPicker) {
      formStage = "picker";
      renderForm();
    } else {
      draft = null;
      expandedId = formIsNew ? null : currentId;
      formSkipPicker = false;
      view = "list";
      render();
    }
    return;
  }
  // 选类型：套用该类型的默认重复/历法，进入表单阶段。
  if (act === "pick") {
    formSkipPicker = false;
    const kind = val as Rec["kind"];
    const conf = FORM[kind];
    rec.kind = kind;
    rec.repeat = conf.repeat;
    rec.calendar = "solar";
    delete rec.lunarMonth;
    delete rec.lunarDay;
    pickCal = "solar";
    formStage = "form";
    formIsNew = true;
    renderForm();
    return;
  }
  // 公历/农历分段切换：直接改历法并换算日期文本（不打开滚轮）。
  if (act === "cal-set") {
    const want = val === "lunar" ? "lunar" : "solar";
    if (want === "lunar") {
      const parts = toLunar(rec.date);
      rec.lunarMonth = parts?.month;
      rec.lunarDay = parts?.day;
      if (parts) rec.calendar = "lunar";
      else void nt.ui.toast(t("该日期无法转农历", "Cannot convert to lunar"));
    } else {
      rec.calendar = "solar";
      delete rec.lunarMonth;
      delete rec.lunarDay;
    }
    pickCal = rec.calendar;
    renderForm();
    return;
  }
  // 打开日期滚轮（点日期行其余区域；点分段控件由上面的 cal-set 处理）。
  if (act === "wheel-open") {
    dateOpen = true;
    timeOpen = false;
    pickCal = rec.calendar;
    pickIgnoreYear = rec.kind === "birthday" && rec.ignoreYear === true;
    wheelPick = wheelInit();
    optOpen = null;
    renderForm();
    return;
  }
  if (act === "wheel-close") {
    dateOpen = false;
    renderForm();
    return;
  }
  if (act === "wheel-cal") {
    const nextCal = val === "lunar" ? "lunar" : "solar";
    // 保持"同一天"换算：农历 2025 腊月廿五 -> 公历 2026-02-12，反之亦然。
    convertWheelCalendar(nextCal);
    pickCal = nextCal;
    // 弹层带 animation:none 直接切换，与 wheel-ig 的处理一致。
    renderForm();
    return;
  }
  // 忽略年份开关（仅生日弹层里出现）：只做局部更新，避免整页重建导致弹层动画重播。
  if (act === "wheel-ig") {
    pickIgnoreYear = !pickIgnoreYear;
    renderForm();
    return;
  }
  if (act === "wheel-ok") {
    const lunar = pickCal === "lunar";
    const isBirthday = rec.kind === "birthday";
    const noYear = rec.kind === "festival" || (isBirthday && pickIgnoreYear);
    // 忽略年份时用今年做占位年份：倒计时/日程只按"月日+当前年"算，占位年不影响结果。
    const year = noYear ? today().getFullYear() : YEARS[wheelPick.y] ?? today().getFullYear();
    if (isBirthday) rec.ignoreYear = pickIgnoreYear;
    const mIdx = wheelPick.m;
    const dIdx = wheelPick.d;

    rec.calendar = pickCal;
    if (lunar) {
      rec.lunarMonth = mIdx + 1;
      rec.lunarDay = dIdx + 1;
      const found = noYear
        ? nextLunar(rec.lunarMonth, rec.lunarDay, today())
        : lunarToSolar(year, rec.lunarMonth, rec.lunarDay);
      rec.date = found ?? ymd(today());
    } else {
      const month = mIdx + 1;
      const day = dIdx + 1;
      const last = new Date(year, month, 0).getDate();
      rec.date = `${year}-${pad2(month)}-${pad2(Math.min(day, last))}`;
      delete rec.lunarMonth;
      delete rec.lunarDay;
    }
    dateOpen = false;
    renderForm();
    return;
  }
  // 提醒时间：点整行直接弹出底部时/分滚轮（原生 time picker 在桌面 WebView 里会弹到左下角，位置不受控）。
  if (act === "time-open") {
    const [hh, mm] = (rec.remindTime || "09:00").split(":").map(Number);
    wheelPick.h = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
    wheelPick.mi = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));
    timeOpen = true;
    dateOpen = false;
    optOpen = null;
    festLibOpen = false;
    renderForm();
    return;
  }
  if (act === "time-close") {
    timeOpen = false;
    renderForm();
    return;
  }
  if (act === "time-ok") {
    rec.remindTime = `${HOURS[wheelPick.h]}:${MINS[wheelPick.mi]}`;
    timeOpen = false;
    renderForm();
    return;
  }
  // 提醒 / 重复：打开底部选项弹层（不再循环切换）。
  if (act === "remind-open" || act === "repeat-open") {
    optOpen = act === "remind-open" ? "remind" : "repeat";
    dateOpen = false;
    timeOpen = false;
    festLibOpen = false;
    renderForm();
    return;
  }
  if (act === "opt-close") {
    optOpen = null;
    renderForm();
    return;
  }
  if (act === "opt-pick") {
    if (optOpen === "remind") {
      if (val === "off") {
        rec.remindOn = false;
      } else {
        rec.remindOn = true;
        rec.remindDays = Number(val);
      }
    } else if (optOpen === "repeat") {
      rec.repeat = val as Rec["repeat"];
    }
    optOpen = null;
    renderForm();
    return;
  }
  if (act === "todo") {
    // 开关做局部 DOM 更新（避免整页重建导致动画重播），并即时同步日历任务。
    rec.showInTodo = !rec.showInTodo;
    el.classList.toggle("on", rec.showInTodo);
    el.setAttribute("aria-checked", String(rec.showInTodo));
    syncTodoImmediately(rec);
    return;
  }
  // 节日库。
  if (act === "festlib") {
    festLibOpen = true;
    dateOpen = false;
    timeOpen = false;
    optOpen = null;
    renderForm();
    return;
  }
  if (act === "festlib-close") {
    festLibOpen = false;
    renderForm();
    return;
  }
  if (act === "festcat") {
    festCat = val;
    renderForm();
    return;
  }
  if (act === "festcheck") {
    if (festChecked.has(val)) festChecked.delete(val);
    else festChecked.add(val);
    renderForm();
    return;
  }
  if (act === "festlib-ok") {
    void handleFestlibAdd();
    return;
  }
});

/** Close an open dropdown / overflow menu when the tap lands outside it. */
document.addEventListener("click", (event) => {
  const el = event.target as HTMLElement;
  if (filterOpen && !el.closest(".filterbar")) {
    filterOpen = false;
    renderList();
  }
  if (moreOpen && !el.closest(".more-wrap")) {
    moreOpen = false;
    renderDetail();
  }
});

app.addEventListener("input", (event) => {
  const rec = draft;
  if (!rec) return;
  const el = event.target as HTMLInputElement;
  const act = el.dataset.act;

  if (act === "title") rec.title = el.value;
});

/* ---------- 自绘转轮：指针拖动 + 吸附（原生 overflow 滚动在 iframe 里失效） ---------- */

/** 拖动结束后短时间内抑制 click，避免吸附后又触发一次点选。 */
let wheelDragEndAt = 0;

app.addEventListener("pointerdown", (event) => {
  if (!dateOpen && !timeOpen) return;
  const col = (event.target as HTMLElement).closest<HTMLElement>(".ntf-wcol");
  if (!col) return;
  const track = col.querySelector<HTMLElement>(".ntf-wtrack");
  const key = col.dataset.key as keyof typeof wheelPick | undefined;
  if (!track || !key) return;
  const offset = -wheelPick[key] * WHEEL_H;
  wheelDrag = {
    col,
    track,
    key,
    startY: event.clientY,
    startOffset: offset,
    moved: false,
    pointerId: event.pointerId,
  };
  try { col.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  event.preventDefault();
});

app.addEventListener("pointermove", (event) => {
  const drag = wheelDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dy = event.clientY - drag.startY;
  if (Math.abs(dy) > 3) drag.moved = true;
  const count = drag.col.querySelectorAll<HTMLElement>(".ntf-witem").length;
  const min = -(count - 1) * WHEEL_H;
  let offset = Math.max(min, Math.min(0, drag.startOffset + dy));
  drag.track.style.transition = "none";
  drag.track.style.transform = `translateY(${offset}px)`;
  // 实时高亮中心项，让「转到中间即选中」有即时反馈。
  highlightWheel(drag.col, Math.max(0, Math.min(count - 1, Math.round(-offset / WHEEL_H))));
  event.preventDefault();
});

function endWheelDrag(event: PointerEvent): void {
  const drag = wheelDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  wheelDrag = null;
  try { drag.col.releasePointerCapture(drag.pointerId); } catch { /* ignore */ }
  // 读当前 transform 的位移，吸附到最近项。
  const m = /translateY\((-?\d+(?:\.\d+)?)px\)/.exec(drag.track.style.transform);
  const offset = m ? Number(m[1]) : drag.startOffset;
  const idx = wheelIndexFromOffset(drag.col, offset);
  wheelPick[drag.key] = idx;
  setWheelOffset(drag.col, idx, true);
  if (drag.moved) wheelDragEndAt = Date.now();
}

app.addEventListener("pointerup", endWheelDrag);
app.addEventListener("pointercancel", endWheelDrag);

/** 置顶/取消置顶共用的三段动画：收起当前展开小框 → FLIP 移动到新位置 → 重新展开小框。 */
async function animatePinReorder(rec: Rec): Promise<void> {
  pinAnimating = true;
  const id = rec.id;
  const itemOf = (): HTMLElement | null =>
    app.querySelector<HTMLElement>(`.nta-item[data-id="${CSS.escape(id)}"]`);
  const setOpen = (open: boolean): void => {
    if (open) expandedId = id;
    else if (expandedId === id) expandedId = null;
    const item = itemOf();
    if (!item) return;
    item.classList.toggle("active", open);
    item.querySelector<HTMLElement>(".nta-row")?.setAttribute("aria-expanded", String(open));
    item.querySelector<HTMLElement>(".nta-space")?.setAttribute("aria-hidden", String(!open));
  };
  const finish = (): void => {
    if (records.some((r) => r.id === id)) setOpen(true);
    pinAnimating = false;
  };

  // 1. 关闭这个窗口，等收起过渡基本完成（.nta-space 0.48s 缓出，约 340ms 已接近 0）
  setOpen(false);
  await new Promise<void>((r) => window.setTimeout(r, 340));
  if (!records.some((r) => r.id === id)) { pinAnimating = false; return; }

  // 2. 记录收起后的位置，按新的置顶顺序重排，再做 FLIP 位移
  const before = new Map<string, DOMRect>();
  app.querySelectorAll<HTMLElement>(".nta-item").forEach((el) => {
    if (el.dataset.id) before.set(el.dataset.id, el.getBoundingClientRect());
  });
  renderList();
  if (rec.pinned) {
    // 置顶时回到列表顶部，让卡片 visibly 升到最上方
    window.scrollTo({ top: 0, behavior: "auto" });
  } else {
    // 取消置顶时尽量保持当前视口，若目标位置超出可视区则最小幅度滚回可见
    const target = itemOf()?.getBoundingClientRect();
    if (target && (target.top < 64 || target.bottom > window.innerHeight - 16)) {
      window.scrollBy({ top: target.top - 74, behavior: "auto" });
    }
  }
  syncListFade(true);

  const after = new Map<string, DOMRect>();
  app.querySelectorAll<HTMLElement>(".nta-item").forEach((el) => {
    if (el.dataset.id) after.set(el.dataset.id, el.getBoundingClientRect());
  });

  const movers: Array<Promise<void>> = [];
  before.forEach((oldRect, key) => {
    const newRect = after.get(key);
    const el = app.querySelector<HTMLElement>(`.nta-item[data-id="${CSS.escape(key)}"]`);
    if (!newRect || !el) return;
    const dy = oldRect.top - newRect.top;
    if (Math.abs(dy) < 1) return;
    el.classList.add("nta-flipping");
    el.style.transform = `translateY(${dy.toFixed(2)}px) scale(.91)`;
    movers.push(new Promise<void>((resolve) => {
      animate(el, {
        translateY: [dy, 0],
        scale: [0.91, 0.91],
        duration: 420,
        ease: "outCubic",
        onComplete: () => {
          el.style.transform = "";
          el.classList.remove("nta-flipping");
          resolve();
        },
      });
    }));
  });
  if (movers.length) await Promise.all(movers);
  // 3. 卡片移动到新位置后再展开小框
  finish();
}

/* ---------- 顶部菜单遮挡渐隐 + 上下边界轻量弹簧回弹 ---------- */

/** 列表向上滚动时，顶部菜单中点以上完全不可见，中点→下沿渐隐。
    渐隐区间用 .rows 自身坐标表示，随滚动实时更新，因此视觉上固定在吸顶菜单处。
    值按整数像素写入且只在变化时更新，避免每帧触发整列 mask 重绘。 */
let lastFade = "";
function syncListFade(force = false): void {
  const rows = app.querySelector<HTMLElement>(".rows");
  const bar = app.querySelector<HTMLElement>(".filterbar");
  if (!rows || !bar) return;
  const rb = rows.getBoundingClientRect();
  const bb = bar.getBoundingClientRect();
  const start = Math.max(0, Math.round(bb.top + bb.height * 0.5 - rb.top));
  const end = Math.max(start + 1, Math.round(bb.bottom - rb.top));
  const key = `${start}|${end}`;
  if (!force && key === lastFade) return;
  lastFade = key;
  // 直接写 maskImage 而非 CSS 自定义属性：自定义属性会向下继承、令整棵列表子树每帧重算样式，
  // 直接写元素自身样式只失效 .rows 一个节点，滚动时明显更轻。
  const mask = `linear-gradient(to bottom, transparent ${start}px, currentColor ${end}px)`;
  rows.style.webkitMaskImage = mask;
  rows.style.maskImage = mask;
}

/** 主页列表到顶/到底的轻量弹簧回弹（纯动效反馈，不接管原生滚动）。
    已移除普通滚动的阻尼滞后：原生滚动保持跟手且更轻；吸顶菜单 .filterbar 全程锁死，
    拉伸只作用于 .rows，到顶幅度与回弹过冲均收小，仅保留轻微手感。 */
function setupListMotion(): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let fadeRaf = 0;
  const scheduleFade = (): void => {
    if (fadeRaf) return;
    fadeRaf = window.requestAnimationFrame(() => { fadeRaf = 0; syncListFade(); });
  };
  window.addEventListener("scroll", scheduleFade, { passive: true });
  window.addEventListener("resize", scheduleFade);
  syncListFade(true);
  if (reduced) return;

  const listActive = (): boolean => view === "list" && !confirmOpen && !app.querySelector(".ntf-layer");
  const rowsEl = (): HTMLElement | null => app.querySelector<HTMLElement>(".rows");
  const atTop = (): boolean => window.scrollY <= 0;
  const atBottom = (): boolean =>
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;

  let startY = 0;
  let pull = 0;
  let active = false;
  let springing = false;
  let wheelTimer = 0;

  // 所有位移只落在 .rows；顶部吸顶栏不接触 transform，写前比对避免重复样式重算。
  const writeRows = (): void => {
    if (springing) return;
    const el = rowsEl();
    if (!el) return;
    const next = Math.abs(pull) > 0.08 ? `translateY(${pull.toFixed(2)}px)` : "";
    if (el.style.transform !== next) el.style.transform = next;
  };
  const springBack = (): void => {
    const from = pull;
    pull = 0;
    active = false;
    if (springing) return;
    const el = rowsEl();
    if (el && Math.abs(from) > 0.5) {
      springing = true;
      animate(el, {
        translateY: [from, 0],
        duration: 260,
        // 周期 1.4 时过冲仅约 2%，配合 12px 上限的拉伸，只留极轻微的回弹手感
        ease: "outElastic(1, 1.4)",
        onComplete: () => {
          springing = false;
          el.style.transform = "";
          syncListFade(true);
        },
      });
    } else {
      writeRows();
    }
  };

  window.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1 || (!atTop() && !atBottom()) || !listActive()) return;
    startY = e.touches[0].clientY;
    active = true;
    pull = 0;
  }, { passive: true });
  window.addEventListener("touchmove", (e) => {
    if (!active || !listActive() || (!atTop() && !atBottom())) return;
    const dy = e.touches[0].clientY - startY;
    if (atTop() && dy <= 0) {
      if (pull) { pull = 0; writeRows(); }
      return;
    }
    if (atBottom() && dy >= 0) {
      if (pull) { pull = 0; writeRows(); }
      return;
    }
    if (Math.abs(dy) < 8) return;
    e.preventDefault();
    const d = Math.abs(dy);
    // 到顶最多拉伸 12px、到底 8px，弹性回弹过冲不到 0.3px
    pull = atTop()
      ? Math.min(12, 12 * (1 - Math.exp(-d / 140)))
      : -Math.min(8, 8 * (1 - Math.exp(-d / 140)));
    writeRows();
  }, { passive: false });
  window.addEventListener("touchend", springBack);
  window.addEventListener("touchcancel", springBack);

  // 桌面端：滚到顶/到底后继续滚轮，给同样的一次轻量回弹。
  window.addEventListener("wheel", (e) => {
    if (!listActive()) return;
    if (atTop() && e.deltaY < 0) pull = Math.max(pull, 6);
    else if (atBottom() && e.deltaY > 0) pull = Math.min(pull, -4);
    else return;
    writeRows();
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(springBack, 60);
  }, { passive: true });
}

/* ---------- start ---------- */

async function main(): Promise<void> {
  // 主题由 --nt-* 变量自动跟随，context 变化只需处理语言切换的重绘。
  let lastLang = nt.context.language;
  nt.on("context", () => {
    const lang = nt.context.language;
    if (lang === lastLang) return;
    lastLang = lang;
    settingsDraft = { ...settings };
    void publishCard();
    render();
  });
  records = await loadRecords();
  settings = await loadSettings();
  settingsDraft = { ...settings };
  // 打开页面时也把小组件卡片按今天重算一次（后台没跑在旧版本的宿主里时也能更新）。
  void publishCard();
  // 宿主在标题旁的设置按钮里加载 settings.html：只显示设置内容，不加载列表。
  if (nt.context.place === "settings") {
    view = "settings";
    syncScrollLock();
    renderSettings();
    return;
  }
  render();
  setupListMotion();
}

void main();
