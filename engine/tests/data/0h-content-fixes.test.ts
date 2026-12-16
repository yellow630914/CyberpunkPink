// 不變式 3066：0h0、0h1、0h2（dev/work/0h0-0h1-0h2.md）。資料要重建 pack.json 才會綠（python3 tools/import/quests.py && python3 -I tools/import/build_all.py）。
//  0h0：成人選項只標選項——fc_hizakura「誘惑他」帶 tendency:女僕、fc_eden 2a「試用的接待」帶 contract_dom，整條線不帶標籤；
//       標籤關掉時任務走得完（questWarnings 沒有「全關掉之後，結局走不到」）。歡場代班與另外三條規格沒有單一標籤可掛，不動。
//  0h1：任務玩家文字沒有「旗標／線讀／沒有成人場景／AI 寫…／教：／玩家」；事件選項寫死的他／她換成「對方」（`$a` 是生成的人、性別不定的事件）。
//       DC、級別、倍率不動（UI 讓玩家看得到難度與等級）。
//  0h2：罐裝咖啡（食物、價 5、超商固定上架）；ev_st_sleep_broadcast 只在露宿觸發。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { questWarnings } from '../../src/features/quest'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const quest = (id: string) => C.quest!.find((q) => q.id === id)!

describe('0h0：成人選項的標籤只標選項', () => {
  it('fc_hizakura ⑤「誘惑他」與 fc_eden 2a「試用的接待」', () => {
    expect(quest('fc_hizakura').tags).toBeUndefined()
    // 0dp-1：⑤ 拆成 5（挑人）與 5b／5c／5d（每人一組），標籤在三個「誘惑」選項上
    const hz = quest('fc_hizakura').nodes as Rec[]
    expect((hz.find((n) => n.id === '5')!.options as Rec[]).filter((o) => o.tags).length).toBe(0)
    for (const [nid, label] of [['5b', '誘惑她'], ['5c', '誘惑他'], ['5d', '誘惑他']]) {
      const o = hz.find((n) => n.id === nid)!.options as Rec[]
      expect(o.find((x) => x.label === label)!.tags, nid).toEqual(['tendency:女僕'])
      expect(o.filter((x) => x.tags).length, nid).toBe(1)
    }
    expect(quest('fc_eden').tags).toBeUndefined()
    const o2a = quest('fc_eden').nodes.find((n: Rec) => n.id === '2a').options as Rec[]
    expect(o2a.find((o) => o.label === '試用的接待')!.tags).toEqual(['contract_dom'])
    expect(o2a.find((o) => o.label === '面談後的一杯酒')!.tags).toBeUndefined()
  })

  it('歡場、nectar、nightingale、blackspring 整條線不帶標籤（選項的標籤由 0h5 補，見 0h5-adult-option-tags.test.ts）', () => {
    for (const id of ['org_pleasure', 'fc_nectar', 'fc_nightingale', 'fc_blackspring']) expect(quest(id).tags, id).toBeUndefined()
  })

  it('標籤關掉之後這幾條線走得完（questWarnings 沒有「全關掉之後」）', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 1 })
    const bad = questWarnings(g.k).filter((w) => /全關掉之後/.test(w) && /fc_hizakura|fc_eden|org_pleasure|fc_nectar|fc_nightingale|fc_blackspring/.test(w))
    expect(bad).toEqual([])
  })
})

/** 任務裡玩家讀得到的字（design_note 不算）。 */
function shown(q: Rec): Array<[string, string]> {
  const out: Array<[string, string]> = []
  const walk = (x: unknown, path: string): void => {
    if (Array.isArray(x)) x.forEach((v, i) => walk(v, `${path}[${i}]`))
    else if (x && typeof x === 'object') {
      for (const [k, v] of Object.entries(x as Rec)) {
        if (k === 'design_note') continue
        if (typeof v === 'string' && ['text', 'summary', 'label', 'notice'].includes(k)) out.push([`${path}.${k}`, v])
        else walk(v, `${path}.${k}`)
      }
    }
  }
  walk(q, q.id)
  return out
}

