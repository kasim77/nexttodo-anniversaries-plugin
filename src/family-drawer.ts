/**
 * Family Drawer 动画原生适配
 * 来源：Cult UI / Family Drawer（MIT，Copyright (c) 2023 Jordan-Gilliam）
 *   https://www.cult-ui.com/docs/components/family-drawer
 *   https://www.cult-ui.com/r/family-drawer.json
 *
 * 当前工程是 NextTodo 插件（TypeScript + Vite 单文件 iframe），不是 React 项目，
 * 因此不引入 motion / vaul / react-use-measure / @radix-ui/react-slot，
 * 而是用官方源码中的精确动画参数，通过原生 Web Animations API 复现核心动效：
 *   - FamilyDrawerContent：高度跟随测量值，0.27s，ease [0.25, 1, 0.5, 1]
 *   - FamilyDrawerAnimatedContent：opacity 0→1 + scale 0.96→1，
 *     时长 = clamp(|Δheight| / 500, 0.15, 0.27) s，ease [0.26, 0.08, 0.25, 1]
 *   - 首次打开：底部滑入（Vaul 的抽屉进场）
 *   - 尊重 prefers-reduced-motion；所有动画结束后自动清理，不锁住内联样式
 */

export const FD = {
  /** FamilyDrawerContent 高度过渡时长（ms） */
  heightDuration: 270,
  heightEase: "cubic-bezier(0.25, 1, 0.5, 1)",
  /** FamilyDrawerAnimatedContent 视图切换缓动 */
  viewEase: "cubic-bezier(0.26, 0.08, 0.25, 1)",
  /** MIN_DURATION / MAX_DURATION（ms） */
  minDuration: 150,
  maxDuration: 270,
  /** 高度差换算时长的分母（px / s） */
  heightDivisor: 500,
  /** initial / exit scale */
  viewScale: 0.96,
  /** 退场时长（ms） */
  exitDuration: 220,
  exitEase: "cubic-bezier(0.4, 0, 1, 1)",
} as const;

const SHEET_SELECTOR =
  ".ntf-picker-sheet, .ntf-form-sheet, .ntf-wheel-sheet, .ntf-fest-sheet, .ntf-opt-sheet";

/** 按 FamilyDrawerRoot 的公式，由高度差计算视图切换时长（ms）。 */
export function fdDurationForHeight(deltaHeight: number): number {
  return Math.min(
    Math.max((Math.abs(deltaHeight) / FD.heightDivisor) * 1000, FD.minDuration),
    FD.maxDuration,
  );
}

export function fdReduced(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** 当前最顶层底部弹层，对应 Family Drawer 的当前 view。 */
export function fdTopSheet(layer: HTMLElement | null): HTMLElement | null {
  if (!layer) return null;
  const sheets = layer.querySelectorAll<HTMLElement>(SHEET_SELECTOR);
  return sheets.length > 0 ? sheets[sheets.length - 1] : null;
}

/** 在替换 DOM 前记录当前弹层高度（对应 useMeasure 的 previousHeight）。 */
export function fdMeasure(layer: HTMLElement | null): number {
  return fdTopSheet(layer)?.getBoundingClientRect().height ?? 0;
}

function animateViewContent(sheet: HTMLElement, duration: number): void {
  const children = Array.from(sheet.children) as HTMLElement[];
  for (const child of children) {
    const a = child.animate(
      [
        { opacity: 0, transform: `scale(${FD.viewScale})` },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration, easing: FD.viewEase, fill: "both" },
    );
    a.onfinish = () => a.cancel();
  }
}

/**
 * DOM 替换后执行 Family Drawer 过渡。
 * @param layer     承载弹层的 .ntf-layer
 * @param prevHeight 替换前由 fdMeasure 取得的高度；0 表示首次打开
 * @param firstOpen  是否首次打开（true 时播放底部滑入）
 */
export function fdAnimate(layer: HTMLElement, prevHeight: number, firstOpen: boolean): void {
  const sheet = fdTopSheet(layer);
  if (!sheet || fdReduced()) return;

  const nextHeight = sheet.getBoundingClientRect().height;

  if (firstOpen) {
    animateViewContent(sheet, FD.minDuration);
    const a = sheet.animate(
      [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
      { duration: FD.heightDuration, easing: FD.heightEase, fill: "both" },
    );
    a.onfinish = () => a.cancel();
    return;
  }

  // 内容淡入缩放，时长随高度差动态变化
  animateViewContent(sheet, fdDurationForHeight(nextHeight - prevHeight));

  // 容器高度平滑过渡（0.27s，[0.25, 1, 0.5, 1]）
  if (prevHeight > 0 && Math.abs(nextHeight - prevHeight) > 1) {
    const a = sheet.animate(
      [{ height: `${prevHeight}px` }, { height: `${nextHeight}px` }],
      { duration: FD.heightDuration, easing: FD.heightEase, fill: "both" },
    );
    a.onfinish = () => a.cancel();
  }
}

/** 设置页等非底部弹层视图的内容切换动画（FamilyDrawerAnimatedContent 参数）。 */
export function fdViewIn(el: HTMLElement, duration = FD.minDuration): void {
  if (fdReduced()) return;
  const a = el.animate(
    [
      { opacity: 0, transform: `scale(${FD.viewScale})` },
      { opacity: 1, transform: "scale(1)" },
    ],
    { duration, easing: FD.viewEase, fill: "both" },
  );
  a.onfinish = () => a.cancel();
}

/** 关闭弹层时的底部退场动画（对应 AnimatePresence exit）。 */
export function fdExit(layer: HTMLElement, onDone: () => void): void {
  const sheet = fdTopSheet(layer);
  if (!sheet || fdReduced()) {
    onDone();
    return;
  }
  const a = sheet.animate(
    [
      { transform: "translateY(0)", opacity: 1 },
      { transform: "translateY(100%)", opacity: 0 },
    ],
    { duration: FD.exitDuration, easing: FD.exitEase, fill: "both" },
  );
  a.onfinish = () => {
    a.cancel();
    onDone();
  };
}
