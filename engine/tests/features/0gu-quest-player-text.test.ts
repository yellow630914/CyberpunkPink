// 不變式 3053：任務點的玩家文字沒有設計說明；選項帶的標籤不上整條線。
/**
 * 0gu：任務點的設計說明不進玩家看得到的文字；選項帶的標籤不當整條線的標籤（資料要重建 pack.json 才會綠，
 * 重建：python3 tools/import/quests.py && python3 -I tools/import/build_all.py）。
 *
 * 範圍（工單 0gu）：玩家看得到的欄位（任務點的 text、結果的 text、extra 的 text、text_if、選項的 text）不含
 *  - 🔞 記號（設計書給作者看的標記；選項名字 label 不算）
 *  - 「工單 … 設計備註」括號、「canon：」、「被篩選關掉時」、「關掉時／關掉成人題材時」這類寫給設計與 AI 的備註
 * 不處理的：選項名字上的 🔞（UI 的成人記號）、其他種類的內嵌規則字（DC、倍率等，另案）。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { startBlock } from '../../src/features/quest/start'

vi.setConfig({ testTimeout: 120_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }

/** 一個任務點裡玩家讀得到的字（label 不算）。 */
function shownTexts(n: Record<string, any>): Array<[string, string]> {
  const out: Array<[string, string]> = []
  const add = (where: string, v: unknown) => { if (typeof v === 'string' && v) out.push([where, v]) }
  const outcome = (where: string, o: any) => {
    if (!o || typeof o !== 'object') return
    add(`${where}.text`, o.text)
    for (const [i, b] of (o.text_if ?? []).entries()) add(`${where}.text_if[${i}]`, b?.text)
  }
  outcome('node', n)
  for (const k of ['success', 'fail', 'alt']) outcome(k, n[k])
  for (const [i, o] of (n.options ?? []).entries()) {
    outcome(`options[${i}]`, o)
    for (const k of ['success', 'fail', 'alt']) outcome(`options[${i}].${k}`, o[k])
  }
  for (const [i, x] of (n.extra ?? []).entries()) outcome(`extra[${i}]`, x)
  return out
}

const DESIGN = /🔞|工單|設計備註|canon[：:]|被篩選關掉|關掉成人題材|關掉時|AUDIT|adult_scene|強度 \d|」，(?:IV|V|I{1,3}) 級）|這條線關閉|結局照/

describe('0gu：任務點的玩家文字沒有設計說明', () => {
  it('整包的任務點：玩家文字不含 🔞、工單備註、關掉時…等', () => {
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) for (const n of q.nodes) for (const [where, t] of shownTexts(n)) if (DESIGN.test(t)) bad.push(`${q.id}/${n.id} ${where}：${t.slice(0, 60)}`)
    expect(bad).toEqual([])
  })

  it('原本漏出來的點：敘事還在，說明進了 design_note', () => {
    const q = (id: string) => FORMAL.content.quest!.find((x) => x.id === id)!
    const node = (qid: string, nid: string) => q(qid).nodes.find((x: any) => x.id === nid)
    for (const [qid, nid] of [['pth_performer', '3b'], ['pth_performer', '1'], ['fc_nectar', '2'], ['fc_eden', '2a'], ['fc_blackspring', '2b'], ['pth_netrunner', '3'], ['org_pleasure', '3d'], ['rg_tail', '3'], ['rg_outlaw', '2c'], ['rg_queen', '3a']] as const) {
      const n = node(qid, nid)
      expect(n.text, `${qid}/${nid} 還有敘事`).toBeTruthy()
      expect(n.design_note, `${qid}/${nid} 的說明在 design_note`).toBeTruthy()
    }
    expect(node('rg_thorn', '4').options.map((o: any) => o.label)).toEqual(['站在荊棘小姐那邊', '站在媽咪那邊'])   // 「媽咪被篩選關掉時」不是選項
  })
})

describe('0gu：選項帶的標籤不是整條線的標籤', () => {
  const lineTags = (id: string) => FORMAL.content.quest!.find((x) => x.id === id)!.tags

  it('歡場開場、表演者、偶像、柚的線沒有整條線的標籤（關掉 puppet_amnesia／contract_dom 這條線照走）', () => {
    for (const id of ['org_pleasure', 'pth_performer', 'pth_idol', 'cp_yuzu']) expect(lineTags(id), id).toBeUndefined()
  })

  it('關掉 puppet_amnesia 時，歡場開場開得了（org_done 才會來，後面九條線才不會斷）', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 1 })
    const off = { ...g.state, rules: { ...g.state.rules, contentOff: ['puppet_amnesia', 'contract_dom'] } }
    for (const id of ['org_pleasure', 'pth_performer', 'pth_idol', 'cp_yuzu']) expect(startBlock(g.k, off, id) ?? '', id).not.toMatch(/內容篩選關掉/)
  })

  it('戴晶片的選項仍帶 puppet_amnesia（關掉時只剩不戴的）', () => {
    const n = FORMAL.content.quest!.find((x) => x.id === 'pth_performer')!.nodes.find((x: any) => x.id === '1')
    expect(n.options.find((o: any) => o.label === '戴晶片上班').tags).toEqual(['puppet_amnesia'])
  })
})

describe('0gw：構裝店 construct_store', () => {
  it('正式包有 construct_store，功能與規則包一致（買、賣、修理構裝、construct_shop）', () => {
    const t = FORMAL.content.facility_type!.find((x) => x.id === 'construct_store')
    expect(t).toBeTruthy()
    expect(t!.functions).toEqual(['buy', 'sell', 'repair_construct'])
    expect(t!.construct_shop).toBe(true)
  })
})
