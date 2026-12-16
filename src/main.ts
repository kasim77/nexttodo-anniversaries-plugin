import "./style.css";
import type { Rec, Settings } from "./model";
import {
  loadRecords,
  loadSettings,
  migrateRootTasks,
  nextDate,
  removeTask,
  saveRecords,
  saveSettings,
  syncTask,
} from "./model";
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

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("no app");
const app: HTMLElement = root;

/* ---------- words ---------- */

const zh = (): boolean => nt.context.language === "zh";
const t = (cn: string, en: string): string => (zh() ? cn : en);

/**
 * 主题同步：
 * - nta-glass：base=glass 时列表卡片用半透明主题色 + backdrop-filter，透出壁纸但模糊。
 * - nta-dark：深色下把底部弹层提亮一档并补上边界，否则弹层和页面都是近黑，分不清。
 * - 玻璃参数优先读宿主注入的变量（--nt-glass-* 等），没有则读 --nt-surface 自带的 alpha，
 *   都没有才回退到 56% / 18px。只切 class 和写 CSS 变量，不重建 DOM，主题切换即时生效。
 */
function applyTheme(): void {
  const theme = nt.context.theme;
  const glass = theme?.base === "glass";
  const root = document.documentElement;
  root.classList.toggle("nta-glass", glass);
  root.classList.toggle("nta-dark", theme?.dark === true);
  if (!glass) return;

  const cs = getComputedStyle(root);
  // 扫描宿主注入的 --nt-* 变量，按关键字找玻璃参数；变量名在不同版本里可能略有差异。
  // 例如 --nt-glass-opacity:56%、--nt-glass-blur:18px 都能识别。
  const readVar = (keywords: string[], kind: "opacity" | "blur"): number => {
    for (let i = 0; i < cs.length; i += 1) {
      const name = cs[i];
      if (!name.startsWith("--nt-")) continue;
      const lower = name.toLowerCase();
      if (!keywords.some((key) => lower.includes(key))) continue;
      const raw = cs.getPropertyValue(name).trim();
      const num = Number.parseFloat(raw);
      if (!Number.isFinite(num) || num <= 0) continue;
      if (kind === "opacity") return raw.endsWith("%") || num > 1 ? num / 100 : num;
      return num;
    }
    return Number.NaN;
  };

  // 宿主若把表面色本身设为半透明，探针读到的 alpha 就是系统的卡片不透明度。
  const probe = document.createElement("span");
  probe.style.cssText = "position:fixed;left:-9999px;width:0;height:0;pointer-events:none;background:var(--nt-surface)";
  root.appendChild(probe);
  const computed = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const parts = computed.match(/[\d.]+/g);
  const surfaceAlpha = parts && parts.length >= 4 ? Number(parts[3]) : 1;

  const explicit = readVar(["glass-opacity", "glass-alpha", "card-opacity", "glass-card"], "opacity");
  const blur = readVar(["glass-blur", "blur-radius", "backdrop-blur"], "blur");
  // color-mix 的最终 alpha = 百分比 × 表面色自带 alpha：
  // 表面色已带系统透明度时用 100%（原样保留）；显式玻璃参数则直接用它的值。
  const percent = Number.isFinite(explicit)
    ? Math.min(0.92, Math.max(0.35, explicit))
    : surfaceAlpha < 1 ? 1 : 0.56;

  // 只写百分比，让 CSS 用 color-mix 混主题表面色：颜色始终来自 --nt- 变量，
  // 既跟系统透明度走，也不写死色值（社区 check --strict 会查固定颜色）。
  root.style.setProperty("--nta-glass-percent", `${Math.round(percent * 100)}%`);
  root.style.setProperty("--nta-glass-blur", `${Number.isFinite(blur) ? Math.min(32, blur) : 18}px`);
}

interface KindMeta {
  id: Rec["kind"];
  zh: string;
  en: string;
  icon: string;
  tone: string;
}

