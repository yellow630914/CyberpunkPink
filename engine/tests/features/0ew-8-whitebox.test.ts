// 白箱補分支：0ew-8（委託副本大修，白箱）。工單：dev/work/0ew-8-tests.md 第一節。
// 0ew-1～0ew-3 的測試已經涵蓋主流程；這裡補它們沒走到的分支：遭遇卡每一種 how 的每一個 choice、守衛不在了的作廢、
// 警戒明細的夾值與監視器跨區再回來、回退（跳卡之前、開戰之前）、★ 在沒有遭遇點與沒有崗位的圖、一件委託一個名字的邊角（AI 標題驗不過、放棄、任務線開的）。
// 不變式：各條標題沒有新號碼：驗的是各單已列的不變式 3027～3033 的另一個分支，沒有新增號碼。
// 內容一律是測試自帶的假資料（兩張小圖；一張只有 T 與 E 沒有 G，一張有 G 沒有遭遇點）。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, meterOf } from '../../src'
import * as explore from '../../src/features/explore'
import { alertLogOf } from '../../src/features/explore/alert'
import { TEST_COMBAT, enemyUnit, makeGame, testWeapon } from '../../src/testkit'

type Pt = [number, number]
type Rec = Record<string, unknown>

// ---- 假資料（和 0ew-2 同一張小房間，少了不需要的） ----

