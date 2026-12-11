// 不變式 3198（dev/work/0ct-followup.md 第三節）。
// 0ct 後續 3：前台的街區抽得到 nt_atoll_frontdesk（dev/work/0ct-followup.md 第 3 節；SITES 13.8、13.9 節；EVENTS_CITY「前台的客服認得你」）。
// 前台（net_zone: atoll）的街區寫 faction：enter_floor 的 where 多帶 faction（事件的 $faction 換成那一家）。不帶 fixed：環礁四件（where.fixed；不變式 1311）仍然不在前台抽。
// 讀正式包（engine/packs/base/pack.json；可用 CPP_0CR_PACK 指到暫存包）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { eligibleEvents, scopeOf } from '../../src/features/director'
import type { Tokens } from '../../src/features/director'
import { blockTrigger } from '../../src/features/world'
import type { BlockEntry } from '../../src/features/world'
import { blockProblems } from '../../src/features/world/model'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const ATOLL = list('block').filter((b) => b.net_zone === 'atoll')
const FOUR = ['nt_atoll_credential', 'nt_atoll_white_lace', 'nt_atoll_pink_lace', 'nt_atoll_archive']

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

describe('block.faction（欄位與走進來的觸發點）', () => {
  const blk = (o: Rec = {}): BlockEntry => ({ id: 'bk_f', district: 'dt_net', name: '前台', kind: 'block', map: 'm', exits: {}, facilities: {}, ...o }) as BlockEntry

  it('blockTrigger：前台的 where 多帶 faction，不帶 fixed；沒寫 faction 的內海區與街頭照舊', () => {
    expect(blockTrigger(blk({ net_zone: 'atoll', faction: 'kunlun' }), 'enter_block')).toEqual({ point: 'enter_floor', where: { face: 'net', region: 'atoll', faction: 'kunlun', district: 'dt_net', block: 'bk_f' } })
    expect(blockTrigger(blk({ net_zone: 'atoll', faction: 'kunlun' }), 'walk').where).not.toHaveProperty('fixed')
    expect(blockTrigger(blk({ net_zone: 'avenue' }), 'enter_block')).toEqual({ point: 'enter_floor', where: { face: 'net', region: 'avenue', district: 'dt_net', block: 'bk_f' } })
    expect(blockTrigger(blk({ faction: 'kunlun' }), 'walk')).toEqual({ point: 'walk', where: { district: 'dt_net', block: 'bk_f' } })
  })

  it('blockProblems：faction 要是文字、而且要同時寫 net_zone', () => {
    const ok = { district: 'd', name: 'n', kind: 'block', map: 'm', net_zone: 'atoll', faction: 'kunlun' }
    expect(blockProblems(ok)).toEqual([])
    expect(blockProblems({ ...ok, faction: 3 }).join()).toContain('faction')
    const { net_zone: _z, ...noZone } = ok
    expect(blockProblems(noZone).join()).toContain('faction')
  })

  it('refs：faction 指到沒有的勢力，載入時就報錯', () => {
    const bad = list('block').map((b) => (b.id === 'b_atoll_kunlun' ? { ...b, faction: 'f_nope' } : b))
    expect(
      () => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...C, block: bad } }] as never, strict: true, ai: { ai: 0 } } as never),
    ).toThrow(/f_nope/)
  })
})

describe('前台的資料（SITES 13.8 節最後一欄）', () => {
  it('九塊前台都寫了 faction，是 id 的後半，而且是資料裡有的勢力', () => {
    expect(ATOLL).toHaveLength(9)
    const factions = new Set(list('faction').map((f) => f.id as string))
    for (const b of ATOLL) {
      expect(b.faction, b.id).toBe((b.id as string).replace('b_atoll_', ''))
      expect(factions.has(b.faction), b.id).toBe(true)
    }
    // 前台以外的街區不寫
    expect(list('block').filter((b) => b.net_zone !== 'atoll' && b.faction !== undefined)).toEqual([])
  })
})