const META: KindMeta[] = [
  { id: "countdown", zh: "倒计时", en: "Countdown", tone: "primary", icon: "hourglass" },
  { id: "anniversary", zh: "纪念日", en: "Anniversary", tone: "error", icon: "heart" },
  { id: "birthday", zh: "生日", en: "Birthday", tone: "warn", icon: "cake" },
  { id: "festival", zh: "节日", en: "Festival", tone: "success", icon: "star" },
];

const metaOf = (kind: Rec["kind"]): KindMeta => META.find((m) => m.id === kind) ?? META[0];

const PATHS: Record<string, string> = {
  hourglass: "M7 3h10M7 21h10M8 3v3.4c0 1.6 1.2 2.9 2.6 3.7l1.4.8 1.4-.8C14.8 9.3 16 8 16 6.4V3M8 21v-3.4c0-1.6 1.2-2.9 2.6-3.7l1.4-.8 1.4.8c1.4.8 2.6 2.1 2.6 3.7V21",
  heart: "M12 20.2S4.8 15.6 4.8 10.6A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.2 3.2c0 5-7.2 9.6-7.2 9.6z",
  cake: "M4.5 21h15M6 21v-6.2a1.8 1.8 0 0 1 1.8-1.8h8.4a1.8 1.8 0 0 1 1.8 1.8V21M12 13V9.4M12 7.2v-.6M9.2 10.6V9.2M14.8 10.6V9.2",
  star: "M12 3.6l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z",
  sprout: "M12 21v-8M12 13.2C12 10 9.8 8 6.8 8c0 3.2 2.2 5.2 5.2 5.2zM12 13.2c0-3.2 2.2-5.2 5.2-5.2 0 3.2-2.2 5.2-5.2 5.2z",
  plus: "M12 5v14M5 12h14",
  back: "M15 5l-7 7 7 7",
  trash: "M5 7h14M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M6.5 7l.8 12.1A1.5 1.5 0 0 0 8.8 20.5h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7",
  edit: "M4.5 19.5h3.2L18 9.2a1.6 1.6 0 0 0 0-2.3l-.9-.9a1.6 1.6 0 0 0-2.3 0L4.5 16.3z",
  pin: "M9.5 3h5l-.8 5.6 3.3 3.3v1.1h-4.5V20l-1.2 1.2L10 20v-7H5.5v-1.1l3.3-3.3z",
  swap: "M4 9h15l-3-3M20 15H5l3 3",
  chevron: "M6 9l6 6 6-6",
  check: "M5 12.5l4.4 4.4L19 7.2",
  empty: "M12 8.2v4.6M12 16.4v.3M3.6 12a8.4 8.4 0 1 0 16.8 0 8.4 8.4 0 0 0-16.8 0z",
};

