// 白箱 S4（dev/work/long-run-2026-12-23.md 第二節）：生圖走整條流程的失敗與退路——服務斷線、逾時、額度不足、等你確認、暫停、讀檔、分鏡與預處理的失敗、
// 微調、進階、重畫、重新分鏡、匯入匯出與清理。全部用假的生圖服務與假的文字服務商。找到的錯在 S4-bugs.whitebox.test.ts。
// 跑法：npx vitest run tests/whitebox/S4-images.whitebox.test.ts

import { describe, expect, it } from 'vitest'
import type { ImageProviderFactory, ImageSource, ImageVersionMeta } from '../../src'
import { AiError, FAKE_IMAGE_CAPS, FakeProvider } from '../../src'
import { NO_ADULT_SERVICE, NO_IMAGE_SERVICE } from '../../src/shell/image/hub'
import { NO_IMG2IMG, REPORT_MISSING, SCENES_NEED_AI, SCENE_BUSY, SCENE_NO_PLAN, VERSION_MISSING } from '../../src/shell/image/images'
import { MAIN, NPC_B, NPC_C, PC, S4_ANSWERS, S4_PROMPTS, ShakyStore, board, commit, deferred, job, meetArgs, result, s4, tick, until } from './S4-helper'
import type { S4Setup } from './S4-helper'
import { mergeSubject, subjectLine } from '../../src/shell/image/subject'

const board1 = () => new FakeProvider({ byTask: { storyboard: [board(1)] } })
/** 一則紀錄、一張畫好的插圖。 */
async function withScene(o: S4Setup = {}, draft = {}) {
  const ai = o.ai ?? board1()
  const g = s4({ ...o, ai })
  const r = commit(g.game, draft)
  const id = g.img.illustrate(r.id)
  await g.img.idle()
  expect(job(g, id).error).toBeUndefined()
  return { ...g, ai, r, key: (await g.img.scenesOf(r.id))[0]!.key }
}

describe('生圖服務的錯誤（PROMPTS 10.5；不變式 1408；不變式 4437）', () => {
  it.each(['auth', 'refusal', 'bad_request', 'format'] as const)('%s：不自動重試，停在失敗、說原因、可以按重試；重試成功後是同一張工作', async (kind) => {
    const g = s4({ script: [{ error: { kind, message: '服務說不行' } }] })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'failed', errorKind: kind })
    expect(job(g, id).error).toContain('服務說不行')
    expect([g.sent().length, g.sleeps]).toEqual([1, []])
    expect(await g.img.current(g.img.portraitKey(PC))).toBeNull()
    expect(g.img.retry(id)).toBe(true)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'done' })
    expect(job(g, id).error).toBeUndefined()
  })

  it('額度用完（429 一直回）：照等三次、試到最後停在失敗，不會一直重試下去；後面排隊的照畫', async () => {
    const g = s4({ script: Array.from({ length: 4 }, () => ({ error: { kind: 'rate_limit' as const, message: '這個月的額度用完了' } })) })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'failed', errorKind: 'rate_limit' })
    expect(job(g, id).error).toContain('額度用完了')
    expect(g.sleeps).toEqual([5_000, 10_000, 20_000])
    const b = g.img.portrait(NPC_B)
    await g.img.idle()
    expect(job(g, b).status).toBe('done')
  })

  it('服務丟的不是分類過的錯誤（網路層的 TypeError、字串）：當連線錯誤重試，用完就失敗並寫原因', async () => {
    for (const thrown of [new TypeError('Failed to fetch'), '斷了']) {
      let n = 0
      const factory: ImageProviderFactory = (source) => ({ source, caps: FAKE_IMAGE_CAPS, render: async () => { n++; throw thrown } }) as never
      const g = s4({ factory })
      const id = g.img.portrait(PC)
      await g.img.idle()
      expect(job(g, id)).toMatchObject({ status: 'failed', errorKind: 'network' })
      expect(job(g, id).error).toContain(typeof thrown === 'string' ? thrown : thrown.message)
      expect(n).toBeGreaterThan(1)
      expect(g.sleeps).toHaveLength(n - 1)
    }
  })

  it('斷線後正在等重試時取消、或暫停再繼續：不再自動重試；名額有還，後面的照畫', async () => {
    const d = deferred(), g = s4({ script: [{ error: { kind: 'network' } }], holdSleep: () => d.promise })
    const a = g.img.portrait(PC)
    await until(() => job(g, a).tries === 1 && g.sleeps.length === 1)
    expect(g.img.cancel(a)).toBe(true)
    await tick(5)
    d.resolve()
    const b = g.img.portrait(NPC_B)
    await g.img.idle()
    expect([job(g, a).status, job(g, b).status, g.sent().length]).toEqual(['canceled', 'done', 2])
    expect(g.img.retry(a)).toBe(true)
    await g.img.idle()
    expect(job(g, a)).toMatchObject({ status: 'done', tries: 0 })
  })

  it('成人的一張等確認時把成人路由拿掉：說的是成人場景沒有設定服務，不改送一般的', async () => {
    const g = s4({ settings: { review: true } })
    const id = g.img.portrait(PC, { adult: true })
    await until(() => job(g, id).status === 'review')
    g.img.setSettings({ route: { general: 'main' } })
    g.img.confirm(id)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'failed', error: NO_ADULT_SERVICE })
    expect(g.sent()).toEqual([])
  })

  it('圖生圖：服務照鍵讀得到底圖與它的格式', async () => {
    let got: unknown
    const factory: ImageProviderFactory = (source) => ({ source, caps: FAKE_IMAGE_CAPS, render: async (req: { init: { key: string } }, o: { load: (r: { key: string }) => Promise<unknown> }) => { got = await o.load(req.init); return result() } }) as never
    const g = s4({ factory })
    const init = await g.img.attach({ 底圖: 1 }, { w: 8, h: 8, mime: 'image/webp', bytes: 1 })
    g.img.studio(g.img.portraitKey(PC), { positive: 'p', params: { w: 512, h: 512 }, adult: false, init })
    await g.img.idle()
    expect(got).toEqual({ data: { 底圖: 1 }, mime: 'image/webp' })
  })

  it('錯誤沒有字：用那一類的說明，不留空白', async () => {
    const factory: ImageProviderFactory = (source) => ({ source, caps: FAKE_IMAGE_CAPS, render: async () => { throw new AiError('refusal', '') } }) as never
    const g = s4({ factory })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id).error!.trim().length).toBeGreaterThan(2)
  })

  it('進度：不是數字的不收；取消之後才來的進度不影響', async () => {
    const d = deferred()
    let push!: (p: number) => void
    const factory: ImageProviderFactory = (source) => ({ source, caps: FAKE_IMAGE_CAPS, render: async (_r: unknown, o: { progress?: (p: number) => void }) => { push = (p) => o.progress?.(p); await d.promise; return result() } }) as never
    const g = s4({ factory })
    const id = g.img.portrait(PC)
    await until(() => job(g, id).status === 'render')
    push(0.4)
    expect(job(g, id).progress).toBe(0.4)
    push(Number.NaN)
    expect(job(g, id).progress).toBe(0.4)
    g.img.cancel(id)
    push(0.9)
    expect(job(g, id)).toMatchObject({ status: 'canceled' })
    expect(job(g, id).progress).not.toBe(0.9)
    d.resolve()
    await tick(5)
    // 服務不理會取消、照樣回了圖：不存
    expect(await g.img.current(g.img.portraitKey(PC))).toBeNull()
  })

  it('等待中的服務被整個拿掉（設定裡刪掉來源）：還沒輪到的那一張失敗並說沒有服務', async () => {
    const d = deferred()
    const g = s4({ settings: { route: {}, concurrency: 1 }, script: [{ wait: d.promise }] })
    const a = g.img.portrait(PC)
    await until(() => job(g, a).status === 'render')
    const b = g.img.portrait(NPC_B)
    g.game.setImageSources({})
    d.resolve()
    await g.img.idle()
    expect(job(g, a).status).toBe('done')
    expect(job(g, b)).toMatchObject({ status: 'failed', error: NO_IMAGE_SERVICE })
  })
})

