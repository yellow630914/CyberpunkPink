// 0ip-I（dev/work/0ip-i.md 第三節）的驗收：重新分段換掉舊插圖，新圖畫好才換；失敗、取消時舊圖留著。
// 跑法：npx vitest run tests/shell/0ip-i-image-replace.test.ts
import { describe, expect, it } from 'vitest'
import type { Feature, FakeImageScript, ImageSource, ImageSubjectPart, Report, ReportDraft } from '../../src'
import { IMAGE_DEFAULTS } from '../../data'
import type { ImageSubjectFact, ImageSubjectRef, ImageUsage } from '../../src'
import { AiError, DEFAULT_IMAGE_PROMPTS, DEFAULT_RULES, FakeProvider, Game, MemoryImageStore, fakeImageFactory, mergeSubject, portraitValues, sanitizeImageDefaults, sheetView, tagExcerpt } from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

type Answer = Omit<ImageSubjectPart, 'from'>
const feature: Feature = {
  id: 'feat_look',
  install(k) {
    k.hooks.on('image.subject', 'feat_look', ({ subject }) => {
      const t: Record<string, Answer> = { 'player:pc': { name: '主角', age: 25, facts: [] }, 'npc:npc_b': { name: '阿B', age: 30, facts: [] } }
      const a = t[`${subject.kind}:${subject.id}`]
      return a ? { from: 'feat_look', ...clone(a) } : undefined
    })
  },
}
const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }
const one = (after: number) => ({ after, rating: 'general', scene: `S${after}`, characters: [{ id: 'npc_b', position: 'right', prompt: `B${after}` }] })
const board = (...afters: number[]) => ({ text: JSON.stringify({ images: afters.map(one) }) })
const TEXT = '第一段，主角走進酒吧。\n第二段，阿B在吧台。\n第三段，兩人對望。'

function setup(ai: FakeProvider, script: FakeImageScript[] = []) {
  const now = (): number => 1_000
  const sleep = async (_ms: number, signal?: AbortSignal): Promise<void> => { if (signal?.aborted) throw new AiError('cancel', '取消') }
  const factory = fakeImageFactory({ script, now })
  const game = new Game({
    features: [feature], strict: true, ai: { ai: 1 }, fakeProvider: ai, now, sleep, idleTimeoutMs: 200,
    imageProviders: { fake: factory }, imageSources: { main: MAIN }, imageStore: new MemoryImageStore(), imageSettings: { route: { general: 'main' } }, imagePrompts: DEFAULT_IMAGE_PROMPTS,
  })
  game.newGame({ seed: TEST_SEED })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules })
  game.undo.clear()
  const draft: ReportDraft = {
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: TEXT },
  }
  const r: Report = game.commit(draft)[0]!
  return { game, img: game.images, r, factory }
}

describe('重新分段換掉舊插圖（0ip-I）', () => {
  it('新圖畫失敗時舊圖還在；重試畫好之後才換掉舊的', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: [board(1), board(2)] } })
    const g = setup(ai)
    g.img.illustrate(g.r.id)
    await g.img.idle()
    const before = await g.img.scenesOf(g.r.id)
    expect(before.map((x) => x.after)).toEqual([1])
    // 第二輪：分鏡成功、畫圖失敗
    g.factory.made[0]!.push({ error: { kind: 'auth', message: 'HTTP 500' } })
    g.img.illustrate(g.r.id)
    await g.img.idle()
    const mid = await g.img.scenesOf(g.r.id)
    expect(mid.map((x) => x.key)).toEqual(before.map((x) => x.key))
    expect(g.img.jobs().some((j) => j.status === 'failed')).toBe(true)
    // 重試：畫好了才換
    const failed = g.img.jobs().find((j) => j.status === 'failed' && j.kind === 'scene')!
    g.img.retry(failed.id)
    await g.img.idle()
    const after = await g.img.scenesOf(g.r.id)
    expect(after.map((x) => x.after)).toEqual([2])
    expect(after[0]!.key).not.toBe(before[0]!.key)
  })

  it('一切順利：新圖畫好之後舊的刪掉；手動分段沒勾的舊圖也等新圖畫好才刪，沒有要重畫的就直接刪', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: [board(1, 3), board(2)] } })
    const g = setup(ai)
    g.img.illustrate(g.r.id, { spots: [1, 3] })
    await g.img.idle()
    expect((await g.img.scenesOf(g.r.id)).map((x) => x.after)).toEqual([1, 3])
    g.factory.made[0]!.push({ error: { kind: 'auth' } })
    g.img.illustrate(g.r.id, { spots: [2] })
    await g.img.idle()
    // 第 2 段畫失敗：沒勾的 1、3 還在
    expect((await g.img.scenesOf(g.r.id)).map((x) => x.after)).toEqual([1, 3])
    // 只剩對得上而沒方向的位置（不重畫）：沒勾的直接刪
    g.img.illustrate(g.r.id, { spots: [1] })
    await g.img.idle()
    expect((await g.img.scenesOf(g.r.id)).map((x) => x.after)).toEqual([1])
  })
})

