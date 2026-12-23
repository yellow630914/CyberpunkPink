// 不變式（待編號）：0h5（dev/work/0h5.md）。資料要重建 pack.json 才會綠（python3 tools/import/quests.py && python3 -I tools/import/build_all.py）。
//  歡場 org_pleasure/3 代班、蜜腺 fc_nectar/2、夜鶯 fc_nightingale/2a、黑泉 fc_blackspring/2b：成人選項帶題材標籤、不掛的選項照常列出，
//  整條線不帶標籤；每個題材關掉（個別或全關）這四條線都走得完；選項上的標籤和設計書（QUESTS.md）寫的一致。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildIndex, canComplete, questWarnings } from '../../src/features/quest/check'
import { compiledNode, optionVisible } from '../../src/features/quest/nodes'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const QUESTS_MD = readFileSync(fileURLToPath(new URL('../../../docs/content/QUESTS.md', import.meta.url)), 'utf8')
const quest = (id: string) => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string) => quest(qid).nodes.find((n: Rec) => n.id === nid)!

/** 四個成人選項：線、任務點、掛標籤的選項（沒有標籤的是 null）、不掛的選項。 */
const SPEC = [
  { line: 'fc_nectar', node: '2', tagged: { label: '接受流動體驗', tag: 'tendency:性別流動' }, plain: ['婉拒，只休養'], reach: ['2', '2a', '3'] },
  { line: 'fc_nightingale', node: '2a', tagged: { label: '讓它留客', tag: 'tendency:束縛' }, plain: ['掙脫，結束測試'], reach: ['2', '2a', '3'] },
  { line: 'fc_blackspring', node: '2b', tagged: { label: '走進格窗的另一邊', tag: 'tendency:修女' }, plain: ['只隔著格窗說話'], reach: ['2b', '3'] },
  { line: 'org_pleasure', node: '3', tagged: null, plain: ['去帶子街', '在半夢代班接待那位編輯，要打一班人偶館的班', '在半夢陪那位編輯喝酒，坐下來聊一次，不用打工'], reach: ['3', '3c', '3d', '3e', '4'] },
] as const
const TAGS = ['tendency:性別流動', 'tendency:束縛', 'tendency:修女', 'puppet_amnesia']

function newGame(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 1 })
  return g
}

describe('0h5：四個成人選項的標籤（資料）', () => {
  it('整條線不帶標籤；掛標籤的選項只有一個、對得上規格，另一邊的選項不掛', () => {
    for (const s of SPEC) {
      expect(quest(s.line).tags, s.line).toBeUndefined()
      const opts = node(s.line, s.node).options as Rec[]
      expect(node(s.line, s.node).kind).toBe('choice')
      const tagged = opts.filter((o) => (o.tags ?? []).length > 0)
      if (s.tagged) {
        expect(tagged.map((o) => [o.label, o.tags]), s.line).toEqual([[s.tagged.label, [s.tagged.tag]]])
      } else {
        expect(tagged, s.line).toEqual([])   // 歡場代班選項不掛題材標籤
      }
      for (const label of s.plain) expect(opts.find((o) => o.label === label), `${s.line}/${s.node} ${label}`).toBeTruthy()
    }
  })

  it('夜鶯：netfight 之後接一個 choice（fc_nightingale_fought），兩個選項都給 tester／profiled；黑泉 3 在 2b 之後', () => {
    expect(node('fc_nightingale', '2').kind).toBe('netfight')
    expect(node('fc_nightingale', '2').success.set_flags).toEqual(['fc_nightingale_fought'])
    expect(node('fc_nightingale', '2a').requires.flags).toEqual(['fc_nightingale_fought'])
    for (const o of node('fc_nightingale', '2a').options as Rec[]) {
      expect(o.success.set_flags, o.label).toEqual(['fc_nightingale_tester', 'fc_nightingale_profiled'])
      expect(o.success.effects, o.label).toEqual([{ kind: 'favor', key: 'nightingale', amount: 10 }, { kind: 'item', id: 'part_soft_support_tone', qty: 1 }])
    }
    expect(node('fc_blackspring', '3').requires).toEqual({ flags: ['fc_blackspring_window_done'] })
    for (const o of node('fc_blackspring', '2b').options as Rec[]) expect(o.success.set_flags, o.label).toEqual(['fc_blackspring_window_done'])
    for (const o of node('fc_nectar', '2').options as Rec[]) expect(o.success.set_flags, o.label).toEqual(['fc_nectar_rest'])
  })

  it('歡場代班選項在，戴晶片的選項（事件）才帶 puppet_amnesia', () => {
    const ev = FORMAL.content.event!.find((e) => e.id === 'ev_q_org_pleasure_editor')!
    const json = JSON.stringify(ev)
    expect(json).toContain('puppet_amnesia')
    expect(node('org_pleasure', '3d').kind).toBe('check')   // 陪酒一直在
  })
})

