// 0ja：四件純資料小修（dev/work/0ja.md；不變式 3610～3615寫在那一張工單第 3 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/BOND_QUESTS.md「瑪姬『看清楚再畫』」3、「Min」3；docs/content/QUESTS.md「母帶」⑧、「緋夜祭」③；dev/work/0in-c.md 第四節；使用者 2026-12-16「都照建議」。
// 件 1（替她帶話）與件 2（輿論戰規格句）沒做，原因與回報在工單第 5 節：這裡只驗現況沒被動到（件 1 的旗標仍是事件寫的原旗標；件 2 的資料欄位與正文原樣）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { convertTextIf, textWith } from '../../src/features/quest/convert'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, id: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === id)!

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

describe('0ja 件 3：兩個選項改名（只改名字）', () => {
  it('不變式 3610～3615：bq_maggie_2 的選項叫「只畫畫就好」，旗標、檢定、效果、結果的字都和改前相同；沒有「不進場景」', () => {
    const o = (node('bq_maggie', 'bq_maggie_2').options as Rec[]).find((x) => x.label === '只畫畫就好')!
    expect(o).toBeTruthy()
    expect(o.check).toEqual({ attr: 'resolve', skill: 'composure', dc: 10 })
    expect(o.success.set_flags).toEqual(['bq_maggie_model'])
    expect(o.success.effects).toEqual([{ kind: 'affinity', key: 'npc_maggie', amount: 3 }])
    expect(o.success.text).toBe('她畫完那一張，手一直在抖，你把手蓋上去，她沒有躲。')
    expect(o.adult_scene).toBeUndefined()
    expect((node('bq_maggie', 'bq_maggie_2').options as Rec[]).map((x) => x.label).join('｜')).not.toContain('不進場景')
  })

  it('不變式 3610～3615：bq_min_3 的選項叫「坐在窗邊陪她看樓下」，仍是立 bq_min_end_skin、走結局 skin；沒有「不進場景」', () => {
    const opts = node('bq_min', 'bq_min_3').options as Rec[]
    const o = opts.find((x) => x.label === '坐在窗邊陪她看樓下')!
    expect(o).toBeTruthy()
    expect(o.success).toEqual({ set_flags: ['bq_min_end_skin'], complete: 'skin' })
    expect(o.adult_scene).toBeUndefined()
    expect(opts).toHaveLength(3)
    expect(opts.map((x) => x.label).join('｜')).not.toContain('不進場景')
  })
})

