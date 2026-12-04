// studio/prompts：提示詞組裡玩家寫的每一段文字（變數檢查、空段落、前段的變動變數都從這裡走）。純函式。

import type { Promptset } from '../../shell'

/** 玩家寫的一段文字：在哪裡、對哪些任務生效。 */
export interface PromptText {
  text: string
  /** 位置（`tasks.narrate.rules.diff[0]`、`custom[1]`、`styles[0]`、`shared.city`……） */
  path: string
  kind: 'section' | 'pre' | 'post' | 'custom' | 'style' | 'shared'
  /** 對哪些提示詞組的鍵生效（任務 id、`text:<槽>`、`intent:<id>`）；null 是全部任務 */
  scope: string[] | null
  /** 任務（提示詞組的鍵）與段落 id（自訂條目、文風、共用區塊的 section 是它們自己的 id） */
  task?: string
  section?: string
  /** 送在 system 的前段（<instructions>；快取斷點①之前的那一塊） */
  front: boolean
}

/** 提示詞組裡每一段玩家寫的文字（段落的替換、前後段自訂、自訂條目、文風、共用區塊）。世界書的條目不在這裡（不做變數代換）。 */
export function promptTexts(set: Promptset): PromptText[] {
  const out: PromptText[] = []
  for (const [k, t] of Object.entries(set.tasks)) {
    t.rules.diff.forEach((d, i) => out.push({ text: d.replace, path: `tasks.${k}.rules.diff[${i}]`, kind: 'section', scope: [k], task: k, section: d.at, front: false }))
    if (t.pre !== undefined) out.push({ text: t.pre, path: `tasks.${k}.pre`, kind: 'pre', scope: [k], task: k, section: 'pre', front: true })
    if (t.post !== undefined) out.push({ text: t.post, path: `tasks.${k}.post`, kind: 'post', scope: [k], task: k, section: 'post', front: false })
  }
  set.custom.forEach((c, i) => {
    out.push({ text: c.text, path: `custom[${i}]`, kind: 'custom', scope: c.tasks.length ? [...c.tasks] : null, section: c.id, front: c.position === 'system' })
  })
  set.styles.forEach((s, i) => {
    if (typeof s.text === 'string') out.push({ text: s.text, path: `styles[${i}]`, kind: 'style', scope: null, section: s.id, front: false })
  })
  for (const [k, v] of Object.entries(set.shared)) out.push({ text: v, path: `shared.${k}`, kind: 'shared', scope: null, section: k, front: k === 'city' })
  return out
}