describe('佇列的操作（PROMPTS 10.5；不變式 1408、1409；不變式 4438）', () => {
  it('等你確認：改了負面、參數再送出，照服務的能力再夾；沒改就不算改過', async () => {
    const g = s4({ settings: { review: true } }), key = g.img.portraitKey(PC)
    const id = g.img.portrait(PC)
    await until(() => job(g, id).status === 'review')
    expect(g.img.confirm('j99')).toBe(false)
    const req = g.img.job(id)!.request!
    expect(g.img.confirm(id, { positive: req.positive, negative: req.negative, params: { w: req.params.w, steps: 999, seed: undefined } })).toBe(true)
    await g.img.idle()
    expect((await g.img.current(key))).toMatchObject({ from: 'studio', params: { steps: 50 } })
    expect(job(g, id).notes.join()).toContain('步數')
    expect(g.img.confirm(id)).toBe(false)

    g.clock.t += 5
    const b = g.img.portrait(PC)
    await until(() => job(g, b).status === 'review')
    g.img.confirm(b, { negative: '' })
    await g.img.idle()
    expect(g.provider('main')!.requests.at(-1)!.req).not.toHaveProperty('negative')

    g.clock.t += 5
    const c = g.img.portrait(PC)
    await until(() => job(g, c).status === 'review')
    g.img.confirm(c, { negative: 'ugly', params: { steps: 20 } })
    await g.img.idle()
    expect(g.provider('main')!.requests.at(-1)!.req).toMatchObject({ negative: 'ugly', params: { steps: 20 } })

    g.clock.t += 5
    const d = g.img.portrait(PC)
    await until(() => job(g, d).status === 'review')
    g.img.confirm(d, { params: { w: 832 } })
    await g.img.idle()
    expect((await g.img.current(key))!.from).toBe('generate')
  })

  it('等你確認時把來源刪掉：按確認之後失敗並說沒有服務，不會消失', async () => {
    const g = s4({ settings: { review: true } })
    const id = g.img.portrait(PC)
    await until(() => job(g, id).status === 'review')
    g.game.setImageSources({})
    expect(g.img.confirm(id, { positive: '改過' })).toBe(true)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'failed', error: NO_IMAGE_SERVICE })
  })

  it('暫停、繼續、取消、重試：不在、已經結束、狀態不對的都回 false', async () => {
    const g = s4({ script: [{ hang: true }] })
    const id = g.img.portrait(PC), b = g.img.portrait(NPC_B)
    await until(() => job(g, id).status === 'render' && job(g, b).status === 'waiting')
    // 生成中的不能暫停，只能取消
    expect([g.img.pause(id), g.img.resume(id), g.img.retry(id), g.img.clearJob(id), g.img.move(id, 0)]).toEqual([false, false, false, false, false])
    expect([g.img.pause('j9'), g.img.cancel('j9'), g.img.resume('j9'), g.img.move('j9', 0), g.img.clearJob('j9')]).toEqual([false, false, false, false, false])
    expect([g.img.pause(b), g.img.pause(b), g.img.pauseAll()]).toEqual([true, false, 0])
    expect(g.img.cancel(id)).toBe(true)
    expect([g.img.resumeAll(), g.img.resumeAll()]).toEqual([1, 0])
    await g.img.idle()
    expect(job(g, b).status).toBe('done')
    expect([g.img.cancel(b), g.img.pause(b)]).toEqual([false, false])
  })

  it('清掉做完的：沒做完的留著；沒有東西可清時不通知介面', async () => {
    const g = s4({ script: [{}, { hang: true }] })
    let n = 0
    const off = g.img.on(() => { n++ })
    g.img.portrait(PC)
    await g.img.idle()
    const b = g.img.portrait(NPC_B)
    await until(() => job(g, b).status === 'render')
    expect(g.img.clearFinished()).toBe(1)
    expect(g.img.jobs().map((j) => j.id)).toEqual([b])
    const before = n
    expect(g.img.clearFinished()).toBe(0)
    expect(n).toBe(before)
    off()
    g.img.cancel(b)
    expect(n).toBe(before)
    expect(g.img.clearJob(b)).toBe(true)
    expect(g.img.jobs()).toEqual([])
  })

  it('還原快照：壞掉的丟掉、缺的欄位補上、別的局的丟掉、沒做完的全部暫停；整份壞掉就是空的（不變式 1409）', async () => {
    const g = s4()
    const ok = { id: 'j7', kind: 'portrait', status: 'render', run: 'run_a', route: 'general', from: 'generate', key: g.img.portraitKey(PC), subject: PC }
    const bad = [null, 5, { ...ok, id: 'x7' }, { ...ok, id: 3 }, { ...ok, run: 5 }, { ...ok, kind: 'video' }, { ...ok, status: '忙' }, { ...ok, route: 'vip' }]
    const jobs = [...bad, ok, { ...ok, id: 'j8', status: 'paused', notes: 'x', tries: 'x', created: 'x', prep: 'magic', part: { n: 1 } }, { ...ok, id: 'j9', run: 'run_z' }, { ...ok, id: 'j3', status: 'failed', notes: ['a', 5], part: { n: 1, of: 2 } }]
    expect(g.img.restore({ v: 1, jobs })).toEqual({ dropped: 1, paused: 1 })
    expect(g.img.jobs().map((j) => [j.id, j.status])).toEqual([['j7', 'paused'], ['j8', 'paused'], ['j3', 'failed']])
    expect(job(g, 'j3')).toMatchObject({ notes: ['a'], part: { n: 1, of: 2 } })
    expect(job(g, 'j8')).toMatchObject({ notes: [], tries: 0, created: 0 })
    expect(g.img.job('j8')).not.toHaveProperty('part')
    // 之後的編號接在留下來的後面，不會重複（別的局的不算）
    expect(g.img.portrait(NPC_B)).toBe('j9')
    await g.img.idle()
    g.img.resume('j7')
    await g.img.idle()
    expect(job(g, 'j7').status).toBe('done')
    expect(g.img.restore('壞掉')).toEqual({ dropped: 0, paused: 0 })
    expect(g.img.jobs()).toEqual([])
  })

  it('做完的只留最近 50 筆', () => {
    const g = s4()
    const jobs = Array.from({ length: 60 }, (_, i) => ({ id: `j${i + 1}`, kind: 'studio', status: 'done', run: 'run_a', route: 'general', from: 'studio', ...(i % 2 ? { finished: i } : {}) }))
    g.img.restore({ v: 1, seq: 'x', jobs })
    expect(g.img.jobs()).toHaveLength(50)
  })

  it('讀檔、開新局：正在畫的那一張中斷、丟掉，畫好也不存進新的一局', async () => {
    const d = deferred(), g = s4({ script: [{ wait: d.promise }] })
    const id = g.img.portrait(PC)
    g.img.portrait(NPC_B)
    await until(() => job(g, id).status === 'render')
    g.another('run_b')
    expect(g.img.jobs()).toEqual([])
    d.resolve()
    await tick(5)
    expect(await g.store.list('')).toEqual([])
    expect(g.provider('main')!.aborted).toBe(1)
    // 新的一局照樣畫得出來（名額有還）
    const b = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, b).status).toBe('done')
  })

  it('修剪之後還是超過總量：畫面看得到「空間滿了」的記號', async () => {
    const g = s4({ settings: { storageMB: 50 }, script: [{ bytes: 60 * 1024 * 1024 }] })
    g.img.portrait(PC)
    await g.img.idle()
    expect(await g.img.current(g.img.portraitKey(PC))).not.toBeNull()
    expect(g.img.storageOver).toBe(true)
  })

  it('換掉舊插圖時刪不掉：新的照樣是目前的，工作算完成（0ip-I）', async () => {
    const store = new ShakyStore()
    const g = await withScene({ store, ai: new FakeProvider({ byTask: { storyboard: [board(1), board(2)] } }) })
    g.clock.t += 5
    store.failRemove = 1
    g.img.illustrate(g.r.id)
    await g.img.idle()
    expect(g.img.jobs().filter((j) => j.kind === 'scene').every((j) => j.status === 'done')).toBe(true)
    expect((await g.img.scenesOf(g.r.id)).length).toBeGreaterThanOrEqual(2)
  })
})

