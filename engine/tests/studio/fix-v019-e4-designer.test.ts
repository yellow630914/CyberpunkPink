// v0.1.9 E4：放過世界包的一條任務再組一次沿用同一個 id；玩家沒選區時用哪一區。

import { describe, expect, it } from 'vitest'
import { assembleDesign, designerDistrictsOr, editOutline, runRest, startDesign } from '../../src/studio'
import type { DesignerSettings } from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildView } from '../../src'
import type { WorldContext } from '../../src'
import { makeGame, makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FIELD_TABLES } from '../../data/schemas'
import REAL from '../../packs/base/pack.json'
import { allFeatures } from '../../src/features'

const ctxOf = (content = {}) => ({ tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [makePack('player', content, { id: 'mine' })] } as unknown as WorldContext)
const CTX = ctxOf()
const VIEW = buildView(CTX)
const SETTINGS: DesignerSettings = { request: '找回一箱貨。', prefix: 'oth', districts: ['hive'], people: [], tags: [] }
const OUTLINE = {
  title: '一條', summary: '一件事。', slug: 'one', start: { kind: 'auto' as const, npc: '', block: '', facility: '', district: '', text: '' },
  beats: [{ key: 'a', title: '頭', kind: 'story' as const, at: { where: 'block' as const, id: 'b_hive_atrium', facility: 'F1', floor: 0 }, who: [], after: [], gist: '做一件事' }],
  endings: [{ key: 'done', title: '完', summary: '', failed: false }],
}

describe('不變式 5157：起草的一條再放一次，還是同一筆', () => {
  it('帶著上次的 id 就沿用，即使包裡已經有它；換了線的種類就照新的取', async () => {
    const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    const d = await runRest(game, CTX, 'mine', editOutline(startDesign(VIEW, SETTINGS), OUTLINE))
    expect(d.quest!.id).toBe('oth_one')
    const has = ctxOf({ quest: [d.quest] })
    expect(assembleDesign(has, 'mine', d).quest!.id).not.toBe('oth_one')
    const kept = { ...d, id: 'oth_one' }
    expect(assembleDesign(has, 'mine', kept).quest!.id).toBe('oth_one')
    expect(assembleDesign(has, 'mine', { ...kept, settings: { ...kept.settings, prefix: 'fc' } }).quest!.id).toBe('fc_one')
  }, 120_000)
})

describe('不變式 5158：沒選區也送得出去', () => {
  it('選了照選的；沒選照需求裡寫的先後；沒寫就是主角在的區；再不然第一個', () => {
    expect(designerDistrictsOr(VIEW, ['oldport'], '蜂巢的事')).toEqual(['oldport'])
    expect(designerDistrictsOr(VIEW, [], '從舊港追到蜂巢', 'glasscoast')).toEqual(['oldport', 'hive'])
    expect(designerDistrictsOr(VIEW, [], '找回一箱貨', 'oldport')).toEqual(['oldport'])
    expect(designerDistrictsOr(VIEW, [], '找回一箱貨', 'no_such')).toHaveLength(1)
    expect(designerDistrictsOr(VIEW, [], '找回一箱貨')).toHaveLength(1)
  })
})
