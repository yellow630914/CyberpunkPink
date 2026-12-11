// 0hf（委託引擎與內容）、0hk（任務點寫作指示、夢露找不到）：dev/work/0hf-0hk.md。
//   不變式 3087：
//     A. 委託守衛的 enemy_pick 帶 stable:true；stable 的挑法不看亂數游標（遭遇卡先看到的人，就是開戰時的人）。
//     B. 分支沒寫 name 時用種類的中文名，不露 assault／stealth／talk。
//     C. 任務點 design_note 裡「（工單 NNN 設計備註：寫法：…）」的寫法指示只進寫正文的 <story>（writeHints），玩家的 text 不含它。
//     D. 生成委託：同一張圖頁再用一次的階段，崗與第一個入口和上一段不同（有得換的話）。
//     E. 設施裡顧店的人不在旁邊時，灰掉的原因寫出她在哪一格的什麼地方、離幾格。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { BRANCH_KIND_NAME, branchName } from '../../src/features/commission'
import { enemiesFeature, pickEnemy } from '../../src/features/enemies'
import { writeHints } from '../../src/features/quest/prose'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const enemy = (id: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的敵人。', faction: 'hizakura', rank: 'minion', grades: [1, 5], kind: 'human',
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const PACK = {
  id: 'hf', content: {
    skill: [{ id: 'firearms', attr: 'reflex', name: 'firearms', desc: 'x。' }],
    weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
    faction: [{ id: 'hizakura', name: 'hizakura', short: 'hizakura', class: 'corp' }],
    enemy: ['a', 'b', 'c', 'd', 'e', 'f'].map((s) => enemy(`en_${s}`)),
  },
} as unknown as ContentPack

describe('0hf A：stable 的 enemy_pick 不看亂數游標', () => {
  it('游標往前走之後，stable 挑到同一個；沒有 stable 的會變', () => {
    const { game } = makeGame({ features: [enemiesFeature, TEST_COMBAT], content: [PACK] })
    const spec = { faction: 'hizakura', grade: 2, rank: 'minion' } as const
    const stableAt = (cursor: number): string => pickEnemy(game.k, { ...game.state, rng: { ...game.state.rng, cursor } }, spec, 'cm/1/1', true)
    const looseAt = (cursor: number): string => pickEnemy(game.k, { ...game.state, rng: { ...game.state.rng, cursor } }, spec, 'cm/1/1')
    const stable = new Set(Array.from({ length: 30 }, (_, i) => stableAt(i)))
    const loose = new Set(Array.from({ length: 30 }, (_, i) => looseAt(i)))
    expect(stable.size).toBe(1)
    expect(loose.size).toBeGreaterThan(1)
  })
})

describe('0hf B：分支沒寫名字時的中文名', () => {
  it('assault／stealth／talk 不露英文 id；寫了 name 的照寫', () => {
    expect(branchName({ id: 'assault', kind: 'assault' })).toBe('正面強攻')
    expect(branchName({ id: 'stealth', kind: 'stealth' })).toBe('潛進去')
    expect(branchName({ id: 'talk', kind: 'talk' })).toBe('交涉')
    expect(branchName({ id: 'talk', kind: 'talk', name: '說是來收帳的' })).toBe('說是來收帳的')
    for (const name of Object.values(BRANCH_KIND_NAME)) expect(name).not.toMatch(/[a-z]/)
  })
})

describe('0hk C：任務點的寫法指示在 design_note，不在玩家的 text', () => {
  it('writeHints 只取「設計備註：寫法：」的括號', () => {
    expect(writeHints('（工單 0hk 設計備註：寫法：在哪裡碰面就照哪裡寫，不要寫成一定在店裡）')).toEqual(['在哪裡碰面就照哪裡寫，不要寫成一定在店裡'])
    expect(writeHints('（工單 0hk 設計備註：旗標 org_x 立起來）')).toEqual([])
    expect(writeHints(undefined)).toEqual([])
  })
  it('正式包：琥珀的桌子，text 沒有指示、design_note 有', () => {
    const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { quest: Array<{ id: string; nodes: Array<{ id: string; text?: string; design_note?: string }> }> } }
    const q = pack.content.quest.find((x) => x.id === 'org_pleasure')!
    const n = q.nodes.find((x) => (x.text ?? '').includes('琥珀和你隔著一張桌子遠的距離'))!
    expect(n.text).not.toContain('照哪裡寫')
    expect(n.text).not.toContain('不要寫成')
    expect(writeHints(n.design_note).join('')).toContain('在哪裡碰面就照哪裡寫')
  })
})

describe('0hf：押金的資料', () => {
  it('正式包：押金的守衛名字不寫死人數；分支名字交給引擎的預設', () => {
    const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { commission: Array<{ id: string; stages: Array<{ faces: { meat?: { encounter_name?: string } } }> }> } }
    const c = pack.content.commission.find((x) => x.id === 'fx_lian_c_1a')!
    for (const st of c.stages) if (st.faces.meat?.encounter_name) expect(st.faces.meat.encounter_name).not.toContain('兩個')
  })
})