describe('不能畫時說原因（PROMPTS 10.7；不變式 3317）', () => {
  it('紀錄不在、被收回：失敗並說找不到；AI 全關時說插圖要 AI', async () => {
    const g = s4({ ai: board1() })
    const miss = g.img.illustrate('r999', { count: 2 })
    expect(job(g, miss)).toMatchObject({ status: 'failed', error: REPORT_MISSING })
    const off = s4()
    const r = commit(off.game)
    expect(job(off, off.img.illustrate(r.id)).error).toBe(SCENES_NEED_AI)
    expect(await off.img.scenesOf('r999')).toEqual([])
    expect(off.img.sceneKey('r999', 1)).toBeNull()
    expect(await off.img.continued('r999', 1)).toBeNull()
    expect(await off.img.preview({ kind: 'scenes', report: 'r999' })).toEqual({ ok: false, reason: REPORT_MISSING })
  })

  it('立繪的人不在、沒有服務：直接失敗並說原因', () => {
    const g = s4({ sources: {} })
    expect(job(g, g.img.portrait(PC)).error).toBe(NO_IMAGE_SERVICE)
    expect(job(g, g.img.portrait(PC, { adult: true })).error).toBe(NO_ADULT_SERVICE)
    const h = s4()
    const id = h.img.portrait({ kind: 'npc', id: 'gone' })
    expect(job(h, id).status).toBe('failed')
    expect(job(h, id).error).toBeTruthy()
  })

  it('改了描述再畫：用指定的描述；只有空白的當沒寫；不設成目前', async () => {
    const ai = new FakeProvider({ byTask: { image_prompt: [{ text: 'a, b' }, { text: 'c' }] } }), g = s4({ ai })
    g.img.portrait(PC, { description: '穿紅外套' })
    await g.img.idle()
    expect(JSON.stringify(ai.requestsFor('image_prompt')[0])).toContain('穿紅外套')
    g.clock.t += 5
    g.img.portrait(PC, { description: '  ', current: false, review: false })
    await g.img.idle()
    const list = await g.img.versions(g.img.portraitKey(PC))
    expect(list.map((v) => v.current)).toEqual([true, false])
  })
})

