import { chromium } from "playwright-core";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const root = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(root, "../..", "output/previews-v22");
fs.mkdirSync(outDir, { recursive: true });
const chrome = "C:/Users/Administrator/AppData/Local/Google/Chrome/Application/chrome.exe";

const seed = [
  { id: "r1", title: "测雨", kind: "birthday", date: "1993-01-24", calendar: "solar", repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 1, taskId: "t-old" },
  { id: "r3", title: "结婚纪念日", kind: "anniversary", date: "2015-05-20", calendar: "solar", repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 3 },
  { id: "r4", title: "高考", kind: "countdown", date: "2027-06-07", calendar: "solar", repeat: "none", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 4 },
  { id: "r5", title: "中秋节", kind: "festival", date: "2026-09-25", calendar: "lunar", lunarMonth: 8, lunarDay: 15, repeat: "yearly", remindOn: false, remindDays: 0, remindTime: "09:00", pinned: false, note: "", createdAt: 5 },
];

const mock = (place) => `
window.__place = "${place}";
window.__records = ${JSON.stringify(seed)};
window.__applied = [];
window.__idseq = 0;
window.nt = {
  context: { language: "zh", theme: { base: "default", dark: false }, layout: "wide", can: { notify: true }, place: "${place}", id: "days", user: "u1" },
  storage: {
    get: async (k) => (k === "records" ? window.__records : (window.__store && window.__store[k])),
    set: async (k, v) => { if (k === "records") window.__records = v; else { window.__store = window.__store || {}; window.__store[k] = v; } },
    remove: async () => {},
    keys: async () => ["records"]
  },
  apply: async (ops) => { window.__applied.push(...ops); },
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

function themed(htmlName) {
  const html = path.join(root, "dist/plugin", htmlName);
  const tmp = path.join(os.tmpdir(), "nt-av-" + htmlName);
  fs.writeFileSync(tmp, fs.readFileSync(html, "utf8").replace("</head>", `<style>${themeCss}</style></head>`));
  return tmp;
}

// 模拟宿主标题栏：左侧大标题 + 右侧原生设置齿轮（宿主 PluginSettingsButton 渲染）。
const HOST_HEADER = `<div id="host-header" style="display:flex;align-items:center;justify-content:space-between;padding:8px 16px 14px;font-size:30px;font-weight:700;color:var(--nt-text)"><span>纪念日</span><button id="host-gear" aria-label="设置" style="width:40px;height:40px;border:0;background:transparent;color:var(--nt-text-variant);display:flex;align-items:center;justify-content:center"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg></button></div>`;

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
const pageErrors = [];

// ---------- 列表页（place=page）+ 宿主标题栏 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("console", (m) => { if (m.type() === "error") pageErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.addInitScript(mock("page"));
  await page.goto(pathToFileURL(themed("index.html")).href, { waitUntil: "load" });
  await page.evaluate((header) => {
    document.querySelector("#app").insertAdjacentHTML("beforebegin", header);
  }, HOST_HEADER);
  await page.waitForSelector(".nta-row", { timeout: 10000 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "list.png") });
  console.log("saved list.png");
  const info = await page.evaluate(() => ({
    rows: document.querySelectorAll(".nta-row").length,
    selfTitle: document.querySelectorAll("#app .nts-title").length,
    selfGear: document.querySelectorAll('#app [data-act="settings-open"]').length,
    hostGear: document.querySelectorAll("#host-gear").length,
    hostTitle: document.querySelector("#host-header span")?.textContent,
  }));
  console.log("LIST_INFO", JSON.stringify(info));
  await page.close();
}

// ---------- 设置页（place=settings，宿主对话框内容）----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 500 }, deviceScaleFactor: 2 });
  page.on("console", (m) => { if (m.type() === "error") pageErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.addInitScript(mock("settings"));
  await page.goto(pathToFileURL(themed("settings.html")).href, { waitUntil: "load" });
  await page.waitForSelector(".nts-stepper", { timeout: 10000 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, "settings-dialog.png") });
  console.log("saved settings-dialog.png");
  const val0 = await page.locator(".nts-val").textContent();
  await page.locator('[data-act="start-plus"]').click();
  await page.locator('[data-act="start-plus"]').click();
  const valAfter = await page.locator(".nts-val").textContent();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, "settings-dialog-plus2.png") });
  const info = await page.evaluate(() => ({
    stepper: document.querySelectorAll(".nts-stepper").length,
    selfTitle: document.querySelectorAll("#app .nts-title").length,
    back: document.querySelectorAll('[data-act="settings-back"]').length,
    storedSettings: window.__store && window.__store.settings,
    applied: window.__applied,
  }));
  console.log("SETTINGS_INFO", JSON.stringify({ val0, valAfter, stepper: info.stepper, selfTitle: info.selfTitle, back: info.back, storedSettings: info.storedSettings }));
  const startOps = info.applied.filter((o) => o.op === "task.update" && "start" in o);
  console.log("START_OPS", JSON.stringify(startOps.slice(0, 8)));
  await page.close();
}

console.log("PAGE_ERRORS", JSON.stringify(pageErrors));
await browser.close();
