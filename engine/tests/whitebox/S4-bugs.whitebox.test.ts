// 白箱 S4（dev/work/long-run-2026-12-23.md 第二節）：生圖測出來的錯的重現。編號對 dev/reports/whitebox/S4.md。
// 這 17 個錯修好了（工單 0lv，dev/work/fix-2026-12-23.md）：每一條是迴歸測試。前提（不該因為別的原因失敗的部分）寫在同一組。
// 全部用假的生圖服務與假的文字服務商，不送真的請求。
// 跑法：npx vitest run tests/whitebox/S4-bugs.whitebox.test.ts

import { describe, expect, it } from 'vitest'
import { FakeProvider, REWOUND_REASON } from '../../src'
import { archiveEntryOf } from '../../src/core/state/archive'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { NPC_B, NPC_C, OTHER, PC, ShakyStore, board, commit, deferred, job, meetArgs, s4, tick, until } from './S4-helper'

const many = (n: number, e: FakeReply): FakeReply[] => Array.from({ length: n }, () => e)

describe('S4-1：存圖失敗（空間滿了）時，原本的那張也不再是目前的（PROMPTS 10.6「其中一版是目前」、10.9；不變式 3311「生圖失敗時舊圖還在」）', () => {
  it('前提：重畫立繪時圖庫說空間滿了：這一張失敗、說原因，舊的那一版還在圖庫裡', async () => {
    const store = new ShakyStore(), g = s4({ store }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    store.failPut = 1
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id)).toMatchObject({ status: 'failed', errorKind: 'service' })
    expect(job(g, id).error).toContain('存圖失敗')
    expect(await g.img.versions(key)).toHaveLength(1)
  })

  it('S4-1a 重畫立繪存不進去：舊的那一版還是目前的（現在立繪整個不見）', async () => {
    const store = new ShakyStore(), g = s4({ store }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    const old = (await g.img.current(key))!.version
    g.clock.t += 5
    store.failPut = 1
    g.img.portrait(PC)
    await g.img.idle()
    expect((await g.img.current(key))?.version).toBe(old)
  })

  it('S4-1b 重畫插圖存不進去：那張插圖還是目前的，匯出存檔時照樣帶得走', async () => {
    const store = new ShakyStore(), g = s4({ store, ai: new FakeProvider({ byTask: { storyboard: [board(1)] } }) })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const key = (await g.img.scenesOf(r.id))[0]!.key
    g.clock.t += 5
    store.failPut = 1
    await g.img.redraw(key)
    await g.img.idle()
    expect((await g.img.exportImages()).map((x) => x.meta.key)).toEqual([key])
  })

  it('S4-1c 上傳的圖存不進去：原本的立繪還是目前的', async () => {
    const store = new ShakyStore(), g = s4({ store }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    store.failPut = 1
    await g.img.upload(key, {}, { w: 512, h: 512, mime: 'image/png', bytes: 10, current: true }).catch(() => undefined)
    expect(await g.img.current(key)).not.toBeNull()
  })
})

describe('S4-2：等空位的時候換了生圖服務，還是送到舊的那一個（queue.ts:729 的說明「服務照路由再拿一次（來源可能在等的時候換了）」；0kh「重試用最新的設定」）', () => {
  /** A 在「main」畫到一半（不放行），B 在等同一個服務。 */
  async function stuck() {
    const d = deferred(), g = s4({ script: [{ wait: d.promise }] })
    const a = g.img.portrait(PC), b = g.img.portrait(NPC_B)
    await until(() => job(g, a).status === 'render' && job(g, b).status === 'waiting')
    return { g, d, a, b }
  }

  it('前提：還在排隊（沒開始等空位）的，換了服務之後送到新的', async () => {
    const d = deferred(), g = s4({ script: [{ wait: d.promise }], settings: { concurrency: 1 } })
    const a = g.img.portrait(PC), b = g.img.portrait(NPC_B)
    await until(() => job(g, a).status === 'render')
    expect(job(g, b).status).toBe('queued')
    g.img.setSettings({ route: { general: 'other' }, concurrency: 1 })
    d.resolve()
    await g.img.idle()
    expect(job(g, b).status).toBe('done')
    expect([g.sent('main').length, g.sent('other').length]).toEqual([1, 1])
  })

  it('前提：斷線之後在等重試的，換了服務之後送到新的', async () => {
    const d = deferred()
    const g = s4({ script: [{ error: { kind: 'network' } }], holdSleep: () => d.promise })
    const id = g.img.portrait(PC)
    await until(() => job(g, id).tries === 1)
    g.img.setSettings({ route: { general: 'other' } })
    // 假工廠的劇本每個來源各一份：新的來源第一次也會斷一次，再試就成功
    d.resolve()
    await g.img.idle()
    expect(job(g, id).status).toBe('done')
    expect(g.sent('main')).toHaveLength(1)
    expect((await g.img.current(g.img.portraitKey(PC)))!.source).toBe('other')
  })

  it('S4-2a 前一張畫完之後，等著的那一張送到新選的服務', async () => {
    const { g, d, b } = await stuck()
    g.img.setSettings({ route: { general: 'other' } })
    d.resolve()
    await g.img.idle()
    expect(job(g, b).status).toBe('done')
    expect(g.sent('main')).toHaveLength(1)
  })

  it('S4-2b 把那個來源整個刪掉（不想再用它）：等著的那一張不再送給它', async () => {
    const { g, d } = await stuck()
    g.game.setImageSources({ other: OTHER })
    g.img.setSettings({ route: {} })
    d.resolve()
    await g.img.idle()
    expect(g.sent('main')).toHaveLength(1)
  })

  it('S4-2c 舊的服務卡住不回時換到另一個：等著的那一張不用等舊的', async () => {
    const { g, d, b } = await stuck()
    // 假工廠的劇本每個來源各一份：新的來源不能也照抄「卡住」那一筆
    g.img.hub.get('other')
    g.provider('other')!['script'].length = 0
    try {
      g.img.setSettings({ route: { general: 'other' } })
      await tick(20)
      expect(job(g, b).status).toBe('done')
    } finally {
      d.resolve()
      await g.img.idle()
    }
  })
})

describe('S4-3：「每個服務同時幾張」調大之後，已經在等空位的不會接著送（GameImages.setSettings「並行上限變大時，等著的接著送」；PROMPTS 10.5 perSource）', () => {
  it('前提：一開始就設 2 張，兩張同時畫；整個佇列的上限調大時，排隊的會接著送', async () => {
    const d = deferred(), g = s4({ caps: { maxConcurrent: 2 }, settings: { perSource: 2, concurrency: 1 }, script: [{ wait: d.promise }, { wait: d.promise }] })
    const a = g.img.portrait(PC), b = g.img.portrait(NPC_B)
    await until(() => job(g, a).status === 'render')
    expect(job(g, b).status).toBe('queued')
    g.img.setSettings({ route: { general: 'main' }, perSource: 2, concurrency: 2 })
    await until(() => job(g, b).status === 'render')
    d.resolve()
    await g.img.idle()
  })

  it('S4-3 等空位的時候把每個服務的張數從 1 調成 2：等著的那一張馬上送', async () => {
    const d = deferred(), g = s4({ caps: { maxConcurrent: 2 }, script: [{ wait: d.promise }] })
    g.img.portrait(PC)
    const b = g.img.portrait(NPC_B)
    try {
      await until(() => job(g, b).status === 'waiting')
      g.img.setSettings({ route: { general: 'main' }, perSource: 2 })
      await tick(20)
      expect(job(g, b).status).toBe('done')
    } finally {
      d.resolve()
      await g.img.idle()
    }
  })
})

describe('S4-4：分鏡進行中換局或回退，用掉的 token 記到同一個 id 的別的紀錄（PROMPTS 10.9「分鏡記進那一則紀錄的用量」；dev/adr/0088「換過局的不記」）', () => {
  /** 分鏡第一次回壞格式（有用量），第二次還沒回來。 */
  async function halfway() {
    const ai = new FakeProvider({ byTask: { storyboard: [{ text: '我沒有寫 JSON' }, { hang: true }] } }), g = s4({ ai })
    const r = commit(g.game)
    const id = g.img.illustrate(r.id)
    await until(() => ai.requestsFor('storyboard').length === 2)
    return { g, r, id }
  }
  const usageOf = (g: ReturnType<typeof s4>, id: string) => g.game.state.reports.find((x) => x.id === id)?.narration?.usage

  it('前提：沒有換局，取消之後用掉的 token 記在那一則', async () => {
    const { g, r, id } = await halfway()
    expect(g.img.cancel(id)).toBe(true)
    await tick(20)
    expect(usageOf(g, r.id)?.output).toBeGreaterThan(0)
  })

  it('S4-4a 分鏡進行中開新局：新的一局同一個 id 的紀錄不該多出用量', async () => {
    const { g, r } = await halfway()
    g.another('run_b')
    const r2 = commit(g.game)
    expect(r2.id).toBe(r.id)
    await tick(20)
    expect(usageOf(g, r2.id)).toBeUndefined()
  })

  it('S4-4b 分鏡進行中回退、再做別的事：新的那一則不該多出用量', async () => {
    const { g, r } = await halfway()
    expect(g.game.undoSteps(1)).toBe(true)
    const r2 = commit(g.game, { action: 'test.other' })
    expect(r2.id).toBe(r.id)
    await tick(20)
    expect(usageOf(g, r2.id)).toBeUndefined()
  })
})

describe('S4-5：自動插圖記著「畫過了」的記號沒有分局，也不會因為取消而清掉（PROMPTS 10.7「這一則已經有插圖或在畫的不排」）', () => {
  const auto = { auto: { scenes: 'all', count: 1 } }

  it('前提：自動插圖開著，每一則有正文的新紀錄都畫', async () => {
    const g = s4({ ai: new FakeProvider(), settings: auto })
    const a = commit(g.game), b = commit(g.game, { action: 'test.other' })
    await g.img.idle()
    expect([(await g.img.scenesOf(a.id)).length, (await g.img.scenesOf(b.id)).length]).toEqual([1, 1])
  })

  it('S4-5a 畫過一則之後開新局，新的一局第一則長得一樣（同樣的時間與行動）：照樣要自動畫', async () => {
    const g = s4({ ai: new FakeProvider(), settings: auto })
    commit(g.game)
    await g.img.idle()
    g.another('run_b')
    const r = commit(g.game)
    await g.img.idle()
    expect(await g.img.scenesOf(r.id)).toHaveLength(1)
  })

  it('S4-5b 自動插圖畫到一半回退（那一張被取消），再做同一步：沒有圖也沒有在畫，要再畫', async () => {
    const g = s4({ ai: new FakeProvider(), settings: auto, script: [{ hang: true }] })
    const r = commit(g.game)
    await until(() => g.img.jobs().some((j) => j.kind === 'scene' && j.status === 'render'))
    g.game.undoSteps(1)
    expect(g.img.jobs().find((j) => j.kind === 'scene')).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
    const again = commit(g.game)
    expect(again.id).toBe(r.id)
    await g.img.idle()
    expect(await g.img.scenesOf(again.id)).toHaveLength(1)
  })
})

describe('S4-6：剛存進去、沒設成目前的那一版，存完馬上被修剪掉（PROMPTS 10.6「超過時刪最舊的」、10.9「從最舊的開始刪」）', () => {
  const info = { w: 512, h: 512, mime: 'image/png', bytes: 1024 * 1024 }

  it('前提：還有空位時，上傳當底圖的那一版留著，不搶目前的', async () => {
    const g = s4(), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    const v = await g.img.upload(key, { up: 1 }, info)
    expect((await g.img.image(v))?.data).toEqual({ up: 1 })
    expect((await g.img.current(key))!.version).not.toBe(v)
  })

  it('S4-6a 「最多留幾版」設成 1：進階裡上傳一張當起點，回來的那一版要拿得到', async () => {
    const g = s4({ settings: { maxVersions: 1 } }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    const v = await g.img.upload(key, { up: 1 }, info)
    expect(await g.img.image(v)).not.toBeNull()
  })

  it('S4-6b 圖庫被各張目前的圖塞滿：上傳回來的那一版不能是已經刪掉的（留著，或丟出原因）', async () => {
    const g = s4({ settings: { storageMB: 50 } })
    await g.img.upload(g.img.portraitKey(NPC_B), {}, { ...info, bytes: 50 * 1024 * 1024 })
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    const got = await g.img.upload(g.img.portraitKey(PC), { up: 1 }, info).then(async (v) => ((await g.img.image(v)) ? '留著' : '不見了'), () => '說了原因')
    expect(got).not.toBe('不見了')
  })
})

describe('S4-7：把思考寫在回應本文裡的模型（和 S2-5、S2-6 同一類）', () => {
  it('前提：沒有思考的回覆照樣送', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: [{ text: '1girl, pink hair' }] } }) })
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.sent('main')[0]).toContain('1girl, pink hair')
  })

  it('S4-7a 預處理的回覆前面帶 <think>…</think>：思考不該送進生圖服務的提示詞', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: [{ text: '<think>The user wants tags, let me see</think>\n1girl, pink hair' }] } }) })
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.sent('main')).toHaveLength(1)
    expect(g.sent('main')[0]).not.toContain('think')
  })

  it('S4-7b 預處理只回了一半的思考（到了輸出上限）：算沒有結果，不拿思考去畫（要花錢）', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: many(4, { text: '<think>The user wants tags' }) } }) })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id).status).toBe('failed')
  })

  it('S4-7c 分鏡的思考裡有大括號：後面的 JSON 照樣讀得到', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: many(4, { text: `<think>maybe {after: 1}?</think>${board(1).text}` }) } }) })
    const id = g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    expect(job(g, id).status).toBe('done')
  })
})