describe('預處理與分鏡失敗（PROMPTS 10.9；不變式 2971；0ek-1「停下寫原因，不自動用規則組」）', () => {
  const many = (e: object) => Array.from({ length: 6 }, () => e) as never[]

  it.each([
    ['拒絕', { error: { kind: 'refusal', message: '不寫' } }], ['空的', { text: '' }], ['斷線', { error: { kind: 'network', message: '斷線了' } }], ['額度不足（402）', { error: { kind: 'auth', message: '沒錢了' } }],
  ])('預處理%s：不送生圖服務，工作寫中文的原因', async (_name, reply) => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: many(reply) } }) })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id).status).toBe('failed')
    expect(job(g, id).error).toMatch(/[\u4e00-\u9fff]{4}/)
    expect(g.sent()).toEqual([])
  })

  it.each([
    ['拒絕', { error: { kind: 'refusal', message: '不寫' } }], ['空的', { text: '' }], ['斷線', { error: { kind: 'network', message: '斷線了' } }], ['截斷', { text: '{"images": [{"after": 1' }], ['沒有畫面', { text: '{"images": []}' }],
  ])('分鏡%s：原本的插圖留著，工作寫中文的原因', async (_name, reply) => {
    const g = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [board(1), ...many(reply)] } }) })
    const id = g.img.illustrate(g.r.id)
    await g.img.idle()
    expect(job(g, id).status).toBe('failed')
    expect(job(g, id).error).toMatch(/[\u4e00-\u9fff]{4}/)
    expect((await g.img.scenesOf(g.r.id)).map((x) => x.key)).toEqual([g.key])
  })

  it('分鏡進行中取消、預處理進行中取消：工作是取消，不寫成失敗', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: many({ hang: true }), image_prompt: many({ hang: true }) } }) })
    const r = commit(g.game)
    const a = g.img.illustrate(r.id), b = g.img.portrait(PC)
    await until(() => job(g, a).status === 'preprocess' && job(g, b).status === 'preprocess')
    await tick(5)
    g.img.cancel(a)
    g.img.cancel(b)
    await g.img.idle()
    expect([job(g, a).status, job(g, b).status, g.sent().length]).toEqual(['canceled', 'canceled', 0])
  })

  it('分鏡跑完、插圖還沒輪到時把 AI 全關：那幾張停下說要 AI', async () => {
    const d = deferred(), g = s4({ ai: board1(), settings: { concurrency: 1 }, script: [{}, { wait: d.promise }] })
    const r = commit(g.game)
    const off = g.img.on((jobs) => { if (jobs.some((j) => j.kind === 'scene' && j.status === 'queued')) g.game.setAiSettings({ ...g.game.settings, ai: 0 }) })
    g.img.illustrate(r.id)
    await g.img.idle()
    off()
    expect(g.img.jobs()[1]).toMatchObject({ kind: 'scene', status: 'failed', error: SCENES_NEED_AI })
    expect(g.sent()).toEqual([])
  })
})

