/**
 * 插件自有文件夹（access: "edit"）逻辑测试：mock 全局 nt，验证
 *  1) 没有自有文件夹时创建「纪念日」，带 access: "edit"
 *  2) 新建的日程都带自有文件夹的 folder_id
 *  3) 已有自有文件夹（plugin.id 匹配）时直接复用，不重复创建，也不套用同名普通文件夹
 *  4) 根目录已有同名普通文件夹导致冲突时，回退到备选名字
 *  5) 只更新 / 删除自有文件夹里的任务；用户自己的任务既不 update 也不 delete
 *
 * model.ts 里有模块级缓存（folderIdCache），每个场景用带 query 的动态 import 拿到独立实例，
 * 保证场景之间互不污染。
 */
const PLUGIN_ID = "anniversaries";
const state = {
  folders: [],
  tasks: [],
  storage: {},
  applied: [],
  rejected: [],
  seq: 0,
};
function install() {
  globalThis.nt = {
    context: { language: "zh", plugin: PLUGIN_ID },
    async data() {
      return { folders: state.folders.map((f) => ({ ...f })), tasks: state.tasks.map((t) => ({ ...t })) };
    },
    id() {
      state.seq += 1;
      return `id-${state.seq}`;
    },
    async apply(ops) {
      for (const op of ops) {
        if (op.op === "folder.create") {
          // 根目录已有同名普通文件夹：创建自有文件夹会冲突。
          const clash = state.folders.some((f) => !f.plugin && f.name === op.name);
          if (clash) {
            state.rejected.push(op);
            throw new Error("conflict");
          }
          state.folders.push({
            id: op.id,
            name: op.name,
            plugin: { id: globalThis.nt.context.plugin, access: op.access },
          });
        }
        if (op.op === "task.create") {
          state.tasks.push({ id: op.id, folder_id: op.folder_id ?? null });
        }
        if (op.op === "task.update" || op.op === "task.delete") {
          const t = state.tasks.find((x) => x.id === op.id);
          // 无 write / read：不在自有文件夹里的任务读不到也改不了。
          const own = t && t.folder_id && state.folders.some((f) => f.id === t.folder_id && f.plugin?.id === PLUGIN_ID);
          if (!t || !own) {
            state.rejected.push(op);
            throw new Error("not ours");
          }
          if (op.op === "task.update") {
            if ("folder_id" in op) t.folder_id = op.folder_id;
          } else {
            state.tasks = state.tasks.filter((x) => x.id !== op.id);
          }
        }
        state.applied.push(op);
      }
    },
    storage: {
      async get(k) {
        return state.storage[k];
      },
      async set(k, v) {
        state.storage[k] = v;
      },
    },
  };
}
let importSeq = 0;
async function fresh() {
  state.folders = [];
  state.tasks = [];
  state.storage = {};
  state.applied = [];
  state.rejected = [];
  state.seq = 0;
  install();
  importSeq += 1;
  return import(`./src/model.ts?v=${importSeq}`);
}

