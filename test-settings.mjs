/**
 * 全局设置「日程提前 N 天开始」的逻辑测试：mock 全局 nt，验证
 *  1) start = due.date − N 天，正确跨月 / 跨年 / 闰年
 *  2) N=0 时新建不写 start，更新用 null 清除旧的 start
 *  3) startDays 随 syncTask 每次重算 → 重复日程下次周期 start 跟着 due 滚动
 *  4) 设置读写夹紧到 0–30，默认值 0，异常值回退
 *
 * model.ts 有模块级缓存，每个场景用带 query 的动态 import 拿独立实例。
 */
const state = {
  folders: [],
  tasks: [],
  storage: {},
  applied: [],
  seq: 0,
};
function install() {
  globalThis.nt = {
    context: { language: "zh", plugin: "p1" },
    async data() {
      return { folders: state.folders.slice(), tasks: state.tasks.slice() };
    },
    id() {
      state.seq += 1;
      return `id-${state.seq}`;
    },
    async apply(ops) {
      state.applied.push(...ops);
      for (const op of ops) {
        if (op.op === "folder.create") state.folders.push({ id: op.id, name: op.name, plugin: { id: "p1", access: op.access } });
        if (op.op === "task.create") {
          const t = { id: op.id, folder_id: op.folder_id ?? null };
          if ("start" in op) t.start = op.start;
          state.tasks.push(t);
        }
        if (op.op === "task.update") {
          const t = state.tasks.find((x) => x.id === op.id);
          if (t) {
            for (const k of ["start", "due", "folder_id"]) if (k in op) t[k] = op[k];
          }
        }
      }
    },
    storage: {
      async get(k) { return state.storage[k]; },
      async set(k, v) { state.storage[k] = v; },
    },
  };
}
let importSeq = 0;
async function fresh() {
  // 插件自有文件夹（access: "edit"）：任务都放在里面，不需要 read/write。
  state.folders = [{ id: "own-1", name: "纪念日", plugin: { id: "p1", access: "edit" } }];
  state.tasks = []; state.storage = { anniversariesFolderId: "own-1" };
  state.applied = []; state.seq = 0;
  install();
  importSeq += 1;
  return import(`./src/model.ts?v=${importSeq}`);
}

let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if (cond) { pass += 1; console.log(`  ok   ${name}`); }
  else { fail += 1; console.log(`  FAIL ${name} ${detail}`); }
}
function rec(extra = {}) {
  return {
    id: "r1", title: "测试", kind: "anniversary", date: "2026-03-01",
    calendar: "solar", repeat: "yearly", remindOn: false, remindDays: 0,
    remindTime: "09:00", pinned: false, showInTodo: true, note: "",
    createdAt: 0, ...extra,
  };
}
const at = (y, m, d) => new Date(y, m - 1, d, 12);

console.log("— startDateOf：due − N 天 —");
{
  const m = await fresh();
  ok("不跨月 N=3", m.startDateOf("2026-03-10", 3) === "2026-03-07", m.startDateOf("2026-03-10", 3));
  ok("跨月 N=5", m.startDateOf("2026-03-01", 5) === "2026-02-24", m.startDateOf("2026-03-01", 5));
  ok("跨年 N=1", m.startDateOf("2027-01-01", 1) === "2026-12-31", m.startDateOf("2027-01-01", 1));
  ok("闰年 2/29 −1", m.startDateOf("2028-03-01", 1) === "2028-02-29", m.startDateOf("2028-03-01", 1));
  ok("N=0 返回 undefined", m.startDateOf("2026-03-10", 0) === undefined);
  ok("非法日期返回 undefined", m.startDateOf("bad", 3) === undefined);
}

console.log("— syncTask 写入 start —");
{
  const m = await fresh();
  const r = rec();
  const id = await m.syncTask(r, at(2026, 2, 1), 3);
  const create = state.applied.find((o) => o.op === "task.create");
  ok("新建带 start（due 3/1 −3 = 2/26）", create?.start === "2026-02-26", JSON.stringify(create));
  ok("due 仍是 2026-03-01", create?.due?.date === "2026-03-01", JSON.stringify(create?.due));
  ok("返回 task id", typeof id === "string");
}
{
  const m = await fresh();
  const r = rec({ taskId: "t-existing" });
  state.tasks.push({ id: "t-existing", folder_id: "own-1" });
  await m.syncTask(r, at(2026, 2, 1), 0);
  const upd = state.applied.find((o) => o.op === "task.update");
  ok("N=0 更新时 start:null 清除", upd && "start" in upd && upd.start === null, JSON.stringify(upd));
}
{
  const m = await fresh();
  const r = rec({ taskId: "t-existing" });
  state.tasks.push({ id: "t-existing", folder_id: "own-1" });
  await m.syncTask(r, at(2026, 2, 1), 7);
  const upd = state.applied.find((o) => o.op === "task.update");
  ok("N=7 更新时 start 写入", upd?.start === "2026-02-22", JSON.stringify(upd));
}

console.log("— 重复日程下次周期 start 跟着 due 滚动 —");
{
  const m = await fresh();
  const r = rec({ date: "2026-06-15" });
  // 今天已在 6/15 之后 → nextDate 跳到明年 2027-06-15
  await m.syncTask(r, at(2026, 7, 1), 10);
  const c1 = state.applied.find((o) => o.op === "task.create");
  ok("due 滚到 2027-06-15", c1?.due?.date === "2027-06-15", c1?.due?.date);
  ok("start 同步为 2027-06-05", c1?.start === "2027-06-05", c1?.start);
}

console.log("— 设置读写与夹紧 —");
{
  const m = await fresh();
  const d = await m.loadSettings();
  ok("默认 startDays=0", d.startDays === 0, JSON.stringify(d));
  await m.saveSettings({ startDays: 12 });
  const s = await m.loadSettings();
  ok("写入后读回 12", s.startDays === 12, JSON.stringify(s));
  await m.saveSettings({ startDays: 999 });
  ok("超过 30 夹紧为 30", (await m.loadSettings()).startDays === 30);
  await m.saveSettings({ startDays: -5 });
  ok("负数夹紧为 0", (await m.loadSettings()).startDays === 0);
  state.storage["settings"] = { startDays: "oops" };
  ok("异常值回退 0", (await m.loadSettings()).startDays === 0);
}

console.log(`\n结果: ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