describe('紀錄插圖的請求（PROMPTS 10.4、10.7；0ek-E）', () => {
  it('時間照時段寫；玩家的做法、地名照帶；沒有地名用標籤對照的地點', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: Array.from({ length: 5 }, () => board(1)) } })
    const g = s4({ ai, prompts: { ...S4_PROMPTS, tags: { ...S4_PROMPTS.tags, places: { test: '測試區的標籤' }, place: '預設地點' } } })
    const ask = (i: number): string => JSON.stringify(ai.requestsFor('storyboard')[i]!.messages)
    const seen = new Set<string>()
    for (const [i, hour] of [2, 6, 12, 18].entries()) {
      Object.assign(g.game.state.time, { hour })
      const r = commit(g.game, { action: `t.${i}`, ...(i === 0 ? { input: '偷偷摸摸' } : {}), location: i === 1 ? { district: 'zzz', block: 'yyy' } : { district: 'test', block: 'empty_room' } })
      g.img.illustrate(r.id)
      await g.img.idle()
      seen.add(/時間：[^\\]+/.exec(ask(i))![0])
    }
    expect(seen.size).toBe(4)
    expect(ask(0)).toContain('偷偷摸摸')
    expect(ask(0)).toContain('測試區的標籤')
    expect(ask(1)).toContain('預設地點')
  })

  it('手動的位置：超過段數的不算；已經有圖又沒寫方向的留著；AI 漏掉的位置寫提示；沒有要畫的就只刪沒勾的', async () => {
    const ai = new FakeProvider({ byTask: { storyboard: [board(3), { text: JSON.stringify({ images: [{ after: 2, scene: '雨夜' }] }) }] } }), g = s4({ ai })
    const r = commit(g.game)
    g.img.illustrate(r.id, { count: 9, pov: 'first' })
    await g.img.idle()
    const before = await g.img.scenesOf(r.id)
    expect(before.map((x) => x.after)).toEqual([1, 2, 3])
    g.clock.t += 5
    const id = g.img.illustrate(r.id, { spots: [2, 3, 3, 0, 9], notes: { 2: '下雨', 3: '換鏡頭', 9: 'x' } })
    await g.img.idle()
    expect(job(g, id).notes.join()).toContain('3')
    const after = await g.img.scenesOf(r.id)
    expect(after.map((x) => [x.after, x.versions])).toEqual([[2, 2], [3, 1]])
    // 只留第 2 段：不問 AI、不畫，沒勾的直接刪
    g.img.illustrate(r.id, { spots: [2] })
    await g.img.idle()
    expect((await g.img.scenesOf(r.id)).map((x) => x.after)).toEqual([2])
    expect(ai.requestsFor('storyboard')).toHaveLength(2)
  })

  it('續寫：自動插圖開著時只畫續寫的那幾段；沒有續寫出新的段落就不畫', async () => {
    const g = s4({ ai: new FakeProvider(), settings: { auto: { scenes: 'all', count: 1 } } })
    const r = commit(g.game)
    await g.img.idle()
    expect(await g.img.continued(r.id, 9)).toBeNull()
    const id = await g.img.continued(r.id, 3)
    expect(g.img.job(id!)).toMatchObject({ kind: 'scenes', since: 3, manual: false })
    await g.img.idle()
    g.img.setSettings({ route: { general: 'main' }, auto: { scenes: 'off' } })
    expect(await g.img.continued(r.id, 3)).toBeNull()
  })

  it('分鏡裡的人不在了（資料問不到）：照畫其餘的，提示說沒有畫誰', async () => {
    const answers = S4_ANSWERS()
    const g = await withScene({ answers })
    delete answers['npc:npc_b']
    g.clock.t += 5
    const id = await g.img.redraw(g.key)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'done' })
    expect(job(g, id).notes.join()).toContain('沒有畫 npc_b')
  })

  it('OpenAI 圖片：登場的人有立繪就帶成參考圖（照位置的順序、不超過上限），說明接在最後', async () => {
    const openai: ImageSource = { name: 'main', provider: 'openai_image' }
    const text = JSON.stringify({ images: [{ after: 1, scene: 'S', characters: [{ id: 'npc_b', position: 'left', prompt: 'B' }, { id: 'player', prompt: 'P' }] }] })
    const seen: Array<{ positive: string; refs?: unknown[] }> = []
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: [{ text }] } }), sources: { main: openai } })
    g.img.hub.factories.openai_image = (source) => ({ source, caps: { ...FAKE_IMAGE_CAPS, promptMode: 'sentence' }, render: async (req: never) => { seen.push(req); return result() } }) as never
    g.img.portrait(NPC_B)
    await g.img.idle()
    g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    expect(seen.at(-1)!.refs).toEqual([{ key: (await g.img.current(g.img.portraitKey(NPC_B)))!.version }])
    expect(seen.at(-1)!.positive).toContain('in this order: left.')
  })

  it('MOSS 版面的寫法：插圖的正向是版面 JSON，items、負面照分鏡', async () => {
    const box = { x: [1, 30], y: [1, 30] }
    const text = JSON.stringify({ images: [{ after: 1, scene: 'S', negative: 'neg', items: [{ caption: '手', ...box }], characters: [{ id: 'npc_b', prompt: 'B', ...box }] }] })
    const g = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [{ text }] } }), settings: { writing: { main: 'moss' } } })
    expect(JSON.parse(g.sent('main').at(-1)!)).toMatchObject({ negative: 'neg', items: [{ label: 'character', ...box }, { label: 'object', caption: '手', ...box }] })
    const plain = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [{ text }] } }) })
    expect(plain.provider('main')!.requests.at(-1)!.req.negative).toContain('neg')
  })
})

