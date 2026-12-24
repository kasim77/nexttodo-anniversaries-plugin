/**
 * 桌面「插件卡片」小组件的数据测试：
 *  1) 小组件选哪 2–3 条、怎么排序：置顶优先（置顶超过条数时只显示置顶的）/ 关闭后按离今天远近
 *  2) 卡片标题、说明文字和 HTML 的长度与字段约束（宿主校验：title ≤20、text ≤200、html ≤16KB）
 *  3) 生日/纪念日/倒计时/节日的日期与天数文本、置顶标签、空状态、英文文案、HTML 转义
 *  4) 设置里新增的小组件字段读写与旧数据兼容
 *  5) publishCard 在内容不变时不重复写入，设置改动后重新发布
 */
const state = { storage: {}, cards: {}, writes: 0, language: "zh" };

globalThis.nt = {
  context: {
    get language() {
      return state.language;
    },
  },
  async storageGet(key) {
    return state.storage[key];
  },
  storage: {
    async get(key) {
      return state.storage[key];
    },
    async set(key, value) {
      state.storage[key] = value;
    },
  },
  cards: {
    async set(name, card) {
      state.writes += 1;
      if (card === null) delete state.cards[name];
      else state.cards[name] = card;
    },
  },
};

const { buildCard, pickWidgetEntries, daysAheadOn, publishCard, WIDGET_CARD } = await import("./src/card.ts");
const model = await import("./src/model.ts");
const lunar = await import("./src/lunar.ts");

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

