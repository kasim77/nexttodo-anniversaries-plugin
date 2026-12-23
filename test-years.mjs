/**
 * 验证列表行与详情页共用的「下一次即将到的周年」算法 upcomingYears：
 * 按下一次发生日期（nextDate）算整年，公历用 solarAge、农历用 lunarAge，
 * 与 main.ts 的实现一致。
 */
import { solarAge, lunarAge, parseYmd, daysBetween } from "./src/lunar.ts";
import { nextDate } from "./src/model.ts";

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (Object.is(got, want)) { pass++; }
  else { fail++; console.error(`✗ ${name}: got ${got}, want ${want}`); }
};

function upcomingYears(rec, now) {
  const base = parseYmd(rec.date);
  if (!base || daysBetween(base, now) <= 0) return null;
  const on = parseYmd(nextDate(rec, now) ?? "");
  if (!on) return null;
  const y = rec.calendar === "lunar" ? lunarAge(rec.date, on) : solarAge(rec.date, on);
  return y !== null && y > 0 ? y : null;
}

const now = parseYmd("2026-12-18");
const rec = (date, extra = {}) => ({
  kind: "anniversary", date, calendar: "solar", repeat: "yearly", ...extra,
});

// 结婚 2019/03/22 → 下一次 2027/03/22 为 8 周年（已过 7 周年）
eq("结婚公历8周年", upcomingYears(rec("2019-03-22"), now), 8);
// 在一起 2016/07/06 → 下一次 2027/07/06 为 11 周年
eq("在一起公历11周年", upcomingYears(rec("2016-07-06"), now), 11);
// 起始日就是今天 → 下一次是明年，但距今不足一年，不显示
eq("当天不显示", upcomingYears(rec("2026-12-18"), now), null);
// 起始日在未来 → 不显示
eq("未来不显示", upcomingYears(rec("2027-03-22"), now), null);
// 未满一年（2026-06-01 起）→ 下一次 2027-06-01 为 1 周年
eq("未满一年显示1周年", upcomingYears(rec("2026-06-01"), now), 1);
// 刚好满一年（去年今天）→ 今天就是下一次，为 1 周年
eq("当天即周年日", upcomingYears(rec("2025-12-18"), now), 1);
// 闰日 2020/02/29 → 下一次 2027/02/28 按 solarAge 规则为 6 周年
eq("闰日公历", upcomingYears(rec("2020-02-29"), now), 6);
// 不重复且已过 → 不显示
eq("不重复已过不显示", upcomingYears(rec("2019-03-22", { repeat: "none" }), now), null);

console.log(`周年算法: ${pass} pass / ${fail} fail`);
if (fail) process.exit(1);