describe('微調、進階、重畫（PROMPTS 10.6；0ek-E，D1、D2、A2、A3）', () => {
  it('微調：版本不是這一張的、不在了、服務不支援圖生圖：失敗並說原因', async () => {
    const g = s4(), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, g.img.tweak(key, 'other~1')).error).toBe(VERSION_MISSING)
    const gone = g.img.tweak(key, `${key}~5`)
    await g.img.idle()
    expect(job(g, gone).error).toBe(VERSION_MISSING)
    const h = s4({ caps: { img2img: false } })
    h.img.portrait(PC)
    await h.img.idle()
    const id = h.img.tweak(key, (await h.img.current(key))!.version, { preset: 'fix' })
    await h.img.idle()
    expect(job(h, id).error).toBe(NO_IMG2IMG)
  })

  it('微調：預設帶自己的一句、負面與強度；自己寫一句是 0.55；玩家給的強度優先；AI 開著時把要改的接在描述後重新預處理', async () => {
    const ai = new FakeProvider({ byTask: { image_prompt: [{ text: 'first' }, { text: 'second' }, { error: { kind: 'refusal', message: '不' } }, { error: { kind: 'refusal', message: '不' } }, { error: { kind: 'refusal', message: '不' } }] } })
    const g = s4({ ai }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    const v = (await g.img.current(key))!.version
    const last = () => g.provider('main')!.requests.at(-1)!.req
    g.clock.t += 5
    g.img.tweak(key, v, { preset: 'fix' })
    await g.img.idle()
    expect(last()).toMatchObject({ init: { key: v }, params: { strength: 0.3 } })
    expect(last().positive).toContain('detailed face')
    expect(last().negative).toContain('deformed')
    g.clock.t += 5
    g.img.tweak(key, v, { text: '換成笑臉', current: false })
    await g.img.idle()
    expect(last().params.strength).toBe(0.55)
    expect(last().positive).toContain('second')
    expect(JSON.stringify(ai.requestsFor('image_prompt')[1])).toContain('換成笑臉')
    g.clock.t += 5
    const bad = g.img.tweak(key, v, { text: '再改', strength: 0.9 })
    await g.img.idle()
    expect(job(g, bad).status).toBe('failed')
    g.img.setSettings({ route: { general: 'main' } })
    g.game.setAiSettings({ ...g.game.settings, ai: 0 })
    g.clock.t += 5
    g.img.tweak(key, v, { text: '再改', strength: 0.9 })
    await g.img.idle()
    expect(last()).toMatchObject({ params: { strength: 0.9 } })
    expect(last().positive).toContain('再改')
  })

  it('OpenAI 圖片的微調寫成改圖的指示；什麼都沒寫也有一句', async () => {
    const seen: string[] = []
    const g = s4({ sources: { main: { name: 'main', provider: 'openai_image' } }, settings: { route: { general: 'main' } } }), key = g.img.portraitKey(PC)
    g.img.hub.factories.openai_image = (source) => ({ source, caps: FAKE_IMAGE_CAPS, render: async (req: { positive: string }) => { seen.push(req.positive); return result() } }) as never
    g.img.portrait(PC)
    await g.img.idle()
    const v = (await g.img.current(key))!.version
    g.img.tweak(key, v, { text: '換成笑臉' })
    g.img.tweak(key, v)
    await g.img.idle()
    expect(seen.slice(1).map((x) => x.split('.')[0])).toEqual(['Edit this image: 換成笑臉', 'Redraw this image with small natural variations'])
  })

  it('進階：來歷照請求猜（遮罩、底圖）；成人的走成人路由；不認得的欄位不帶；沒有服務直接失敗', async () => {
    const g = s4(), key = g.img.portraitKey(PC)
    const init = await g.img.attach({ a: 1 }, { w: 8, h: 8, mime: 'image/png', bytes: 1 }), mask = await g.img.attach({ a: 2 }, { w: 8, h: 8, mime: 'image/png', bytes: 1 })
    expect(init.key).not.toBe(mask.key)
    const p = { w: 512, h: 512 }
    const ids = [
      g.img.studio(key, { positive: 'p', params: p, adult: false, init, mask }, { current: true, note: '遮罩' }),
      g.img.studio(key, { positive: 'p', params: p, adult: false, init, refs: [init, 5, { key: 3 }], chars: [null, { prompt: 'A', center: { x: 0, y: 1 } }, { prompt: 'B' }] } as never),
      g.img.studio(key, { positive: 5, adult: true, init: 'x' } as never),
    ]
    await g.img.idle()
    expect(ids.map((i) => job(g, i).status)).toEqual(['done', 'done', 'done'])
    const list = await g.img.versions(key)
    expect(list.map((v) => v.from)).toEqual(expect.arrayContaining(['inpaint', 'img2img', 'studio']))
    expect(list.find((v) => v.from === 'inpaint')).toMatchObject({ parent: init.key, note: '遮罩' })
    expect(g.provider('nsfw')!.requests.at(-1)!.req).toMatchObject({ adult: true, positive: '', params: { w: 1024, h: 1024 } })
    const none = s4({ sources: {} })
    expect(job(none, none.img.studio(key, { positive: 'p', params: p, adult: false })).error).toBe(NO_IMAGE_SERVICE)
  })

  it('底圖的檔不在了：服務讀到的是 null（由它自己回錯誤），引擎不卡住', async () => {
    const g = s4(), key = g.img.portraitKey(PC)
    let got: unknown = '沒叫'
    g.img.hub.factories.fake = ((source: ImageSource) => ({ source, caps: FAKE_IMAGE_CAPS, render: async (req: { init: { key: string } }, o: { load: (r: { key: string }) => Promise<unknown> }) => { got = await o.load(req.init); return result() } })) as never
    g.game.setImageSources({ main: MAIN })
    const id = g.img.studio(key, { positive: 'p', params: { w: 512, h: 512 }, adult: false, init: { key: '不在' } })
    await g.img.idle()
    expect([got, job(g, id).status]).toEqual([null, 'done'])
  })

  it('重畫：版本不在、插圖沒有分鏡、還在畫、紀錄不在，都直接失敗並說原因', async () => {
    const g = await withScene()
    expect(job(g, await g.img.redraw(g.key, `${g.key}~5`)).error).toBe(VERSION_MISSING)
    await g.img.upload(g.key, {}, { w: 1, h: 1, mime: 'x', bytes: 1, current: true })
    expect(job(g, await g.img.redraw(g.key)).error).toBe(SCENE_NO_PLAN)
    const old = (await g.img.versions(g.key)).find((v) => v.plan)!
    g.provider('main')!.push({ hang: true })
    const busy = await g.img.redraw(g.key, old.version, { current: false })
    expect(job(g, await g.img.redraw(g.key, old.version)).error).toBe(SCENE_BUSY)
    g.img.cancel(busy)
    g.game.undoSteps(1)
    expect(job(g, await g.img.redraw(g.key, old.version)).error).toBe(REPORT_MISSING)
  })

  it('重畫附件這類沒有人物也沒有紀錄的圖：用那一版的提示詞、不帶種子；不在的失敗', async () => {
    const g = s4(), key = 'run_a:bg:d:b:night'
    expect(job(g, await g.img.redraw(key)).error).toBe(VERSION_MISSING)
    g.img.studio(key, { positive: '夜景', params: { w: 512, h: 512, seed: 7 }, adult: false }, { current: true })
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.params.seed).toBe(7)
    g.clock.t += 5
    await g.img.redraw(key, undefined, { current: true })
    await g.img.idle()
    expect(g.provider('main')!.requests[1]!.req).toMatchObject({ positive: '夜景' })
    expect(g.provider('main')!.requests[1]!.req.params).not.toHaveProperty('seed')
  })

  it('重畫成人的立繪：照舊走成人路由；不設成目前', async () => {
    const g = s4(), key = g.img.portraitKey(PC)
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    g.clock.t += 5
    await g.img.redraw(key, undefined, { current: false })
    await g.img.idle()
    expect(g.sent('nsfw')).toHaveLength(2)
    expect((await g.img.versions(key)).map((v) => v.current)).toEqual([true, false])
  })
})