describe('nt_atoll_frontdesk 在前台抽得到、環礁四件仍然不在前台抽', () => {
  const scope = (): NonNullable<ReturnType<typeof scopeOf>> => scopeOf(g.k, 'net')!
  /** 站在這一塊前台、對那一家的敵對值是 hostility：enter_floor 抽得到的事件，加上 frontdesk 綁到的代號。 */
  function drawn(block: Rec, hostility: number): { ids: string[]; tokens: Tokens | undefined } {
    const st: GameState = clone(g.state)
    st.location = { ...st.location, district: block.district, block: block.id } as GameState['location']
    if (hostility > 0) (st.meters['hostility'] ??= {})[block.faction] = hostility
    const bound = new Map<string, Tokens>()
    const where = blockTrigger(block as BlockEntry, 'enter_block').where as Record<string, unknown>
    const ids = eligibleEvents(g.k, st, scope(), 'enter_floor', { where, bound }).map((e) => e.id)
    return { ids, tokens: bound.get('nt_atoll_frontdesk') }
  }

  it('九塊前台：對那一家的敵對值 20 以上才抽得到，$faction 就是那一家', () => {
    for (const b of ATOLL) {
      const hit = drawn(b, 25)
      expect(hit.ids, b.id).toContain('nt_atoll_frontdesk')
      expect(hit.tokens, b.id).toMatchObject({ faction: b.faction })
      expect(drawn(b, 19).ids, `${b.id} 敵對值 19`).not.toContain('nt_atoll_frontdesk')
      expect(drawn(b, 0).ids, `${b.id} 沒有敵對值`).not.toContain('nt_atoll_frontdesk')
    }
  })

  it('敵對值是別家的不算：緋櫻的前台看的是緋櫻的敵對值', () => {
    const hiz = ATOLL.find((b) => b.faction === 'hizakura')!
    const st: GameState = clone(g.state)
    st.location = { ...st.location, district: hiz.district, block: hiz.id } as GameState['location']
    ;(st.meters['hostility'] ??= {})['starbelle'] = 50
    const where = blockTrigger(hiz as BlockEntry, 'enter_block').where as Record<string, unknown>
    expect(eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, 'enter_floor', { where }).map((e) => e.id)).not.toContain('nt_atoll_frontdesk')
  })

  it('環礁四件（where.fixed）在前台抽不到（不變式 1311）；其他的內海區抽不到 frontdesk', () => {
    for (const b of ATOLL) for (const point of ['enter_floor', 'open']) {
      const st: GameState = clone(g.state)
      ;(st.meters['hostility'] ??= {})[b.faction] = 80
      const where = blockTrigger(b as BlockEntry, 'enter_block').where as Record<string, unknown>
      const ids = eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, point, { where }).map((e) => e.id)
      for (const id of FOUR) expect(ids, `${b.id} ${point}`).not.toContain(id)
    }
    const avenue = list('block').find((b) => b.id === 'b_avenue_port')!
    const st: GameState = clone(g.state)
    ;(st.meters['hostility'] ??= {})['hizakura'] = 80
    const where = blockTrigger(avenue as BlockEntry, 'enter_block').where as Record<string, unknown>
    expect(eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, 'enter_floor', { where }).map((e) => e.id)).not.toContain('nt_atoll_frontdesk')
  })

  it('固定子網的 enter_floor（where.fixed、faction）照舊：frontdesk 與環礁四件中 enter_floor 的兩件都抽得到', () => {
    const st: GameState = clone(g.state)
    ;(st.meters['hostility'] ??= {})['hizakura'] = 80
    const where = { face: 'net', region: 'atoll', fixed: true, faction: 'hizakura' }
    const ids = eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, 'enter_floor', { where }).map((e) => e.id)
    expect(ids).toEqual(expect.arrayContaining(['nt_atoll_frontdesk', 'nt_atoll_white_lace', 'nt_atoll_pink_lace']))
  })
})
