// dev/work/M7-engine-followups-3.md 第二部分的外殼兩項：第 3 項立繪的「先不管」（GameImages.snooze；dev/work/M7-small-al-p.md 第二節）、
// 第 6 項正文的硬規則試到最後沒過（M7-plan 9.28 EP (c)：照樣重試，最後一次的原文存成正文、標「沒過格式檢查」）。不變式 1994、2000、2001。
// 規格：dev/adr/0033 第三、六節；AI_TASKS 4.1 節「正文的硬規則」；DATA 16 節（ImageVersionMeta）。
// 跑法：npx vitest run tests/shell/M7-engine-followups-3.test.ts

import { describe, expect, it } from 'vitest'
import type { AiRequest, Feature, ImageSource, ImageSubjectPart } from '../../src'
import { DEFAULT_IMAGE_PROMPTS, Game, MemoryImageStore, UNCHECKED_NUMBERS, UNCHECKED_STATUS_BAR, fakeImageFactory, proseUnchecked } from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { inputOf } from '../../src/shell/ai/fakeProvider'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeGame } from '../../src/testkit'

// =================================================================================================================================
// 第 3 項：先不管
// =================================================================================================================================
type Answer = Omit<ImageSubjectPart, 'from'>
function subjectFeature(table: Record<string, Answer>): Feature {
  return {
    id: 'feat_look',
    install(k) {
      k.hooks.on('image.subject', 'feat_look', ({ subject }) => {
        const a = table[`${subject.kind}:${subject.id}`]
        return a ? { from: 'feat_look', ...clone(a) } : undefined
      })
    },
  }
}
const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }

function imageSetup() {
  const table: Record<string, Answer> = { 'player:pc': { name: '主角', age: 25, facts: [{ key: 'look.hair', value: 'pink' }] } }
  const factory = fakeImageFactory({})
  const store = new MemoryImageStore()
  const game = new Game({
    features: [subjectFeature(table)], strict: true, ai: { ai: 0 }, fakeProvider: null,
    imageProviders: { fake: factory }, imageSources: { main: MAIN }, imageStore: store, imageSettings: { route: { general: 'main', adult: 'main' } },
    imagePrompts: DEFAULT_IMAGE_PROMPTS,
  })
  game.newGame({ seed: TEST_SEED })
  return { game, img: game.images, store, table }
}
const PC = { kind: 'player', id: 'pc' }

describe('不變式 1994：立繪的「先不管」：記下現在的指紋，指紋沒再變之前不提醒；身體再變照舊提醒；重畫的新一版沒有記號', () => {
  it('變了提醒 → 先不管 → 不提醒；再變一次又提醒；改回先不管那時的又不提醒；重畫之後比新的一版', async () => {
    const { img, table } = imageSetup()
    img.portrait(PC)
    await img.idle()
    const key = img.portraitKey(PC)
    expect(await img.stale(key)).toBe(false)
    table['player:pc']!.facts[0]!.value = 'black'
    expect(await img.stale(key)).toBe(true)
    expect(await img.snooze(key)).toBe(true)
    expect(await img.stale(key)).toBe(false)
    expect((await img.versions(key)).find((v) => v.current)!.snoozed).toBeTypeOf('string')
    table['player:pc']!.facts[0]!.value = 'white'
    expect(await img.stale(key)).toBe(true)
    table['player:pc']!.facts[0]!.value = 'black'
    expect(await img.stale(key)).toBe(false)
    // 改回畫的時候的樣子也不提醒（指紋等於 sheet）
    table['player:pc']!.facts[0]!.value = 'pink'
    expect(await img.stale(key)).toBe(false)
    // 重畫並換成目前的那一版：新的一版沒有 snoozed，照新的 sheet 比；換回舊的那一版，它的記號還在
    table['player:pc']!.facts[0]!.value = 'white'
    const old = (await img.versions(key)).find((v) => v.current)!
    img.portrait(PC, { current: true })
    await img.idle()
    const cur = (await img.versions(key)).find((v) => v.current)!
    expect(cur.version).not.toBe(old.version)
    expect(cur.snoozed).toBeUndefined()
    expect(await img.stale(key)).toBe(false)
    table['player:pc']!.facts[0]!.value = 'black'
    expect(await img.stale(key)).toBe(true)
    expect(await img.setCurrent(key, old.version)).toBe(true)
    expect(await img.stale(key)).toBe(false)
  })

  it('沒有可以記的回 false：沒畫過、插圖的鍵、人物答不出來', async () => {
    const { img, table, game } = imageSetup()
    const key = img.portraitKey(PC)
    expect(await img.snooze(key)).toBe(false)
    expect(await img.snooze(`${game.state.run}:r:r1@abc#1`)).toBe(false)
    img.portrait(PC)
    await img.idle()
    delete table['player:pc']
    expect(await img.snooze(key)).toBe(false)
  })
})