describe('重新分鏡與試跑（PROMPTS 10.7；0ek-E，D11）', () => {
  it('重新分鏡：不是插圖、版本不在、沒有分鏡、紀錄被回退、沒有服務、AI 失敗，都回原因', async () => {
    const no = { error: { kind: 'refusal' as const, message: '不' } }
    const g = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [board(1), no, no, no, no] } }) })
    expect(await g.img.replan(g.img.portraitKey(PC), 'x')).toEqual({ ok: false, reason: SCENE_NO_PLAN })
    expect(await g.img.replan(g.key, 'x', { version: `${g.key}~5` })).toEqual({ ok: false, reason: VERSION_MISSING })
    const bare = await g.img.upload(g.key, {}, { w: 1, h: 1, mime: 'x', bytes: 1 })
    expect(await g.img.replan(g.key, 'x', { version: bare })).toEqual({ ok: false, reason: SCENE_NO_PLAN })
    expect(await g.img.replan(g.key, 'x')).toMatchObject({ ok: false, reason: expect.stringMatching(/[\u4e00-\u9fff]{4}/) })
    g.game.setImageSources({})
    expect(await g.img.replan(g.key, 'x')).toMatchObject({ ok: false, reason: expect.stringContaining('生圖服務') })
    g.game.setImageSources({ main: MAIN })
    g.game.undoSteps(1)
    expect(await g.img.replan(g.key, 'x')).toEqual({ ok: false, reason: REPORT_MISSING })
  })

  it('重新分鏡成功：不送出，回新的分鏡；用進階送出時記得原本的位置與錨點', async () => {
    const g = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [board(1), { text: '{"scene": "雨夜"}' }] } }) })
    const n = g.sent().length
    const got = await g.img.replan(g.key, '換成雨夜')
    expect(got).toMatchObject({ ok: true, plan: { after: 1, scene: '雨夜' }, source: 'main' })
    expect(g.sent()).toHaveLength(n)
    if (!got.ok) return
    g.clock.t += 5
    g.img.studio(g.key, got.request, { plan: got.plan, current: true })
    g.img.studio(g.key, got.request, { plan: { ...got.plan, after: 9 }, rating: 'suggestive' })
    await g.img.idle()
    expect((await g.img.scenesOf(g.r.id))[0]).toMatchObject({ after: 1, stale: false, current: { from: 'studio' } })
  })

  it('試跑：立繪、微調、插圖都只組請求、不送出、不刪舊圖；失敗回原因', async () => {
    const g = await withScene({ ai: new FakeProvider({ byTask: { storyboard: [board(1), board(2), board(1)] } }) })
    g.img.portrait(PC)
    await g.img.idle()
    const n = g.sent().length, stored = (await g.store.list('')).length, key = g.img.portraitKey(PC), v = (await g.img.current(key))!.version
    expect(await g.img.preview({ kind: 'portrait', subject: PC, adult: true, description: '自己寫的' })).toMatchObject({ ok: true, items: [{ route: 'adult' }] })
    expect(await g.img.preview({ kind: 'tweak', key, version: v, preset: 'smile', text: '', strength: 0.2 })).toMatchObject({ ok: true, items: [{ request: { params: { strength: 0.2 } } }] })
    expect(await g.img.preview({ kind: 'tweak', key, version: '不在' })).toEqual({ ok: false, reason: VERSION_MISSING })
    expect(await g.img.preview({ kind: 'scenes', report: g.r.id, count: 2 })).toMatchObject({ ok: true, items: [{ plan: { after: 1 } }, { plan: { after: 2 } }] })
    const picked = await g.img.preview({ kind: 'scenes', report: g.r.id, spots: [1, 0], notes: { 1: '近一點' }, pov: 'first', manual: false })
    expect(picked).toMatchObject({ ok: true, items: [{ key: g.key }] })
    expect([g.sent().length, (await g.store.list('')).length]).toEqual([n, stored])
  })
})

describe('圖庫：身體變了、記住的描述、匯出匯入、清理（PROMPTS 10.6、10.9；0ek-E，F6、M1、M2；不變式 4439）', () => {
  it('身體變了要重畫嗎：沒有立繪、不是立繪、人不在了都不提醒；「先不管」之後再變才再提醒', async () => {
    const answers = S4_ANSWERS(), g = s4({ answers }), key = g.img.portraitKey(PC)
    expect([await g.img.stale('run_a:x:1'), await g.img.stale(key), await g.img.snooze('run_a:x:1'), await g.img.snooze(key)]).toEqual([false, false, false, false])
    g.img.portrait(PC)
    await g.img.idle()
    expect(await g.img.stale(key)).toBe(false)
    answers['player:pc']!.facts = [{ key: 'look.hair', value: 'white' }]
    expect(await g.img.stale(key)).toBe(true)
    expect([await g.img.snooze(key), await g.img.stale(key)]).toEqual([true, false])
    delete answers['player:pc']
    expect([await g.img.stale(key), await g.img.snooze(key)]).toEqual([false, false])
    expect(await g.img.describe(PC)).toMatchObject({ ok: false })
  })

  it('匯入：形狀不對、別的局的、已經有的略過；沒有目前的那一版時設成目前；不看內容', async () => {
    const a = s4(), key = a.img.portraitKey(PC)
    a.img.portrait(PC)
    await a.img.idle()
    const [one] = await a.img.exportImages()
    const b = s4()
    const meta = (o: Partial<ImageVersionMeta>) => ({ ...one!, meta: { ...one!.meta, ...o } })
    expect(await b.img.importImages('壞掉')).toEqual({ added: 0, skipped: 0 })
    expect(await b.img.importImages([null, 5, { meta: 5 }, meta({ key: 'run_a:x:1' }), meta({ version: 'x~1' }), meta({ time: Number.NaN }), meta({ bytes: 'x' as never }), { meta: one!.meta }])).toEqual({ added: 0, skipped: 8 })
    expect(await b.img.importImages([one], { run: 'run_z' })).toEqual({ added: 0, skipped: 1 })
    expect(await b.img.importImages([meta({ current: false }), meta({ version: `${key}~2000`, time: 2000 }), one])).toEqual({ added: 2, skipped: 1 })
    expect((await b.img.versions(key)).map((v) => v.current)).toEqual([true, false])
    expect([await b.img.countImages(), await b.img.countImages('run_z')]).toEqual([1, 0])
  })

  it('清掉不屬於任何一局的圖：現在這一局與給的都留；描述、附件一起算', async () => {
    const g = s4()
    g.img.portrait(PC)
    await g.img.idle()
    await g.img.remember(PC, '記住的')
    g.another('run_b')
    await g.img.attach({}, { w: 1, h: 1, mime: 'x', bytes: 1 })
    expect(await g.img.pruneRuns(['run_a'])).toBe(0)
    expect(await g.img.pruneRuns([])).toBe(2)
    expect((await g.store.list('')).map((m) => m.version.split(':')[0])).toEqual(['run_b'])
  })

  it('匯入到一半空間滿了：丟出錯誤，前面加好的留著、再匯入一次會接著加（略過已經有的）', async () => {
    const a = s4()
    a.img.portrait(PC)
    a.img.portrait(NPC_B)
    await a.img.idle()
    const ex = await a.img.exportImages(), store = new ShakyStore(), b = s4({ store })
    const put = store.put.bind(store)
    let n = 0
    store.put = async (k, d, m) => { if (n++ === 1) store.failPut = 1; return put(k, d, m) }
    await expect(b.img.importImages(ex)).rejects.toThrow('quota')
    expect(await b.img.importImages(ex)).toEqual({ added: 1, skipped: 1 })
  })
})

