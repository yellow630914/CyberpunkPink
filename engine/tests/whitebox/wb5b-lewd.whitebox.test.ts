// 白箱第 5b 批（W5b-1～W5b-3）：features/lewd 沒走到的分支（建角第 5 步的出身傾向與豔名、生命軌跡的標籤／軸／橋參數、自己挑的性癖；出身資料的格式）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CHARACTER 第 2、3 節、5.5 節；LEWD_SYSTEM 1.1 節、第 5 節、第 9 節；dev/work/M4-creation-lifepath.md。內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, Kernel } from '../../src'
import { createKernel } from '../../src'
import { lewdFeature } from '../../src/features/lewd'
import { answerCreation, originProblems } from '../../src/features/lewd/creation'
import { makeState } from '../../src/testkit'

type Rec = Record<string, unknown>

const TAGS = [
  { id: 'tg_a', name: '甲', axis: 'relation' },
  { id: 'tg_b', name: '乙', axis: 'sense' },
  { id: 'tg_off', name: '關掉的', axis: 'body' },
]

// 出身是核心的內容種類，格式很嚴（name、line、home、skill_bonus…）；這裡只測 lewd 多讀的兩欄，所以出身用一層代理塞進去，不經過載入
function kernel(origins: Rec[] = [], opts: { district?: boolean } = {}): Kernel {
  const k = createKernel([lewdFeature])
  if (opts.district !== false) k.content.defineKind({ kind: 'district', owner: 'wb5b', validate: () => [] })
  const content: Rec = { tendency_tag: TAGS }
  if (opts.district !== false) content.district = [{ id: 'd_a', name: '甲區' }]
  k.content.loadPack({ id: 'wb5b_lewd', content } as unknown as ContentPack)
  const c = k.content
  const proxied = new Proxy(c, {
    get(t, prop) {
      if (prop === 'list') return (kind: string) => (kind === 'origin' ? origins : c.list(kind))
      if (prop === 'get') return (kind: string, id: string) => (kind === 'origin' ? origins.find((o) => o.id === id) : c.get(kind, id))
      const v = Reflect.get(t, prop) as unknown
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v
    },
  })
  return Object.assign(Object.create(k) as Kernel, { content: proxied })
}

const state = (off: string[] = []): GameState => {
  const s = makeState()
  s.rules = { ...s.rules, contentOff: off }
  return s
}
type P = Parameters<typeof answerCreation>[1]
const ask = (k: Kernel, p: Partial<P>) => answerCreation(k, { state: state(), draft: {}, step: 'lifepath', picks: [], ...p } as P)!

