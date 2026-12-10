// 地圖引擎（L5）的公開介面。現實的固定版面與內海的隨機生成共用（dev/adr/0012）。
// pass.ts（走不走得過去的那一條規則）是內部的：walk.ts、view.ts、people.ts 共用，不從這裡匯出。
export * from './model'
export * from './registry'
export * from './walk'
// 守衛的視線與遭遇點（dev/adr/0111 第二節）：探索、委託、中間人的生成、資料測試共用同一份
export * from './sight'
export * from './view'
export * from './people'
export * from './gen'
export * from './facility'
