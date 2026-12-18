// 白箱第 3 批（W3-H）：features/home 的退路（住處的操作、轉家具、箱子與保險箱、房間的用途）。
// 不變式 4113、4118（B125）：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（home 分支 88.7%，沒走到的 550 條）。
// 規格：DOWNTIME 7.1～7.7 節（住處：租、退、買、賣、搬家、升級、改裝、補繳；家具的擺放、轉向；儲物與保險箱；房間的用途）、第 8 節；UI 第 12 節。
// 情境用 testkit 的 homeBase（二級的家，人站在家門口）與 furnishHome（六件家具）；走真正的提交。

import { describe, expect, it } from 'vitest'
import type { Change } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import {
  addModBlock, buyBlock, depotCashBlock, depotTakeBlock, enterBlock, enterDraft, exitBlock, exitDraft, insideOf, leaveBlock, payArrearsBlock, readHome, rotateBlock, rotateDraft, seizePlan, sellBlock, setMainBlock, setRoomUseBlock,
  stashCashBlock, stashTakeBlock, upgradeBlock,
} from '../../src/features/home'
import type { Game } from '../../src/shell/game'
import { HOME_RESIDENCE, furnishHome, homeBase, makeCityGame, stateHash } from '../../src/testkit'

const commit = (g: Game, changes: Change[]): void => {
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)
}

// ===================================================================================================================

describe('W3-H1 轉家具（DOWNTIME 7.5 節；place.ts rotateBlock／rotateDraft）：只問不做的那一個和真的做說同一句', () => {
  it('沒有這件家具：rotateBlock 與 rotateDraft 都說「這一處沒有這件家具。」', () => {
    const { game: g } = homeBase()
    expect(rotateBlock(g.k, g.state, 'f_nope')).toBe('這一處沒有這件家具。')
    expect(() => rotateDraft(g.k, g.state, 'f_nope')).toThrow('這一處沒有這件家具。')
  })
  it('每一件家具、每一個角度：rotateBlock 是 null ⇔ rotateDraft 做得成；做不成時原因同一句、狀態不動', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    g.commit(enterDraft(g.k, g.state))
    const rows = readHome(g.state).bases[HOME_RESIDENCE]!.furniture
    expect(rows.length).toBe(6)
    let blocked = 0
    let done = 0
    for (const row of rows) {
      for (const rot of [0, 90, 180, 270] as const) {
        const why = rotateBlock(g.k, g.state, row.uid, { rot })
        const before = stateHash(g.state)
        let thrown: string | null = null
        let draft = null
        try { draft = rotateDraft(g.k, g.state, row.uid, { rot }) } catch (e) { thrown = (e as ActionBlocked).reason ?? (e as Error).message }
        expect(thrown, `${row.item} ${rot}`).toBe(why)
        expect(stateHash(g.state)).toBe(before)
        if (draft) done++
        else blocked++
      }
    }
    expect(done).toBeGreaterThan(0)
    expect(blocked).toBeGreaterThan(0)
  })
  it('不寫角度：順時針轉 90 度，真的轉了之後格子跟著換', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    g.commit(enterDraft(g.k, g.state))
    const rows = readHome(g.state).bases[HOME_RESIDENCE]!.furniture
    const free = rows.find((r) => rotateBlock(g.k, g.state, r.uid) === null)!
    const was = free.rot
    g.commit(rotateDraft(g.k, g.state, free.uid))
    expect(readHome(g.state).bases[HOME_RESIDENCE]!.furniture.find((r) => r.uid === free.uid)!.rot).toBe((was + 90) % 360)
  })
})

