// 0iq-C：任務線缺的內容照使用者 2026-12-16 的決定補上（dev/work/0iq-c.md）。不變式（待編號）寫在那份工單第三節。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
//
// 補的東西：鉻娘線的「給她看照片」、萬華鏡／崑崙／胭脂的委託後問一次、緋櫻的年度複檢、卡門的鉤子、
// 阿蓮與陸伯的借款帳單與還清的 +8、伊莉莎的貓（later）、fc_hizakura 5 與 rg_lock 4 的場景改成成功才開。
// 旗標有沒有人寫、白名單有沒有拿掉，由 0iq-flag-writers.test.ts 管；這裡管形狀與實際的行為。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src/core'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === nid)!
const option = (qid: string, nid: string, label: string): Rec => node(qid, nid).options.find((o: Rec) => o.label === label || o.label.startsWith(`${label}，之後`))!   // v0.1.7 F9：選項寫金額
const flagsOf = (o: Rec | undefined): string[] => (o?.set_flags ?? []) as string[]
const event = (id: string): Rec => FORMAL.content.event!.find((e) => e.id === id)!

const ctxOf = (game: Game) => ({ state: game.state, actor: game.state.pc ?? '', grade: 1, source: 'builtin', clampAsked: true, content: game.k.content }) as never
const commit = (game: Game, changes: Change[]): void => {
  game.commit({ kind: 'action', action: 'test.0iqc', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
}
const resolve = (game: Game, effects: Rec[]): Change[] => {
  const r = game.k.effects.resolve(effects as never, ctxOf(game))
  expect(r.errors).toEqual([])
  commit(game, r.changes)
  return r.changes
}
const passHours = (game: Game, hours: number): void => commit(game, [{ op: 'time', minutes: hours * 60 } as Change])
const newGame = (): Game => makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game

describe('0iq-C 鉻娘線：委託做完之後「給她看照片」', () => {
  const n4c = (): Rec => node('fc_chrome', '4c')

  it('4c 在委託 4 之後、讀 fc_chrome_c_photo_done；表演與交涉各一個 DC 19，成功立 anchored、失敗立 pushed；不給她看立 pushed 與 hid_photo（v0.1.7 F7：4b 的字分兩種）', () => {
    expect(n4c().kind).toBe('choice')
    expect(n4c().requires.flags).toEqual(['fc_chrome_c_photo_done'])
    const ids = quest('fc_chrome').nodes.map((n: Rec) => n.id)
    expect(ids.indexOf('4c')).toBe(ids.indexOf('4') + 1)
    const perform = option('fc_chrome', '4c', '用表演給她看照片')
    const negotiate = option('fc_chrome', '4c', '用交涉給她看照片')
    expect(perform.check).toEqual({ attr: 'charm', skill: 'perform', dc: 19 })
    expect(negotiate.check).toEqual({ attr: 'charm', skill: 'negotiate', dc: 19 })
    for (const o of [perform, negotiate]) {
      expect(flagsOf(o.success)).toEqual(['fc_chrome_anchored'])
      expect(flagsOf(o.fail)).toEqual(['fc_chrome_pushed'])
    }
    expect(flagsOf(option('fc_chrome', '4c', '不給她看').success)).toEqual(['fc_chrome_pushed', 'fc_chrome_hid_photo'])
  })

  it('4a、4b 照舊讀 anchored／pushed；沒有 dc_if（照片與 photo_whole 是委託內部的連動，任務讀不到：待決定）', () => {
    expect(node('fc_chrome', '4a').requires.flags).toEqual(['fc_chrome_c_photo_done', 'fc_chrome_anchored'])
    expect(node('fc_chrome', '4b').requires.flags).toEqual(['fc_chrome_c_photo_done', 'fc_chrome_pushed'])
    for (const o of n4c().options as Rec[]) expect(o.check?.dc_if, o.label).toBeUndefined()
  })
})

describe('0iq-C 萬華鏡、崑崙、胭脂：委託後面問一次', () => {
  it('萬華鏡 2a：留一份副本立 kept_dirt 與 dirt_asked，不留只立 dirt_asked；③ 要等 dirt_asked', () => {
    expect(node('fc_kaleido', '2a').requires.flags).toEqual(['fc_kaleido_fire_done'])
    expect(flagsOf(option('fc_kaleido', '2a', '留一份副本').success)).toEqual(['fc_kaleido_kept_dirt', 'fc_kaleido_dirt_asked'])
    expect(flagsOf(option('fc_kaleido', '2a', '不留').success)).toEqual(['fc_kaleido_dirt_asked'])
    expect(node('fc_kaleido', '3b').requires.flags_none).toEqual(['fc_kaleido_kept_dirt'])   // 0mf：沒有副本走 3b
    expect(node('fc_kaleido', '3').requires.flags).toEqual(['fc_kaleido_fire_done', 'fc_kaleido_dirt_asked', 'fc_kaleido_kept_dirt'])
  })

  it('崑崙 2a：抄一份立 copy 與 copy_asked，只看只立 copy_asked；③ 要等 copy_asked；揭發那個選項仍讀 copy', () => {
    expect(node('fc_kunlun', '2a').requires.flags).toEqual(['fc_kunlun_seen'])
    expect(flagsOf(option('fc_kunlun', '2a', '抄一份').success)).toEqual(['fc_kunlun_copy', 'fc_kunlun_copy_asked'])
    expect(flagsOf(option('fc_kunlun', '2a', '只看').success)).toEqual(['fc_kunlun_copy_asked'])
    expect(node('fc_kunlun', '3').requires.flags).toEqual(['fc_kunlun_seen', 'fc_kunlun_copy_asked'])
    expect(option('fc_kunlun', '3', '不簽，把回傳的事揭發出去').requires.flags).toEqual(['fc_kunlun_copy'])
  })

  it('胭脂 3b：委託後查帳戶（調查 DC 16），成功立 sk_eden_known；4c「說出伊甸園的錢」仍讀它', () => {
    expect(node('fc_rouge', '3b').requires.flags).toEqual(['fc_rouge_sk_commission'])
    const o = option('fc_rouge', '3b', '查那個帳戶')
    expect(o.check).toEqual({ attr: 'intellect', skill: 'investigate', dc: 16 })
    expect(flagsOf(o.success)).toEqual(['fc_rouge_sk_eden_known'])
    expect(o.fail.retry).toBe(true) // 0lx：只有敘述的失敗補 retry：敘述看得到，步驟留著
    expect(option('fc_rouge', '4c', '說出伊甸園的錢').requires.flags).toEqual(['fc_rouge_sk_eden_known'])
  })
})

describe('0iq-C 緋櫻的年度複檢（si_hoko_review）', () => {
  const ev = (): Rec => event('si_hoko_review')

  it('奉公課分館 1F 進場時；要有社員旗標與 untuned 旗標；一個選項，表演 DC 16', () => {
    expect(ev().scope).toBe('site')
    expect(ev().where).toEqual({ site: 'st_service_annex', floor: 'f1' })
    expect(ev().triggers).toEqual(['enter_floor'])
    expect(ev().requires.of.map((c: Rec) => c.key).sort()).toEqual(['story:fc_hizakura_member', 'story:fc_hizakura_untuned'])
    expect(ev().options).toHaveLength(1)
    expect(ev().options[0].check).toEqual(['perform', 16])
  })

  it('實際跑失敗那一組：立 exposed_untuned、緋櫻敵對值 +20、社員旗標被清掉；成功什麼都不變', () => {
    expect(ev().options[0].outcomes.success).toEqual([])
    const game = newGame()
    commit(game, [{ op: 'flag', key: 'story:fc_hizakura_member', value: true } as Change])
    const before = game.state.meters?.hostility?.hizakura ?? (game.state as Rec).hostility?.hizakura ?? 0
    resolve(game, ev().options[0].outcomes.fail)
    expect(game.state.flags['story:fc_hizakura_exposed_untuned']).toBe(true)
    expect(game.state.flags['story:fc_hizakura_member']).toBeUndefined()
    const after = game.state.meters?.hostility?.hizakura ?? (game.state as Rec).hostility?.hizakura ?? 0
    expect(after - before).toBe(20)
  })
})

describe('0iq-C 卡門的鉤子（lg_carmen_clause）', () => {
  const IDS = ['ev_st_sakura_carmen_back_row', 'ev_st_sakura_carmen_tape']

  it('兩件街頭事件都在櫻町千本通；還沒有 story:lg_carmen_clause 才出現；選項立 story:lg_carmen_clause', () => {
    for (const id of IDS) {
      const e = event(id)
      expect(e.scope, id).toBe('street')
      // 工單 0mc（V-C1 C1-033）：後排那件改成走進地下二階（F1）才出
      expect(e.where, id).toEqual(id === IDS[0] ? { block: 'b_sakuramachi_senbon', marker: 'F1' } : { block: 'b_sakuramachi_senbon' })
      expect(JSON.stringify(e.requires), id).toContain('"kind":"not","of":{"kind":"flag","key":"story:lg_carmen_clause"}')
      expect(e.options[0].outcomes.any, id).toEqual([{ kind: 'flag', key: 'story:lg_carmen_clause', value: true }])
    }
  })

  it('第一件看卡門在場（npc_carmen）；第二件看燈在場', () => {
    expect(JSON.stringify(event(IDS[0]!).requires)).toContain('"kind":"npc_here","npc":"npc_carmen"')
    const tape = JSON.stringify(event(IDS[1]!).requires)
    expect(tape).toContain('"kind":"npc_here","npc":"npc_akari"')
    // 工單 0mc（V-C1 C1-043）：開場只寫燈，不再看柚
    expect(tape).not.toContain('npc_yuzu')
  })
})

describe('0iq-C 阿蓮、陸伯的借款：帳單與還清的親密度 +8', () => {
  it('阿蓮「借」多一筆帳單：阿蓮的帳 C$75 × 8 週、現金或帳上都能付', () => {
    const bill = (option('fx_lian', '2', '借').success.effects as Rec[]).find((e) => e.kind === 'bill')
    expect(bill).toEqual({ kind: 'bill', name: '阿蓮的帳', amount: 75, weeks: 8, pay: 'either' })
  })

  it('陸伯「借」多一筆帳單：胭脂堂的借款 C$263 × 8 週（1500 本金加 5% 週息單利，進位；暫定）', () => {
    const bill = (option('fx_lu', '1', '借').success.effects as Rec[]).find((e) => e.kind === 'bill')
    expect(bill).toEqual({ kind: 'bill', name: '胭脂堂的借款', amount: 263, weeks: 8, pay: 'either' })
    expect(263 * 8).toBe(Math.ceil((1500 * (1 + 0.05 * 8)) / 8) * 8)
  })

  it('實際跑：借的結果能結算，帳單真的加進去', () => {
    for (const [qid, label] of [['fx_lian', '借'], ['fx_lu', '借']] as const) {
      const game = newGame()
      const nid = qid === 'fx_lian' ? '2' : '1'
      const changes = resolve(game, option(qid, nid, label).success.effects)
      expect(changes.some((c) => (c as Rec).op === 'bills.extra'), qid).toBe(true)
    }
  })

  it('讀「還清」的新一點：阿蓮 2c、陸伯 1b，只讀 flag { key } 還清旗標，結果是對方親密度 +8', () => {
    for (const [qid, nid, flag, npc] of [['fx_lian', '2c', 'fx_lian_repaid', 'npc_lian'], ['fx_lu', '1b', 'fx_lu_repaid', 'npc_lubo']] as const) {
      const n = node(qid, nid)
      expect(n.kind).toBe('story')
      expect(n.requires.flag).toEqual({ key: flag })
      expect(n.success.effects).toEqual([{ kind: 'affinity', key: npc, amount: 8 }])
    }
    // 原本讀「還清或另一條路」的點不動，另一條路不會平白多 +8
    expect(JSON.stringify(node('fx_lian', '2b').requires)).toContain('"key":"fx_lian_repaid"')
    expect(JSON.stringify(node('fx_lian', '2b').success)).not.toContain('"affinity"')
  })
})

describe('0iq-C 伊莉莎的貓：③ 排 later，④ 用 flag { key } 讀', () => {
  it('③ 第一次過關排 later：72 小時後立不帶 story: 的 fx_eliza_cat_late；④ 讀 story:fx_eliza_cat 或它', () => {
    expect(node('fx_eliza', '3').success.later).toEqual({ npc: 'npc_eliza_varga', after_hours: 72, flags: { fx_eliza_cat_late: true } })
    const any = node('fx_eliza', '4').requires.all[0]
    expect(any.kind).toBe('any')
    expect(any.of.map((c: Rec) => c.key).sort()).toEqual(['fx_eliza_cat_late', 'story:fx_eliza_cat'])
  })

  it('實際跑：到時間才立旗標（71 小時還沒有，73 小時有了）', () => {
    const game = newGame()
    resolve(game, [{ kind: 'later', ...node('fx_eliza', '3').success.later }])
    passHours(game, 71)
    expect(game.state.flags.fx_eliza_cat_late).toBeUndefined()
    passHours(game, 2)
    expect(game.state.flags.fx_eliza_cat_late).toBe(true)
  })
})

describe('0iq-C 0is 兩處：成功才開場景', () => {
  it('fc_hizakura 5「誘惑他」與 rg_lock 4「請牠讓你進門」的場景是 when: success；前者沒寫 fail（可再試），後者的 fail 照舊', () => {
    for (const [nid, label] of [['5b', '誘惑她'], ['5c', '誘惑他'], ['5d', '誘惑他']]) {   // 0dp-1：⑤ 拆成每人一組
      const seduce = option('fc_hizakura', nid, label)
      expect(seduce.adult_scene.when, nid).toBe('success')
      expect(seduce.fail, nid).toBeUndefined()
    }
    const lock = option('rg_lock', '4', '請牠讓你進門')
    expect(lock.adult_scene.when).toBe('success')
    expect(flagsOf(lock.fail)).toEqual(['rg_lock_end_silent', 'rg_lock_is_wall'])
  })

  it('沒有任何任務點或選項還留著 when: always 又帶檢定又有 fc_hizakura／rg_lock 的字（只剩夥伴線 bq_mugi、bq_cheng 的 3a／3b 與 rg_treat 4）', () => {
    const rows: string[] = []
    for (const q of FORMAL.content.quest!) {
      for (const n of (q.nodes ?? []) as Rec[]) {
        for (const o of (n.options ?? []) as Rec[]) if (o.adult_scene?.when === 'always' && o.check && ['fc_hizakura', 'rg_lock'].includes(q.id)) rows.push(`${q.id}.${n.id}`)
      }
    }
    expect(rows).toEqual([])
  })
})
