// L7 外殼：AI 任務 text（文字槽；dev/work/M5-core-ai.md；dev/adr/0020 第十一節；AI_TASKS 4.5 節 stream_goal、stream_chat、footage_caption 的寫法）。
//
// 把狀態裡程式寫的一段字（k.texts 的一格）換成 AI 寫的。輸入：說明、這一格的上下文（玩家自己寫的字原樣放進去，不篩選、不改寫）、每一欄的字數上限與句數、可以出現的名字；
// 輸出：每一欄一個字串，或（寫了 lines 的欄）一串字串，不收任何別的欄位。驗證用 checkTextOut：長度（超過不截斷，算不過）、句數、不含清單以外的具名角色；
// 重試照設定的次數；退路是 null：不寫回，原本的字留著。文字槽改不了任何數字——這個任務連數字欄位都不收。

import type { TextLimit, TextOut } from '../../core/action/texts'
import { checkTextOut } from '../../core/action/texts'
import type { TaskDef, TaskRegistry } from './tasks'
import { ruleSections } from './compose'
import { LANGUAGE_RULE } from './vars'
import { HARD_ALL, HARD_WRITES, hardList } from './promptset'
import { STRING_LIST, objectSchema } from './outputSchema'
import { isRecord } from '../../core/util/sanitize'

/** 任務的 id。 */
export const TEXT_TASK = 'text'

/** text 收到的輸入。roster 是遊戲裡所有已知的名字，只拿來驗證，不放進請求。 */
export interface TextInput {
  slot: string
  describe: string
  limits: Record<string, TextLimit>
  context: Record<string, unknown>
  /** 可以出現的名字（稱呼也算） */
  names: string[]
  roster: string[]
}

/** 規則的段落（程式裡的退路文字；預設資料寫在 tasks/text.json，每一槽各自的可以寫 `text:<槽>`）。 */
const ROLE = '你替遊戲裡的一格文字重寫它的字，交出每一欄的字。'
const FRAMEWORK = [
  '1. 只寫文字：不給任何數字欄位、不加 <limits> 沒有的欄；每一欄不能超過它寫的字數，要有句數的欄就照句數給一串。',
  '2. <context> 是這一格的情況，字要和它一致，不要編造它沒有的資訊。',
  '3. 文字裡要提到人，只能用 <names> 裡的名字；不要出現別的具名角色。',
  '4. 玩家寫的字只拿來參考氣氛。',
]
/** 輸出格式（引擎接在 system 的最後）。 */
const OUTPUT = '用 submit_text 的格式交出。只回 JSON：{ "<欄>": "…" } 或 { "<欄>": ["…", …] }，不要多的欄位。'

/** 給 AI 看的每一欄的限制。 */
export function limitsText(limits: Record<string, TextLimit>): string {
  return Object.entries(limits).map(([key, l]) => `${key}：${l.lines ? `${l.lines[0] === l.lines[1] ? l.lines[0] : `${l.lines[0]}～${l.lines[1]}`} 句（字串陣列），每句不超過 ${l.max} 字` : `一段字，不超過 ${l.max} 字`}`).join('\n')
}

/** 給 AI 看的上下文：字串原樣一行一個，其他的用 JSON（玩家寫的字不經任何處理）。 */
export function contextText(context: Record<string, unknown>): string {
  return Object.entries(context).map(([k, v]) => `${k}：${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n')
}

/** <input> 的機器可讀版（假的服務商與測試讀）：不含 roster。 */
export const textInputJson = (input: TextInput): Record<string, unknown> => ({ slot: input.slot, limits: input.limits, names: input.names, context: input.context })

/**
 * submit_text 的 schema（0an）：鍵照這一槽的 limits 列出、全部必填；寫了 lines 的欄是一串字串，其他欄是一個字串。
 * 字數、句數不寫進 schema（結構化輸出不支援 maxLength／maxItems），寫在提示詞、由 checkTextOut 驗。
 * 同一槽的 limits 不變，schema 也不變（文法與提示詞快取都吃得到）。
 */
export function textOutputSchema(limits: unknown): Record<string, unknown> {
  const props: Record<string, Record<string, unknown>> = {}
  if (isRecord(limits)) {
    for (const [key, l] of Object.entries(limits)) props[key] = isRecord(l) && l.lines !== undefined ? STRING_LIST : { type: 'string' }
  }
  return objectSchema(props)
}

export function registerTextTask(tasks: TaskRegistry): void {
  const task: TaskDef<TextInput, TextOut | null> = {
    id: TEXT_TASK, owner: 'shell', name: '文字槽', group: 'text', size: 'S', output: 'json', onExhausted: 'fallback',
    // 文風的分類 media 只對直播目標、彈幕、素材標題那三槽（compose.ts 的 MEDIA_TARGETS）
    prompt: { sections: ruleSections({ role: ROLE, framework: FRAMEWORK, style: true, execution: LANGUAGE_RULE }), hard: hardList(HARD_ALL, HARD_WRITES), output: OUTPUT, styles: ['media'] },
    // 動態鍵：每一槽各自的 schema（0an；dev/adr/0086）
    schema: (input) => ({ name: 'submit_text', schema: textOutputSchema(input.limits) }),
    build: (input) => ({
      target: `text:${input.slot}`,
      sections: [
        ['task', input.describe],
        ['limits', limitsText(input.limits)],
        ['names', input.names.length > 0 ? input.names.join('、') : '（沒有：不要提到任何人名）'],
        ['context', contextText(input.context)],
        ['input', JSON.stringify(textInputJson(input), null, 1)],
      ],
    }),
    check: (raw, input) => {
      const r = checkTextOut(input.limits, raw, { names: input.names, roster: input.roster })
      return r.problems.length > 0 ? { ok: false, errors: r.problems } : { ok: true, value: r.out }
    },
    // 退路：不寫回，原本的字留著
    fallback: () => null,
  }
  tasks.register(task)
}