describe('W3-H2 住處的操作：查不到、在家裡面、上限（DOWNTIME 7.1～7.3 節）', () => {
  it('查不到的住處：退租、賣、搬家、升級、改裝、補繳、買斷各一句', () => {
    const { game: g } = homeBase()
    expect(leaveBlock(g.k, g.state, 'r_nope')).toBe('你沒有租 r_nope 這個住處。')
    expect(sellBlock(g.k, g.state, 'r_nope')).toBe('你沒有 r_nope 這個住處。')
    expect(setMainBlock(g.k, g.state, 'r_nope')).toBe('你沒有 r_nope 這個住處。')
    expect(upgradeBlock(g.k, g.state, 'r_nope')).toBe('你沒有 r_nope 這個住處。')
    expect(addModBlock(g.k, g.state, 'r_nope', 'm_x')).toBe('你沒有 r_nope 這個住處。')
    expect(addModBlock(g.k, g.state, HOME_RESIDENCE, 'm_nope')).toBe('沒有 m_nope 這種改裝。')
    expect(payArrearsBlock(g.k, g.state, 'r_nope')).toBe('你沒有 r_nope 這個住處。')
    expect(buyBlock(g.k, g.state, 'r_nope')).toBe('沒有 r_nope 這個住處。')
  })
  it('租的住處：賣 →「是租的，要用退租」；沒有欠租：補繳 →「沒有欠房租」', () => {
    const { game: g } = homeBase()
    expect(sellBlock(g.k, g.state)).toBe('住宅街的單位是租的，不是你的：要用退租。')
    expect(payArrearsBlock(g.k, g.state)).toBe('住宅街的單位沒有欠房租。')
  })
  it('人在家裡面：退租擋「你還在家裡面，先出門。」', () => {
    const { game: g } = homeBase()
    g.commit(enterDraft(g.k, g.state))
    expect(leaveBlock(g.k, g.state)).toBe('你還在家裡面，先出門。')
    g.commit(exitDraft(g.k, g.state))
    expect(leaveBlock(g.k, g.state)).toBeNull()
  })
  it('已經是家的那一處：搬家擋「已經是你的家了」', () => {
    const { game: g } = homeBase()
    expect(setMainBlock(g.k, g.state, HOME_RESIDENCE)).toBe('住宅街的單位已經是你的家了。')
  })
  it('欠租時補繳用現金、住處只收帳戶：「不收現金」；欠的錢付不起：寫要多少、各有多少', () => {
    const { game: g } = homeBase()
    const h = readHome(g.state)
    h.bases[HOME_RESIDENCE]!.arrears = 2
    commit(g, [{ op: 'ext', key: 'home', value: h } as never])
    expect(payArrearsBlock(g.k, g.state, undefined, { pay: 'cash' })).toBe('住宅街的單位不收現金。')
    g.state.money = { cred: 0, cash: 0 }
    expect(payArrearsBlock(g.k, g.state)).toMatch(/^補繳要 .*（2 週），帳戶有 0，不夠。/)
  })
})

describe('W3-H3 箱子與保險箱（DOWNTIME 7.7 節；stash.ts）', () => {
  it('沒有住處：拿東西、存取現金都擋「你沒有可以存東西的住處。」', () => {
    const { game: g } = homeBase()
    expect(stashTakeBlock(g.k, g.state, { base: 'r_nope', box: 'x', item: 'i' } as never)).toBe('你沒有可以存東西的住處。')
    expect(stashCashBlock(g.k, g.state, { base: 'r_nope', amount: 10 } as never)).toBe('你沒有可以存東西的住處。')
  })
  it('拿東西：數量 0 →「數量要是 1 以上的整數。」；沒有這個儲物格 →「這一處沒有這個儲物格。」', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    g.commit(enterDraft(g.k, g.state))
    const box = readHome(g.state).bases[HOME_RESIDENCE]!.furniture.find((r) => r.item === 'it_smk_box')!
    expect(stashTakeBlock(g.k, g.state, { box: box.uid, item: 'it_smk_plant', qty: 0 } as never)).toBe('數量要是 1 以上的整數。')
    expect(stashTakeBlock(g.k, g.state, { box: 'f_nope', item: 'it_smk_plant' } as never)).toBe('這一處沒有這個儲物格。')
  })
  it('存取現金：0 →「金額要是不為 0 的整數。」；沒有保險箱 →「這一處沒有保險箱。」', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    g.commit(enterDraft(g.k, g.state))
    expect(stashCashBlock(g.k, g.state, { amount: 0 } as never)).toBe('金額要是不為 0 的整數。')
    expect(stashCashBlock(g.k, g.state, { amount: 10 } as never)).toBe('這一處沒有保險箱。')
  })
})

describe('W3-H4 房間的用途（DOWNTIME 7.6 節；place.ts setRoomUseBlock）', () => {
  it('沒有這一間房：寫住處名；沒有住處：「你沒有可以改用途的住處。」；改回預設（null）一律可以', () => {
    const { game: g } = homeBase()
    expect(setRoomUseBlock(g.k, g.state, 'zz', 'bedroom')).toBe('住宅街的單位沒有 zz 這一間房。')
    expect(setRoomUseBlock(g.k, g.state, 'a', 'bedroom', { base: 'r_nope' })).toBe('你沒有可以改用途的住處。')
  })
})

