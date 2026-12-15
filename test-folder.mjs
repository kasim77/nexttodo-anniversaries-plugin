/**
 * 文件夹归拢逻辑的测试：mock 全局 nt，验证
 *  1) 没有文件夹时 create 一个「纪念日」文件夹
 *  2) 新建 / 更新的日程都带 folder_id
 *  3) 根目录里的老日程被 task.update 迁进文件夹
 *  4) 已存在同名文件夹时直接复用，不重复创建
 *
 * model.ts 里有模块级缓存（folderIdCache），每个场景用带 query 的动态 import 拿到独立实例，
 * 保证场景之间互不污染。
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
    context: { language: "zh" },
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
        if (op.op === "folder.create") state.folders.push({ id: op.id, name: op.name });
        if (op.op === "task.create") state.tasks.push({ id: op.id, folder_id: op.folder_id ?? null });
        if (op.op === "task.update") {
          const t = state.tasks.find((x) => x.id === op.id);
          if (t && "folder_id" in op) t.folder_id = op.folder_id;
        }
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

console.log("— 确保文件夹存在 —");
{
  const m = await fresh();
  const fid = await m.ensureFolder();
  ok("新建了文件夹", state.applied.some((o) => o.op === "folder.create"));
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
  ok("task.create 带 folder_id", create?.folder_id === state.folders[0]?.id, JSON.stringify(create));
  ok("日程进入文件夹", state.tasks.find((t) => t.id === tid)?.folder_id === state.folders[0]?.id);
}

console.log("— 根目录老日程被迁移 —");
{
  const m = await fresh();
  state.folders = [{ id: "folder-x", name: "纪念日" }];
  state.storage["anniversariesFolderId"] = "folder-x";
  state.tasks = [{ id: "old-task", folder_id: null }];
  await m.migrateRootTasks([{ ...rec, taskId: "old-task" }]);
  const move = state.applied.find((o) => o.op === "task.update" && o.id === "old-task");
  ok("发出 task.update 迁移", Boolean(move));
  ok("迁移到纪念日文件夹", move?.folder_id === "folder-x", JSON.stringify(move));
  ok("没有重复建文件夹", !state.applied.some((o) => o.op === "folder.create"));
}

console.log("— 已在文件夹的日程不重复迁移 —");
{
  const m = await fresh();
  state.folders = [{ id: "folder-x", name: "纪念日" }];
  state.storage["anniversariesFolderId"] = "folder-x";
  state.tasks = [{ id: "already", folder_id: "folder-x" }];
  await m.migrateRootTasks([{ ...rec, taskId: "already" }]);
  ok("已就位则无写操作", state.applied.length === 0, JSON.stringify(state.applied));
}

console.log("— 英文界面创建的文件夹名 —");
{
  const m = await fresh();
  globalThis.nt.context.language = "en";
  await m.ensureFolder();
  ok("英文名为 Anniversaries", state.folders[0]?.name === "Anniversaries", JSON.stringify(state.folders));
}

console.log(`\n通过 ${pass}，失败 ${fail}`);
process.exit(fail ? 1 : 0);