let pass = 0;
let fail = 0;
function ok(name, cond, detail = "") {
  if (cond) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name} ${detail}`);
  }
}

const rec = {
  id: "r1",
  title: "结婚纪念日",
  kind: "anniversary",
  date: "2020-05-20",
  calendar: "solar",
  repeat: "none",
  remindOn: false,
  remindDays: 0,
  remindTime: "09:00",
  pinned: false,
  showInTodo: true,
  note: "",
  createdAt: 0,
};
const from = new Date(2026, 11, 15, 12);

console.log("— 确保自有文件夹存在 —");
{
  const m = await fresh();
  const fid = await m.ensureFolder();
  const create = state.applied.find((o) => o.op === "folder.create");
  ok("新建了文件夹", Boolean(create));
  ok("folder.create 带 access: edit", create?.access === "edit", JSON.stringify(create));
  ok("文件夹名为纪念日", state.folders[0]?.name === "纪念日", JSON.stringify(state.folders));
  ok("返回文件夹 id", fid === state.folders[0]?.id, String(fid));
  ok("id 存进 storage", state.storage["anniversariesFolderId"] === fid);
}

console.log("— 新建日程带 folder_id —");
{
  const m = await fresh();
  const tid = await m.syncTask(rec, from);
  const create = state.applied.find((o) => o.op === "task.create");
  ok("创建了 task.create", Boolean(create));
  ok("task.create 带自有 folder_id", create?.folder_id === state.folders[0]?.id, JSON.stringify(create));
  ok("日程进入自有文件夹", state.tasks.find((t) => t.id === tid)?.folder_id === state.folders[0]?.id);
}

console.log("— 已有自有文件夹时复用 —");
{
  const m = await fresh();
  state.folders = [{ id: "own-1", name: "纪念日日程", plugin: { id: PLUGIN_ID, access: "edit" } }];
  const fid = await m.ensureFolder();
  ok("复用 plugin.id 匹配的文件夹", fid === "own-1", String(fid));
  ok("没有重复建文件夹", !state.applied.some((o) => o.op === "folder.create"));
  ok("id 存进 storage", state.storage["anniversariesFolderId"] === "own-1");
}

console.log("— 同名普通文件夹不当作自有文件夹 —");
{
  const m = await fresh();
  state.folders = [{ id: "user-folder", name: "纪念日" }];
  state.storage["anniversariesFolderId"] = "user-folder";
  const fid = await m.ensureFolder();
  const create = state.applied.find((o) => o.op === "folder.create");
  ok("没有复用用户的普通文件夹", fid !== "user-folder", String(fid));
  ok("同名单冲突时回退到备选名字", create?.name === "纪念日日程", JSON.stringify(create));
  ok("用户的普通文件夹未被修改", state.folders.find((f) => f.id === "user-folder")?.plugin === undefined);
}

console.log("— 只更新自有文件夹里的任务 —");
{
  const m = await fresh();
  const own = { id: "own-1", name: "纪念日", plugin: { id: PLUGIN_ID, access: "edit" } };
  state.folders = [own];
  state.tasks = [{ id: "t-own", folder_id: "own-1" }];
  const tid = await m.syncTask({ ...rec, taskId: "t-own" }, from);
  const update = state.applied.find((o) => o.op === "task.update");
  ok("自有任务被更新", tid === "t-own" && update?.id === "t-own", JSON.stringify(update));
  ok("没有新建重复任务", !state.applied.some((o) => o.op === "task.create"));
}

console.log("— 旧版普通文件夹里的任务不被触碰 —");
{
  const m = await fresh();
  state.folders = [
    { id: "user-folder", name: "纪念日" },
    { id: "own-1", name: "纪念日日程", plugin: { id: PLUGIN_ID, access: "edit" } },
  ];
  state.tasks = [{ id: "old-task", folder_id: "user-folder" }];
  state.storage["anniversariesFolderId"] = "user-folder";
  const tid = await m.syncTask({ ...rec, taskId: "old-task" }, from);
  ok("没有对用户任务发 update", !state.rejected.some((o) => o.id === "old-task" && o.op === "task.update"));
  ok("在自有文件夹新建了替代任务", tid !== "old-task" && state.tasks.find((t) => t.id === tid)?.folder_id === "own-1");
}

console.log("— 删除只作用于自有任务 —");
{
  const m = await fresh();
  state.folders = [
    { id: "user-folder", name: "纪念日" },
    { id: "own-1", name: "纪念日日程", plugin: { id: PLUGIN_ID, access: "edit" } },
  ];
  state.tasks = [
    { id: "old-task", folder_id: "user-folder" },
    { id: "own-task", folder_id: "own-1" },
  ];
  await m.removeTask({ ...rec, taskId: "old-task" });
  ok("用户任务没有被删除", state.tasks.some((t) => t.id === "old-task"));
  ok("没有对用户任务发 delete", !state.rejected.some((o) => o.id === "old-task" && o.op === "task.delete"));
  await m.removeTask({ ...rec, taskId: "own-task" });
  ok("自有任务被删除", !state.tasks.some((t) => t.id === "own-task"));
}

console.log("— 英文界面创建的文件夹名 —");
{
  const m = await fresh();
  globalThis.nt.context.language = "en";
  await m.ensureFolder();
  ok("英文名为 Anniversaries", state.folders[0]?.name === "Anniversaries", JSON.stringify(state.folders));
  ok("英文文件夹也是 access: edit", state.folders[0]?.plugin?.access === "edit");
}

console.log(`\n通过 ${pass}，失败 ${fail}`);
process.exit(fail ? 1 : 0);
