// 戰鬥引擎（L5）的公開介面。現實與內海共用；功能從 '../../core' 拿到這些。
export * from './rules'
export * from './field'
export * from './registry'
export * from './effects'
export * from './run'
export * from './turn'
export * from './ai'
export * from './setup'
export * from './step'
export * from './actions'
export * from './shown'
// 代幣：戰鬥狀態與功能登記的來源（技能的 buff）一起驅散、偷取、反轉、引爆（M7-DD4）
export * from './tokens'
// 目標規則：護衛、嘲諷、潛行（M7-DD7）
export * from './targeting'
// 範圍攻擊的格子（0km-W1 G3）
export * from './area'
// 道具在這個戰場的用法（item.use 的分層；0km-FU2，dev/adr/0128）
export * from './itemUse'
// 機甲的拳頭（run.mountHull 沒給武器時換上的那一把；M6-core-hull）
export { HULL_FIST_ID, hullFist } from './units'
// 開打前，誰上得了這個戰場（內海要橋與甲板；0dk）
export * from './entry'
// 同名敵人的編號（0ky-B）
export * from './names'
