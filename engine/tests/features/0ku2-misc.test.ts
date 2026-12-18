// 0ku-2 的引擎這一側：試玩 r40 的零碎錯誤。
//   第 6 項：性經歷記錄一併存對象的名字（路過的人場後沒有了，畫面不能顯示 tmp_3_a 這種內部 id）
//   第 7 項：「要站到他旁邊」寫死「他」，對女性寫成她他混用：改成「對方」（nearBlock 與上課的原因）
//   第 8 項：無人機鋪（electronics_row）的貨架一件無人機也沒有：這一間的固定貨補上 drn_*（dict/shop_places.json extras）
//   第 9 項：迷宮館的「加碼」事件在每一層開始都可能跳（含第一層），開場不能說「一層打完」
// 不變式 4038～4047（見 dev/work/0ku-2.md）。
import { describe, expect, it, vi } from 'vitest'
import { packGame } from '../helpers/0cs-pack'
import { recordScene, recordSceneWith, sexRecordOf } from '../../src/features/scene'
import { nearBlock } from '../../src/features/npcs/cells'

vi.setConfig({ testTimeout: 280_000 })

const blank = () => sexRecordOf(undefined)

describe('0ku-2 第 6 項：性經歷記錄存對象的名字', () => {
  it('recordScene 把對象 id → 名字記進 names；再來一場不蓋掉別人的', () => {
    const a = recordScene(blank(), { partner: 'tmp_3_a', partnerName: '路過的女人', service: false, positions: [], tags: [] })
    expect(a.names).toEqual({ tmp_3_a: '路過的女人' })
    const b = recordScene(a, { partner: 'npc_x', partnerName: '喬', service: false, positions: [], tags: [] })
    expect(b.names).toEqual({ tmp_3_a: '路過的女人', npc_x: '喬' })
    expect(b.favorite).toBeUndefined()
  })
  it('recordSceneWith（多人的一場）每個對象都記名字，最喜歡的人 id 查得到名字', () => {
    const r = recordSceneWith(blank(), { partners: [{ id: 'tmp_3_a', name: '路人甲' }, { id: 'tmp_3_b', name: '路人乙' }], service: false, positions: [], tags: [] })
    expect(r.names).toEqual({ tmp_3_a: '路人甲', tmp_3_b: '路人乙' })
    expect(r.names![r.favorite!]).toBeTruthy()
  })
  it('舊存檔沒有 names 也讀得進來（sexRecordOf 不丟東西）', () => {
    const actor = { ext: { sex_record: { partners: 1, times: 1, people: { tmp_1_a: 1 }, favorite: 'tmp_1_a' } } } as never
    const r = sexRecordOf(actor)
    expect(r.favorite).toBe('tmp_1_a')
    expect(r.names).toBeUndefined()
  })
})

describe('0ku-2 第 7 項：面對面的原因不寫死「他」', () => {
  it('nearBlock 的原始碼沒有「要站到他旁邊」（對象可能是她）；寫「對方」', async () => {
    const { readFileSync } = await import('node:fs')
    for (const f of ['../../src/features/npcs/cells.ts', '../../src/features/abilities/training.ts', '../../src/features/netrun/uses.ts']) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8')
      expect(src, f).not.toContain('要站到他旁邊')
    }
    expect(typeof nearBlock).toBe('function')
  })
})

describe('0ku-2 第 8、9 項：正式包的資料', () => {
  const DRONES = ['drn_diy_drone_v1', 'drn_diy_drone_v2', 'drn_little_bee_200', 'drn_little_bee_300', 'drn_guard_feather_300', 'drn_thunderbird_3']
  it('櫻町電器街 F3 的無人機鋪固定貨有無人機與維修包（都有定價）', () => {
    const g = packGame(11)
    const shop = g.k.content.get<{ id: string; fixed?: string[] }>('shop', 's_sakuramachi_denki_f3')!
    for (const id of [...DRONES, 'tool_drone_repair_kit']) {
      expect(shop.fixed, id).toContain(id)
      expect((g.k.content.get<{ id: string; price?: number }>('item', id))?.price ?? 0, id).toBeGreaterThan(0)
    }
    // 原本的家具工作台還在
    expect(shop.fixed).toContain('fu_workbench')
  })
  it('nt_isle_bonus 的開場不說「一層打完」（第一層開始也會跳）', () => {
    const g = packGame(11)
    const ev = g.k.content.get<{ id: string; text?: string; triggers?: string[] }>('event', 'nt_isle_bonus')!
    expect(ev.triggers).toContain('enter_floor')
    expect(ev.text).not.toContain('一層打完')
    expect(ev.text).toContain('這一層')
  })
})
