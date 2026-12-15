import { chromium } from "playwright-core";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const root = path.dirname(fileURLToPath(import.meta.url));
const html = path.join(root, "dist/plugin/index.html");
const outDir = path.resolve(root, "../..", "output/previews-v22");
fs.mkdirSync(outDir, { recursive: true });

const chrome = "C:/Users/Administrator/AppData/Local/Google/Chrome/Application/chrome.exe";

const seed = [
  { id: "r1", title: "测雨", kind: "birthday", date: "1993-01-24", calendar: "solar", repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 1, taskId: "t-old" },
  { id: "r3", title: "结婚纪念日", kind: "anniversary", date: "2015-05-20", calendar: "solar", repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 3 },
  { id: "r4", title: "高考", kind: "countdown", date: "2027-06-07", calendar: "solar", repeat: "none", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 4 },
  { id: "r5", title: "中秋节", kind: "festival", date: "2026-09-25", calendar: "lunar", lunarMonth: 8, lunarDay: 15, repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 5 },
];

const mock = `
window.__records = ${JSON.stringify(seed)};
window.__applied = [];
window.__idseq = 0;
window.nt = {
  context: { language: "zh", theme: { base: "default", dark: false }, layout: "wide", can: { notify: true }, place: "page", id: "days", user: "u1" },
  storage: {
    get: async (k) => (k === "records" ? window.__records : (window.__store && window.__store[k])),
    set: async (k, v) => { if (k === "records") window.__records = v; else { window.__store = window.__store || {}; window.__store[k] = v; } },
    remove: async () => {},
    keys: async () => ["records"]
  },
  apply: async (ops) => {
    window.__applied.push(...ops);
  },
  id: () => "gen-" + (++window.__idseq),
  on: () => () => {},
  data: async () => ({ user: {}, folders: [], tasks: [{ id: "t-old", folder_id: null }], dependencies: [], completions: [], shares: [], people: [] }),
  ui: { toast: async () => {}, confirm: async () => true, pickTask: async () => null, pickFolder: async () => null, pickDate: async () => null, choose: async () => null, openUrl: async () => {}, close: async () => {} },
  notify: { schedule: async () => {}, cancel: async () => {} },
  badges: { set: async () => {}, list: async () => [] },
  format: { date: async (s) => s, due: async () => "", markdown: async (t) => t }
};
`;

const themeCss = ":root{--nt-text:#2b2b2b;--nt-text-variant:#666;--nt-font:-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;--nt-font-size:16px;--nt-line-height:1.5;--nt-space:16px;--nt-radius:14px;--nt-radius-small:8px;--nt-surface:#fff;--nt-surface-container:#f2f0ec;--nt-surface-high:#eae7e1;--nt-group:#e7e3da;--nt-press:rgba(0,0,0,.06);--nt-primary:#2f7d5d;--nt-on-primary:#fff;--nt-primary-container:#d6ece0;--nt-on-primary-container:#1d5239;--nt-error:#c4453c;--nt-warn:#a8760a;--nt-success:#2f7d5d;--nt-outline-variant:#d8d5ce}";
const themedHtml = path.join(os.tmpdir(), "nexttodo-anniversaries-preview.html");
fs.writeFileSync(themedHtml, fs.readFileSync(html, "utf8").replace("</head>", `<style>${themeCss}</style></head>`));

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const pageErrors = [];
page.on("console", (m) => { if (m.type() === "error") pageErrors.push(m.text()); });
page.on("pageerror", (e) => pageErrors.push(e.message));
await page.addInitScript(mock);
await page.goto(pathToFileURL(themedHtml).href, { waitUntil: "load" });
await page.waitForSelector(".nta-row", { timeout: 10000 });
await page.waitForTimeout(200);

const shot = async (name, opts = {}) => {
  await page.screenshot({ path: path.join(outDir, name), ...opts });
  console.log("saved", name);
};

await shot("list.png");

// 下拉筛选展开
await page.locator('[data-act="filter-toggle"]').click();
await shot("list-menu.png");
await page.locator('[data-act="filter-toggle"]').click();

// 列表就地展开面板
await page.locator(".nta-row", { hasText: "结婚纪念日" }).click();
await page.waitForSelector(".nta-exp");
await shot("row-expanded.png");
await page.locator(".nta-row", { hasText: "结婚纪念日" }).click();

// 新建流程：类型选择 → 表单
await page.locator(".fab").click();
await page.waitForSelector(".ntf-picker-sheet");
await shot("picker.png");
await page.locator('.ntf-kind[data-val="anniversary"]').click();
await page.waitForSelector(".ntf-form-sheet");
await shot("form.png", { fullPage: true });

const info = await page.evaluate(() => ({
  rows: document.querySelectorAll(".nta-row").length,
  fab: document.querySelectorAll(".fab").length,
  filterMenuItems: document.querySelectorAll(".menu-item").length,
  applied: window.__applied,
}));
console.log("INFO", JSON.stringify({ rows: info.rows, fab: info.fab, filterMenuItems: info.filterMenuItems }));
console.log("APPLIED_OPS", JSON.stringify(info.applied));
console.log("PAGE_ERRORS", JSON.stringify(pageErrors));

await browser.close();
