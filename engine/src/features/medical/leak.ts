// L6 功能 medical：病歷外流（M7-event-effects；EVENTS 第 3 節的表、dev/adr/0025「後果」；不變式 1513）。
//   效果  record_leak { faction }：你的病歷流到了那個勢力手上（旗標 record_leak:<勢力>）；AI 也能用
//   條件  record_leak { faction }：那個勢力手上有你的病歷（讀同一個旗標）

import type { Condition, ContentEntry, Effect, Kernel } from '../../core'
import { OWNER } from './model'

const flagOf = (faction: string): string => `record_leak:${faction}`
const factionName = (k: Pick<Kernel, 'content'>, id: string): string => {
  const f = k.content.hasKind('faction') ? k.content.get<ContentEntry & { name?: string; short?: string }>('faction', id) : undefined
  return f?.short ?? f?.name ?? id
}
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

interface LeakEffect extends Effect { faction: string }
type LeakCondition = Condition & { faction: string }

const problemsOf = (raw: Record<string, unknown>, content: Kernel['content']): string[] => {
  const extra = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'faction').map((f) => `${f}：沒有這個欄位（可以寫：faction）`)
  if (!isText(raw.faction)) return [...extra, 'faction 要是勢力的 id']
  return [...extra, ...(content.hasKind('faction') && !content.has('faction', raw.faction) ? [`faction：查不到勢力 ${raw.faction}`] : [])]
}

export function installLeak(k: Kernel): void {
  k.effects.register<LeakEffect>({
    kind: 'record_leak', owner: OWNER,
    guide: { name: '病歷外流', fields: { faction: '勢力的 id（必填）' } },
    validate: (raw, ctx) => problemsOf(raw, ctx.content),
    toChanges: (e) => [{ op: 'flag', key: flagOf(e.faction), value: true }],
    describe: (e) => `你的病歷流到了${factionName(k, e.faction)}手上。`,
  })
  k.conditions.register<LeakCondition>({
    kind: 'record_leak', owner: OWNER,
    validate: (raw) => (isText(raw.faction) ? [] : ['faction 要是勢力的 id']),
    test: (c, { state }) => state.flags[flagOf(c.faction)] === true,
    describe: (c) => `${factionName(k, c.faction)}手上要有你的病歷`,
  })
}