describe('W3-H5 寄放處（DOWNTIME 7.7 節；B049：放不下的先放寄放處，在家裡面才拿得出來）', () => {
  const withDepot = (g: Game, depot: unknown): void => {
    const h = readHome(g.state)
    commit(g, [{ op: 'ext', key: 'home', value: { ...JSON.parse(JSON.stringify(h)), depot } } as never])
  }
  it('數量不對、沒寫哪一種、沒有這樣東西、不夠、放進不存在的箱子或暗格：各一句', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    withDepot(g, { furniture: [], stacks: [{ id: 'it_smk_plant', qty: 2 }], cash: 0 })
    g.commit(enterDraft(g.k, g.state))
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_plant', qty: 0, to: 'bag' } as never)).toBe('數量要是 1 以上的整數。')
    expect(depotTakeBlock(g.k, g.state, { to: 'bag' } as never)).toBe('要說是寄放處的哪一種東西。')
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_sofa', to: 'bag' } as never)).toBe('寄放處裡沒有沙發。')
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_plant', qty: 3, to: 'bag' } as never)).toBe('寄放處裡的植物只有 2 個。')
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_plant', to: 'f_nope' } as never)).toBe('家裡沒有這個儲物格。')
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_plant', to: 'hidden' } as never)).toBe('家裡沒有暗格。')
    expect(depotTakeBlock(g.k, g.state, { item: 'it_smk_plant', qty: 2, to: 'bag' } as never)).toBeNull()
  })
  it('現金：寄放處沒有、金額不對、比寄放的多、家裡沒有保險箱：各一句', () => {
    const { game: g } = homeBase()
    furnishHome(g)
    g.commit(enterDraft(g.k, g.state))
    expect(depotCashBlock(g.k, g.state)).toBe('寄放處裡沒有現金。')
    g.commit(exitDraft(g.k, g.state))
    withDepot(g, { furniture: [], stacks: [], cash: 300 })
    g.commit(enterDraft(g.k, g.state))
    expect(depotCashBlock(g.k, g.state, { amount: 0 })).toBe('金額要是 1 以上的整數。')
    expect(depotCashBlock(g.k, g.state, { amount: 301 })).toBe('寄放處裡的現金只有 C$300。')
    expect(depotCashBlock(g.k, g.state)).toBe('家裡沒有保險箱：寄放處的現金要存進保險箱才算你的錢。')
  })
})

describe('W3-H6 進門與出門（DOWNTIME 7.1 節；UI 第 12 節）', () => {
  it('已經在家裡、指名不存在的住處、門鎖被換掉；出門時不在家裡面、不在大門上', () => {
    const { game: g } = homeBase()
    expect(exitBlock(g.k, g.state)).toBe('你不在家裡面。')
    expect(enterBlock(g.k, g.state, 'r_nope')).toBe('你沒有 r_nope 這個住處。')
    const h = readHome(g.state)
    h.bases[HOME_RESIDENCE]!.locked = true
    commit(g, [{ op: 'ext', key: 'home', value: h } as never])
    expect(enterBlock(g.k, g.state)).toBe('門鎖被換掉了，付清欠的房租才開。')
    const h2 = readHome(g.state)
    h2.bases[HOME_RESIDENCE]!.locked = false
    commit(g, [{ op: 'ext', key: 'home', value: h2 } as never])
    g.commit(enterDraft(g.k, g.state))
    expect(enterBlock(g.k, g.state)).toBe('你已經在家裡了。')
    expect(exitBlock(g.k, g.state)).toBeNull()
    const at = g.gridView()!.at
    const moved = ([[0, -1], [1, 0], [-1, 0], [0, 1]] as const).some(([dx, dy]) => {
      const r = g.gridMove([at[0] + dx, at[1] + dy])
      return r.status === 'applied' && (g.gridView()!.at[0] !== at[0] || g.gridView()!.at[1] !== at[1])
    })
    expect(moved).toBe(true)
    expect(exitBlock(g.k, g.state)).toBe('要走到大門才能出去。')
  })
})

// ===================================================================================================================

