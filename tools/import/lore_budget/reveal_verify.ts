// IMP-51 驗證（用法：node tools/import/lore_budget/reveal_run.mjs）：用正式總包開一局，揭露條目沒立旗標時不開放（gated）、立了旗標才開放（triggered）。
import { readFileSync } from 'node:fs'
import { RULES_PACK } from '../../../engine/data'
import { allFeatures } from '../../../engine/src/features'
import { answerLore } from '../../../engine/src/features/lore'
import { storyFlag } from '../../../engine/src/features/quest/model'
import { makeGame } from '../../../engine/src/testkit'

type Rec = Record<string, any>
const pack = JSON.parse(readFileSync(new URL('../../../engine/packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }
const content = { ...pack.content, event: [], quest: [] } as Record<string, Rec[]>
const draft = (changes: any[], action = 'test.step') => ({ kind: 'action', action, location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } }) as any

export function run(): string {
  const out: string[] = []
  const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }], seed: 11 } as never)
  const ask = (scan: string) => answerLore(g.k, { state: g.state, task: 'narrate', target: 'narrate', adult: false, scan, budget: 60000, explain: true } as any)
  const status = (hits: any[], id: string) => hits.find((h) => h.id === id)?.status
  const cases: Array<[string, string, string[]]> = [
    ['lore_secret_001', '阿蓮', ['bq_lian_3']],          // 阿蓮 → bq_lian_3（暫定，親密線最後一步）
    ['lore_secret_021', '小麥', ['cp_mugi_secret']],     // 設計書旗標
    ['lore_secret_081', '彈坑灣', ['oth_blast_twelfth']], // 爆炸真相：oth_blast ⑭（0dp-5b；原本是兩個證據旗標都要有）
  ]
  const entries = (content.lore_entry as Rec[])
  out.push(`總包 lore_entry ${entries.length} 筆；lore_secret_ ${entries.filter((e) => e.id.startsWith('lore_secret_')).length} 筆`)
  for (const [id, scan, flags] of cases) {
    const e = entries.find((x) => x.id === id)!
    out.push(`## ${id} ${e.name}  gate=${JSON.stringify(e.extensions.cpp.gate)}`)
    out.push(`  沒立旗標，文字提到「${scan}」：公開條目=${status(ask(scan), entries.find((x) => x.name === e.name.replace('：揭露後', ''))?.id ?? '?')}；揭露條目=${status(ask(scan), id)}`)
    for (let i = 0; i < flags.length; i++) {
      g.commit(draft([{ op: 'flag', key: storyFlag(flags[i]!), value: true }], 'test.flag'))
      out.push(`  立了 ${flags.slice(0, i + 1).join('＋')}：揭露條目=${status(ask(scan), id)}${i === flags.length - 1 ? '' : '（還差一個）'}`)
    }
    const h = ask(scan).find((x: any) => x.id === id)
    out.push(`  送出的字（前 30）：${(h?.text ?? '').slice(0, 30)}`)
    out.push(`  沒提到人名時：${status(ask('今天天氣不錯'), id)}`)
  }
  // off 的一條：就算立了旗標、文字也提到，都不送
  const off = entries.find((x) => x.extensions?.cpp?.mode === 'off' && x.id.startsWith('lore_secret_'))!
  out.push(`## off 的條目 ${off.id} ${off.name}：key=${JSON.stringify(off.key)} → ${status(ask(off.key[0]), off.id)}`)
  // 全部揭露條目：沒立任何旗標時，文字把所有 key 都提到 → 都不能是 triggered
  const allKeys = entries.filter((e) => e.id.startsWith('lore_secret_')).flatMap((e) => e.key).join(' ')
  const fresh = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }], seed: 12 } as never).game
  const hits = answerLore(fresh.k, { state: fresh.state, task: 'narrate', target: 'narrate', adult: false, scan: allKeys, budget: 600000, explain: true } as any)
  const sec = hits.filter((h: any) => h.id.startsWith('lore_secret_'))
  const tally: Record<string, number> = {}
  for (const h of sec) tally[h.status] = (tally[h.status] ?? 0) + 1
  out.push(`全新一局、文字提到所有揭露條目的 key：揭露條目狀態 ${JSON.stringify(tally)}（共 ${sec.length}）`)
  return out.join('\n')
}
