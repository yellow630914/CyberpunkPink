// M7-small-8：MA16（場景的 scene.needs 載入時查條件的細節）。MA14（charges 次數句提 on_missed）的測試在 M7-skill-mech-a、M7-DD2、M7-DD7。
// 只是格式檢查，和其他內容種類的條件檢查同一套（k.conditions.validate、載入失敗丟 ContentError）；不看條件的內容。

import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '../../data'
import type { ContentPack } from '../../src'
import { ContentError, Game } from '../../src'
import { allFeatures } from '../../src/features'

type Rec = Record<string, unknown>

const skill = (id: string, needs: unknown, extra: Rec = {}): Rec => ({
  id, name: id, branch: 'common', tier: 1,
  scene: { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { fit: 1 }, needs },
  ...extra,
})

/** 載入 CORE_PACK 加上這幾份內容；回傳載入失敗的訊息（成功回空陣列）。 */
function load(night_skill: Rec[], item: Rec[] = []): string[] {
  const pack = { id: 'p', content: { night_skill, ...(item.length ? { item } : {}) } } as unknown as ContentPack
  try {
    new Game({ features: allFeatures(), content: [CORE_PACK, pack] })
    return []
  } catch (e) {
    if (e instanceof ContentError) return e.problems
    throw e
  }
}

describe('M7-small-8（MA16）：scene.needs 載入時查條件的細節', () => {
  it('種類不存在被抓到，訊息帶出內容種類、id 與位置', () => {
    const p = load([skill('nt_bad_kind', [{ kind: 'no_such_kind' }])])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('night_skill/nt_bad_kind')
    expect(p[0]).toContain('scene.needs[0]')
    expect(p[0]).toContain('no_such_kind')
  })

  it('包在 any 裡面、包在 target 裡面的壞條件也抓得到', () => {
    expect(load([skill('nt_any', [{ kind: 'any', of: [{ kind: 'scene_vs_beast' }, { kind: 'no_such_kind' }] }])]).join('')).toContain('no_such_kind')
    expect(load([skill('nt_target', [{ kind: 'target', of: { kind: 'no_such_kind' } }])]).join('')).toContain('no_such_kind')
  })

  it('欄位多寫、缺欄位（交給各種類自己的檢查）也抓得到', () => {
    expect(load([skill('nt_extra', [{ kind: 'scene_vs_favorite', is: 'not_me', bogus: 1 }])]).join('')).toContain('bogus')
    expect(load([skill('nt_miss', [{ kind: 'scene_vs_favorite' }])]).join('')).toContain('is')
  })

  it('deep.scene 與物品的 scene.needs 也查', () => {
    const active = (needs: unknown): Rec => ({ use: 'active', ap: 1, to: 'links', limit: { scene: 1 }, on_use: { fit: 1 }, effect: { climax_init: 15 }, needs })
    const deep: Rec = { id: 'nt_deep', name: 'nt_deep', branch: 'common', tier: 1, scene: active([]), deep: { scene: active([{ kind: 'no_such_kind' }]) } }
    expect(load([deep]).join('')).toContain('deep.scene.needs[0]')
    const item = { id: 'it_bad', name: 'x', kind: 'misc', scene: { needs: [{ kind: 'no_such_kind' }] } }
    expect(load([], [item]).join('')).toContain('item/it_bad')
  })

  it('寫對的 needs 不受影響（含 target 包裝、any、不寫 needs）', () => {
    expect(load([
      skill('nt_ok1', [{ kind: 'any', of: [{ kind: 'scene_vs_favorite', is: 'not_me' }, { kind: 'scene_vs_contracted' }] }]),
      skill('nt_ok2', [{ kind: 'target', of: { kind: 'scene_vs_beast' } }]),
      skill('nt_ok3', undefined),
    ])).toEqual([])
  })
})