describe('W5b-1 建角第 5 步：出身與生命軌跡的傾向（CHARACTER 5.5 節；LEWD_SYSTEM 1.1 節；M4-creation-lifepath）', () => {
  it('不是 lifepath 那一步不回答（CHARACTER 第 2 節：每一步由各自的功能回答）', () => {
    expect(answerCreation(kernel(), { state: state(), draft: {}, step: 'origin', picks: [] } as P)).toBeUndefined()
  })

  it('出身的軸是「至少這一級」：已經比較高的不降；寫了不認得的軸寫進提醒、不擋（M4-creation-lifepath）', () => {
    const k = kernel([{ id: 'o1', name: '歡場', tendency: { axes: { relation: 2, nope: 3 } } }])
    const a = ask(k, { draft: { origin: 'o1' }, actorExt: { tendency: { axes: { relation: 4 } } } })
    expect(a.notes).toContain('不認得「nope」這條傾向的軸，沒有算。')
    expect(a.ext?.tendency).toBeUndefined() // 4 > 2：沒有變，不寫
  })

  it('出身的標籤是「有」；查不到的、內容篩選關掉的都不記、各寫一句（LEWD_SYSTEM 1.1、第 9 節）', () => {
    const k = kernel([{ id: 'o1', name: '歡場', tendency: { tags: ['tg_a', 'tg_ghost', 'tg_off'] } }])
    const a = answerCreation(k, { state: state(['tg_off']), draft: { origin: 'o1' }, step: 'lifepath', picks: [] } as P)!
    expect((a.ext?.tendency as Rec).tags).toEqual({ tg_a: 'has' })
    expect(a.notes).toEqual(['查不到「tg_ghost」這個傾向標籤，沒有記下。', '「關掉的」這個題材被你的內容篩選關掉了，沒有記下。'])
  })

  it('標籤不降級：已經是「有」的再給「潛在」不變，「深」的不動（LEWD_SYSTEM 1.1 節）', () => {
    const k = kernel()
    const a = ask(k, {
      actorExt: { tendency: { tags: { tg_a: 'has', tg_b: 'deep' } } },
      picks: [{ tendency: [{ tag: 'tg_a', state: 'latent' }, { tag: 'tg_b' }, { tag: 'tg_a' }] }],
    })
    expect(a.ext?.tendency).toBeUndefined()
    expect(a.took).toEqual([0])
  })

  it('出身的豔名：區查不到、或沒有豔名量表時不算、寫一句；查得到的是一筆量表的變更（LEWD_SYSTEM 第 5 節）', () => {
    const k = kernel([{ id: 'o1', name: '櫻町', fame: { d_a: 10, d_ghost: 5 } }])
    const a = ask(k, { draft: { origin: 'o1' } })
    expect(a.changes).toEqual([{ op: 'meter', kind: 'fame', key: 'd_a', delta: 10 }])
    expect(a.notes).toEqual(['出身的豔名（d_ghost）沒有地方記，沒有算。'])
  })

  it('生命軌跡：不是物件的選擇略過；只有寫了 tendency／axis／bridge 的才算這一步拿走的；軸加到上限為止（CHARACTER 第 3 節）', () => {
    const k = kernel()
    const a = ask(k, {
      actorExt: { tendency: { axes: { sense: 4 } } },
      picks: ['亂寫', { other: 1 }, { axis: { sense: 3, body: 0, costume: 1.5, relation: 1 } }],
    })
    expect(a.took).toEqual([2])
    const t = a.ext?.tendency as Rec
    expect(t.axes).toEqual({ relation: 1, sense: 5, body: 0, costume: 0 }) // sense 4 + 3 夾到 axis_max 5；0、小數不算
  })

  it('生命軌跡的軸已經滿級時不變、不寫 tendency（LEWD_SYSTEM 1.1 節：最多 axis_max 級）', () => {
    const a = ask(kernel(), { actorExt: { tendency: { axes: { body: 5 } } }, picks: [{ axis: { body: 2 } }] })
    expect(a.took).toEqual([0])
    expect(a.ext?.tendency).toBeUndefined()
  })

  it('自己挑的性癖：latent 為真是「潛在」，否則「有」；格式不對的略過（CHARACTER 5.5 節）', () => {
    const a = ask(kernel(), { draft: { kinks: [{ tag: 'tg_a', latent: true }, { tag: 'tg_b' }, '亂寫', { tag: '' }] } })
    expect((a.ext?.tendency as Rec).tags).toEqual({ tg_a: 'latent', tg_b: 'has' })
  })

  it('kinks 不是陣列時不讀', () => {
    const a = ask(kernel(), { draft: { kinks: { tag: 'tg_a' } } })
    expect(a.ext?.tendency).toBeUndefined()
  })
})

