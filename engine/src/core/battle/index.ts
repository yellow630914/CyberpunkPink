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
// 機甲的拳頭（run.mountHull 沒給武器時換上的那一把；M6-core-hull）
export { HULL_FIST_ID, hullFist } from './units'
