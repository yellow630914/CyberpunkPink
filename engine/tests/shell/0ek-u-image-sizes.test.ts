// 0ek-U（dev/work/0ek-u.md）：能力表照圖的種類給尺寸（ComfyUI 設定組的寬高分成立繪、插圖兩組）。
// ImageCaps.kindSizes：有的那一種蓋過 sizes；組請求（立繪）、送出前夾值（插圖的進階送出、微調、確認）都照種類。
// 跑法：npx vitest run tests/shell/0ek-u-image-sizes.test.ts
import { describe, expect, it } from 'vitest'
import type { Feature, ImageCaps, ImageSource, ImageSubjectPart, Report, ReportDraft } from '../../src'
import { DEFAULT_IMAGE_PROMPTS, Game, MemoryImageStore, capsFor, fakeImageFactory, kindOfKey, normalizeCaps } from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

const feature = (): Feature => ({
  id: 'feat_look',
  install(k) {
    k.hooks.on('image.subject', 'feat_look', ({ subject }) => (subject.id === 'pc' ? ({ from: 'feat_look', ...clone({ name: '主角', age: 25, facts: [{ key: 'look.hair', value: 'pink' }] } as Omit<ImageSubjectPart, 'from'>) }) : undefined))
  },
})

const PORTRAIT = { w: 640, h: 960 }
const SCENE = { w: 1280, h: 720 }
const KIND_CAPS: Partial<ImageCaps> = { sizes: { min: 256, max: 4096, step: 8 }, kindSizes: { portrait: { fixed: [PORTRAIT] }, scene: { fixed: [SCENE] } } }
const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }

function setup(caps?: Partial<ImageCaps>) {
  const clock = { t: 1_000 }
  const now = (): number => clock.t
  const factory = fakeImageFactory({ ...(caps ? { caps } : {}), now })
  const game = new Game({
    features: [feature()], strict: true, ai: { ai: 0 }, fakeProvider: null, now, sleep: async (ms: number) => { clock.t += ms }, idleTimeoutMs: 200,
    imageProviders: { fake: factory }, imageSources: { main: MAIN }, imageStore: new MemoryImageStore(), imageSettings: { route: { general: 'main' } }, imagePrompts: DEFAULT_IMAGE_PROMPTS,
  })
  game.newGame({ seed: TEST_SEED })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules, run: game.state.run })
  game.undo.clear()
  const sent = () => factory.made.flatMap((p) => p.requests.map((r) => r.req.params))
  return { game, img: game.images, sent }
}
function commit(game: Game): Report {
  const draft: ReportDraft = {
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' }, party: [{ id: 'pc', name: '主角' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '第一段。\n第二段。' },
  }
  return game.commit(draft)[0]!
}

describe('能力表照圖的種類給尺寸（0ek-U）', () => {
  it('純函式：capsFor 有那一種就換上、沒有照 sizes；kindOfKey 立繪是 portrait、其餘 scene', () => {
    const caps = normalizeCaps({ ...KIND_CAPS })
    expect(capsFor(caps, 'portrait').sizes).toEqual({ fixed: [PORTRAIT] })
    expect(capsFor(caps, 'scene').sizes).toEqual({ fixed: [SCENE] })
    const none = normalizeCaps({ sizes: { min: 64, max: 512, step: 8 } })
    expect(none.kindSizes).toBeUndefined()
    expect(capsFor(none, 'portrait')).toBe(none)
    const half = normalizeCaps({ sizes: { min: 64, max: 512, step: 8 }, kindSizes: { portrait: { fixed: [PORTRAIT] } } })
    expect(capsFor(half, 'portrait').sizes).toEqual({ fixed: [PORTRAIT] })
    expect(capsFor(half, 'scene').sizes).toEqual({ min: 64, max: 512, step: 8 })
    expect(kindOfKey('r1:p:player:pc')).toBe('portrait')
    expect(kindOfKey('r1:r:rep@s#1')).toBe('scene')
    expect(kindOfKey('r1:x:1')).toBe('scene')
    expect(kindOfKey(undefined)).toBe('scene')
  })

  it('normalizeCaps：壞的 kindSizes（空的固定清單、不是物件）丟掉，不影響 sizes', () => {
    const base = { sizes: { min: 64, max: 512, step: 8 } }
    expect(normalizeCaps({ ...base, kindSizes: { portrait: { fixed: [] }, scene: 'x' } as never }).kindSizes).toBeUndefined()
    expect(normalizeCaps({ ...base, kindSizes: 7 as never }).kindSizes).toBeUndefined()
    expect(normalizeCaps({ ...base, kindSizes: { scene: { fixed: [{ w: 1, h: 2 }, { w: -1, h: 2 }] } } }).kindSizes).toEqual({ scene: { fixed: [{ w: 1, h: 2 }] } })
  })

  it('立繪照立繪的尺寸送出；沒有 kindSizes 時照 sizes（原本的行為）', async () => {
    const a = setup(KIND_CAPS)
    a.img.portrait({ kind: 'player', id: 'pc' })
    await a.img.idle()
    expect(a.sent().map((p) => ({ w: p.w, h: p.h }))).toEqual([PORTRAIT])
    const b = setup({ sizes: { fixed: [{ w: 512, h: 512 }] } })
    b.img.portrait({ kind: 'player', id: 'pc' })
    await b.img.idle()
    expect(b.sent().map((p) => ({ w: p.w, h: p.h }))).toEqual([{ w: 512, h: 512 }])
  })

  it('進階送出（studio）：插圖的鍵夾成插圖的尺寸、立繪的鍵夾成立繪的尺寸', async () => {
    const g = setup(KIND_CAPS)
    const r = commit(g.game)
    const sceneKey = g.img.sceneKey(r.id, 1)!
    const portraitKey = g.img.portraitKey({ kind: 'player', id: 'pc' })
    const req = { positive: 'x', params: { w: 100, h: 100 }, adult: false }
    g.img.studio(sceneKey, req, { current: true })
    g.img.studio(portraitKey, req, { current: true })
    await g.img.idle()
    expect(g.sent().map((p) => ({ w: p.w, h: p.h }))).toEqual([SCENE, PORTRAIT])
  })

  it('textSources：預處理與分鏡的文字來源用不用得上（AI 全關時都不行；唯讀）', () => {
    const g = setup()
    const list = g.img.textSources()
    expect(list.map((x) => x.task)).toEqual(['image_prompt', 'storyboard'])
    for (const x of list) expect(x.ok).toBe(false)
    expect(g.img.textSources(true)).toHaveLength(2)
  })
})