// =================================================================================================================================
// 第 6 項：正文的硬規則試到最後沒過
// =================================================================================================================================
const narrateWith = (text: string) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>` }
}
const NUMBERS_A = '他擲出 17，你受到 12 點傷害，踉蹌退到牆邊。'
const NUMBERS_B = '你擲出 3，造成 40 傷害，對方倒在霓虹燈下。'
const BAR = '# 狀態\n感載 30/52。你靠在牆上喘氣。'
const GOOD = '雨停了，你靠在牆上喘氣，霓虹燈在水窪裡一閃一閃。'
const free = { kind: 'free', text: '我把他推開' }
const reportOf = (g: ReturnType<typeof makeGame>['game'], id: string) => g.state.reports.find((r) => r.id === id)!

describe('不變式 2000：硬規則（H4、H10）試到最後都沒過：最後一次的原文存成正文，標「沒過格式檢查」；最後一次是空的照舊沒寫成', () => {
  it('兩次都寫了數字：第二次的原文存進報告，narration.unchecked 是白話的原因；這一步 done、記號 unchecked；重試時帶著上一次的錯', async () => {
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [narrateWith(NUMBERS_A), narrateWith(NUMBERS_B)] } } })
    const r = await game.act(free)
    expect(r.status).toBe('applied')
    await game.textIdle()
    expect(r.run.textStatus).toBe('done')
    const step = r.run.step('text')
    expect(step.status).toBe('done')
    expect(step.marks).toEqual(['unchecked'])
    expect(step.attempts!.map((a) => a.error?.details[0]?.slice(0, 2))).toEqual(['H4', 'H4'])
    const rep = reportOf(game, r.reports[0]!.id)
    expect(rep.narration?.text).toBe(NUMBERS_B)
    expect(rep.narration?.unchecked).toEqual([UNCHECKED_NUMBERS])
    expect(game.textMissing(rep.id)).toBe(false)
    expect(game.textInfo(rep.id)).toMatchObject({ status: 'written' })
    expect(fake!.requestsFor('narrate')).toHaveLength(2)
  })

  it('標題與狀態欄（H10）也一樣；兩條都犯就兩句', () => {
    expect(proseUnchecked(BAR)).toEqual([UNCHECKED_STATUS_BAR])
    expect(proseUnchecked(`${BAR}${NUMBERS_A}`)).toEqual([UNCHECKED_STATUS_BAR, UNCHECKED_NUMBERS])
    expect(proseUnchecked(GOOD)).toEqual([])
  })

  it('最後一次是空的：沒有可以照用的原文，照舊沒寫成（可以重寫）', async () => {
    const { game } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [narrateWith(BAR), { text: '\n<covered>1</covered>' }] } } })
    const r = await game.act(free)
    await game.textIdle()
    expect(r.run.textStatus).toBe('failed')
    expect(reportOf(game, r.reports[0]!.id).narration?.text).toBeUndefined()
    expect(game.textMissing(r.reports[0]!.id)).toBe(true)
  })

  it('第一次沒過、第二次過了：照第二次的，沒有記號', async () => {
    const { game } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [narrateWith(NUMBERS_A), narrateWith(GOOD)] } } })
    const r = await game.act(free)
    await game.textIdle()
    const rep = reportOf(game, r.reports[0]!.id)
    expect(rep.narration?.text).toBe(GOOD)
    expect(rep.narration?.unchecked).toBeUndefined()
  })
})

describe('不變式 2001：重寫過了就拿掉記號；存讀檔照帶', () => {
  it('沒過的那一則重寫成過的：narration.unchecked 拿掉；重寫的請求帶「上一次的正文沒過格式檢查」', async () => {
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [narrateWith(NUMBERS_A), narrateWith(GOOD)] } } })
    const r = await game.act(free)
    await game.textIdle()
    const id = r.reports[0]!.id
    expect(reportOf(game, id).narration?.unchecked).toEqual([UNCHECKED_NUMBERS])
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(GOOD)
    expect(reportOf(game, id).narration?.unchecked).toBeUndefined()
    expect(JSON.stringify(fake!.requestsFor('narrate')[1]!.messages)).toContain('上一次的正文沒過格式檢查')
  })

  it('narration 變更：unchecked 要跟著 text、要是文字陣列', () => {
    const { game } = makeGame()
    const r = game.commit({ kind: 'action', action: 'toy.x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '。' } })[0]!
    const apply = (c: Record<string, unknown>) => () => game.k.changes.applyAll(game.state, [{ op: 'narration', report: r.id, ...c } as never])
    expect(apply({ unchecked: ['x'] })).toThrow()
    expect(apply({ text: '一段。', unchecked: [1] })).toThrow()
    apply({ text: '一段。', unchecked: [UNCHECKED_NUMBERS] })()
    expect(reportOf(game, r.id).narration).toMatchObject({ text: '一段。', unchecked: [UNCHECKED_NUMBERS] })
    apply({ text: '另一段。' })()
    expect(reportOf(game, r.id).narration?.unchecked).toBeUndefined()
  })
})
