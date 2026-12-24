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
| `src/card.ts` | 桌面小组件卡片：`pickWidgetEntries` 选取/排序（固定取最近 3 条、置顶优先开关）、`buildCard` 生成标题/说明/HTML、`publishCard` 调 `nt.cards.set`（内容不变不重写） |
| `src/background.ts` | 后台入口（不显示界面）：启动时、`context` 语言变化、`card.refresh`（接口 1.7，过零点/通知到时）重算并发布卡片 |
| `cards.css` | 卡片样式（宿主净化后注入 shadow root）：只用 `div`/`span`、`--nt-*` 变量；`@container` 适配宽/窄，`@media (max-height)` 适配矮卡片，2×4（310×150 左右）放大一档字号 |
| `background.html` | 后台入口页，仅加载 `src/background.ts` |
| `plugin.json` | 插件清单：名称、版本、`api`（当前 `1.7`）、入口、`background`、`cards: { css: "cards.css" }`、截图；`permissions` 不申请任何权限 |
| `assets/preview.png` | 社区展示截图：手机竖屏 1170×2532（390 宽 @3x），浅色默认主题，虚构示例数据 |

## 权限与自有文件夹

插件声明 `api: "1.7"`（`cards` 需 1.5、`@container` 与卡片留白变量需 1.6、`card.refresh` 与卡片按钮需 1.7），不申请 `read` / `write` / `network`，所有事务都在插件自己的文件夹内完成：

- `ensureFolder()` 在 `nt.data().folders` 中找 `plugin.id === nt.context.plugin` 的文件夹；没有就 `folder.create` 新建 `access: "edit"` 的「纪念日」/「Anniversaries」。根目录若已有同名普通文件夹会冲突，此时回退到备选名「纪念日日程」/「Anniversaries dates」。
- 没有 `read` 时 `nt.data()` 只返回插件自有文件夹及其事项；`nt.apply` 对自有文件夹内的事项 `task.create` / `task.update` / `task.delete` 不需要 `write`。
- `syncTask()` 先用 `ownsTask()` 确认 `rec.taskId` 仍在自有文件夹内才更新；否则直接新建到自有文件夹并覆盖 `taskId`。`removeTask()` 同样只删自有文件夹里的任务，不触碰用户自己的事项。
- 2.22.0 及以前把任务建在普通「纪念日」文件夹里。这些旧任务不在插件权限范围内，升级后不会被改动；重新保存/改设置时会为对应记录在自有文件夹里新建任务。旧副本由用户手动清理，README 的常见问题已说明。

## 插件存储（`nt.storage`）

| 键 | 类型 | 说明 |
|---|---|---|
| `records` | `Rec[]` | 所有纪念日记录，见下表 |
| `settings` | `{ startDays: number; showCount: boolean; widgetEnabled: boolean; widgetCount: 1 \| 2 \| 3; widgetPinned: boolean }` | 全局设置，`startDays` 夹在 0–30；缺省 `showCount: true`、`widgetEnabled: true`、`widgetCount: 3`、`widgetPinned: true`；旧数据缺字段补默认，`widgetCount` 只认 1/2/3（其余回退 3） |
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

- 标题：`⏳` 倒计时、`⭐` 纪念日、`🎂` 生日、`🎉` 节日 + 名称；`showCount` 开启时，按该次到期日追加「N 岁生日」/「N 周年」（`ignoreYear` 不追加）；2×4 小组件卡片的 `w-age` 用同一口径。
- 到期与重复：`nextDate()` 每次按当前日期滚到下一次发生日；`yearly` 写 12 个月重复，农历用 `{ every: 12, unit: "month", lunar: true, days: [lunarDay] }`；`monthly` 写 1 个月重复；`none` 固定日期。
- 开始时间：`start = due.date − startDays`，每次同步重算；`startDays = 0` 更新时写 `start: null`。
- 同一记录的重复同步为幂等：已有 `taskId` 且仍在自有文件夹内则 `task.update`，被删则新建。

## 桌面小组件卡片