const NOOK: SheetDef = {
  id: 'nook', name: '小房間', size: [10, 6],
  layout: ['##########', 'E.....G..#', '#.......2#', '#.1......#', '#S.....G.#', '##########'],
  zones: ['##########', 'aaaaaabccc', 'aaaaaabccc', 'aaaaaabccc', 'ddddddcccc', '##########'],
  zone_names: { a: '前廳', b: '門口', c: '倉庫', d: '後面' },
  cells: [
    { id: 'E1', at: [0, 1], mark: 'E', name: '側門' },
    { id: 'G1', at: [6, 1], mark: 'G', name: '門口的崗位' },
    { id: 'G2', at: [7, 4], mark: 'G', name: '倉庫的崗位' },
    { id: 'S1', at: [1, 4], mark: 'S', name: '後面的監視器' },
  ],
  spots: [{ id: '!1', at: [2, 3], cover: 'medium' }, { id: '!2', at: [8, 2], cover: 'medium' }],
  patrols: [{ guard: 'G2', route: ['c', 'd'] }],
}
const MAP = { id: 'map_0ew8', kind: 'test_0ew8', size: [12, 9], sheets: [NOOK] } as unknown as SpecialMapEntry
const PACK: ContentPack = { id: 'explore_0ew8', content: { special_map: [MAP] } }
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 5 } }
const foe = () => ({ from: 'unit', unit: enemyUnit('minion', 1, { hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })
const NAME = '欠租人找來的兩個打手'
const group = (posts: Array<[string, number]>) => ({
  foes: Array.from({ length: posts.reduce((s, [, n]) => s + n, 0) }, foe), faction: 'hizakura', name: NAME, why: '欠租的人找了街上的打手看門',
  members: posts.map(([post, count]) => ({ post, count })),
})

function setup(o: { ext?: Rec; seed?: number; actors?: Actor[]; features?: Feature[] } = {}) {
  const t = makeGame({ seed: o.seed, features: [explore.exploreFeature, TEST_COMBAT, GEAR as never, ...(o.features ?? [])], content: [PACK], pc: STRONG as never, ...(o.actors ? { actors: o.actors } : {}) })
  t.game.enterMap('map_0ew8', { sheet: 'nook', ...(o.ext ? { ext: o.ext } : {}) })
  return t.game
}
type G = ReturnType<typeof setup>

const contactView = (g: G) => explore.contactView(g.k, g.state)
const contactAct = (g: G, choice: string): ReportDraft => explore.contactAct(g.k, g.state, choice)
const alertOf = (g: G) => meterOf(g.k, g.state, 'alert', 'm1')
const extOf = (g: G) => (g.state.maps.instances.m1!.ext ?? {}) as Rec
const contactOf = (g: G) => extOf(g).contact as Rec | undefined
const logOf = (g: G) => (extOf(g).alert_log ?? []) as Array<{ why: string; n: number; text: string; sheet?: string; zone?: string; steps?: number }>
const logSum = (g: G) => logOf(g).reduce((s, e) => s + e.n, 0)
const at = (g: G): Pt => [g.state.maps.at!.x, g.state.maps.at!.y]
const commit = (g: G, changes: Change[], summary = '測試') => g.commit({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary } })
const stand = (g: G, x: number, y: number) => commit(g, [{ op: 'map.at', to: { map: 'm1', sheet: 'nook', x, y } }])
const sneakUp = (g: G) => g.gridMove([5, 1])
const snap = (g: G): string => JSON.stringify(g.state)

/** 卡片直接寫進 ext（不走路）：人站在 (5,1)，G1 在 (6,1) */
const withContact = (contact: Rec, ext: Rec = {}) => {
  const g = setup({ ext: { guards: { main: group([['G1', 1]]) }, ...ext } })
  stand(g, 5, 1)
  commit(g, [{ op: 'map.ext', map: 'm1', value: { ...extOf(g), contact } }])
  return g
}

// =================================================================================================================================
// 一、遭遇卡：每一種 how × 每一個 choice
// =================================================================================================================================

const ALL = ['engage', 'slip', 'pass', 'back', 'cancel'] as const
/** 每一種卡片提供的選項與標籤（SITES 12.5 節「什麼時候開戰」；dev/adr/0111 第四節） */
const MATRIX: Array<{ name: string; contact: Rec; offered: Record<string, string> }> = [
  { name: 'seen', contact: { group: 'main', by: 'G1', how: 'seen', at: [10, 2] }, offered: { engage: '開戰' } },
  { name: 'near（有路退）', contact: { group: 'main', by: 'G1', how: 'near', at: [6, 1], back: [4, 1] }, offered: { engage: '開戰', slip: '潛行繞過', back: '退開' } },
  { name: 'ask（走到旁邊）', contact: { group: 'main', by: 'G1', how: 'ask', at: [6, 1] }, offered: { engage: '先動手', pass: '繞過去' } },
  { name: 'ask（主動找他）', contact: { group: 'main', by: 'G1', how: 'ask', at: [6, 1], asked: true }, offered: { engage: '先動手', cancel: '算了' } },
  { name: 'direct', contact: { group: 'main', by: 'G1', how: 'direct', at: [6, 1] }, offered: { engage: '先動手' } },
]

describe('0ew-8 白箱：遭遇卡的每一種 how × 每一個 choice', () => {
  for (const row of MATRIX) {
    it(`${row.name}：只列該有的選項與標籤；沒列的選項 contactAct 丟 ActionBlocked 且狀態不動；列了的都做得出草稿`, () => {
      const g = withContact(row.contact)
      const v = contactView(g)!
      expect(Object.fromEntries(v.choices.map((c) => [c.id, c.label]))).toEqual(row.offered)
      const before = snap(g)
      for (const id of ALL) {
        if (id in row.offered) continue
        expect(() => contactAct(g, id), `${row.name}／${id}`).toThrow(ActionBlocked)
        expect(() => contactAct(g, id)).toThrow(`這張遭遇卡沒有「${id}」可以選。`)
      }
      expect(snap(g)).toBe(before)
      for (const id of Object.keys(row.offered)) {
        // 每一個列出來的選擇都做得出草稿（草稿本身不改狀態；slip 擲的是草稿裡的骰）
        const t = withContact(row.contact)
        const d = contactAct(t, id)
        expect(d.action).toBe('grid.contact')
        expect(t.state.maps.instances.m1!.ext).toEqual(extOf(t))
      }
    })
  }

  it('不在清單裡的字（空字串、大小寫不同、不認得的）一律擋', () => {
    const g = withContact(MATRIX[1]!.contact)
    for (const bad of ['', 'ENGAGE', 'fight', 'engage ', 'toString']) expect(() => contactAct(g, bad), bad).toThrow(ActionBlocked)
  })

  it('每一個選擇做完的狀態：engage 開戰且卡片清掉；pass 記 waved；cancel 清卡片人不動；back 回到 back；slip 過了記 slipped', () => {
    const g1 = withContact(MATRIX[1]!.contact)
    const r1 = g1.commit(contactAct(g1, 'engage'))
    expect(r1.map((x) => x.action)).toContain('battle.start')
    expect(contactOf(g1)).toBeUndefined()

    const g2 = withContact(MATRIX[2]!.contact)
    g2.commit(contactAct(g2, 'pass'))
    expect(extOf(g2).waved).toEqual(['G1'])
    expect(contactOf(g2)).toBeUndefined()

    const g3 = withContact(MATRIX[3]!.contact)
    g3.commit(contactAct(g3, 'cancel'))
    expect(contactOf(g3)).toBeUndefined()
    expect(at(g3)).toEqual([5, 1])
    expect(extOf(g3).waved).toBeUndefined()

    const g4 = withContact(MATRIX[1]!.contact)
    g4.commit(contactAct(g4, 'back'))
    expect(at(g4)).toEqual([4, 1])
    expect(contactOf(g4)).toBeUndefined()

    // 隊上只有強主角：找一個潛行會過的種子
    for (let seed = 1; seed < 60; seed++) {
      const g = setup({ seed, ext: { dc_base: 12, guards: { main: group([['G1', 1]]) } } })
      stand(g, 5, 1)
      commit(g, [{ op: 'map.ext', map: 'm1', value: { ...extOf(g), contact: MATRIX[1]!.contact } }])
      if (contactAct(g, 'slip').outcome.result !== 'slipped') continue
      g.commit(contactAct(g, 'slip'))
      expect(extOf(g).slipped).toEqual(['main'])
      expect(contactOf(g)).toBeUndefined()
      return
    }
    throw new Error('找不到潛行會過的種子')
  })

  it('near 沒有 back（走進來之前那一格不存在）：back 照樣列出但 block 寫原因；真的選下去丟 ActionBlocked', () => {
    const g = withContact({ group: 'main', by: 'G1', how: 'near', at: [6, 1] })
    const v = contactView(g)!
    expect(v.choices.find((c) => c.id === 'back')).toEqual({ id: 'back', label: '退開', block: '沒有可以退的路。' })
    expect(v.choices.filter((c) => c.block !== null)).toHaveLength(1)
    expect(() => contactAct(g, 'back')).toThrow('沒有可以退的路。')
  })

  it('沒有待選的遭遇卡：contactView 是 null、contactAct 丟「沒有要選的遭遇卡。」', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    expect(contactView(g)).toBeNull()
    expect(() => contactAct(g, 'engage')).toThrow('沒有要選的遭遇卡。')
  })

  it('守衛已經不在了（存檔對不上）：contactView 照常給卡（沒有組就是 null）；contactAct 作廢卡片、人不動、不開戰', () => {
    // 卡片指向一個不存在的組：視圖是 null（不顯示壞卡），動作作廢
    const g = withContact({ group: 'ghost', by: 'G9', how: 'near', at: [6, 1], back: [4, 1] })
    expect(contactView(g)).toBeNull()
    const d = contactAct(g, 'engage')
    expect(d.outcome.result).toBe('cleared')
    g.commit(d)
    expect(contactOf(g)).toBeUndefined()
    expect(at(g)).toEqual([5, 1])
    expect(g.battle).toBeNull()
  })

  it('遭遇卡待選時：走路、等一格、點守衛都擋同一句；卡片本身與地圖狀態不被這些嘗試改動', () => {
    const g = withContact(MATRIX[1]!.contact)
    const before = snap(g)
    expect(g.gridMove('east')).toMatchObject({ status: 'refused', reason: '先決定要不要動手。' })
    expect(() => explore.waitTurn(g.k, g.state)).toThrow('先決定要不要動手。')
    expect(() => explore.askGuard(g.k, g.state, 'G1')).toThrow('先決定要不要動手。')
    expect(snap(g)).toBe(before)
  })
})

