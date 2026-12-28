// v0.1.4 C1（dev/work/fix-v014.md）：長局回報的內容與文字。資料由文件產生（docs/content、docs/world；tools/import/build_all.py），要重建 pack.json 才會綠。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const one = (kind: string, id: string): Rec => C[kind]!.find((x) => x.id === id)!
const node = (q: string, id: string): Rec => (one('quest', q).nodes as Rec[]).find((n) => n.id === id)!

describe('C1：說明和引擎一致', () => {
  it('蚌殼市驗貨：失敗不扣錢；直接買 400，驗貨成功砍到 200，拿到同一張憑證（v0.1.7 F2）', () => {
    const [buy, look] = one('event', 'nt_reef_clam').options as [Rec, Rec]
    expect((look.outcomes.fail as Rec[]).some((e) => e.kind === 'cred' || e.kind === 'cash')).toBe(false)
    const priceOf = (fx: Rec[]): number => fx.filter((e) => e.kind === 'cred').reduce((n, e) => n + (e.amount as number), 0)
    const goods = (fx: Rec[]): Rec[] => fx.filter((e) => e.kind !== 'cred')
    expect([priceOf(buy.outcomes.any), priceOf(look.outcomes.success)]).toEqual([-400, -200])
    expect(goods(look.outcomes.success)).toEqual(goods(buy.outcomes.any))
    expect([buy.need, look.need]).toEqual([{ kind: 'money', wallet: 'cred', min: 400 }, { kind: 'money', wallet: 'cred', min: 200 }])
  })
  it('第一週的帳單：第 7 天起就能完成，不限週一、不限在家', () => {
    expect(node('org_week1', '6').requires).toEqual({ flags: ['org_week1_craft'], time: { min_day: 7 } })
  })
  it('第一週「節目或打工」的敘述不說已經開了、上了；指到頻道與打工', () => {
    const [show, work] = node('org_week1', '5').options as [Rec, Rec]
    expect(show.success.text).toContain('「頻道」')
    expect(work.success.text).toContain('「打工」')
    for (const t of [show, work]) expect(t.success.text).not.toMatch(/替你付|上一班/)
  })
  it('轉介只擲一次交涉，說明不寫派工', () => {
    const n = node('pth_fixer', '1')
    expect(`${n.text}${n.fail.text}`).not.toMatch(/派工|名冊/)
  })
  it('管理憑證、排水道的名字不帶括號', () => {
    expect(one('commission_link', 'admin_cred').name).toBe('管理憑證')
    expect(one('block', 'b_under_drain_hall').facilities.F6.name).toBe('雨季的排水道')
  })
  it('內海戰敗的開場不說已經醒來（被扣線時意識還在網內）', () => {
    for (const e of C.defeat_event!.filter((x) => x.kind === 'polluted')) for (const v of Object.values(e.versions as Record<string, Rec>)) expect(v.text, e.id).not.toMatch(/醒來|椅子上/)
  })
  it('世界書：年會是臨檢，不是戒嚴', () => {
    const t = one('lore_entry', 'lore_life_012').content as string
    expect(t).toMatch(/理事會年會：[^\n]*臨檢/)
    expect(t).not.toContain('戒嚴')
  })
  it('指南沒有「人情遲早會來討」', () => { expect(JSON.stringify(C.guide)).not.toContain('遲早會來討') })
  it('大事「淹水」淹的是地下層（和區域狀態、只在淹水時出現的事件同一區）', () => { expect(one('city_event', 'flood').districts).toEqual(['under']) })
})