describe('S4-8：回退之後，那則紀錄的微調與進階送出還在排、還會送出去（PROMPTS 10.5「回退的紀錄：插圖工作的那份報告不在了，就取消」）', () => {
  /** 一則紀錄有一張插圖；另一張立繪佔著位置，之後排的都還沒送。 */
  async function pending(add: (g: ReturnType<typeof s4>, key: string, version: string) => string | Promise<string>) {
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: [board(1)] } }) })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const sc = (await g.img.scenesOf(r.id))[0]!
    const d = deferred()
    g.provider('main')!.push({ wait: d.promise })
    g.img.portrait(PC)
    await until(() => g.img.jobs().some((j) => j.kind === 'portrait' && j.status === 'render'))
    const id = await add(g, sc.key, sc.current!.version)
    g.game.undoSteps(1)
    const after = { ...job(g, id) }
    d.resolve()
    await g.img.idle()
    return after
  }

  it('前提：重畫的那一張在回退時取消', async () => {
    expect(await pending((g, key) => g.img.redraw(key))).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
  })

  it('S4-8a 微調也取消', async () => {
    expect(await pending((g, key, version) => g.img.tweak(key, version, { text: '換成笑臉' }))).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
  })

  it('S4-8b 進階送出也取消', async () => {
    expect(await pending((g, key) => g.img.studio(key, { positive: 'p', params: { w: 512, h: 512 }, adult: false }))).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
  })

  it('S4-8c 已經因為回退取消的那一張按重試：再說一次紀錄被回退了，不送出、不花錢', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: [board(1)] } }), script: [{ hang: true }] })
    g.img.illustrate(commit(g.game).id)
    await until(() => g.img.jobs().some((j) => j.kind === 'scene' && j.status === 'render'))
    g.game.undoSteps(1)
    const id = g.img.jobs().find((j) => j.kind === 'scene')!.id
    expect(job(g, id)).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
    g.img.retry(id)
    await g.img.idle()
    expect(g.sent()).toHaveLength(1)
  })
})

