// L6 功能 director 的 AI 接縫（M7-ai-wiring-a；dev/adr/0027 第三節；AI_TASKS 3.12 第 2 步）：事件的開頭由 AI 改寫。
//   散文槽 event_open（走寫正文的 event_open 模式）：event.open 那一份宣告 texts [{ slot, ref: REPORT_SELF }]，回來之後只換那一份的 narration.text；
//          登場的人放 people（id 與名字；外觀在場景層）；有選了就開打的選項時多「在場的對手」（勢力與人數；敵人開打才抽，沒有名字）。
//          摘要、時間軸、變更都不動；AI 關著或失敗時那一份沒有正文，畫面照舊顯示摘要（模板的字）。
//   setup.ai_open === false 的不宣告（戰敗事件用：戰敗的開頭已經由 defeat_cliffhanger 寫了，不寫兩次；run.ts 的 startEvent）。
// 只驗字數（max），不看字的內容。

import type { GameState, Kernel } from '../../core'
import { isRecord, reportProse } from '../../core'
import { resolveBody } from './body'
import type { EventBodyFields } from './body'
import { EVENT_KIND, OWNER, fightRanksFor } from './model'
import { openEventOf } from './run'

export const EVENT_OPEN_SLOT = 'event_open'

/**
 * 事件的第一段有「選了就開打」的選項、而且寫了是哪個勢力時，在場的是誰（L9 ⑤g：過路費的正文沒寫攔路的是哪一邊的人）：一句「某勢力 N 人」。
 * 人數照指示的位階（沒寫照預設組）。要擲過骰才開打的不算（人可能還沒到）；沒寫勢力、勢力是換不到的代號、幾個選項打的不是同一批時不寫。
 */
function foesHere(k: Kernel, state: GameState, id: unknown, version: unknown): string | null {
  if (typeof id !== 'string' || !k.content.hasKind('faction')) return null
  const open = openEventOf(state)
  const mine = open?.event === id ? open : null
  const entry = (mine?.inline ?? k.content.get(EVENT_KIND, id)) as (EventBodyFields & { scope?: unknown }) | undefined
  const body = entry ? resolveBody(entry, typeof version === 'string' ? version : 'default') : null
  if (!entry || !body || typeof body === 'string') return null
  const nameOf = (raw: unknown): string | undefined => {
    const f = typeof raw === 'string' && raw.startsWith('$') ? mine?.tokens?.[raw.slice(1)] : raw
    const e = typeof f === 'string' && f !== 'none' ? k.content.get<{ id: string; short?: unknown; name?: unknown }>('faction', f) : undefined
    return e ? String(e.short ?? e.name ?? e.id) : undefined
  }
  const found = new Set<string>()
  for (const o of body.stages[0]?.options ?? []) for (const e of o.outcomes?.any ?? []) {
    if (e.kind !== 'fight') continue
    const foes = Array.isArray(e.foes) ? e.foes.filter(isRecord) : null
    const sides = new Set(foes ? foes.map((f) => nameOf(f.faction)) : [nameOf(e.faction)])
    const n = foes ? foes.length : Array.isArray(e.ranks) ? e.ranks.length : fightRanksFor(k, typeof entry.scope === 'string' ? entry.scope : undefined).length
    for (const side of sides) if (side !== undefined && sides.size === 1) found.add(`${side} ${n} 人`)
  }
  return found.size === 1 ? [...found][0]! : null
}

export function registerDirectorAi(k: Kernel): void {
  k.texts.define(reportProse({
    id: EVENT_OPEN_SLOT, owner: OWNER, name: '事件的開頭', mode: 'event_open', max: 600,
    describe: '事件的開頭：把模板寫的開頭寫成一段，停在選項之前，不替主角選。',
    context: (state, report) => {
      if (report.action !== 'event.open') return null
      const beat = report.timeline.find((b) => b.tag === 'event.open')
      const cast = isRecord(beat?.data) && isRecord(beat.data.cast) ? beat.data.cast : {}
      const people = Object.values(cast).flatMap((id) => {
        const name = typeof id === 'string' ? state.actors[id]?.name : undefined
        return typeof id === 'string' && typeof name === 'string' && name !== '' ? [{ id, name }] : []
      })
      const foes = isRecord(beat?.data) ? foesHere(k, state, beat.data.event, beat.data.version) : null
      return { 開頭: report.outcome.summary, ...(people.length > 0 ? { people } : {}), ...(foes !== null ? { 在場的對手: foes } : {}) }
    },
  }))
}
