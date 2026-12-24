# 开发说明

面向开发者：构建、调试、发布与内部数据格式。用户向说明见 [README.md](README.md) / [README.en.md](README.en.md)。

## 环境

- Node.js 22.12 或更新版本
- NextTodo 开发者模式（`npm run dev` 联调时使用）

## 命令

```bash
npm install
npm run dev                # 监听源码，改动后几秒内重建，配合 NextTodo 开发者模式
npm run build              # tsc 类型检查 + 打包 dist/plugin.zip（并解开到 dist/plugin/）
npm run check -- --strict  # 按社区规范严格校验 dist/plugin.zip，0 条问题才算通过
npm test                   # 日期滚动、插件自有文件夹、设置同步的测试
node test-years.mjs        # 「即将到来的周年」计算测试
node preview.mjs           # 用本机 Chrome 渲染列表与设置页预览（需临时安装 playwright-core）
```

`preview.mjs` 依赖 `playwright-core` 与本机 Chrome；它不是运行时依赖，按需用 `npm install playwright-core --no-save` 临时装上即可。

## 目录结构

| 路径 | 内容 |
|---|---|
| `src/main.ts` | 界面与交互：列表、展开详情、四类表单、设置、删除确认；置顶重排、到顶/到底回弹等 anime.js 动效 |
| `src/model.ts` | 记录与设置读写、日期滚动 `nextDate`、任务标题/重复规则、插件自有文件夹 `ensureFolder`、任务同步 `syncTask` / `removeTask` |
| `src/lunar.ts` | 农历换算表（与国务院公布日期一致，不用浏览器 ICU）、年龄、生肖、星座、日期工具 |
| `src/family-drawer.ts` | 底部弹层的 WAAPI 展开/退场动画（高度与视图过渡，遵守 `prefers-reduced-motion`） |
| `src/solar-pin.ts` | 卡片右上角置顶图钉几何（Solar `pin-circle`，by 480 Design，CC BY 4.0，见文件头注释） |
| `src/style.css` | 全部由宿主 `--nt-*` 变量与 `color-mix()` 派生，不写固定颜色 |
| `plugin.json` | 插件清单：名称、版本、`api`（当前 `1.1`）、入口、截图；`permissions` 不申请任何权限 |
| `assets/preview.png` | 社区展示截图：手机竖屏 1170×2532（390 宽 @3x），浅色默认主题，虚构示例数据 |

## 权限与自有文件夹

插件声明 `api: "1.1"`，不申请 `read` / `write` / `network`，所有事务都在插件自己的文件夹内完成：

- `ensureFolder()` 在 `nt.data().folders` 中找 `plugin.id === nt.context.plugin` 的文件夹；没有就 `folder.create` 新建 `access: "edit"` 的「纪念日」/「Anniversaries」。根目录若已有同名普通文件夹会冲突，此时回退到备选名「纪念日日程」/「Anniversaries dates」。
- 没有 `read` 时 `nt.data()` 只返回插件自有文件夹及其事项；`nt.apply` 对自有文件夹内的事项 `task.create` / `task.update` / `task.delete` 不需要 `write`。
- `syncTask()` 先用 `ownsTask()` 确认 `rec.taskId` 仍在自有文件夹内才更新；否则直接新建到自有文件夹并覆盖 `taskId`。`removeTask()` 同样只删自有文件夹里的任务，不触碰用户自己的事项。
- 2.22.0 及以前把任务建在普通「纪念日」文件夹里。这些旧任务不在插件权限范围内，升级后不会被改动；重新保存/改设置时会为对应记录在自有文件夹里新建任务。旧副本由用户手动清理，README 的常见问题已说明。

## 插件存储（`nt.storage`）

| 键 | 类型 | 说明 |
|---|---|---|
| `records` | `Rec[]` | 所有纪念日记录，见下表 |
| `settings` | `{ startDays: number; showCount: boolean }` | 全局设置，`startDays` 夹在 0–30 |
| `anniversariesFolderId` | `string` | 插件自有文件夹的 id，跨设备共用 |

`Rec` 字段：

| 字段 | 说明 |
|---|---|
| `id` | 记录 id |
| `taskId?` | 对应 NextTodo 事项 id；未创建或已删时缺省 |
| `title` | 名称 |
| `kind` | `countdown` / `anniversary` / `birthday` / `festival` |
| `date` | 对应公历日 `YYYY-MM-DD`（起算日或出生日） |
| `calendar` | `solar` / `lunar` |
| `lunarMonth?` `lunarDay?` | 农历月（1–12）、日（1–30），`calendar === "lunar"` 时使用 |
| `repeat` | `yearly` / `monthly` / `none` |
| `remindOn` `remindDays` `remindTime` | 提前几天、几点提醒 |
| `pinned` | 是否置顶 |
| `countUp?` | 卡片大号天数方向：`true` 为「已经」，缺省为「还有」 |
| `showInTodo` | 是否为该记录创建/保留日历待办 |
| `ignoreYear?` | 忽略年份的生日（不算年龄/生肖） |
| `note` | 备注（表单已不输入，旧数据保留并写入任务描述） |
| `createdAt` | 创建时间戳 |

### 事项同步规则

- 标题：`⏳` 倒计时、`⭐` 纪念日、`🎂` 生日、`🎉` 节日 + 名称；`showCount` 开启时，按该次到期日追加「N 岁生日」/「N 周年」（`ignoreYear` 不追加）。
- 到期与重复：`nextDate()` 每次按当前日期滚到下一次发生日；`yearly` 写 12 个月重复，农历用 `{ every: 12, unit: "month", lunar: true, days: [lunarDay] }`；`monthly` 写 1 个月重复；`none` 固定日期。
- 开始时间：`start = due.date − startDays`，每次同步重算；`startDays = 0` 更新时写 `start: null`。
- 同一记录的重复同步为幂等：已有 `taskId` 且仍在自有文件夹内则 `task.update`，被删则新建。

## 截图与发布

1. 修改 `plugin.json`（列表会校验字段，不能有多余键）：升级 `version`；`api` 最低 `1.1`（自有文件夹需要）；`screenshots` 为 1–5 张 PNG/JPEG/WebP（单张 ≤ 1 MB，手机竖屏宽度约 1080，浅色默认主题）。截图不要贴进 README。
2. `npm run build` 后 `npm run check -- --strict` 必须 0 条问题；`README.md` / `README.en.md` 只允许开头一段加 `怎么用` / `设置` / `权限` / `常见问题` 四节（英文对应 `How to use` / `Settings` / `Permissions` / `FAQ`），不写命令与截图。
3. 发布 GitHub Release：tag 为 `v<version>`，附件固定命名 `plugin.zip`（内容即 `dist/plugin.zip`）。NextTodo 的插件更新只读取最新的正式 Release 附件。
4. 社区列表条目（nexttodo-plugins 仓库）中的 `plugin.json` 需与本仓库同版本 Release 的清单逐字段一致；列表统计每天刷新一次。

LICENSE 为 MIT。
