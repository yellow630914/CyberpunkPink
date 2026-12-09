// 0s 的流程小工具：建角草稿（照 formal-full-game 的 draftFor）、報告的正文。
import type { Game } from '../../src'
import { creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import type { Report } from '../../src/core/types'

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 建角草稿：六個屬性依上限平分、自由點數輪流加、不買技能與特質；買出身建議的裝備與橋。lifepath 給了就帶。 */
export function draftFor(g: Game, origin: string, lifepath?: Record<string, string>): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] }; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  const sg = o?.suggested
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
    ...(lifepath ? { lifepath } : {}),
  } as CreationDraft
}

/** 報告的 AI 正文（沒有就是空字串）。 */
export const proseOf = (r: Report | undefined): string => String(r?.narration?.text ?? '')
export const len = (s: string): number => Array.from(s).length