describe('S4-9：按「全部暫停」時，後面排隊的先被叫起來送出請求再中斷（PROMPTS 10.5「暫停與繼續（單張或全部）」）', () => {
  it('前提：全部暫停之後，每一張都是暫停', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: many(4, { hang: true }) } }) })
    for (const d of ['一', '二', '三', '四']) g.img.portrait(PC, { description: d })
    await tick(5)
    expect(g.img.pauseAll()).toBe(4)
    expect(g.img.jobs().map((j) => j.status)).toEqual(['paused', 'paused', 'paused', 'paused'])
  })

  it('S4-9 四張裡兩張在預處理：全部暫停之後，不該再送出新的預處理請求', async () => {
    const ai = new FakeProvider({ byTask: { image_prompt: many(4, { hang: true }) } }), g = s4({ ai })
    for (const d of ['一', '二', '三', '四']) g.img.portrait(PC, { description: d })
    await until(() => ai.requestsFor('image_prompt').length === 2)
    g.img.pauseAll()
    await tick(20)
    expect(ai.requestsFor('image_prompt')).toHaveLength(2)
  })
})

describe('S4-10～S4-17：影響低的幾個', () => {
  it('S4-10 圖正在存進圖庫時按取消：工作寫取消，舊的插圖要留著（不變式 3311「取消時舊圖還在」）', async () => {
    const store = new ShakyStore(), g = s4({ store, ai: new FakeProvider({ byTask: { storyboard: [board(1), board(1)] } }) })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const old = (await g.img.scenesOf(r.id)).map((x) => x.key)
    const d = deferred()
    store.holdPut = d.promise
    g.clock.t += 5
    g.img.illustrate(r.id)
    await until(() => g.img.jobs().some((j) => j.kind === 'scene' && j.status === 'render'))
    await tick(5)
    const c = g.img.jobs().find((j) => j.kind === 'scene' && j.status === 'render')!
    expect(g.img.cancel(c.id)).toBe(true)
    d.resolve()
    await tick(10)
    expect(job(g, c.id).status).toBe('canceled')
    expect((await g.img.scenesOf(r.id)).map((x) => x.key)).toEqual(expect.arrayContaining(old))
  })

  it('S4-11 圖存好了、修剪舊版時出錯：這一張已經是目前的，不該寫成失敗（重試會再花一次錢）', async () => {
    const store = new ShakyStore(), g = s4({ store, settings: { maxVersions: 1 } }), key = g.img.portraitKey(PC)
    g.img.portrait(PC)
    await g.img.idle()
    g.clock.t += 5
    store.failRemove = 1
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect((await g.img.current(key))!.time).toBe(1_005)
    expect(job(g, id).status).toBe('done')
  })

  it('S4-12 同一張立繪的兩張幾乎同時存（兩個服務各畫一張）：只有一版是目前的（PROMPTS 10.6）', async () => {
    const store = new ShakyStore(), save = deferred(), second = deferred(), g = s4({ store }), key = g.img.portraitKey(PC)
    g.img.hub.get('nsfw')
    g.provider('nsfw')!.push({ wait: second.promise })
    g.img.portrait(PC)
    g.img.portrait(PC, { adult: true })
    store.holdPut = save.promise
    await until(() => g.sent().length === 2)
    await tick(5)
    // 第一張還在存的時候，第二張畫好了
    g.clock.t += 5
    second.resolve()
    await tick(5)
    save.resolve()
    await g.img.idle()
    expect((await g.img.versions(key)).map((v) => v.time)).toEqual([1_000, 1_005])
    expect((await g.img.versions(key)).filter((v) => v.current)).toHaveLength(1)
  })

  it('S4-13 自動立繪：一般的路由指到接不上的來源、成人的路由接得上：默默不排，不留失敗的工作（PROMPTS 10.7）', async () => {
    const g = s4({ settings: { route: { general: 'gone', adult: 'nsfw' }, auto: { portrait: true } } })
    commit(g.game, { args: meetArgs('npc_c') })
    await g.img.idle()
    expect(g.img.jobs()).toEqual([])
  })

  it('S4-14 服務有最短間隔時，被叫起來等間隔的那一張取消了：再後面的那一張要接著送', async () => {
    let hold: Promise<void> | undefined
    const d = deferred(), never = deferred()
    const g = s4({ caps: { minIntervalMs: 50 }, settings: { concurrency: 3 }, script: [{ wait: d.promise }], holdSleep: () => hold })
    g.img.portrait(PC)
    const b = g.img.portrait(NPC_B), c = g.img.portrait(NPC_C)
    await until(() => job(g, b).status === 'waiting' && job(g, c).status === 'waiting')
    hold = never.promise
    d.resolve()
    await tick(5)
    hold = undefined
    g.img.cancel(b)
    await tick(20)
    const got = job(g, c).status
    g.img.cancel(c)
    expect(got).toBe('done')
  })

  it('S4-15 瀏覽器裡存的佇列壞掉（請求不是一個請求）：繼續之後要失敗或丟掉，不能一直「等空位」佔著名額', async () => {
    const g = s4(), errors: unknown[] = []
    const catchIt = (e: unknown): void => { errors.push(e) }
    process.on('unhandledRejection', catchIt)
    try {
      g.img.restore({ v: 1, seq: 3, jobs: [{ id: 'j1', kind: 'portrait', status: 'queued', run: 'run_a', route: 'general', from: 'generate', key: g.img.portraitKey(PC), subject: PC, request: '壞掉了', confirmed: true }] })
      g.img.resumeAll()
      await tick(20)
    } finally {
      process.off('unhandledRejection', catchIt)
    }
    expect(errors).toEqual([])
    expect(g.img.jobs().filter((j) => j.status === 'waiting')).toEqual([])
  })

  it('S4-16 自動插圖還在查圖庫時讀了另一局：不該對那一局同一個 id 的紀錄重畫、換掉它原本的圖', async () => {
    const store = new ShakyStore(), g = s4({ ai: new FakeProvider(), store })
    g.another('run_b')
    const rb = commit(g.game)
    g.img.illustrate(rb.id)
    await g.img.idle()
    const saved = g.game.save(), before = (await g.img.scenesOf(rb.id)).map((x) => x.current?.version)
    g.another('run_a')
    g.img.setSettings({ route: { general: 'main' }, auto: { scenes: 'all', count: 1 } })
    const d = deferred()
    store.holdList = d.promise
    const ra = commit(g.game)
    expect(ra.id).toBe(rb.id)
    expect(g.game.load(saved)).toBeNull()
    store.holdList = null
    g.clock.t += 5
    d.resolve()
    await g.img.idle()
    expect((await g.img.scenesOf(rb.id)).map((x) => x.current?.version)).toEqual(before)
  })

  it('S4-17 重新開頁面之後按「全部繼續」：前面幾張回到「等你確認」，後面排隊的要接著送（PROMPTS 10.5）', async () => {
    const g = s4({ settings: { review: true, concurrency: 1 } })
    const a = g.img.portrait(PC)
    await until(() => job(g, a).status === 'review')
    const b = g.img.portrait(NPC_B, { review: false })
    g.img.pauseAll()
    const saved = JSON.parse(JSON.stringify(g.img.snapshot())) as unknown
    const h = s4({ settings: { review: true, concurrency: 1 } })
    h.img.restore(saved)
    expect(h.img.resumeAll()).toBe(2)
    await tick(20)
    expect(job(h, a).status).toBe('review')
    const got = job(h, b).status
    // 收尾：任何一個動作都會讓它接著走
    h.img.queue.kick()
    await h.img.idle()
    expect(job(h, b).status).toBe('done')
    expect(got).toBe('done')
  })
})

