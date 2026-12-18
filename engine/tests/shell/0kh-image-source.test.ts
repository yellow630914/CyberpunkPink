// 0kh：使用者回報「整理插圖的分鏡要用設定『成人路由』裡『成人的圖像』的模型來源（主力），還沒設定好」，
// 但設定頁寫成人路由是 deepseek、玩家的來源裡根本沒有叫「主力」的。查到的原因：
// - 成人的圖像沒指定時退回一般的設定，一般的沒指定就指到預設名字「主力」；玩家的來源不叫這個名字就永遠「沒設定好」（c）。
// - 錯誤句的 where 寫成人路由、name 卻是一般路由退回來的名字（兩邊不一致）。
// - 設定改好以後，舊的失敗句還留著；按「重試」本來就會用最新的設定重新判斷（這裡鎖住）。
// 不變式 3802～3805：
//   3802 沒指定來源時，預設的名字不存在就退回判定用的來源，再退回第一個接得上的來源，不指到不存在的名字。
//   3803 文字模型來源的 where 與 name 一致：成人路由有指定寫「成人路由」；沒指定退回一般的，要寫退回一般的哪一列。
//   3804 runTask 回 fallback 時，現在的來源真的用不上才說「還沒設定好」；用得上就照實說「這一次沒有成功」。
//   3805 「重試」用最新的設定重新判斷。
// 跑法：npx vitest run tests/shell/0kh-image-source.test.ts
import { describe, expect, it } from 'vitest'
import type { Feature, ImageJobView, ImageSource, ProviderSource, Report, ReportDraft } from '../../src'
import { AiError, DEFAULT_IMAGE_PROMPTS, FakeProvider, Game, MemoryImageStore, fakeImageFactory } from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

const look: Feature = {
  id: 'feat_look',
  install(k) {
    k.hooks.on('image.subject', 'feat_look', ({ subject }) => (subject.id === 'npc_b' ? { from: 'feat_look', ...clone({ name: '阿B', age: 30, facts: [] }) } : subject.id === 'pc' ? { from: 'feat_look', name: '主角', age: 25, facts: [] } : undefined))
  },
}
const src = (name: string, o: Partial<ProviderSource> = {}): ProviderSource => ({ name, provider: 'openai_compatible', model: `m-${name}`, apiKey: 'k', baseUrl: 'https://example.invalid/v1', ...o } as ProviderSource)
const IMG: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }

function setup(o: { sources?: Record<string, ProviderSource>; ai?: Record<string, unknown> } = {}) {
  const text = new FakeProvider()
  const clock = { t: 1_000 }
  const game = new Game({
    features: [look], strict: true, ai: { ai: 1, ...(o.ai ?? {}) }, sources: o.sources ?? {}, providers: { openai_compatible: () => text },
    now: () => clock.t, sleep: async (ms: number, signal?: AbortSignal) => { if (signal?.aborted) throw new AiError('cancel', '取消'); clock.t += ms }, idleTimeoutMs: 200,
    imageProviders: { fake: fakeImageFactory({ now: () => clock.t }) }, imageSources: { main: IMG },
    imageStore: new MemoryImageStore(), imageSettings: { route: { general: 'main', adult: 'main' } }, imagePrompts: DEFAULT_IMAGE_PROMPTS,
  })
  game.newGame({ seed: TEST_SEED })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules })
  game.undo.clear()
  return { game, img: game.images, text }
}
function commit(game: Game, o: Partial<ReportDraft> = {}): Report {
  return game.commit({
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '第一段。\n第二段。\n第三段。' }, ...o,
  })[0]!
}
const job = (img: Game['images'], id: string): ImageJobView => img.jobs().find((j) => j.id === id)!

describe('A. 預設的來源名字不存在：退回可用的來源', () => {
  it('玩家只有 deepseek 與 OR-Gemini：沒指定的任務不指到「主力」；判定指定的來源優先', () => {
    const g = setup({ sources: { deepseek: src('deepseek'), 'OR-Gemini': src('OR-Gemini') } })
    const hub = g.game.hub, st = g.game.settings
    expect(hub.sourceNameFor(st, 'storyboard')).toBe('deepseek')
    expect(hub.sourceNameFor(st, 'reward')).toBe('deepseek') // 預設是「便宜的小模型」，也不存在
    expect(hub.defaultNameFor(st, 'judge')).toBe('deepseek')
    g.game.setAiSettings({ ai: 1, src: { judge: 'OR-Gemini' } })
    expect(g.game.hub.sourceNameFor(g.game.settings, 'storyboard')).toBe('OR-Gemini')
    expect(g.game.hub.resolve(g.game.settings, 'storyboard')).not.toBeNull()
  })

  it('預設的名字真的存在就照舊用它；指定了的不被改；接不上的來源（沒有金鑰）排在後面', () => {
    const g = setup({ sources: { 主力: src('主力'), deepseek: src('deepseek') } })
    expect(g.game.hub.sourceNameFor(g.game.settings, 'storyboard')).toBe('主力')
    g.game.setAiSettings({ ai: 1, src: { storyboard: '不存在的' } })
    expect(g.game.hub.sourceNameFor(g.game.settings, 'storyboard')).toBe('不存在的')
    const h = setup({ sources: { 空的: src('空的', { apiKey: undefined, baseUrl: undefined }), deepseek: src('deepseek') } })
    expect(h.game.hub.defaultNameFor(h.game.settings, 'storyboard')).toBe('deepseek')
  })

  it('一個來源都沒有：照預設的名字（說明還寫得出名字）', () => {
    const g = setup()
    expect(g.game.hub.sourceNameFor(g.game.settings, 'storyboard')).toBe('主力')
  })

  it('紀錄插圖：玩家的來源不叫「主力」，成人路由沒指定也能畫完（以前永遠「還沒設定好」）', async () => {
    const g = setup({ sources: { deepseek: src('deepseek') } })
    expect(g.img.textSources(false).every((x) => x.ok && x.name === 'deepseek')).toBe(true)
    expect(g.img.textSources(true).every((x) => x.ok && x.name === 'deepseek')).toBe(true)
    const id = g.img.illustrate(commit(g.game, { adult: true }).id)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'done' })
  })
})

