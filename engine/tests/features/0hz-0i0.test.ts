// 0hz（0hf 的設計後續）、0i0（正式包其他寫作指示外露）：dev/work/0hz-0i0.md。
//   不變式 3091：
//     A. 委託共用的現實戰敗事件不帶進內海面：內海面自己寫了 defeat_event（字串）用那一件、寫 null 不帶、沒寫才用委託的（dev/adr/0113）；押金的內海面寫 null。
//     B. 最後一段是動手檢定、沒有人在場時，檢定的基本功寫成對東西動手的（機械、介面），不用威嚇；押金第 3 段用機械。
//     C. 玩家看得到的字不含寫作指示與設計說明（括號「工單 NNN 設計備註」）：指示在 design_note，寫法指示由 writeHints 交給 <story>；
//        結局沒有 design_note 欄位，結局的括號搬進走到它的任務點的 design_note。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { writeHints } from '../../src/features/quest/prose'

type Rec = Record<string, unknown>
const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const byId = (kind: string, id: string): Rec => {
  const e = pack.content[kind]!.find((x) => x.id === id)
  if (!e) throw new Error(`正式包沒有 ${kind}/${id}`)
  return e
}

/** 一筆底下玩家看得到的字（所有字串，不含 design_note、id、doc）。 */
function texts(o: unknown, out: string[] = []): string[] {
  if (typeof o === 'string') out.push(o)
  else if (Array.isArray(o)) for (const v of o) texts(v, out)
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Rec)) if (k !== 'design_note' && k !== 'id' && k !== 'doc') texts(v, out)
  return out
}
const notes = (q: Rec): string[] => (q.nodes as Rec[]).map((n) => String(n.design_note ?? ''))

describe('0hz ① 內海面的戰敗事件（正式包）', () => {
  type Net = Record<string, unknown>
  const netFaces = (id: string): Net[] => (byId('commission', id) as { stages: Array<{ faces: { net?: Net } }> }).stages.flatMap((st) => (st.faces.net ? [st.faces.net] : []))
  it('押金：兩個內海階段都寫 defeat_event: null（不帶委託共用的那一件）', () => {
    const faces = netFaces('fx_lian_c_1a')
    expect(faces).toHaveLength(2)
    for (const f of faces) expect(f).toHaveProperty('defeat_event', null)
  })
  it('cp_akari_c_2a：內海面沒寫，照委託自訂的事件走；那一件存在', () => {
    const c = byId('commission', 'cp_akari_c_2a')
    expect(c.defeat_event).toBe('df_lab_sanatorium')
    const faces = netFaces('cp_akari_c_2a')
    expect(faces.length).toBeGreaterThan(0)
    for (const f of faces) expect(f).not.toHaveProperty('defeat_event')
    expect(byId('defeat_event', 'df_lab_sanatorium').id).toBe('df_lab_sanatorium')
  })
})

describe('0i0 df_fed_sweetheart_backroom', () => {
  it('第一段的字沒有給 AI 的寫作指示（戰敗事件沒有 design_note 欄位，指示只留在設計書）', () => {
    const e = byId('defeat_event', 'df_fed_sweetheart_backroom')
    expect(texts(e.versions).join('\n')).not.toMatch(/這一段只寫到|正文寫到|不進成人場景/)
  })
})

describe('0hz ② 押金第 3 段的動手檢定不用威嚇', () => {
  it('正式包：押金最後一段的目標是機械的檢定、沒有遭遇', () => {
    const c = byId('commission', 'fx_lian_c_1a') as { stages: Array<{ faces: { meat: { goal?: Rec; encounter?: unknown[] } } }> }
    const last = c.stages.at(-1)!.faces.meat
    expect(last.goal).toMatchObject({ kind: 'check', basic: 'mechanics' })
    expect(last.encounter ?? []).toHaveLength(0)
  })
  it('類型的預設沒動：討債／回收還是 intimidate（生成的委託照舊）', () => {
    expect(byId('commission_type', 'ct_type_collect').decisive).toMatchObject({ kind: 'check', basic: 'mechanics' }) // 0lc-A 之後使用者 2026-12-19：沒有人在場，改對東西動手
  })
})

describe('0hz ① 押金的戰敗事件不指定地點', () => {
  it('正式包：df_robbed_nora_roof 的字沒有屋頂、水塔、曬衣繩；id 與不算失敗照舊', () => {
    const e = byId('defeat_event', 'df_robbed_nora_roof')
    expect(e.fails_commission).toBe(false)
    const all = texts({ name: e.name, versions: e.versions, cast: e.cast }).join('\n')
    expect(all).not.toMatch(/屋頂|水塔|曬衣|公寓/)
  })
})

describe('0i0 寫作指示不外露', () => {
  const noTexts: Array<[string, string, RegExp]> = [
    ['quest', 'rg_excuse', /沒有固定的人可以寫成效果/],
    ['quest', 'rg_yours', /沒有固定的人可以寫成效果/],
    ['quest', 'rg_ako', /AI 的提議|V 級報酬/],
    ['quest', 'oth_return', /隊友替你擲|正文留一句|不寫失敗|內容與 ③|不寫（|指不到他|好感減半/],
    ['quest', 'bq_akari', /寫法同|數字待平衡/],
    ['quest', 'bq_lulu', /寫法同|數字待平衡/],
    ['quest', 'os_echo', /只當敘述|對到街頭直覺/],
    ['quest', 'fc_nora', /強度照原本寫/],
    ['quest', 'fc_kunlun', /照選的人格寫|spirit:<人格>/],
    ['event', 'ev_st_bridge_road_walker', /原寫|沒有能指到目的地/],
  ]
  for (const [kind, id, re] of noTexts) {
    it(`${id}：玩家看得到的字不含設計說明`, () => {
      expect(texts(byId(kind, id)).join('\n')).not.toMatch(re)
    })
  }

  it('寫法指示進 design_note，writeHints 取得到', () => {
    expect(writeHints(notes(byId('quest', 'fc_kunlun')).join('\n')).join('')).toContain('之後它說的話照選的人格寫')
    const hints = writeHints(notes(byId('quest', 'oth_return')).join('\n')).join('｜')
    // 「拉你的人也沉下去了一點」v0.1.7 起不寫：任務指不到他是誰
    expect(hints).not.toContain('拉你的人也沉下去了一點')
    expect(hints).toContain('他沒有再來')
  })

  it('結局的設計備註搬進走到它的任務點（結局沒有 design_note 欄位）', () => {
    const q = byId('quest', 'rg_ako')
    const all = notes(q).join('\n')
    expect(all).toContain('〔結局「琥珀的名字」〕')
    expect(all).toContain('取名字時 AI 的提議會避開舊名')
    for (const end of q.endings as Array<{ reward: { text?: string } }>) expect(end.reward.text ?? '').not.toMatch(/設計備註|AI 的提議/)
  })

  it('給 AI 的只有「寫法：」開頭的括號，其他設計說明不外送', () => {
    expect(writeHints(notes(byId('quest', 'rg_excuse')).join('\n'))).toEqual([])
    expect(writeHints(notes(byId('quest', 'os_echo')).join('\n'))).toEqual([])
    expect(writeHints(notes(byId('quest', 'fc_nora')).join('\n'))).toEqual([])
  })
})