// =================================================================================================================================
// 二、警戒明細：夾值（到 0）、監視器跨區再回來
// =================================================================================================================================

describe('0ew-8 白箱：警戒明細的夾值與監視器', () => {
  it('3029 夾在 0：警戒 10 時別人 -50，n 是實際的 -10，加總仍等於警戒；已經是 0 再減不寫帳', () => {
    const g = setup({ ext: {} })
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', set: 10 }], '事件加了警戒。')
    expect(logSum(g)).toBe(10)
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: -50 }], '打點好了。')
    expect(alertOf(g)).toBe(0)
    expect(logOf(g).at(-1)).toEqual({ why: 'other', n: -10, text: '打點好了。' })
    expect(logSum(g)).toBe(alertOf(g))
    const len = logOf(g).length
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: -5 }], '又減了。')
    expect(alertOf(g)).toBe(0)
    expect(logOf(g)).toHaveLength(len)
  })

  it('3029 同一份草稿先加後減再夾：照順序套每一步的夾值，加總對得上', () => {
    const g = setup({ ext: {} })
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', set: 90 }], '先拉高。')
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: 30 }, { op: 'meter', kind: 'alert', key: 'm1', delta: -50 }], '一加一減。')
    expect(alertOf(g)).toBe(50) // 90 +30 夾在 100，再 -50 得 50（每一步各夾一次）
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('3029 監視器：同一區連續走才合成一筆；走出那一區再走回來是新的一筆（0i8，0ew-8 的問）', () => {
    const g = setup({ ext: {} })
    stand(g, 2, 4) // d 區（監視器 S1 在 (1,4)）
    g.gridMove('east')
    g.gridMove('east') // (4,4)
    expect(logOf(g)).toEqual([expect.objectContaining({ why: 'camera', zone: 'd', steps: 2, n: 4 })])
    g.gridMove([4, 3]) // a 區：沒有監視器，不寫帳
    expect(logOf(g)).toHaveLength(1)
    g.gridMove([4, 4]) // 回到 d 區：中間離開過，是新的一筆（不再併進前面那一筆）
    expect(logOf(g).map((e) => [e.why, e.n, e.steps])).toEqual([['camera', 4, 2], ['camera', 2, 1]])
    g.gridMove('west') // 在 d 區連續走：照舊合成一筆
    expect(logOf(g).map((e) => [e.why, e.n, e.steps])).toEqual([['camera', 4, 2], ['camera', 4, 2]])
    // 中間有別人加的一筆：再走進 d 區也是新的一筆
    g.gridMove([3, 3])
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: 1 }], '有人看了一眼。')
    g.gridMove([3, 4])
    expect(logOf(g).map((e) => [e.why, e.n, e.steps])).toEqual([['camera', 4, 2], ['camera', 4, 2], ['other', 1, undefined], ['camera', 2, 1]])
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('不變式（待編號，0io）走路摘要的監視器格數只算這一趟：下一趟接著走同一區，摘要寫 1 格，警戒記錄仍合成一筆', () => {
    const g = setup({ ext: {} })
    stand(g, 2, 4)
    const r1 = g.gridMove([4, 4]) // 一趟走兩格
    expect(r1.reports.at(-1)!.outcome.summary).toContain('的監視器底下走了 2 格')
    const r2 = g.gridMove('west') // 下一趟：接著在同一區走一格
    const text = r2.reports.at(-1)!.outcome.summary
    expect(text).toContain('的監視器底下走了 1 格')
    expect(text).not.toContain('走了 3 格')
    expect(logOf(g).map((e) => [e.why, e.n, e.steps])).toEqual([['camera', 6, 3]])
  })

  it('3029 沒有監視器的區（a、b、c）走再多格也不寫帳；c 區沒有 S（S1 只在 d）', () => {
    const g = setup({ ext: {} })
    g.gridMove([4, 2])
    g.gridMove([8, 3])
    expect(alertOf(g)).toBe(0)
    expect(logOf(g)).toEqual([])
  })

  it('3029 別的報告在同一步加的警戒補成 other：監視器那一筆不被改寫', () => {
    const g = setup({ ext: {} })
    stand(g, 2, 4)
    g.gridMove('east')
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: 3 }], '外面有人報警。')
    g.gridMove('east')
    expect(logOf(g).map((e) => [e.why, e.n])).toEqual([['camera', 2], ['other', 3], ['camera', 2]])
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('alert_log 裡壞掉的筆（不認得的 why、n 不是數字、沒有 text）讀的時候丟掉，不影響其他筆', () => {
    const good = { why: 'seen', n: 5, text: '好的（警戒 +5）' }
    const read = alertLogOf({ alert_log: [{ why: 'nope', n: 5, text: 'x' }, { why: 'seen', n: 'a', text: 'x' }, { why: 'seen', n: 5 }, { why: 'seen', n: Number.NaN, text: 'x' }, good, 7, null] })
    expect(read).toEqual([good])
    expect(alertLogOf(undefined)).toEqual([])
    expect(alertLogOf({ alert_log: 'x' })).toEqual([])
  })
})