describe('立繪預處理讀的 Required tags 不混中文物品名（0ip-I）', () => {
  const CLEAN = sanitizeImageDefaults(IMAGE_DEFAULTS)
  const RULES = { ...DEFAULT_RULES, contentOff: [] }
  const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }
  const facts: ImageSubjectFact[] = [{ key: 'gear.worn.upper', value: '上身・桃子屋制服上衣' }, { key: 'gear.worn.lower', value: '下身・巷口工裝褲' }]
  const view = () => {
    const m = mergeSubject(PC, [{ from: 't', facts }])
    if (!m.ok) throw new Error(m.reason)
    return sheetView(m.sheet, { adult: false, rules: RULES })
  }
  it('latinOnly 的摘錄只留英文標籤；沒給時（AI 全關的退路）照舊帶名字', () => {
    const plain = tagExcerpt(view(), CLEAN, RULES).map((e) => e.tags).join(', ')
    expect(plain).toContain('桃子屋制服上衣')
    const latin = tagExcerpt(view(), CLEAN, RULES, { latinOnly: true }).map((e) => e.tags).join(', ')
    expect(latin).toContain('cyberpunk clothing')
    expect(latin).not.toMatch(/[\u3400-\u9fff]/)
  })
  it('描述裡的 tags 欄沒有中文，名字還在 gear 欄', () => {
    const v = portraitValues(view(), CLEAN, RULES)
    expect(v.tags).not.toMatch(/[\u3400-\u9fff]/)
    expect(v.gear).toContain('桃子屋制服上衣')
  })
})

describe('「知道了」收掉一張已結束的工作；預處理與分鏡的請求紀錄交給用量帳（0ip-I）', () => {
  it('clearJob：結束的清掉、沒結束的與不存在的回 false', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: [board(1)] } })
    const g = setup(ai, [{ error: { kind: 'auth' } }])
    const id = g.img.illustrate(g.r.id)
    expect(g.img.clearJob(id)).toBe(false)
    await g.img.idle()
    const failed = g.img.jobs().find((j) => j.status === 'failed')!
    expect(g.img.clearJob(failed.id)).toBe(true)
    expect(g.img.jobs().some((j) => j.id === failed.id)).toBe(false)
    expect(g.img.clearJob('j999')).toBe(false)
  })
  it('onUsage 帶每次請求的 attempts（介面轉成用量帳的一筆一筆）', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: [board(1)] } })
    const g = setup(ai)
    const seen: ImageUsage[] = []
    g.img.onUsage((u) => seen.push(u))
    g.img.illustrate(g.r.id)
    await g.img.idle()
    const u = seen.find((x) => x.task === 'storyboard')
    expect(u?.outcome?.attempts.length).toBeGreaterThan(0)
    expect(u?.usage.input).toBeGreaterThan(0)
    expect(u?.outcome?.status).toBe('done')
  })
})
