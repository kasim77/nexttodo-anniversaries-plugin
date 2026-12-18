/**
 * 验证列表行"周年数"算法：yearsElapsed = 今天 - 起始日 > 0 且满整年，
 * 公历用 solarAge、农历用 lunarAge，与 main.ts 的实现一致。
 */
import { solarAge, lunarAge, parseYmd, daysBetween } from "./src/lunar.ts";

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  if (Object.is(got, want)) { pass++; }
  else { fail++; console.error(`✗ ${name}: got ${got}, want ${want}`); }
};

// 模拟 yearsElapsed 的核心：起始日在今天(2026-12-18)之前，且满 N 整年。
function yearsLike(dateStr, calendar, now) {
  const base = parseYmd(dateStr);
  if (!base || daysBetween(base, now) <= 0) return null;
  const y = calendar === "lunar" ? lunarAge(dateStr, now) : solarAge(dateStr, now);
  return y !== null && y > 0 ? y : null;
}
const now = parseYmd("2026-12-18");

// 结婚 2019/03/22 → 到今天满 7 周年
eq("结婚公历7周年", yearsLike("2019-03-22", "solar", now), 7);
// 在一起 2016/07/06 → 满 10 周年
eq("在一起公历10周年", yearsLike("2016-07-06", "solar", now), 10);
// 起始日就是今天 → 不显示
eq("当天不显示", yearsLike("2026-12-18", "solar", now), null);
// 起始日在未来 → 不显示
eq("未来不显示", yearsLike("2027-03-22", "solar", now), null);
// 未满一年（去年今天之后） → 不显示
eq("未满一年不显示", yearsLike("2026-06-01", "solar", now), null);
// 刚好满一年（去年今天） → 1
eq("刚好一年", yearsLike("2025-12-18", "solar", now), 1);
// 闰日 2020/02/29 → 到 2026/12/18 满 6 周年（solarAge 规则）
eq("闰日公历", yearsLike("2020-02-29", "solar", now), 6);

console.log(`周年算法: ${pass} pass / ${fail} fail`);
if (fail) process.exit(1);