// =================================================================================================================================
// 三、回退：跳卡之前、開戰之前各回一次，狀態對得起來
// =================================================================================================================================

describe('0ew-8 白箱：回退（dev/invariants.md 第 3 條：回退之後狀態和當時完全相同，亂數游標也一樣）', () => {
  it('3027 走路併進最新一樓、不另留回退：走到旁邊跳卡之後回退一步，回到那一樓之前（卡片沒了），狀態與當時逐字相同；再走一次得到同一張卡', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    const before = snap(g)
    stand(g, 4, 1) // 這一步（測試的報告）是最新一樓，後面的走路併進它
    const afterStand = snap(g)
    g.gridMove('east')
    expect(contactOf(g)).toMatchObject({ how: 'near' })
    const cardState = snap(g)
    expect(g.undoSteps(1)).toBe(true)
    expect(snap(g)).toBe(before)
    expect(contactOf(g)).toBeUndefined()
    stand(g, 4, 1)
    expect(snap(g)).toBe(afterStand)
    g.gridMove('east')
    expect(snap(g)).toBe(cardState)
  })

  it('3027 開戰：卡片選了「開戰」之後回退一步，回到卡片還在的那一刻（沒有戰鬥、守衛都在）；再開一次還是同一場', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    sneakUp(g)
    const cardState = snap(g)
    g.commit(contactAct(g, 'engage'))
    expect(g.battle).not.toBeNull()
    expect(g.undoSteps(1)).toBe(true)
    expect(g.battle).toBeNull()
    expect(snap(g)).toBe(cardState)
    expect(contactView(g)).not.toBeNull()
    g.commit(contactAct(g, 'engage'))
    expect(g.battle!.origin.ext).toMatchObject({ group: 'main', members: ['G1', 'G2'] })
  })

  it('3029 回退把警戒與警戒明細一起收回：回到那一樓之前警戒是 0、明細是空的（加總仍等於警戒）', () => {
    const g = setup({ ext: {} })
    stand(g, 2, 4)
    g.gridMove('east')
    g.gridMove('east')
    expect(alertOf(g)).toBe(4)
    expect(logOf(g)).toHaveLength(1)
    expect(g.undoSteps(1)).toBe(true)
    expect(alertOf(g)).toBe(0)
    expect(logOf(g)).toEqual([])
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('3027 戰鬥中回退回到卡片還在的那一刻：沒有留下半場戰鬥、守衛的格子沒被標成用過', async () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    sneakUp(g)
    g.commit(contactAct(g, 'engage'))
    // 戰鬥中回退 → 回到卡片；沒有留下半場戰鬥
    expect(g.undoSteps(1)).toBe(true)
    expect(g.battle).toBeNull()
    expect(g.state.maps.instances.m1!.sheets.nook?.cells['6,1']).toBeUndefined()
  })
})