describe('0h5：標籤和設計書（QUESTS.md）一致', () => {
  /** 某條線在設計書裡的段落。 */
  function section(line: string): string {
    const from = QUESTS_MD.search(new RegExp(`^### .*（\`?${line}_\`?[，）]`, 'm'))
    expect(from, line).toBeGreaterThanOrEqual(0)
    const end = QUESTS_MD.indexOf('\n### ', from + 10)
    return QUESTS_MD.slice(from, end < 0 ? undefined : end)
  }
  const TAG_RE = /`((?:tendency:[^`]+|puppet_amnesia|contract_dom|ntr|pc_unwilling|target_unwilling|blacktape|intimate_body))`/g

  it('設計書選項行括號裡的標籤 = 資料裡選項的 tags', () => {
    for (const s of SPEC) {
      const text = section(s.line)
      for (const o of node(s.line, s.node).options as Rec[]) {
        const row = text.split('\n').find((l) => /^\s+- /.test(l) && l.replace(/^\s+- /, '').startsWith(o.label))
        expect(row, `${s.line}/${s.node} 設計書找不到選項「${o.label}」`).toBeTruthy()
        const head = row!.replace(/^\s+- /, '').split('：')[0]!
        const tags = [...head.matchAll(TAG_RE)].map((m) => m[1])
        expect(tags, `${s.line}/${s.node}「${o.label}」`).toEqual(o.tags ?? [])
      }
    }
  })

  it('設計書的標籤欄：整條線不帶（寫「標籤只標這個選項，整條線不帶」），沒有「成人題材全關時，代班改成陪酒」', () => {
    for (const line of ['fc_nectar', 'fc_nightingale', 'fc_blackspring']) {
      const row = section(line).split('\n').find((l) => l.startsWith('- **標籤**'))!
      expect(row, line).toContain('整條線不帶')
    }
    expect(section('org_pleasure')).not.toContain('成人題材全關')
    expect(QUESTS_MD).not.toContain('成人題材全關時，代班改成陪酒')
  })
})

describe('0h5：題材關掉時四條線走得完、選項照規格藏與留', () => {
  const g = newGame()
  const idx = buildIndex(g.k)
  /** 別的地方（別條線、事件）寫得出來的旗標（questWarnings 的算法）。 */
  const outsideOf = (line: string) => new Set([...idx.writers.entries()].filter(([, who]) => [...who].some((w) => w !== line)).map(([f]) => f))
  const stateOff = (off: string[]) => ({ ...g.state, rules: { ...g.state.rules, contentOff: off } })

  it('questWarnings 沒有這四條線「全關掉之後，結局走不到」', () => {
    const bad = questWarnings(g.k).filter((w) => /全關掉之後/.test(w) && /fc_nectar|fc_nightingale|fc_blackspring|org_pleasure/.test(w))
    expect(bad).toEqual([])
  })

  it('每個題材單獨關、四個全關：結局走得到、第三步以後的任務點都開得了', () => {
    for (const off of [...TAGS.map((t) => [t]), TAGS]) {
      for (const s of SPEC) {
        const c = idx.compiled.get(s.line)!
        const r = canComplete(c, new Set(off), outsideOf(s.line))
        expect(r.done, `${s.line} 關 ${off.join('、')}`).toBe(true)
        for (const n of s.reach) expect(r.reachable.has(n), `${s.line} 關 ${off.join('、')}：任務點 ${n}`).toBe(true)
      }
    }
  })

  it('掛標籤的選項在它的標籤關掉時被藏、別的標籤關掉時還在；不掛的選項怎麼關都在', () => {
    for (const s of SPEC) {
      const cn = compiledNode(g.k, node(s.line, s.node) as never)
      const shown = (off: string[]) => cn.options.filter((o) => optionVisible(g.k, stateOff(off), o, new Set())).map((o) => o.label)
      expect(shown([]), `${s.line} 全開`).toEqual(cn.options.map((o) => o.label))
      for (const off of [...TAGS.map((t) => [t]), TAGS]) {
        const expectLabels = cn.options.filter((o) => !o.tags.some((t) => off.includes(t))).map((o) => o.label)
        expect(shown(off), `${s.line}/${s.node} 關 ${off.join('、')}`).toEqual(expectLabels)
        for (const label of s.plain) expect(shown(off), `${s.line}/${s.node} 不掛標籤的「${label}」`).toContain(label)
        if (s.tagged) expect(shown(off).includes(s.tagged.label), `${s.line}/${s.node}「${s.tagged.label}」`).toBe(!off.includes(s.tagged.tag))
      }
    }
  })
})
