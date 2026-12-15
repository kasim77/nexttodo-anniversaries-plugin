/**
 * `solarlunar` ships its types next to the package but does not list them in `exports`, so TypeScript
 * in `bundler` resolution cannot find them. These are the same declarations, kept here.
 */
declare module "solarlunar" {
  export interface SolarLunarResult {
    lYear: number;
    lMonth: number;
    lDay: number;
    animal: string;
    yearCn: string;
    monthCn: string;
    dayCn: string;
    cYear: number;
    cMonth: number;
    cDay: number;
    gzYear: string;
    gzMonth: string;
    gzDay: string;
    isToday: boolean;
    isLeap: boolean;
    nWeek: number;
    ncWeek: string;
    isTerm: boolean;
    term: string;
  }

  interface SolarLunar {
    solar2lunar(year?: number, month?: number, day?: number): SolarLunarResult | -1;
    lunar2solar(
      year: number,
      month: number,
      day: number,
      isLeapMonth?: boolean,
    ): SolarLunarResult | -1;
    toChinaMonth(month: number): string;
    toChinaDay(day: number): string;
  }

  const solarlunar: SolarLunar;
  export default solarlunar;
}