describe('不變式 4455～4457（工單 0lv）：不多花錢、不丟圖', () => {
  it('不變式 4455：生圖逾時不自動重送，讓出名額、寫得出原因，可以手動重試', async () => {
    const g = s4({ script: [{ error: { kind: 'timeout', message: '等了 5 分鐘' } }] })
    const a = g.img.portrait(PC), b = g.img.portrait(NPC_B)
    await g.img.idle()
    expect(job(g, a)).toMatchObject({ status: 'failed', errorKind: 'timeout', error: '等了 5 分鐘', tries: 0 })
    expect(job(g, b).status).toBe('done')
    expect(g.sent('main')).toHaveLength(2)
    expect(g.sleeps).toEqual([])
    expect(g.img.retry(a)).toBe(true)
    await g.img.idle()
    expect(job(g, a).status).toBe('done')
  })

  it('不變式 4456：畫好了但存不進去，按重試只再存一次，不再送生圖的請求', async () => {
    const store = new ShakyStore(), g = s4({ store }), key = g.img.portraitKey(PC)
    store.failPut = 1
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g, id).error).toContain('儲存空間滿了')
    expect(job(g, id).error).not.toMatch(/quota|exceeded/i)
    expect(g.img.retry(id)).toBe(true)
    await g.img.idle()
    expect(job(g, id).status).toBe('done')
    expect(await g.img.current(key)).not.toBeNull()
    expect(g.sent()).toHaveLength(1)
  })

  it('不變式 4457：等空位時換了服務，請求照送出那一個服務的能力夾值（不先被舊的削掉）', async () => {
    const d = deferred()
    const g = s4({
      script: [{ wait: d.promise }],
      sources: { main: { name: 'main', provider: 'fake', options: { caps: { negative: false } } }, other: { name: 'other', provider: 'fake' } },
    })
    const a = g.img.portrait(PC)
    await until(() => job(g, a).status === 'render')
    const b = g.img.studio(g.img.portraitKey(NPC_B), { positive: 'p', negative: 'n', params: { w: 512, h: 512 }, adult: false })
    await until(() => job(g, b).status === 'waiting')
    g.img.setSettings({ route: { general: 'other' } })
    g.img.hub.get('other')
    g.provider('other')!['script'].length = 0
    d.resolve()
    await g.img.idle()
    expect(g.provider('other')!.requests[0]!.req.negative).toBe('n')
  })

  it('封存了的那一則不算回退：它的插圖照樣可以微調', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { storyboard: [board(1)] } }) })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const sc = (await g.img.scenesOf(r.id))[0]!
    g.game.state.logArchive = { entries: [archiveEntryOf(r)], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }
    g.game.state.reports = g.game.state.reports.filter((x) => x.id !== r.id)
    const id = g.img.tweak(sc.key, sc.current!.version, { text: '笑' })
    await g.img.idle()
    expect(job(g, id).status).toBe('done')
  })

  it('思考的開頭標籤在模型樣板裡（回覆只有收尾）：收尾之前的不送去畫圖', async () => {
    const g = s4({ ai: new FakeProvider({ byTask: { image_prompt: [{ text: 'they want tags\n</think>\n1girl, pink hair' }] } }) })
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.sent('main')[0]).toContain('1girl, pink hair')
    expect(g.sent('main')[0]).not.toContain('they want')
  })
})