const NOW = new Date(2026, 11, 24, 12, 0, 0); // 2026-12-24
const base = {
  title: "记录",
  kind: "anniversary",
  date: "2026-12-26",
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
function rec(extra = {}) {
  return { ...base, ...extra };
}
function settings(extra = {}) {
  return { startDays: 0, showCount: true, widgetEnabled: true, widgetCount: 3, widgetPinned: true, ...extra };
}
const titles = (entries) => entries.map((e) => e.rec.title);

// 2026-12-24 前后的一组记录
const today = rec({ id: "today", title: "今天的事", date: "2026-12-24" });
const in2 = rec({ id: "in2", title: "两天后", date: "2026-12-26", kind: "birthday" });
const in6 = rec({ id: "in6", title: "六天后", date: "2026-12-30", kind: "countdown" });
const past4 = rec({ id: "past4", title: "四天前", date: "2026-12-20" });
const past20 = rec({ id: "past20", title: "二十天前", date: "2026-12-04" });
const pinSoon = rec({ id: "pinSoon", title: "置顶近", date: "2027-01-05", pinned: true });
const pinFar = rec({ id: "pinFar", title: "置顶远", date: "2027-06-01", pinned: true });
const all = [in6, past4, pinFar, today, past20, in2, pinSoon];

console.log("— 显示条数选项（1–3 条）—");
{
  const one = pickWidgetEntries(all, settings({ widgetCount: 1, widgetPinned: false }), NOW);
  ok("显示 1 条：只取最近的一条", one.length === 1 && titles(one).join(",") === "今天的事", titles(one).join(","));
  const two = pickWidgetEntries(all, settings({ widgetCount: 2, widgetPinned: false }), NOW);
  ok("显示 2 条：取最近的 2 条", two.length === 2 && titles(two).join(",") === "今天的事,两天后", titles(two).join(","));
  const three = pickWidgetEntries(all, settings({ widgetCount: 3, widgetPinned: false }), NOW);
  ok("显示 3 条：取最近的 3 条", three.length === 3 && titles(three).join(",") === "今天的事,两天后,六天后", titles(three).join(","));

  const pinOne = pickWidgetEntries(all, settings({ widgetCount: 1 }), NOW);
  ok("显示 1 条且优先置顶：只显示排最前的置顶", titles(pinOne).join(",") === "置顶近", titles(pinOne).join(","));
  const pinTwo = pickWidgetEntries(all, settings({ widgetCount: 2 }), NOW);
  ok("显示 2 条且优先置顶：两条都来自置顶", titles(pinTwo).join(",") === "置顶近,置顶远", titles(pinTwo).join(","));
  const pinOneNoPin = pickWidgetEntries([today, in2], settings({ widgetCount: 1 }), NOW);
  ok("显示 1 条但没有置顶：按远近取第一条", titles(pinOneNoPin).join(",") === "今天的事", titles(pinOneNoPin).join(","));

  state.language = "zh";
  const oneCard = buildCard([in6, today, in2], settings({ widgetCount: 1, widgetPinned: false }), NOW);
  ok("显示 1 条时卡片只有 1 行", (oneCard.html.match(/class="w-row /g) ?? []).length === 1 && oneCard.text.split("\n").length === 1, oneCard.text);
  const twoCard = buildCard([in6, today, in2], settings({ widgetCount: 2, widgetPinned: false }), NOW);
  ok("显示 2 条时卡片有 2 行", (twoCard.html.match(/class="w-row /g) ?? []).length === 2 && twoCard.text.split("\n").length === 2, twoCard.text);
}

console.log("— 小组件选取与排序（不置顶优先）—");
{
  const picked = pickWidgetEntries(all, settings({ widgetPinned: false }), NOW);
  ok("固定取最近的 3 条（共 7 条记录）：今天 → 2 天后 → 6 天后", titles(picked).join(",") === "今天的事,两天后,六天后" && picked.length === 3, titles(picked).join(","));
  const four = pickWidgetEntries([past4, past20, today], settings({ widgetPinned: false }), NOW);
  ok("过去的排在未来的后面，且离今天近的在前", titles(four).join(",") === "今天的事,四天前,二十天前", titles(four).join(","));
  const onlyPast = pickWidgetEntries([past20, past4], settings({ widgetPinned: false }), NOW);
  ok("全是过去的：由近到远（-4 在 -20 前）", titles(onlyPast).join(",") === "四天前,二十天前", titles(onlyPast).join(","));
}

console.log("— 小组件选取与排序（置顶优先）—");
{
  const picked = pickWidgetEntries(all, settings(), NOW);
  ok("置顶的排最前，其余按远近补足 3 条", titles(picked).join(",") === "置顶近,置顶远,今天的事", titles(picked).join(","));
  const pinnedPast = rec({ id: "pinPast", title: "置顶已过", date: "2026-12-22", pinned: true });
  const mixed = pickWidgetEntries([pinSoon, pinFar, pinnedPast, today], settings(), NOW);
  ok("置顶组内也按远近（未来的在前，已过的在后）", titles(mixed).join(",") === "置顶近,置顶远,置顶已过", titles(mixed).join(","));
  const pinLater = rec({ id: "pinLater", title: "置顶更远", date: "2027-09-01", pinned: true });
  const fourPinned = pickWidgetEntries([pinLater, pinSoon, pinFar, pinnedPast, today], settings(), NOW);
  ok("置顶超过 3 条时只显示置顶的前 3 条（按远近，已过的排在未来之后）", titles(fourPinned).join(",") === "置顶近,置顶远,置顶更远", titles(fourPinned).join(","));
  const fewPinned = pickWidgetEntries([pinSoon, today, in2], settings(), NOW);
  ok("置顶不足 3 条时用非置顶按远近补满", titles(fewPinned).join(",") === "置顶近,今天的事,两天后", titles(fewPinned).join(","));
  const nonePinned = pickWidgetEntries([today, in2], settings(), NOW);
  ok("没有置顶时与关闭置顶优先结果相同", titles(nonePinned).join(",") === "今天的事,两天后", titles(nonePinned).join(","));
}

console.log("— 天数计算 —");
{
  ok("今天返回 0", daysAheadOn(today, NOW) === 0);
  ok("未来返回正数", daysAheadOn(in2, NOW) === 2);
  ok("过去返回负数", daysAheadOn(past4, NOW) === -4);
  const yearly = rec({ date: "2026-03-01", repeat: "yearly" });
  ok("每年重复的记录滚到下一次", daysAheadOn(yearly, NOW) > 0, String(daysAheadOn(yearly, NOW)));
}

console.log("— 卡片内容（中文）—");
{
  state.language = "zh";
  const card = buildCard([in6, past4, today, past20, in2], settings(), NOW);
  ok("标题为「纪念日」", card.title === "纪念日", card.title);
  ok("title 不超过 20 字", card.title.length >= 1 && card.title.length <= 20, String(card.title.length));
  ok("text 在 1–200 字内", card.text.length >= 1 && card.text.length <= 200, String(card.text.length));
  ok("html 不超过 16KB", card.html.length > 0 && card.html.length <= 16384, String(card.html.length));
  ok("没有置顶记录时仍显示 3 行", (card.html.match(/class="w-row /g) ?? []).length === 3, card.html);
  ok("今天显示「今天」", card.html.includes("w-today") && card.html.includes("今天"));
  ok("说明文字含「今天」", card.text.includes("今天的事 · 今天"), card.text);

  const pinnedCard = buildCard(all, settings(), NOW);
  ok("置顶卡片按置顶优先取 3 条", pinnedCard.text.includes("置顶近") && pinnedCard.text.includes("置顶远") && pinnedCard.text.includes("今天的事"), pinnedCard.text);
  ok("置顶记录带「置顶」标签", pinnedCard.html.includes('<span class="w-pin">置顶</span>'));
  ok("置顶标签出现 2 次", (pinnedCard.html.match(/class="w-pin"/g) ?? []).length === 2);
  ok("非置顶记录不带「置顶」标签", !card.html.includes("w-pin"));
  ok("日期紧跟名称放在同一行（不再有单独的第二行 w-sub）", card.html.includes('<span class="w-date">') && !card.html.includes("w-sub"));
  ok("日期按公历 MM/DD 显示", card.html.includes('<span class="w-date">12/24</span>') && card.html.includes('<span class="w-date">12/26</span>'));
  ok("「还有 N 天」在同一行（lead / num / unit 平级）", /<div class="w-cd w-cd-up"><span class="w-lead">还有<\/span><span class="w-num">\d+<\/span><span class="w-unit">天<\/span><\/div>/.test(card.html), card.html);
  ok("置顶卡片里名称后先是日期再是置顶标签", /<span class="w-name">.*?<\/span>\s*<span class="w-date">[^<]+<\/span>\s*<span class="w-pin">置顶<\/span>/.test(pinnedCard.html), pinnedCard.html);

  const pastCard = buildCard([past4, past20], settings({ widgetPinned: false }), NOW);
  ok("过去的记录写「已过」", pastCard.html.includes("已过") && pastCard.text.includes("已过4天"), pastCard.text);
  ok("过去的记录天数按绝对值", pastCard.html.includes(">4<") && pastCard.html.includes(">20<"));

  const up = rec({ id: "up", title: "开始日", date: "2026-11-24", repeat: "none", countUp: true });
  const upCard = buildCard([up, today], settings({ widgetPinned: false }), NOW);
  ok("选择「已经」正计时的记录写「已经30天」", upCard.text.includes("开始日 · 已经30天"), upCard.text);
  ok("HTML 里包含「已经」与 30", upCard.html.includes("已经") && upCard.html.includes(">30<"));

  const xss = buildCard([rec({ title: '<b>"坏"&</b>' })], settings(), NOW);
  ok("标题里的 HTML 被转义", xss.html.includes("&lt;b&gt;&quot;坏&quot;&amp;&lt;/b&gt;") && !xss.html.includes("<b>"));
  ok("卡片 HTML 只含受支持的基础标签", !/<\/?(script|style|img|a|svg|button)\b/i.test(xss.html), xss.html);

  const lunarRec = rec({ title: "农历生日", kind: "birthday", date: "2026-12-20", calendar: "lunar", repeat: "yearly", lunarMonth: 11, lunarDay: 8 });
  const lunarCard = buildCard([lunarRec], settings(), NOW);
  const expectLabel = `${lunar.lunarMonthName(11)}${lunar.lunarDayName(8)}`;
  ok("农历记录日期写农历月日", lunarCard.html.includes(expectLabel), `${expectLabel} / ${lunarCard.html}`);

  const empty = buildCard([], settings(), NOW);
  ok("空记录时也发布空状态卡片", empty.title === "纪念日" && empty.text.length > 0 && empty.html.includes("w-empty"));
  ok("空状态 text 不超过 200 且非空", empty.text.length >= 1 && empty.text.length <= 200, empty.text);
  ok("空状态 html 不超过 16KB", empty.html.length <= 16384);
}

console.log("— 2×4 年龄 / 周年（w-age）—");
{
  state.language = "zh";
  const bday = rec({ id: "mom", title: "妈妈生日", kind: "birthday", date: "1966-12-28", repeat: "yearly" });
  const c1 = buildCard([bday], settings({ widgetPinned: false }), NOW);
  ok("生日在名称后加「60 岁生日」", c1.html.includes('<span class="w-age">60 岁生日</span>'), c1.html);
  ok("年龄在名称与日期之间", /<span class="w-t">妈妈生日<\/span><\/span>\s*<span class="w-age">60 岁生日<\/span>\s*<span class="w-date">12\/28<\/span>/.test(c1.html), c1.html);

  const ann = rec({ id: "ann", title: "结婚纪念", kind: "anniversary", date: "2016-12-30", repeat: "yearly" });
  const c2 = buildCard([ann], settings({ widgetPinned: false }), NOW);
  ok("纪念日加「10 周年」", c2.html.includes('<span class="w-age">10 周年</span>'), c2.html);

  const cd = rec({ id: "cd", title: "交房租", kind: "countdown", date: "2027-01-01", repeat: "none" });
  ok("倒计时不加年龄 / 周年", !buildCard([cd], settings({ widgetPinned: false }), NOW).html.includes("w-age"));

  const noCount = buildCard([bday], settings({ widgetPinned: false, showCount: false }), NOW);
  ok("关闭「显示年龄 / 周年」后不加 w-age", !noCount.html.includes("w-age") && !noCount.html.includes("岁生日"), noCount.html);

  const noYear = rec({ id: "ny", title: "奶奶生日", kind: "birthday", date: "1948-03-01", repeat: "yearly", ignoreYear: true });
  ok("忽略年份的生日不加年龄", !buildCard([noYear], settings({ widgetPinned: false }), NOW).html.includes("w-age"));

  const lunarBday = rec({ id: "lb", title: "农历生日", kind: "birthday", date: "1990-12-20", calendar: "lunar", lunarMonth: 11, lunarDay: 8, repeat: "yearly" });
  const nextL = model.nextDate(lunarBday, NOW);
  const lunarExpect = lunar.lunarAge("1990-12-20", lunar.parseYmd(nextL));
  const c4 = buildCard([lunarBday], settings({ widgetPinned: false }), NOW);
  ok("农历生日按农历岁数算", lunarExpect != null && c4.html.includes(`<span class="w-age">${lunarExpect} 岁生日</span>`), `${lunarExpect} / ${c4.html}`);

  const child = rec({ id: "kid", title: "小宝生日", kind: "birthday", date: "2025-12-30", repeat: "yearly" });
  ok("满 1 岁写「1 岁生日」", buildCard([child], settings({ widgetPinned: false }), NOW).html.includes(">1 岁生日<"));

  state.language = "en";
  const c5 = buildCard([bday], settings({ widgetPinned: false }), NOW);
  ok("英文生日写「60th birthday」", c5.html.includes(">60th birthday<"), c5.html);
  const c6 = buildCard([ann], settings({ widgetPinned: false }), NOW);
  ok("英文纪念日写「10th anniversary」", c6.html.includes(">10th anniversary<"), c6.html);
  const c7 = buildCard([child], settings({ widgetPinned: false }), NOW);
  ok("英文 1 岁写「1st birthday」", c7.html.includes(">1st birthday<"), c7.html);
  state.language = "zh";
}

console.log("— 卡片内容（英文）—");
{
  state.language = "en";
  const card = buildCard([in2, today], settings({ widgetPinned: false }), NOW);
  ok("英文标题为 Anniversaries", card.title === "Anniversaries", card.title);
  ok("英文 title ≤20 字符", card.title.length <= 20, String(card.title.length));
  ok("英文说明含 in / Today", card.text.includes("in 2 days") && card.text.includes("Today"), card.text);
  ok("英文 text ≤200 字符", card.text.length <= 200, String(card.text.length));
  ok("英文 HTML 含 Today", card.html.includes(">Today<"));
  const empty = buildCard([], settings(), NOW);
  ok("英文空状态文案", empty.text === "Nothing yet. Tap to add one.", empty.text);
  state.language = "zh";
}

console.log("— 设置字段读写与旧数据兼容 —");
{
  state.storage = {};
  const d = await model.loadSettings();
  ok("默认 widgetEnabled=true", d.widgetEnabled === true, JSON.stringify(d));
  ok("默认 widgetPinned=true", d.widgetPinned === true, JSON.stringify(d));
  ok("默认 widgetCount=3（显示 3 条）", d.widgetCount === 3, JSON.stringify(d));
  ok("默认设置下小组件显示 3 条", pickWidgetEntries(all, d, NOW).length === 3);

  // 旧版本存下的设置没有小组件字段
  state.storage.settings = { startDays: 5, showCount: false };
  const old = await model.loadSettings();
  ok("旧数据：保留 startDays/showCount，并补默认发布、3 条、优先置顶", old.startDays === 5 && old.showCount === false && old.widgetEnabled === true && old.widgetCount === 3 && old.widgetPinned === true, JSON.stringify(old));

  // 老版本存过 widgetCount 2 / 3：合法值按原选择保留；其他脏值回退 3
  state.storage.settings = { startDays: 0, showCount: true, widgetCount: 2, widgetPinned: true };
  const legacy = await model.loadSettings();
  ok("旧数据 widgetCount=2 保留 2 条", legacy.widgetCount === 2 && legacy.widgetPinned === true, JSON.stringify(legacy));
  state.storage.settings = { startDays: 0, showCount: true, widgetCount: 1 };
  ok("widgetCount=1 保留 1 条", (await model.loadSettings()).widgetCount === 1);
  state.storage.settings = { startDays: 0, showCount: true, widgetCount: 99 };
  ok("越界 widgetCount 回退 3 条", (await model.loadSettings()).widgetCount === 3);
  state.storage.settings = { startDays: 0, showCount: true, widgetCount: "2" };
  ok("字符串 widgetCount 回退 3 条", (await model.loadSettings()).widgetCount === 3);

  await model.saveSettings({ startDays: 0, showCount: true, widgetEnabled: false, widgetCount: 2, widgetPinned: false });
  const saved = await model.loadSettings();
  ok("保存关闭小组件、2 条、不优先置顶后读回一致", saved.widgetEnabled === false && saved.widgetCount === 2 && saved.widgetPinned === false, JSON.stringify(saved));

  state.storage.settings = { startDays: 0, showCount: true, widgetEnabled: "yes", widgetPinned: "yes" };
  const bad = await model.loadSettings();
  ok("非布尔 true 的 widgetEnabled / widgetPinned 当作关闭", bad.widgetEnabled === false && bad.widgetPinned === false, JSON.stringify(bad));
  state.storage.settings = { startDays: 0, showCount: true, widgetEnabled: true, widgetPinned: true };
  const t2 = await model.loadSettings();
  ok("widgetEnabled / widgetPinned 明确为 true 时保持 true", t2.widgetEnabled === true && t2.widgetPinned === true);
}

console.log("— publishCard 去重与重新发布 —");
{
  const farPinned = rec({ id: "farPinned", title: "置顶远", date: "2027-06-01", pinned: true });
  state.storage = {
    records: [today, in2, in6, farPinned],
    settings: { startDays: 0, showCount: true, widgetPinned: true },
  };
  state.cards = {};
  state.writes = 0;
  state.language = "zh";
  await publishCard();
  await publishCard();
  ok("内容没变时只写一次卡片", state.writes === 1, String(state.writes));
  ok("卡片写到了固定名字下", state.cards[WIDGET_CARD]?.title === "纪念日", JSON.stringify(state.cards));
  ok("固定发布 3 条记录", state.cards[WIDGET_CARD]?.text.split("\n").length === 3, state.cards[WIDGET_CARD]?.text);
  ok("置顶优先时置顶项排第一", state.cards[WIDGET_CARD]?.text.startsWith("置顶远"), state.cards[WIDGET_CARD]?.text);

  state.storage.settings = { startDays: 0, showCount: true, widgetPinned: false };
  await publishCard();
  ok("设置变化后重新发布", state.writes === 2, String(state.writes));
  ok("关闭置顶优先后按远近排序，仍为 3 条", state.cards[WIDGET_CARD]?.text.startsWith("今天的事") && state.cards[WIDGET_CARD]?.text.split("\n").length === 3, state.cards[WIDGET_CARD]?.text);

  state.storage.records = [in6, past4];
  await publishCard();
  ok("记录变化后重新发布", state.writes === 3, String(state.writes));
  ok("记录变化后的内容按新记录重算", state.cards[WIDGET_CARD]?.text.includes("六天后") && state.cards[WIDGET_CARD]?.text.includes("四天前"), state.cards[WIDGET_CARD]?.text);

  state.language = "en";
  await publishCard();
  ok("语言变化后重新发布英文卡片", state.writes === 4 && state.cards[WIDGET_CARD]?.title === "Anniversaries", `${state.writes} ${state.cards[WIDGET_CARD]?.title}`);
  state.language = "zh";

  state.storage.settings = { startDays: 0, showCount: true, widgetEnabled: false, widgetPinned: false };
  await publishCard();
  ok("关闭桌面小组件后撤下卡片", state.writes === 5 && !(WIDGET_CARD in state.cards), `${state.writes} ${JSON.stringify(state.cards)}`);
  await publishCard();
  ok("撤下后内容不变时不重复写", state.writes === 5, String(state.writes));

  state.storage.settings = { startDays: 0, showCount: true, widgetEnabled: true, widgetPinned: false };
  await publishCard();
  ok("重新开启后再次发布中文卡片", state.writes === 6 && state.cards[WIDGET_CARD]?.title === "纪念日", `${state.writes} ${state.cards[WIDGET_CARD]?.title}`);

  state.storage.settings = { startDays: 0, showCount: true, widgetEnabled: true, widgetCount: 1, widgetPinned: false };
  await publishCard();
  ok("条数改成 1 后重新发布 1 条", state.writes === 7 && state.cards[WIDGET_CARD]?.text.split("\n").length === 1, `${state.writes} ${state.cards[WIDGET_CARD]?.text}`);
}

console.log(`\n结果: ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