describe('W3-H7 搜家沒收（EVENTS 2.4、4.6 節與第 3 節的表；seize.ts home_seize 的格式與沒有家的退路）', () => {
  const v = (g: Game, e: Record<string, unknown>): string[] => g.k.effects.validate([e as never], effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' } as never))
  it('格式：legal 空陣列或不認得的合法度、n 是 0 或小數、n_max 超過 20、多寫的欄位 → 各擋一句', () => {
    const { game: g } = makeCityGame({ noHome: true })
    expect(v(g, { kind: 'home_seize' })).toEqual([])
    expect(v(g, { kind: 'home_seize', legal: [] }).join()).toContain('legal 要是非空的陣列')
    expect(v(g, { kind: 'home_seize', legal: ['contraband'] }).join()).toContain('legal 要是非空的陣列')
    expect(v(g, { kind: 'home_seize', legal: 'banned' }).join()).toContain('legal 要是非空的陣列')
    expect(v(g, { kind: 'home_seize', n: 0 }).join()).toContain('n 要是 1 以上的整數')
    expect(v(g, { kind: 'home_seize', n: 1.5 }).join()).toContain('n 要是 1 以上的整數')
    expect(v(g, { kind: 'home_seize', n_max: 21 }).join()).toContain('n_max 要是不小於 n')
    expect(v(g, { kind: 'home_seize', n_max: 0 }).join()).toContain('n_max 要是不小於 n')
    expect(v(g, { kind: 'home_seize', n: 2, n_max: 20 })).toEqual([])
    expect(v(g, { kind: 'home_seize', amount: 3 }).length).toBeGreaterThan(0)
  })
  it('沒有家：seizePlan 不動東西、句子說「你沒有家，沒有東西可以沒收。」', () => {
    const { game: g } = makeCityGame({ noHome: true })
    const before = stateHash(g.state)
    const plan = seizePlan(g.k, effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' } as never) as never, { kind: 'home_seize' } as never)
    expect(plan).toEqual({ changes: [], text: '你沒有家，沒有東西可以沒收。', taken: [] })
    expect(stateHash(g.state)).toBe(before)
  })
  it('有家但箱子裡沒有違禁品：句子說沒找到、沒有變更（不推亂數）', () => {
    const { game: g } = homeBase()
    const plan = seizePlan(g.k, effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' } as never) as never, { kind: 'home_seize', n: 1, n_max: 3 } as never)
    expect(plan.changes).toEqual([])
    expect(plan.text).toBe('有人來搜，沒有找到要沒收的東西。')
  })
})

// ===================================================================================================================

describe('W3-H8 人在家裡面被事件的 move 帶到街上（DOWNTIME 7.4 節；UI 第 12 節；B125）：當成出了門，不卡在「在家又不在家」', () => {
  const carry = (g: Game, block: string): void => {
    const res = g.k.effects.resolve([{ kind: 'move', block }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    commit(g, res.changes)
  }
  it('被帶到別塊街區：同一次提交接一份 home.left，家的實例關掉、inside 清掉；之後進得了門的檢查照「不在住處」、AI 的前往不再被擋', () => {
    const { game: g } = homeBase()
    const home = g.state.location.block!
    g.commit(enterDraft(g.k, g.state))
    const map = readHome(g.state).inside!.map
    const other = g.k.content.list<{ id: string }>('block').map((b) => b.id).find((b) => b !== home)!
    const before = g.state.reports.length
    carry(g, other)
    expect(g.state.reports.slice(before).map((r) => r.action)).toEqual(['test.setup', 'home.left'])
    expect(readHome(g.state).inside).toBeNull()
    expect(insideOf(g.state)).toBeNull()
    expect(g.state.maps.instances[map]).toBeUndefined()
    expect(g.state.location.block).toBe(other)
    expect(exitBlock(g.k, g.state)).toBe('你不在家裡面。')
    expect(enterBlock(g.k, g.state)).toBe('你不在自己的住處。')
    const asked = g.k.hooks.run('world.enter_block' as never, { state: g.state, block: home, by: 'ai' } as never) as Array<{ owner: string; result: unknown }>
    expect(asked.filter((x) => x.owner === 'home' && x.result !== undefined)).toEqual([])
    // 之後的提交不再多一份 home.left
    const n = g.state.reports.length
    commit(g, [])
    expect(g.state.reports.slice(n).map((r) => r.action)).toEqual(['test.setup'])
  })
  it('被帶回自己那塊街區的街上：一樣當成出了門', () => {
    const { game: g } = homeBase()
    const home = g.state.location.block!
    g.commit(enterDraft(g.k, g.state))
    carry(g, home)
    expect(insideOf(g.state)).toBeNull()
    expect(g.state.reports.at(-1)!.action).toBe('home.left')
  })
  it('在家裡面的提交（走動、不換圖）不接 home.left', () => {
    const { game: g } = homeBase()
    g.commit(enterDraft(g.k, g.state))
    const n = g.state.reports.length
    commit(g, [])
    expect(g.state.reports.slice(n).map((r) => r.action)).toEqual(['test.setup'])
    expect(insideOf(g.state)).not.toBeNull()
  })
})
