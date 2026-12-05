// L6 功能：世界書（M7-lore；PROMPTS 第 9 節、13.1；DATA 第 15 節；dev/work/M7-core-prompts.md「給第 22 張」）。
//
// 接上核心的地方：
//   內容  lore_entry（世界書的條目：SillyTavern 的格式加字串 id；內容類，不可蓋；世界包的 content.lore_entry 帶它，同一個 id 整筆取代、remove 拿掉）
//   掛點（回答，不 import 別的功能）  ai.lore：每個條目在這一份請求裡的狀態（常駐、觸發、沒中、停用、成人、題材被關、沒揭露、超出預算）
// 組裝（常駐進 system 的 <lore>、觸發進 messages 的 <worldbook>、成人的只在成人路由）是核心外殼的事（shell/ai/compose.ts），這裡只回答。
//
// 提示詞組的 lore（overrides、added）與任務頁的世界書設定（modes、match、maxChars）的格式見 model.ts 的 LoreOverrides、TaskLore。
// 不寫狀態、不加報告、不註冊效果；沒有 state.ext。

import type { Feature, Kernel } from '../../core'
import { answerLore } from './answer'
import { KIND, OWNER, entryProblems } from './model'

export { answerLore, flagHolds, taskAllowed, textOf } from './answer'
export { BRIEF_MAX, BRIEF_SUGGEST, CAPS as LORE_CAPS, KIND as LORE_KIND, MODES as LORE_MODES, applyOverrides, entryProblems, readEntry, readTaskLore } from './model'
export type { LoreEntry, LoreMode, LoreOverrides, LoreVariant, TaskLore } from './model'
export { foldZh } from './zh'

export const loreFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: KIND, owner: OWNER, validate: entryProblems })
    k.hooks.on('ai.lore', OWNER, (q) => answerLore(k, q))
  },
}