describe('0ja 件 4：母帶 ⑧ 讀緋夜祭嵐的秘密', () => {
  const read = (): Rec => node('end_tape', '8')
  const textFor = (secret: boolean): string => {
    for (const k of ['story:end_fest_arashi_secret', 'end_fest_arashi_secret']) delete g.state.flags[k]
    if (secret) { g.state.flags['story:end_fest_arashi_secret'] = true; g.state.flags['end_fest_arashi_secret'] = true }
    return textWith(g.k, g.state, read().text, convertTextIf(g.k, read().text_if).items) ?? ''
  }

  it('不變式 3610～3615：⑧ 的 text_if 最前面是一對 flags／flags_none 的 end_fest_arashi_secret，後面照舊是四個爆炸線結局；條件與旗標都沒變', () => {
    const items = read().text_if as Rec[]
    expect(items.slice(0, 2).map((t) => t.requires)).toEqual([{ flags: ['end_fest_arashi_secret'] }, { flags_none: ['end_fest_arashi_secret'] }])
    expect(items.slice(2).map((t) => t.requires.flags[0])).toEqual(['oth_blast_end_public', 'oth_blast_end_walker', 'oth_blast_end_sell', 'oth_blast_end_sink'])
    for (const t of items) expect(Object.keys(t).sort()).toEqual(['requires', 'text'])
    expect(read().requires).toEqual({ flags: ['end_tape_room'] })
    expect(read().success).toEqual({ set_flags: ['end_tape_plan'] })
    expect(idx.writers.has('end_fest_arashi_secret')).toBe(true)   // 緋夜祭 ③ 之前的點立它
  })

  it('不變式 3610～3615：有 end_fest_arashi_secret：讀到「看過」那一句、沒有再講一遍計畫（沒有 2046、警備局）；沒有：讀到原本的計畫敘述', () => {
    const seen = textFor(true)
    expect(seen).toContain('這份計畫你在機甲墳場的雨裡看過')
    expect(seen).not.toContain('2046')
    expect(seen).not.toContain('警備局')
    expect(seen).not.toContain('她不知道是誰換的')
    const fresh = textFor(false)
    expect(fresh).toContain('2046 年突襲舊港那座倉庫的計畫')
    expect(fresh).toContain('前一天晚上，計畫被換成了警備局')
    expect(fresh).toContain('她不知道是誰換的，也不知道如果去的是她，那一晚會不會不一樣')
    expect(fresh).not.toContain('你在機甲墳場的雨裡看過')
    // 兩種讀法都有共同的開頭
    for (const t of [seen, fresh]) expect(t.startsWith('她拉開抽屜，把一疊紙放在桌上')).toBe(true)
  })

  it('不變式 3610～3615：緋夜祭 ③ 原樣（計畫還是在那裡講一次）；⑧ 的玩家文字乾淨，設計說明在 design_note；載入檢查沒有問題', () => {
    const fest = node('end_fest', '3')
    expect(fest.text).toContain('2046 年緋櫻突擊舊港那座倉庫的計畫')
    expect(fest.text).toContain('前一天晚上，計畫被換成了警備局')
    const visible = JSON.stringify(read(), (k, v) => (k === 'design_note' ? undefined : v))
    expect(visible).not.toMatch(/`|設計備註|工單|旗標/)
    expect(read().design_note).toContain('工單 0ja 設計備註')
    expect(allQuestProblems(g.k)).toEqual([])
  })
})

describe('0ja 件 1 用事件旗標接上；件 2 沒做，現況原樣（回報給總指揮）', () => {
  it('不變式 3616：件 1：「答應她」立 story:hoko_message_carried，畢業 ④ 的 text_if 有 rg_encore_tape 與 hoko_message_carried 兩段', () => {
    const ev = FORMAL.content.event!.find((e) => e.id === 'si_hoko_message')!
    expect(JSON.stringify(ev.options[0].outcomes)).toContain('story:hoko_message_carried')
    expect(node('oth_graduation', '4').text_if.map((t: Rec) => t.requires)).toEqual([{ flags: ['rg_encore_tape'] }, { flags: ['hoko_message_carried'] }])
  })

  it('不變式 3610～3615：件 2：五處輿論戰的規格句在設計備註裡，不在玩家讀的正文（v0.1.7 f7）；轉換器照樣讀得到回合、強度、議題名與對手', () => {
    const rows: Array<[string, string, string, number | undefined]> = [
      ['fx_monroe', '4a', '誰保管人偶的晶片', 1], ['fx_chihaya', '5d', '女僕是誰的', 1], ['cp_jo', '4', '2046 年的那道命令', 1], ['rg_onair', '4', '萬華鏡的降流名單', undefined], ['rg_firstsight', '3a', '誰在演ミミ', undefined],
    ]
    for (const [qid, nid, name, strength] of rows) {
      const n = node(qid, nid)
      expect(n.design_note, `${qid} ${nid}`).toContain(`議題「${name}」`)
      expect(n.text, `${qid} ${nid}`).not.toMatch(/強度 \d|[6六] ?回合|分數 \d/)
      expect(n.opinion.setup.topic.name, `${qid} ${nid}`).toBe(name)
      expect(n.opinion.setup.strength, `${qid} ${nid}`).toBe(strength)
    }
  })
})