describe('0h1：任務的玩家文字', () => {
  const DESIGN = /線讀|旗標|沒有成人場景|成人場景只寫|AI\s*(?:寫|依|擇|決定|生成|關著|提議)|玩家|。教：/
  it('整包任務沒有設計字，也沒有「玩家」', () => {
    const bad: string[] = []
    for (const q of C.quest!) for (const [w, t] of shown(q)) if (DESIGN.test(t)) bad.push(`${w}：${t.slice(0, 50)}`)
    expect(bad).toEqual([])
  })

  it('org_week1 的「教：」換成「這一步會學到：」', () => {
    const t = quest('org_week1').nodes.map((n: Rec) => n.text ?? '').join('')
    expect(t).not.toMatch(/教：/)
    expect(t).toContain('這一步會學到：潛入與登出')
  })

  it('bq_* 的「沒有成人場景」搬進 design_note，隊友反應的其他欄位照舊', () => {
    const n = quest('bq_lian').nodes.find((x: Rec) => x.id === 'bq_lian_1')
    expect(n.extra[0].text).toBeUndefined()
    expect(n.extra[0].set_flags).toEqual(['bq_lian_1'])
    expect(n.design_note).toContain('沒有成人場景')
  })

  it('DC、級別照舊留在文字裡（UI 讓玩家看得到難度與等級）', () => {
    expect(quest('fc_orihime').nodes.find((n: Rec) => n.id === '1').text).toContain('機械 DC 13')
    expect(quest('fc_banquet').nodes.find((n: Rec) => n.id === '3').options.find((o: Rec) => o.success?.text?.includes('III 級'))).toBeTruthy()
  })
})

describe('0h1：事件選項的「問他／陪他／跟他」', () => {
  const texts = (e: Rec): string[] => {
    const out: string[] = []
    const w = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(w)
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x as Rec)) { if (k === 'text' && typeof v === 'string' && (x as Rec).id) out.push(v); else w(v) }
    }
    w(e.options); w(e.stages); w(e.versions)
    return out
  }
  it('性別不定的事件選項用「對方」', () => {
    const coat = C.event!.find((e) => e.id === 'ev_st_sleep_coat')!
    expect(texts(coat)).toContain('問對方為什麼幫你')
    const izakaya = texts(C.event!.find((e) => e.id === 'ev_st_42_izakaya_guest')!)
    expect(izakaya).toContain('陪對方喝')
    expect(izakaya).toContain('跟對方回旅館坡')
  })
  it('寫死性別的（固定 NPC、指定性別、沒有 cast、流竄 AI 的化身）不動', () => {
    expect(texts(C.event!.find((e) => e.id === 'ev_ad_bond_ray')!)).toContain('問他退路是什麼')   // 固定 NPC
    expect(texts(C.event!.find((e) => e.id === 'wa_paladin_net')!).join('')).toContain('陪她一起守')   // 流竄 AI 的化身
    expect(texts(C.event!.find((e) => e.id === 'wa_col_lock_door')!)).toContain('問她門後面有什麼')   // 沒有 cast
  })
  it('有 cast.gen 沒寫 gender 的事件（非流竄 AI），選項裡不再有單數的他或她', () => {
    const bad: string[] = []
    for (const kind of ['event', 'defeat_event']) for (const e of C[kind]!) {
      if (e.scope === 'rogue_ai') continue
      if (!(e.cast ?? []).some((c: Rec) => c.gen && typeof c.gen === 'object' && !('gender' in c.gen))) continue
      for (const t of texts(e)) if (/[他她](?![們们])/.test(t)) bad.push(`${e.id}：${t}`)
    }
    expect(bad).toEqual([])
  })
})

describe('0h2：罐裝咖啡與醒來的事件', () => {
  it('罐裝咖啡：食物、價 5、自由；超商固定上架；說明沒有設計字', () => {
    const it = C.item!.find((i) => i.id === 'it_coffee_can')!
    expect(it).toMatchObject({ name: '咖啡', price: 5, legal: 'free', trade_category: 'food', category: 'consumable' })
    expect(it.desc).not.toMatch(/0h2|0gk|待修|暫定/)
    const stores = C.shop!.filter((s) => String(s.type).startsWith('convenience_store'))
    expect(stores.length).toBeGreaterThan(0)
    for (const s of stores) expect(s.fixed, s.id).toContain('it_coffee_can')
    expect(C.item!.find((i) => i.id === 'it_soda_can')!.price).toBe(5)   // 同價的汽水沒動
  })
  it('ev_st_sleep_broadcast 只在露宿觸發', () => {
    const ev = C.event!.find((e) => e.id === 'ev_st_sleep_broadcast')!
    expect(ev.triggers).toEqual(['sleep_out'])
    expect(ev.text).toContain('半夜的地鐵站播著停駛的公告')
  })
})