function icon(name: string, size = 20): string {
  // 内联 style 锁定尺寸：ic-svg 类名会被宿主全局 CSS 覆盖成 16px，只用 width 属性无效
  const box = `viewBox="0 0 24 24" width="${size}" height="${size}" style="width:${size}px;height:${size}px;flex:0 0 auto"`;
  if (name === "more") {
    return `<svg ${box} fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>`;
  }
  const d = PATHS[name] ?? PATHS["star"];
  return `<svg ${box} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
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
let settings: Settings = { startDays: 0, showCount: true };
let settingsDraft: Settings = { startDays: 0, showCount: true };
let currentId: string | null = null;
let countingUp = false;
let justFlipped = false;
let filterOpen = false;
let moreOpen = false;
let draft: Rec | null = null;
/** 列表页就地展开的那一条（手风琴，同时只开一条）。 */
let expandedId: string | null = null;
/** 展开面板内每条独立的「还有 / 已过」翻转状态。 */
const flippedIds = new Set<string>();

/* ---- 新增/编辑表单的弹层状态 ---- */
/** 表单阶段：先选类型，再进表单；编辑时直接进入 form。 */
let formStage: "picker" | "form" = "picker";
/** 正在编辑的是新建还是编辑（决定取消时回退位置）。 */
let formIsNew = true;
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
/** 表单/子弹层的滑入动画只在首次打开时播放，交互重建时不播（消除「闪一下重新冒出来」）。 */
let formAnim = false;
let subSheetAnim = false;
/** 提醒 / 重复的底部选项弹层。 */
let optOpen: "remind" | "repeat" | null = null;
/** 节日库弹层是否打开。 */
let festLibOpen = false;
let festCat = "传统";
const festChecked = new Set<string>();

/* ---------- dates ---------- */

function fmtDate(dateStr: string): string {
  const d = parseYmd(dateStr);
  if (!d) return dateStr;
  if (zh()) return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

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

/** `2026/12/31（冬月廿三）` — solar date with the lunar date in parentheses. */
function subtitleOf(rec: Rec): string {
  const date = rowDate(rec);
  const solar = rec.kind === "birthday" && rec.ignoreYear ? monthDayText(date) : slashDate(date);
  const lunar = toLunar(date);
  return lunar ? `${solar}（${lunarText(lunar)}）` : solar;
}

/** Birthday rows carry the age they will turn on the upcoming birthday. */
function titleOf(rec: Rec): string {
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

/* ---------- inline expanded panel (list) ---------- */

/** 列表行就地展开的详情面板：详情页缩小版，倒计时 → 标题 → 日期 → 横线 → 事实 → 横线 → 编辑/删除。 */
function expandedPanelOf(rec: Rec): string {
  const meta = metaOf(rec.kind);
  const days = daysAhead(rec);
  const base = parseYmd(rec.date);
  const now = today();
  const since = base ? daysBetween(base, now) : 0;
  const canFlip = since > 0;
  const flipped = canFlip && flippedIds.has(rec.id);

  const big = flipped ? since : days === null ? 0 : Math.abs(days);
  const lead = flipped
    ? t("已过", "ago")
    : days === 0
      ? ""
      : days !== null && days < 0
        ? t("已过", "ago")
        : t("还有", "in");
  const arrow = canFlip
    ? `<span class="nta-ep-arrow" data-act="flip" data-id="${esc(rec.id)}" role="button" aria-label="${t("切换正计时与倒计时", "Toggle count up / down")}">${icon("swap", 16)}</span>`
    : "";
  // 数字大小统一，不随位数缩小；颜色只按状态分：已过=中性灰，还有=主题色。
  const upClass = lead === t("已过", "ago") ? " nta-ep-num-up" : "";
  const count = days === 0 && !flipped
    ? `<b>${t("今天", "Today")}</b>${arrow}`
    : `<span class="nta-ep-lead">${lead}</span><b class="${upClass.trim()}">${big}</b><span class="nta-ep-unit">${t("天", "days")}</span>${arrow}`;

  // 面板日期沿用详情页顶部那行：生日 = 出生日期（公历 星期（农历）），其他 = 公历 · 星期 · 农历
  const lunar = toLunar(rec.date);
  const lunarStr = lunar ? lunarText(lunar) : "";
  const panelDate = rec.kind === "birthday"
    ? `${rec.ignoreYear ? monthDayText(rec.date) : slashDate(rec.date)} ${weekdayName(rec.date, zh())}${lunarStr ? `（${lunarStr}）` : ""}`
    : `${slashDate(rec.date)} · ${weekdayName(rec.date, zh())}${lunarStr ? ` · ${t("农历", "Lunar ")}${lunarStr}` : ""}`;

  // 纪念日周年数显示在名称后面，不足一年不显示；只改面板标题，列表行标题不变。
  const years = rec.kind === "anniversary" && since > 0 ? solarAge(rec.date, now) : null;
  const panelTitle = years !== null && years > 0
    ? `${rec.title}（${years}${t("周年", "yr")}）`
    : rec.title;

  // 只有生日保留「年龄 / 生肖 / 星座」这一行；纪念日 / 倒计时 / 节日的农历·星期行与上方日期行重复，去掉。
  // 忽略出生年时整行都不显示，与纪念日等类型一致。
  const facts: string[] = [];
  if (rec.kind === "birthday" && !rec.ignoreYear) {
    const on = parseYmd(rowDate(rec)) ?? now;
    const age = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
    if (age !== null && age >= 0) facts.push(`<span class="nta-ep-fact"><b>${age}${t("岁", "")}</b></span>`);
    const zodiac = zodiacEmojiOf(rec.date);
    if (zodiac.text) facts.push(`<span class="nta-ep-fact"><span class="nta-ep-emoji">${zodiac.emoji}</span>${esc(zodiac.text)}</span>`);
    const star = starEmojiOf(rec.date);
    if (star.text) facts.push(`<span class="nta-ep-fact"><span class="nta-ep-emoji">${star.emoji}</span>${esc(star.text)}</span>`);
  }
  const factsHtml = facts.length
    ? `<div class="nta-ep-rule"></div><div class="nta-ep-facts">${facts.join("")}</div><div class="nta-ep-rule"></div>`
    : `<div class="nta-ep-rule"></div>`;

  return `<div class="nta-exp tone-${meta.tone}" data-panel="${esc(rec.id)}">
  <div class="nta-ep-count">${count}</div>
  <div class="nta-ep-title">${esc(panelTitle)}</div>
  <div class="nta-ep-date">${esc(panelDate)}</div>
  ${factsHtml}
  <div class="nta-ep-actions">
    <button class="nta-ep-btn" data-act="edit" data-id="${esc(rec.id)}">${t("编辑", "Edit")}</button>
    <button class="nta-ep-btn danger" data-act="remove" data-id="${esc(rec.id)}">${t("删除", "Delete")}</button>
  </div>
</div>`;
}

/* ---------- list ---------- */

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
  const currentLabel = filter ? t(metaOf(filter).zh, metaOf(filter).en) : allLabel;

  const filters: Array<{ id: Rec["kind"] | ""; label: string }> = [
    { id: "", label: allLabel },
    ...META.map((m) => ({ id: m.id as Rec["kind"], label: t(m.zh, m.en) })),
  ];
  const menuItems = filters
    .map((f) => {
      const count = f.id ? records.filter((r) => r.kind === f.id).length : records.length;
      const on = (f.id || null) === filter;
      return `<button class="menu-item${on ? " on" : ""}" data-act="filter" data-val="${f.id}"><span>${f.label}</span><b>${count}</b>${on ? icon("check", 15) : ""}</button>`;
    })
    .join("");

  const rowsHtml = rows
    .map(({ rec, days }) => {
      const meta = metaOf(rec.kind);
      // 只有纪念日：展开面板切换后，列表行右侧时间同步切换成「已过 N 天」。
      // 生日不联动（面板里「已过 12394 天」会让年份分不清），列表行始终显示即将到来的倒计时。
      const base = parseYmd(rec.date);
      const since = base ? daysBetween(base, today()) : 0;
      const rowFlipped = rec.kind === "anniversary" && since > 0 && flippedIds.has(rec.id);
      const numText = rowFlipped
        ? String(since)
        : days === null ? "—" : days === 0 ? t("今天", "Today") : String(Math.abs(days));
      const lead = rowFlipped
        ? t("已过", "ago")
        : days === null
          ? ""
          : days === 0
            ? ""
            : days > 0
              ? t("还有", "in")
              : t("已过", "ago");
      // 数字大小统一，不随位数缩小；颜色只按状态分：已过=中性灰，还有=主题色（见 CSS）。
      const upClass = lead === t("已过", "ago") ? " nta-cd-num-up" : "";

      // 用独特类名 nta-cd-* 而非通用类名 .count/.lead/.num/.unit：
      // 宿主 App 全局 CSS 会给通用类名注入 justify-content:space-between 把三段推散，
      // margin/gap 的 !important 都压不住 space-between。独特类名宿主选择器匹配不到，从根本免疫。
      const count = days === 0
        ? `<span class="nta-cd-box">${t("今天", "Today")}</span>`
        : `<span class="nta-cd-lead">${lead}</span><span class="nta-cd-num${upClass}">${numText}</span><span class="nta-cd-box">${t("天", "days")}</span>`;

      const isOpen = expandedId === rec.id;
      const row = `<button type="button" class="nta-row tone-${meta.tone}${rec.pinned ? " pinned" : ""}${isOpen ? " expanded" : ""}" data-act="open" data-id="${esc(rec.id)}" aria-expanded="${isOpen}">
  <span class="badge">${icon(meta.icon, 25)}</span>
  <span class="info">
    <span class="title">${rec.pinned ? `<span class="pin">${icon("pin", 12)}</span>` : ""}${esc(titleOf(rec))}</span>
    <span class="sub">${esc(subtitleOf(rec))}</span>
  </span>
  <span class="nta-cd">${count}</span>
  <span class="row-caret">${icon("chevron", 16)}</span>
</button>`;
      return row + (isOpen ? expandedPanelOf(rec) : "");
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
    <div class="filterbar">
      <button class="filter-trigger" data-act="filter-toggle" aria-expanded="${filterOpen}"><span>${currentLabel}</span>${icon("chevron", 18)}</button>
      <div class="menu"${filterOpen ? "" : " hidden"}>${menuItems}</div>
    </div>
    ${rows.length ? `<div class="rows">${rowsHtml}</div>` : empty}
  </section>`;
  app.innerHTML = `<div class="page">
  ${listCard}
  <button class="fab" data-act="new" aria-label="${t("添加纪念日", "Add a day")}">${icon("plus", 28)}</button>
</div>`;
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
        <span class="nts-row-label">${t("日程显示年龄 / 周年", "Show age / years in tasks")}</span>
        <span class="nts-row-desc">${t("生日显示「34 岁生日」，纪念日显示「10 周年」", "Birthdays show \"34th birthday\", anniversaries show \"10th anniversary\"")}</span>
      </div>
      <span class="ntf-switch${showCount ? " on" : ""}" data-act="show-count" role="switch" aria-checked="${showCount}" aria-label="${t("日程显示年龄 / 周年", "Show age / years in tasks")}"><i></i></span>
    </div>
  </section>
  <div class="nts-info">${t("当前：", "Now: ")}<b>${startDaysLabel(days)}</b></div>
</div>`;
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
  const flipClass = justFlipped ? "flip just-flipped" : "flip";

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

  // 非生日类型保留事实列表
  const facts: string[] = [];
  if (!isBirthday) {
    const lunarNext = next ? toLunar(next) : null;
    const nextLabel = rec.repeat === "none" ? t("日期", "Date") : t("下一次", "Next");
    facts.push(`<div class="fact"><span>${nextLabel}</span><b>${next ? fmtDate(next) : "—"}</b></div>`);
    if (lunarNext) {
      facts.push(`<div class="fact"><span>${t("农历", "Lunar")}</span><b>${lunarText(lunarNext)}</b></div>`);
    }
    if (next) {
      facts.push(`<div class="fact"><span>${t("星期", "Weekday")}</span><b>${weekdayName(next, zh())}</b></div>`);
    }
    if (rec.kind === "anniversary" && since > 0) {
      const years = solarAge(rec.date, now);
      if (years !== null && years > 0) {
        facts.push(`<div class="fact"><span>${t("周年", "Years")}</span><b>${years} ${t("周年", "years")}</b></div>`);
      }
    }
    if (rec.remindOn) {
      const grade = rec.remindDays === 0 ? t("当天", "on the day") : t(`提前 ${rec.remindDays} 天`, `${rec.remindDays} days before`);
      facts.push(`<div class="fact"><span>${t("提醒", "Remind")}</span><b>${grade} ${esc(rec.remindTime)}</b></div>`);
    }
  }

  const note = rec.note
    ? `<div class="note-box"><div class="note-h">${t("备注", "Note")}</div><div class="note-b">${esc(rec.note)}</div></div>`
    : "";

  const heroDate = isBirthday
    ? `${rec.ignoreYear ? monthDayText(rec.date) : slashDate(rec.date)} ${weekdayName(rec.date, zh())}${toLunar(rec.date) ? `（${lunarText(toLunar(rec.date)!)}）` : ""}`
    : rec.calendar === "lunar" && rec.lunarMonth && rec.lunarDay
      ? `${t("农历", "Lunar ")}${lunarMonthName(rec.lunarMonth)}${lunarDayName(rec.lunarDay)} · ${fmtDate(rec.date)}`
      : `${fmtDate(rec.date)} · ${weekdayName(rec.date, zh())}`;

  const arrow = `<span class="flip-arrow">${icon("swap", 18)}</span>`;
  const numInner = flipped
    ? `<span class="lead">${t("已经", "since")}</span><b>${big}</b><span class="unit">${t("天", "days")}</span>${arrow}`
    : `<span class="lead">${lead}</span><b>${big}</b><span class="unit">${t("天", "days")}</span>${arrow}`;
  const numberBlock = canFlip
    ? `<button class="${isBirthday ? "bday-count" : flipClass}${justFlipped ? " just-flipped" : ""}" data-act="flip">${numInner}</button>`
    : `<div class="${isBirthday ? "bday-count" : "flip"} static"><span class="lead">${lead}</span><b>${big}</b><span class="unit">${t("天", "days")}</span></div>`;

  const body = isBirthday
    ? `<div class="hero birthday">
    <div class="hero-num">${numberBlock}</div>
    <h1 class="hero-title">${esc(rec.title)}</h1>
    <div class="hero-date">${heroDate}</div>
  </div>
  ${birthdayLine}`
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
  notePh: string;
  lunar: boolean;
  lib: boolean;
}
const FORM: Record<Rec["kind"], FormConf> = {
  birthday: {
    title: "添加生日", namePh: "TA的名字", dateLb: "出生日", repeat: "yearly",
    notePh: "TA喜欢什么？想收到什么样的礼物？关于你们之间的回忆？统统记录下来吧～",
    lunar: true, lib: false,
  },
  anniversary: {
    title: "添加纪念日", namePh: "纪念日名称", dateLb: "纪念日", repeat: "none",
    notePh: "记录下当天的美好回忆吧～", lunar: true, lib: false,
  },
  countdown: {
    title: "添加倒计时", namePh: "倒计时名称", dateLb: "目标日", repeat: "none",
    notePh: "写下一段激励自己的话语吧～", lunar: false, lib: false,
  },
  festival: {
    title: "添加节日", namePh: "节日名称", dateLb: "节日", repeat: "yearly",
    notePh: "描述一下节日的起源、趣闻吧～", lunar: true, lib: true,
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
function dateWheelSheet(anim: boolean): string {
  const rec = draft;
  if (!rec) return "";
  const isBirthday = rec.kind === "birthday";
  // 节日天生无年份；生日可在开关里选"忽略年份"，二者都只显示月/日两列。
  const noYear = rec.kind === "festival" || (isBirthday && pickIgnoreYear);
  const lunar = pickCal === "lunar";
  const mons = lunar ? LMON : SMON;
  const days = lunar ? LDAY : SDAY;
  const style = anim ? "" : ' style="animation:none"';
  const igRow = isBirthday
    ? `<div class="ntf-ig-row"><span class="ntf-ig-lb">${t("忽略年份", "Skip year")}</span><span class="ntf-switch${pickIgnoreYear ? " on" : ""}" data-act="wheel-ig" role="switch" aria-checked="${pickIgnoreYear}" aria-label="${t("忽略年份", "Skip year")}"><i></i></span></div>`
    : "";
  return `<div class="ntf-ov-mask" data-act="wheel-close"></div>
  <div class="ntf-wheel-sheet"${style}>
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
function timeWheelSheet(anim: boolean): string {
  const style = ` style="z-index:32${anim ? "" : ";animation:none"}"`;
  return `<div class="ntf-ov-mask" data-act="time-close" style="z-index:31"></div>
  <div class="ntf-wheel-sheet"${style}>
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
function festLibSheet(anim: boolean): string {
  const items = FEST_LIB[festCat] ?? [];
  const style = anim ? "" : ' style="animation:none"';
  return `<div class="ntf-ov-mask" data-act="festlib-close"></div>
  <div class="ntf-fest-sheet"${style}>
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
  const style = subSheetAnim ? "" : ' style="animation:none"';
  return `<div class="ntf-ov-mask" data-act="opt-close" style="z-index:29"></div>
  <div class="ntf-opt-sheet"${style}>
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
  // 弹层叠加在真实列表 DOM 之上，不销毁列表：这样背景仍是当前页面真正的列表
  // （手机/PC 样式天然一致，无需复制假列表），上面只盖一层半透明遮罩做分隔。
  // 用固定的 .ntf-layer 容器承载弹层，滚轮交互反复重建时只替换该容器内容。
  let layer = app.querySelector<HTMLElement>(".ntf-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "ntf-layer";
    app.appendChild(layer);
  }
  if (formStage === "picker") {
    layer.innerHTML = `<div class="ntf-root">${kindPickerSheet()}</div>`;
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
  const sheetStyle = formAnim ? "" : ' style="animation:none"';

  layer.innerHTML = `<div class="ntf-root">
    <div class="ntf-ov-mask" data-act="form-close"></div>
    <div class="ntf-form-sheet"${sheetStyle}>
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
        <div class="ntf-note-box"><textarea class="ntf-note" rows="3" placeholder="${t(conf.notePh, "")}" data-act="note" aria-label="${t("备注", "Note")}">${esc(rec.note)}</textarea></div>
      </div>
    </div>
    ${dateOpen ? dateWheelSheet(subSheetAnim) : ""}
    ${timeOpen ? timeWheelSheet(subSheetAnim) : ""}
    ${festLibOpen ? festLibSheet(subSheetAnim) : ""}
    ${optOpen ? optionSheet() : ""}
  </div>`;

  // 渲染后把滚轮列滚到初始选中位置并高亮（rAF 延后，等 WebView 布局完成后再滚动）。
  if (dateOpen || timeOpen) syncWheels();
  // 动画标记消费一次：首次进入播放，之后交互重建不再播放。
  formAnim = false;
  subSheetAnim = false;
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

  await saveRecords(records);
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
  // 保存后回列表，并展开刚保存的这一条（详情页已取消）。
  view = "list";
  expandedId = rec.id;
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
  expandedId = null;
  render();
}

async function handleRemove(): Promise<void> {
  const rec = records.find((r) => r.id === currentId);
  if (!rec) return;

  const ok = await nt.ui.confirm(
    t("删除这条纪念日？日历上对应的事项也会一并删除。", "Delete this day? Its task on the calendar goes too."),
  );
  if (!ok) return;

  await removeTask(rec);
  records = records.filter((r) => r.id !== rec.id);
  await saveRecords(records);

  currentId = null;
  expandedId = null;
  flippedIds.delete(rec.id);
  view = "list";
  render();
}

function render(): void {
  if (view === "list") renderList();
  else if (view === "detail") renderDetail();
  else if (view === "settings") renderSettings();
  else renderForm();
}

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

  if (act === "filter-toggle") {
    filterOpen = !filterOpen;
    renderList();
    return;
  }
  // 设置：齿轮进入；返回时保存并把新天数应用到所有日程；步进器只改草稿做局部更新。
  if (act === "settings-open") {
    settingsDraft = { ...settings };
    filterOpen = false;
    view = "settings";
    render();
    return;
  }
  if (act === "settings-back") {
    const changed = settingsDraft.startDays !== settings.startDays || settingsDraft.showCount !== settings.showCount;
    view = "list";
    render();
    if (changed) {
      void applySettings().then(() => {
        void nt.ui.toast(t("已更新所有日程", "Updated all tasks"));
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
    // 就地展开：同一条再点收起，点别的切换。不再跳详情页。
    const id = el.dataset.id ?? null;
    expandedId = expandedId === id ? null : id;
    filterOpen = false;
    renderList();
    return;
  }
  if (act === "new") {
    draft = newDraft();
    currentId = null;
    filterOpen = false;
    formStage = "picker";
    formIsNew = true;
    dateOpen = false;
    festLibOpen = false;
    optOpen = null;
    formAnim = true;
    view = "form";
    render();
    return;
  }
  if (act === "back") {
    moreOpen = false;
    expandedId = null;
    view = "list";
    render();
    return;
  }
  if (act === "cancel") {
    // 编辑取消后回到列表，并保持该条展开。
    const backTo = currentId;
    draft = null;
    view = "list";
    expandedId = backTo;
    render();
    return;
  }
  if (act === "flip") {
    const id = el.dataset.id;
    if (id) {
      // 列表展开面板内的切换箭头。
      if (flippedIds.has(id)) flippedIds.delete(id);
      else flippedIds.add(id);
      renderList();
    } else {
      // 详情页残留入口（保留兼容）。
      countingUp = !countingUp;
      justFlipped = true;
      renderDetail();
      justFlipped = false;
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
      dateOpen = false;
      festLibOpen = false;
      optOpen = null;
        formAnim = true;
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
    view = "list";
    render();
    return;
  }
  // 表单取消：新建回类型选择，编辑回列表并保持展开。
  if (act === "form-cancel") {
    dateOpen = false;
    timeOpen = false;
    festLibOpen = false;
    if (formIsNew) {
      formStage = "picker";
      renderForm();
    } else {
      const backTo = currentId;
      draft = null;
      view = "list";
      expandedId = backTo;
      render();
    }
    return;
  }
  // 选类型：套用该类型的默认重复/历法，进入表单阶段。
  if (act === "pick") {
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
    formAnim = true;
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
    subSheetAnim = true;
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
    // 切换历法只是换滚轮内容，不重播弹层滑入动画：保持 subSheetAnim=false（渲染末尾会重置），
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
    subSheetAnim = true;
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
    subSheetAnim = true;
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
    subSheetAnim = true;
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
  const el = event.target as HTMLInputElement | HTMLTextAreaElement;
  const act = el.dataset.act;

  if (act === "title") rec.title = el.value;
  else if (act === "note") rec.note = el.value;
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

/* ---------- start ---------- */

async function main(): Promise<void> {
  applyTheme();
  // 用户在系统设置里切换主题（含玻璃/普通）时即时更新，无需重建界面。
  nt.on("context", applyTheme);
  records = await loadRecords();
  settings = await loadSettings();
  settingsDraft = { ...settings };
  // 宿主在标题旁的设置按钮里加载 settings.html：只显示设置内容，不加载列表。
  if (nt.context.place === "settings") {
    view = "settings";
    renderSettings();
    return;
  }
  render();
  // 老用户的日程原本建在根目录，启动后归拢到「纪念日」文件夹（幂等，已就位的不动）。
  void migrateRootTasks(records);
}

void main();
