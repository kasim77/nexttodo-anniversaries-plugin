import { publishCard } from "./card";

/**
 * 插件后台（plugin.json 的 `background`）：不显示界面，随 NextTodo 打开时加载。
 * 负责把小组件卡片（`nt.cards.set`）算成今天的内容：
 * - 打开时先按现存记录和设置发布一次，别的设备刚改过也能在打开后校正；
 * - 接口 1.7 起，手机上过了零点、或本插件通知弹出时，宿主把后台叫起来并送来 `card.refresh`，
 *   这里重算一次，小组件上的天数就不会停留在昨天；
 * - 界面语言变了（`context`）时重发，卡片里的标题也随之切换。
 */
void publishCard();

let lastLang = nt.context.language;
nt.on("context", () => {
  if (nt.context.language === lastLang) return;
  lastLang = nt.context.language;
  void publishCard();
});

nt.on("card.refresh", () => publishCard());
