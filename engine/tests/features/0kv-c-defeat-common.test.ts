// 驗收測試：dev/work/0kv-C.md。戰敗事件「共通的結果」帳單以外的效果補匯入，與 df_triage_platinum「問她那一項」失敗也收 1600。
// 規格：DEFEAT_EVENTS 各件的「共通的結果」；選項那一行寫了「共通的結果」的選項才套，自己已寫同種效果的不另加。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/build_all.py）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ev = (id: string): Rec => FORMAL.content.defeat_event!.find((e) => e.id === id)!
const opt = (e: Rec, stage: number, id: string): Rec => e.versions.default.stages[stage].options.find((o: Rec) => o.id === id)
const effects = (o: Rec): Rec[] => (Object.values(o.outcomes) as Rec[][]).flatMap((l) => l)
const bills = (o: Rec): number[] => effects(o).filter((x) => x.kind === 'bill').map((b) => b.amount)
const flag = (key: string) => ({ kind: 'flag', key, value: true })

describe('0kv-C：共通的結果的其他效果', () => {
  it('df_triage_platinum：照付多 record_leak:angel；問她那一項失敗收 1600、成功仍是 1120', () => {
    const e = ev('df_triage_platinum')
    expect(opt(e, 0, 'pay').outcomes.any).toContainEqual(flag('record_leak:angel'))
    const ask = opt(e, 0, 'ask')
    expect(ask.outcomes.fail).toEqual([{ kind: 'bill', amount: 1600, name: '手術費', weeks: 1, pay: 'either' }])
    expect(ask.outcomes.success.map((b: Rec) => b.amount)).toEqual([1120])
    for (const id of ['split', 'ask', 'complain']) expect(effects(opt(e, 0, id))).not.toContainEqual(flag('record_leak:angel'))
    expect(bills(opt(e, 0, 'split'))).toEqual([600])
  })

  it('df_quarantine_center：付錢，走 帶 sink −3 與 7 天下限；抑制劑療程的天數照第一段判的，付錢不再蓋掉（0ma，C4-063）', () => {
    const pay = opt(ev('df_quarantine_center'), 1, 'pay').outcomes.any
    expect(pay.filter((x: Rec) => x.kind === 'condition')).toEqual([])
    const deny = opt(ev('df_quarantine_center'), 0, 'deny').outcomes
    expect(deny.success).toContainEqual({ kind: 'condition', id: 'cd_suppressant', days: 3 })
    expect(deny.fail).toContainEqual({ kind: 'condition', id: 'cd_suppressant', days: 7 })
    expect(pay).toContainEqual({ kind: 'sink', amount: -3 })
    expect(pay).toContainEqual({ kind: 'hostility_floor', key: 'suppress', amount: 10, days: 7 }) // 0kv-D：旗標換成真效果
    expect(effects(opt(ev('df_quarantine_center'), 1, 'informant')).filter((x) => x.kind === 'sink')).toEqual([])
  })

  it('netvigil 兩件：鎖橋與下限寫在會上鎖的選項上，第二段看著掛鎖不再蓋掉天數（0ma，C4-056）', () => {
    const lock = (days: number) => ({ kind: 'condition', id: 'cd_bridge_locked', days })
    const floor = (days: number) => ({ kind: 'hostility_floor', key: 'netvigil', amount: 10, days }) // 0kv-D：旗標換成真效果
    const c = ev('df_bridge_lock_censor')
    expect(effects(opt(c, 1, 'watch'))).toEqual([])
    for (const id of ['plead', 'endure', 'rush']) expect(effects(opt(c, 0, id)).some((x) => x.kind === 'condition' && x.id === 'cd_bridge_locked')).toBe(true)
    expect(effects(opt(c, 0, 'argue')).filter((x) => x.kind === 'condition').map((x) => x.days)).toEqual([3, 5, 7, 10])
    const r = ev('df_bridge_lock_raid')
    for (const x of [flag('record_leak:netvigil'), lock(7), floor(7)]) expect(opt(r, 0, 'scan').outcomes.any).toContainEqual(x)
    expect(effects(opt(r, 1, 'quiet'))).toEqual([])
    expect(opt(r, 0, 'trick').outcomes.success.filter((x: Rec) => x.kind === 'condition').map((x: Rec) => x.days)).toEqual([3])
  })

  it('df_polluted_blacklace：污染在第一段每個選項算一次，第二段不再加（0ma，C4-064、065）', () => {
    const e = ev('df_polluted_blacklace')
    expect(opt(e, 0, 'clinic').outcomes.success).toContainEqual({ kind: 'sink', amount: 5 })
    expect(opt(e, 0, 'clinic').outcomes.success).toContainEqual({ kind: 'cred', amount: -1300 })
    for (const o of e.versions.default.stages[0].options.filter((x: Rec) => x.need?.kind !== 'roster_has')) expect(effects(o)).toContainEqual({ kind: 'sink', amount: 5 })
    for (const o of e.versions.default.stages[1].options) expect(effects(o)).not.toContainEqual({ kind: 'sink', amount: 5 })
  })
})