describe('自動觸發（PROMPTS 10.7；不變式 1411）', () => {
  it('第一次出現的人自動畫立繪；已經有立繪的、主角、關著時不畫', async () => {
    const g = s4({ settings: { auto: { portrait: true, scenes: 'off' } } })
    commit(g.game, { args: meetArgs('npc_c') })
    await g.img.idle()
    expect(g.img.jobs().map((j) => j.subject?.id)).toEqual(['npc_c'])
    commit(g.game, { args: meetArgs('npc_c') })
    await g.img.idle()
    expect(g.img.jobs()).toHaveLength(1)
    expect(await g.img.current(g.img.portraitKey(NPC_C))).not.toBeNull()
  })

  it('只有成人場景：一般的紀錄不畫，成人的整則走成人路由（所有角色都是成年人）', async () => {
    const g = s4({ ai: new FakeProvider(), settings: { auto: { portrait: false, scenes: 'adult', count: 1 } } })
    commit(g.game)
    await g.img.idle()
    expect(g.img.jobs()).toEqual([])
    commit(g.game, { action: 't.adult', adult: true })
    await g.img.idle()
    expect(g.img.jobs().every((j) => j.adult)).toBe(true)
    expect([g.sent('main').length, g.sent('nsfw').length > 0]).toEqual([0, true])
  })

  it('圖庫壞掉（查不到清單）：自動觸發不把整個遊戲弄壞，下一則照樣畫', async () => {
    const store = new ShakyStore(), g = s4({ ai: new FakeProvider(), store, settings: { auto: { scenes: 'all', count: 1 } } })
    const errors: unknown[] = []
    const onErr = (e: unknown): void => { errors.push(e) }
    process.on('unhandledRejection', onErr)
    store.failList = 1
    commit(g.game)
    await tick(5)
    await g.img.idle().catch(() => undefined)
    const r = commit(g.game, { action: 'test.other' })
    await g.img.idle()
    process.off('unhandledRejection', onErr)
    expect(errors).toEqual([])
    expect(await g.img.scenesOf(r.id)).toHaveLength(1)
  })
})

describe('人物資料（PROMPTS 10.8；不變式 1412、1416；所有角色都是成年人）', () => {
  it('好幾個功能的回答併成一張：照功能的名字排、同一個 key 先到的算數、描述與氣質接起來；壞的回答略過', () => {
    const got = mergeSubject(PC, [
      { from: 'z', facts: [{ key: 'look.hair', value: 'z' }], text: '第二段', allure: '冷' }, null, { from: 5, facts: [] }, { from: 'a', facts: '壞掉' },
      { from: 'a', facts: [{ key: 'look.hair', value: 'a1' }, { key: ' ', value: 'x' }, { key: 'x', value: 3 }], text: ' 第一段 ', allure: ' 甜 ', age: 30 }, { from: 'a', facts: [{ key: 'look.hair', value: 'a2' }], allure: ' ', name: ' 阿A ' },
    ] as never)
    expect(got).toMatchObject({ ok: true, sheet: { name: '阿A', age: 30, text: '第一段\n第二段', allure: '甜、冷', from: ['a', 'z'], facts: [{ key: 'look.hair', value: 'a1' }] } })
    if (got.ok) expect([subjectLine(got.sheet), subjectLine({ ...got.sheet, name: undefined } as never)]).toEqual(['阿A：a1', 'a1'])
  })

  it('功能的回答直接改了狀態、或自己丟錯：畫的時候停下寫原因，工作不會卡住、狀態不壞', async () => {
    let mode = ''
    const g = s4({ extra: [{ id: 'feat_bad', install(k) { k.hooks.on('image.subject', 'feat_bad', ({ state }) => { if (mode === '丟錯') throw new Error('功能壞了'); if (mode === '改狀態') (state as unknown as { zz: number }).zz = 1; return undefined }) } }] })
    const d = deferred()
    g.provider('main')
    const first = g.img.portrait(NPC_C)
    await g.img.idle()
    expect(job(g, first).status).toBe('done')
    g.provider('main')!.push({ wait: d.promise })
    g.img.setSettings({ route: { general: 'main' }, concurrency: 1 })
    const a = g.img.portrait(PC)
    await until(() => job(g, a).status === 'render')
    const b = g.img.portrait(NPC_B)
    mode = '丟錯'
    d.resolve()
    await g.img.idle()
    expect(job(g, b)).toMatchObject({ status: 'failed', errorKind: 'service' })
    expect(job(g, b).error).toContain('功能壞了')
    mode = '改狀態'
    expect(() => g.img.portrait(NPC_B)).toThrow('直接改了狀態')
  })

  it('給玩家看的地名（報告帶的）優先當分鏡的地點', async () => {
    const ai = board1(), g = s4({ ai })
    const r = commit(g.game)
    g.game.state.reports = g.game.state.reports.map((x) => (x.id === r.id ? { ...x, location: { ...x.location, label: ['霓虹區', '巷口'] } } : x))
    g.img.illustrate(r.id)
    await g.img.idle()
    expect(JSON.stringify(ai.requestsFor('storyboard')[0]!.messages)).toContain('地點：霓虹區・巷口')
  })
})