- 宿主没有单独的「纪念日」原生小组件（系统日历自带的「纪念日」卡片与本插件无关）；插件通过 `nt.cards.set("days", card)` 发布一张卡片，用户在桌面添加 NextTodo 的「插件卡片」小组件并选中它（默认放上 2×2，可拉到 2×4；宿主文档按「行×列」记，2×4 即 2 行高 × 4 列宽，约 310×150dp，2×2 约 150×150dp）。两种尺寸内容不同，由 `cards.css` 的容器查询按宽度切换，卡片 HTML 始终输出全部字段：
  - **2×4 宽卡片**（内容宽 ≥250px）：每条一行写全 —— 名称、`w-age` 年龄 / 周年（「60 岁生日」「10 周年」，随 `showCount` 开关，`ignoreYear` 不算，倒计时 / 节日不输出；按这次发生日算，公历 `solarAge`、农历 `lunarAge`，英文 `60th birthday` / `10th anniversary`）、小字日期（公历 `MM/DD`、农历月日）、置顶标签，右侧「还有 N 天」整组平级不换行。
  - **2×2 窄卡片**（内容宽 ≤160px）：只留名称 +「还有 N 天」，`w-age`、`w-date`、`w-pin` 全部 `display:none`（置顶仍排在前，只是不画标签）；3 条时每条单行，名称 12.5px、数字 16px。按显示条数再放大（`@container (max-width:160px)`，放在文件末尾以覆盖窄卡基础规则；**只按宽度查询，不带 `min-height`**——宿主卡片容器可能只提供宽度查询，带高度条件时整块规则在真机上会失效）：1 条（`:only-child`）上下两行居中——名称 15px/700 在上（完整不截断，色点 `w-dot` 隐藏）、「还有 N 天」在下，数字 34px、`w-lead`/`w-unit` 12px、今天 22px；2 条（`:first-child:nth-last-child(2)`）每行单行舒展，数字 22px、今天 16px、名称 13.5px、`w-lead`/`w-unit` 10.5px、行内边距 9px。≤96px 的兜底竖排规则保留。
- 卡片字段：`title`「纪念日 / Anniversaries」（≤20 字）、`text` 每条一行「名称 · 还有 N 天（MM/DD）」（≤200 字，读屏用，仍含日期）、`html` 自绘 ≤3 行（≤16KB，仅 `div`/`span`，样式在 `cards.css`）。
- 选取规则 `pickWidgetEntries()`：条数取设置 `widgetCount`（1–3 条，默认 3）；`widgetPinned` 开时置顶排前（组内也按离今天远近，置顶多于所选条数时只显示置顶的前几条，不够用非置顶按远近补足）；关时全部按远近取最近 N 条。远近口径与列表一致：未来（含今天）按天数升序在前，已过的按天数降序在后。`days` 为负且记录选了 `countUp` 时写「已经 N 天」。
- 设置页「桌面小组件」分组：`widgetEnabled` 开关（默认开，关时 `nt.cards.set("days", null)` 撤下卡片，开时重新发布并自动弹出 `renderWidgetGuide()` 步骤引导）、「显示条数」分段 `1 / 2 / 3`（`data-act="widget-count"`，`widgetCount`，默认 3）、`widgetPinned` 开关（说明文案随所选条数动态变化）。分组内不再有单独的引导按钮，`renderWidgetGuide()` 只在 `widgetEnabled` 由关到开时自动弹出（`widgetGuideOpen`）。在宿主设置对话框（`place === "settings"`）里改动即时落盘并 `publishCard()`，否则离开设置页时保存。引导弹层只含标题、1–4 步与「知道了」按钮（无说明与排查提示）：双指捏合桌面或长按空白处 → 底部「小组件」/「卡片」→ 搜索 NextTodo 或滑到最底部「插件」分组 → 放下「插件卡片」并选「纪念日」→ 拖动边框调大小（2×4 显示名称、岁数 / 周年、日期和天数；2×2 只显示名称和天数）。步骤写通用 Android 路径，不绑定具体厂商。插件 API 不能把小组件直接放上桌面，只能引导。
- 刷新时机：主页面每次保存记录/置顶/切换正计时/改设置（含 `showCount`、`widgetCount`）后调用 `publishCard()`；后台启动时、语言切换（`context`）和 `card.refresh`（Android，过零点或通知到时）重算。`publishCard` 以「语言 + 卡片 JSON」去重，内容不变不写入（避免占每分钟 60 次写入额度）。
- `test-widget.mjs` 覆盖条数 1–3、选取排序、年龄 / 周年文本（公历 / 农历 / 英文 / 忽略年份 / 关闭开关）、天数与日期文本、空状态、中英文长度约束、设置读写与旧数据兼容、`publishCard` 去重与撤下 / 重发。

## 截图与发布

1. 修改 `plugin.json`（列表会校验字段，不能有多余键）：升级 `version`；`api` 最低 `1.1`（自有文件夹需要）；`screenshots` 为 1–5 张 PNG/JPEG/WebP（单张 ≤ 1 MB，手机竖屏宽度约 1080，浅色默认主题）。截图不要贴进 README。
2. `npm run build` 后 `npm run check -- --strict` 必须 0 条问题；`README.md` / `README.en.md` 只允许开头一段加 `怎么用` / `设置` / `权限` / `常见问题` 四节（英文对应 `How to use` / `Settings` / `Permissions` / `FAQ`），不写命令与截图。
3. 发布 GitHub Release：tag 为 `v<version>`，附件固定命名 `plugin.zip`（内容即 `dist/plugin.zip`）。NextTodo 的插件更新只读取最新的正式 Release 附件。
4. 社区列表条目（nexttodo-plugins 仓库）中的 `plugin.json` 需与本仓库同版本 Release 的清单逐字段一致；列表统计每天刷新一次。

LICENSE 为 MIT。