describe('B. where 與 name 一致', () => {
  it('成人路由有指定：寫「成人路由」的「成人的圖像」與那個來源', () => {
    const g = setup({ sources: { deepseek: src('deepseek'), 'OR-Gemini': src('OR-Gemini') }, ai: { adult: { image_adult: 'OR-Gemini' } } })
    for (const x of g.img.textSources(true)) expect(x).toMatchObject({ ok: true, name: 'OR-Gemini', where: '設定「成人路由」裡「成人的圖像」' })
  })

  it('成人路由沒指定、退回一般的：where 寫一般的哪一列，name 是那一列的來源', () => {
    const g = setup({ sources: { deepseek: src('deepseek'), 'OR-Gemini': src('OR-Gemini') }, ai: { src: { storyboard: 'OR-Gemini' } } })
    const sb = g.img.textSources(true).find((x) => x.task === 'storyboard')!
    expect(sb.name).toBe('OR-Gemini')
    expect(sb.where).toContain('AI 工坊「模型與路由」裡「')
    expect(sb.where).toContain('「成人的圖像」沒有指定')
    const pr = g.img.textSources(true).find((x) => x.task === 'image_prompt')!
    expect(pr.name).toBe('deepseek') // 預處理沒指定：預設不存在，退回第一個
    // 一般的路由：寫法不變
    expect(g.img.textSources(false)[0]!.where).toMatch(/^ AI 工坊「模型與路由」裡「/)
  })

  it('沒有任何來源、成人的紀錄：錯誤句寫退回一般的那一列，不再只說成人路由', async () => {
    const g = setup({ ai: {} })
    const id = g.img.illustrate(commit(g.game, { adult: true }).id)
    await g.img.idle()
    const v = job(g.img, id)
    expect(v).toMatchObject({ status: 'failed', errorKind: 'no_source' })
    expect(v.error).toContain('「成人的圖像」沒有指定')
    expect(v.error).toContain('AI 工坊「模型與路由」裡「')
    expect(v.error).toContain('（主力）')
  })
})

describe('C. fallback 要分「沒設定」和「這一次失敗」', () => {
  const run = (g: ReturnType<typeof setup>, adult: boolean) => {
    const out = { status: 'fallback', clamps: [], marks: [], attempts: [], error: { kind: 'network', message: '連線錯誤', details: [] } }
    const noSource = (x: { name: string }): string => `沒設定（${x.name}）`
    return (g.img as unknown as { fellBack(t: string, a: boolean, l: string, o: unknown, n: unknown): { kind: string; reason: string } }).fellBack('storyboard', adult, '整理分鏡', out, noSource)
  }
  it('來源現在用得上：照實說這一次沒有成功，附錯誤與「重試」', () => {
    const r = run(setup({ sources: { deepseek: src('deepseek') } }), false)
    expect(r.kind).toBe('network')
    expect(r.reason).toBe('整理分鏡這一次沒有成功（deepseek）：連線錯誤。可以按「重試」。')
  })
  it('來源用不上：才說還沒設定好', () => {
    const r = run(setup(), true)
    expect(r).toMatchObject({ kind: 'no_source', reason: '沒設定（主力）' })
  })
})

describe('D. 重試用最新的設定重新判斷', () => {
  it('沒設定好而失敗之後，設定改好、按重試就畫完；舊的原因句不留', async () => {
    const g = setup()
    const id = g.img.illustrate(commit(g.game, { adult: true }).id)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', errorKind: 'no_source' })
    g.game.setSources({ deepseek: src('deepseek') })
    g.game.setAiSettings({ ai: 1, adult: { image_adult: 'deepseek' } })
    expect(g.img.retry(id)).toBe(true)
    await g.img.idle()
    const v = job(g.img, id)
    expect(v.status).toBe('done')
    expect(v.error).toBeUndefined()
  })
})