describe('W5b-2 建角第 5 步：橋參數的起始值微調（CHARACTER 5.5 節；LEWD_SYSTEM 第 1 節）', () => {
  it('不認得的參數、不是整數的值寫進提醒；同一項幾次相加；夾在 0～100；別人的鍵原樣留著', () => {
    const a = ask(kernel(), {
      actorExt: { bridge: { sensitivity: 95, capacity: 3 } },
      picks: [{ bridge: { sensitivity: 4, nope: 1 } }, { bridge: { sensitivity: 4, tolerance: -50, craving: 1.5 } }],
    })
    expect(a.took).toEqual([0, 1])
    expect(a.notes).toEqual(['不認得「nope」這項橋參數，沒有算。', '不認得「craving」這項橋參數，沒有算。'])
    expect(a.ext?.bridge).toEqual({ sensitivity: 100, tolerance: 0, craving: 30, docility: 30, capacity: 3 })
  })

  it('還沒有橋的資料時從預設值（default_bridge）起算', () => {
    const a = ask(kernel(), { picks: [{ bridge: { docility: 5 } }] })
    expect(a.ext?.bridge).toEqual({ sensitivity: 30, tolerance: 30, craving: 30, docility: 35 })
  })

  it('沒有橋的人（actorExt.bridge 或草稿的 bridge 是 null）：略過、寫一句（CHARACTER 5.5 節「無橋」）', () => {
    const msg = '你沒有橋，橋參數的起始值沒有地方微調，這一項略過了。'
    const a = ask(kernel(), { actorExt: { bridge: null }, picks: [{ bridge: { docility: 5 } }] })
    expect(a.ext?.bridge).toBeUndefined()
    expect(a.notes).toEqual([msg])
    const b = ask(kernel(), { draft: { bridge: null }, picks: [{ bridge: { docility: 5 } }] })
    expect(b.notes).toEqual([msg])
  })
})

describe('W5b-3 出身資料多出來的 tendency 與 fame 的格式（DATA 第 8 節；M4-creation-lifepath）', () => {
  const problems = (o: Rec, opts?: { district?: boolean }) => originProblems(kernel([{ id: 'o1', name: '出身', ...o }], opts))

  it('寫對的沒有問題；沒寫這兩欄的不看', () => {
    expect(problems({ tendency: { axes: { relation: 2 }, tags: ['tg_a'] }, fame: { d_a: 10 } })).toEqual([])
    expect(problems({})).toEqual([])
  })

  it('tendency 不是物件或多了欄位', () => {
    expect(problems({ tendency: 3 })).toEqual(['origin/o1：tendency 要是 { axes?, tags? }'])
    expect(problems({ tendency: { axes: {}, extra: 1 } })).toEqual(['origin/o1：tendency 要是 { axes?, tags? }'])
  })

  it('tendency.axes：不認得的軸、0 級、超過上限、不是整數都擋', () => {
    for (const axes of [{ nope: 1 }, { relation: 0 }, { relation: 6 }, { relation: 1.5 }, []]) {
      expect(problems({ tendency: { axes } })).toEqual(['origin/o1：tendency.axes 要是「軸（relation、sense、body、costume）→ 1～5 級」'])
    }
  })

  it('tendency.tags：不是字串陣列、或引用了不存在的標籤', () => {
    expect(problems({ tendency: { tags: 'tg_a' } })).toEqual(['origin/o1：tendency.tags 要是傾向標籤 id 的陣列'])
    expect(problems({ tendency: { tags: [''] } })).toEqual(['origin/o1：tendency.tags 要是傾向標籤 id 的陣列'])
    expect(problems({ tendency: { tags: ['tg_ghost'] } })).toEqual(['origin/o1：tendency.tags 引用了不存在的傾向標籤 tg_ghost'])
  })

  it('fame：不是 1～100 的整數、或引用了不存在的區（沒有區這種內容時不查）', () => {
    for (const fame of [{ d_a: 0 }, { d_a: 101 }, { d_a: 2.5 }, 'd_a']) expect(problems({ fame })).toEqual(['origin/o1：fame 要是「區的 id → 1～100 的豔名」'])
    expect(problems({ fame: { d_ghost: 5 } })).toEqual(['origin/o1：fame 引用了不存在的區 d_ghost'])
    expect(problems({ fame: { d_ghost: 5 } }, { district: false })).toEqual([])
  })
})
