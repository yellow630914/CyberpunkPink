// studio（ADR 0024 D1、Q7）：世界編輯器與 AI 工坊的純函式。
// 分層：只 import core 與 shell；引擎的其他地方（core、features、shell）不 import 它（testkit/layers.ts 的規則 studio）。不碰瀏覽器、不 import 套件。
// cpp-feature 可以寫這裡（M7-studio-*）；欄位表的驗證器與讀取（schema/）是核心定的格式，改它找 cpp-architect。
export * from './schema'
