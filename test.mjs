import {
  toLunar,
  nextLunar,
  lunarText,
  zodiacOf,
  constellationOf,
  solarAge,
  lunarAge,
  lifeSpan,
  daysBetween,
  parseYmd,
  ymd,
} from "./src/lunar.ts";
import { buildDue } from "./src/model.ts";

let pass = 0;
let fail = 0;

function check(name, actual, expected) {
  const ok = String(actual) === String(expected);
  if (ok) {
    pass += 1;
    console.log(`  ok   ${name} = ${actual}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}: got ${actual}, want ${expected}`);
  }
}

const todayTest = new Date(2026, 11, 13, 12);

console.log("— 公历转农历 —");
const l1 = toLunar("2026-12-13");
check("2026-12-13 农历月", l1?.month, 11);
check("2026-12-13 农历日", l1?.day, 5);
check("2026-12-13 闰月", l1?.leap, false);
check("2026-12-13 干支", l1?.stemBranch, "丙午");
check("农历文字", lunarText(l1), "冬月初五");

console.log("— 下一次农历日期 —");
check("下次冬月初五", nextLunar(11, 5, todayTest), "2026-12-13");
check("下次八月十五", nextLunar(8, 15, todayTest), "2027-09-15");
check("下次正月初一", nextLunar(1, 1, todayTest), "2027-02-06");

console.log("— 闰月不误判（2025 闰六月）—");
check("闰六月初一", ymdDate("2025-07-25"), "2025-07-25");
check("六月初一 应为 2025-06-25", nextLunar(6, 1, new Date(2025, 5, 1, 12)), "2025-06-25");

console.log("— 生肖与星座 —");
check("生肖(丙午)", zodiacOf(l1, true), "马");
check("生肖英文", zodiacOf(l1, false), "Horse");
check("12-13 星座", constellationOf(12, 13, true), "射手座");
check("12-22 星座", constellationOf(12, 22, true), "摩羯座");
check("1-19 星座", constellationOf(1, 19, true), "摩羯座");
check("1-20 星座", constellationOf(1, 20, true), "水瓶座");
check("3-5 星座", constellationOf(3, 5, true), "双鱼座");

console.log("— 年龄 —");
check("2018-03-05 到 2026-12-13", solarAge("2018-03-05", todayTest), 8);
check("2018-12-20 到 2026-12-13", solarAge("2018-12-20", todayTest), 7);
check("农历年龄 2018 正月十五", lunarAge("2018-03-02", todayTest), 8);

console.log("— 生命日 —");
const span = lifeSpan("1990-05-20", todayTest);
check("已活年", span?.years, 36);
check("已活月", span?.months, 6);
check("已活日", span?.days, 23);
check("总天数", span?.totalDays, daysBetween(parseYmd("1990-05-20"), todayTest));

console.log("— 日期工具 —");
check("daysBetween 跨月", daysBetween(parseYmd("2026-11-30"), parseYmd("2026-12-01")), 1);
check("daysBetween 同年", daysBetween(parseYmd("2026-01-01"), parseYmd("2026-12-31")), 364);
check("非法日期", parseYmd("2026-02-30"), null);
check("闰年 2-29", ymdDate("2024-02-29"), "2024-02-29");

/* 写进 NextTodo 的每个对象都得是纯 JSON：带一个 undefined 值就会被桥拒掉。 */
function strayUndefined(value, path = "$") {
  if (value === undefined) return [path];
  if (Array.isArray(value)) return value.flatMap((item, i) => strayUndefined(item, `${path}[${i}]`));
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    const own = keys.some((k) => value[k] === undefined) ? [path] : [];
    return [...own, ...keys.flatMap((k) => strayUndefined(value[k], `${path}.${k}`))];
  }
  return [];
}

console.log("— 写进 NextTodo 的载荷 —");
const base = {
  id: "r1",
  title: "姐姐生日",
  kind: "birthday",
  date: "1998-09-30",
  calendar: "lunar",
  lunarMonth: 8,
  lunarDay: 15,
  repeat: "yearly",
  remindOn: false,
  remindDays: 0,
  remindTime: "09:00",
  pinned: false,
  note: "",
  createdAt: 0,
};

const quiet = buildDue(base, todayTest);
check("未开提醒不带 reminders", "reminders" in quiet, false);
check("每年重复 every", quiet.repeat.every, 12);
check("农历重复带 lunar", quiet.repeat.lunar, true);

const loud = buildDue({ ...base, remindOn: true, remindDays: 3 }, todayTest);
check("开提醒带一条", loud.reminders.length, 1);
check("提前 3 天", loud.reminders[0].days, 3);

const noRepeat = buildDue({ ...base, repeat: "none" }, todayTest);
check("不重复不带 repeat", "repeat" in noRepeat, false);
check("不重复取原日期", noRepeat.date, "1998-09-30");

const badDate = buildDue({ ...base, date: "2026-02-30" }, todayTest);
check("坏日期不出 due", badDate, "null");

for (const [name, due] of [
  ["quiet", quiet],
  ["loud", loud],
  ["noRepeat", noRepeat],
]) {
  const stray = strayUndefined(due);
  check(`${name} 无 undefined`, stray.length ? stray.join(",") : "none", "none");
}

function ymdDate(s) {
  const d = parseYmd(s);
  return d ? ymd(d) : "null";
}

console.log(`\n通过 ${pass}，失败 ${fail}`);
process.exit(fail ? 1 : 0);
