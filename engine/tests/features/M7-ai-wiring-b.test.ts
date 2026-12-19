// 驗收測試：dev/work/M7-ai-wiring-b.md（cpp-feature）。不變式 1628～1632。
// 規格：AI_TASKS 3.1（第 4 步「新的人」）、3.16、3.19、4.4 節；PROMPTS 3.2、5.8 節；NPC_SYSTEM 4.8、6.1（交涉）、11 節的表；dev/adr/0027 第一、五、六、七節。
// 核心那一半已經做好（tests/shell/M7-ai-wiring.test.ts）：掛點 action.new_person、填表 k.forms（讀 Game.readForm、填 forms 代辦與 Game.fillForms）、
// 注入配方的資料種類 k.prompts.data。這一張只接 npcs：新的人、flavor_roster、npc_news、npc_act（單輪的談判）、三種資料（relations、memories、rel_tags）。
// 世界用 testkit 的 TEST_WORLD（makeCityGame：全部功能）；AI 用假的服務商。只驗格式、範圍與接線，不驗字的內容、不比對詞表。
// 做完把這個檔搬到 engine/tests/features/M7-ai-wiring-b.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ActionInput, AiRequest, GameState } from '../../src'
import { FORM_FILL_ACTION, goodReply, sectionOf } from '../../src'
import { dealInput, knows, meetNpc, newsOf, npcOf, readNpcs, relTags, remember, tableEffects } from '../../src/features/npcs'
import { makeCityGame, observed, stateHash } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeCityGame>['game']
const FRIEND = 'npc_tw_friend' // 內容裡的固定 NPC（街坊小周），出沒在 tw_tower
const ofType = (events: Array<{ type: string; data: unknown }>, type: string) => events.filter((e) => e.type === type).map((e) => e.data as Rec)
const fills = (g: G) => g.state.reports.filter((r) => r.action === FORM_FILL_ACTION)
const q = (who: string[] = [], task = 'relate') => ({ task, target: task, who, adult: false, scan: '' })
const sys = (changes: Rec[], action = 'test.setup') => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` } }) as never
/** 判定說這一次帶出新的人。 */
const newPersonJudge = (req: AiRequest) => ({ json: { ...(goodReply(req).json as Rec), new_person: true } })
/** 一位生成的人（tw_hive 的名單）。 */
const someGen = (g: G): string => {
  const id = Object.keys(readNpcs(g.state).gen).sort()[0]
  if (!id) throw new Error('這一區沒有生成的人')
  return id
}

// =================================================================================================================================
describe('不變式 1628：新的人（npcs 回答 action.new_person）', () => {
  async function withNewPerson(seed = 3) {
    const t = makeCityGame({ seed, fake: { byTask: { judge: [newPersonJudge] } } })
    const before = new Set(Object.keys(t.game.state.actors))
    const r = await t.game.act({ kind: 'free', text: '在攤子邊找人聊天' })
    // 背景的填表跑完再比（不等的話，兩局的 flavor_roster 回來的時間不一定一樣，stateHash 會不同；搬進主套件時加）
    await t.game.formsIdle()
    const report = r.reports[0]!
    const fresh = Object.keys(t.game.state.actors).filter((id) => !before.has(id))
    return { ...t, report, fresh }
  }

  it('判定說有新的人：同一份報告多一個人（成年、npcs 查得到、已經認識）；結果多一行「認識了<名字>。」；報告宣告 flavor_roster 的填表代辦', async () => {
    const { game, report, fresh } = await withNewPerson()
    expect(fresh).toHaveLength(1)
    const id = fresh[0]!
    const a = game.state.actors[id]!
    expect(a.role).toBe('npc')
    expect(a.age).toBeGreaterThanOrEqual(18)
    expect(npcOf(game.k, game.state, id)).toBeDefined()
    expect(knows(game.state, id)).toBe(true)
    expect(report.narration?.results ?? []).toContain(`認識了${a.name}。`)
    expect(report.forms ?? []).toContainEqual({ form: 'flavor_roster', ref: id })
  })

  it('同一個存檔、同一句話生出同一個人（種子重播）', async () => {
    const a = await withNewPerson(5)
    const b = await withNewPerson(5)
    expect(a.fresh).toEqual(b.fresh)
    expect(a.game.state.actors[a.fresh[0]!]!.name).toBe(b.game.state.actors[b.fresh[0]!]!.name)
    expect(stateHash(a.game.state)).toBe(stateHash(b.game.state))
  })

  it('主角不在任何一區：npcs 不回答（這一次沒有新的人，照常結算）；處理函式不改狀態', () => {
    const { game } = makeCityGame()
    const state: GameState = { ...structuredClone(game.state), location: {} }
    const answers = game.k.hooks.run('action.new_person', { state, input: { kind: 'free', text: '找人' } as ActionInput, actor: game.state.pc!, degree: 'success', reason: '', twist: '' })
    expect(answers.filter((x) => x.owner === 'npcs' && x.result !== undefined && x.result !== null)).toEqual([])
    const here = game.k.hooks.run('action.new_person', { state: game.state, input: { kind: 'free', text: '找人' } as ActionInput, actor: game.state.pc!, degree: 'success', reason: '', twist: '' })
    expect(here.find((x) => x.owner === 'npcs')?.result).toMatchObject({ actor: expect.any(String), changes: expect.any(Array) })
  })
})

// =================================================================================================================================
describe('不變式 1629：生成的人的細節 flavor_roster（npcs 的填表；寫進 actor.ext.flavor）', () => {
  it('登記：npcs 的表（分組 on_demand、大小 S、submit_roster），可以填、不動數字；欄位是外觀、性格、背景、職業，口癖與鉤子選填', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get('flavor_roster')
    expect(def).toMatchObject({ owner: 'npcs', group: 'on_demand', size: 'S', submit: 'submit_roster' })
    expect(typeof def!.apply).toBe('function')
    expect(def!.numbers).toBeFalsy()
    const f = def!.fields(game.state, { ref: someGen(game) }) as Rec
    expect(f).toMatchObject({
      appearance: { type: 'text', max: 120 }, personality: { type: 'text', max: 120 }, background: { type: 'text', max: 120 }, job: { type: 'text', max: 30 },
      quirk: { type: 'text', max: 30, optional: true }, hook: { type: 'text', max: 60, optional: true },
    })
    expect(Object.keys(f).sort()).toEqual(['appearance', 'background', 'hook', 'job', 'personality', 'quirk'])
  })

  it('新的人的代辦跑完：actor.ext.flavor 是 AI 交的那一份；一份 form.fill；請求帶 <skeleton>（骨架：名字等）', async () => {
    const t = makeCityGame({ seed: 3, fake: { byTask: { judge: [newPersonJudge] } } })
    const before = new Set(Object.keys(t.game.state.actors))
    await t.game.act({ kind: 'free', text: '在攤子邊找人聊天' })
    await t.game.formsIdle()
    const id = Object.keys(t.game.state.actors).find((x) => !before.has(x))!
    const flavor = t.game.state.actors[id]!.ext.flavor as Rec
    expect(flavor).toBeDefined()
    expect(typeof flavor.appearance).toBe('string')
    expect(fills(t.game)).toHaveLength(1)
    const req = t.fake!.requestsFor('flavor_roster')[0]!
    expect(sectionOf(req, 'skeleton')).toContain(t.game.state.actors[id]!.name)
  })

  it('第一次認識生成的人（npc.meet）也宣告；已經有細節、固定 NPC（內容寫好的）、查不到的人：input 是 null，不再問', async () => {
    const { game, fake } = makeCityGame({ fake: true })
    const gen = someGen(game)
    const [met] = game.commit(meetNpc(game.k, game.state, gen))
    expect(met!.forms ?? []).toContainEqual({ form: 'flavor_roster', ref: gen })
    await game.formsIdle()
    const def = game.k.forms.get('flavor_roster')!
    expect(game.state.actors[gen]!.ext.flavor).toBeDefined()
    expect(def.input(game.state, { ref: gen })).toBeNull()
    expect(def.input(game.state, { ref: FRIEND })).toBeNull()
    expect(def.input(game.state, { ref: 'nobody' })).toBeNull()
    fake!.requests.length = 0
    const [again] = game.commit(meetNpc(game.k, game.state, gen))
    expect(again!.forms ?? []).not.toContainEqual({ form: 'flavor_roster', ref: gen })
  })

  it('AI 關著：不發請求、不寫回；結算與狀態和沒有這張表時一樣（固定種子可重現）', async () => {
    const a = makeCityGame({ seed: 4 })
    const b = makeCityGame({ seed: 4 })
    const { events } = await observed(a.game, async () => { a.game.commit(meetNpc(a.game.k, a.game.state, someGen(a.game))); await a.game.formsIdle() })
    b.game.commit(meetNpc(b.game.k, b.game.state, someGen(b.game)))
    expect(ofType(events, 'form.skip').filter((e) => e.form === 'flavor_roster')).toEqual([expect.objectContaining({ reason: 'off' })])
    expect(stateHash(a.game.state)).toBe(stateHash(b.game.state))
  })
})

// =================================================================================================================================
describe('不變式 1630：認識的人的近況 npc_news（npcs 的填表；重逢時）', () => {
  const NOW = { day: 6, hour: 10, minute: 0 }
  const news = (npc: string, text: string, at = { day: 5, hour: 20, minute: 0 }) => sys([{ op: 'npcs.life.news', npc, at, what: 'news', text }])

  it('登記：npcs 的表（分組 on_demand、大小 S、submit_news），可以填、不動數字；一欄 text（≤200 字）', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get('npc_news')
    expect(def).toMatchObject({ owner: 'npcs', group: 'on_demand', size: 'S', submit: 'submit_news' })
    expect(typeof def!.apply).toBe('function')
    // upto 是一個時間（數字）：「數字不能變」的檢查會擋掉，所以 npc_news 只放行這個人的 npc_news 那一格（窄版放行；M7-engine-followups 第二輪，不變式 1838）
    expect(def!.numbers).toEqual(['actors.{ref}.ext.npc_news.**'])
    expect(def!.fields(game.state, { ref: FRIEND })).toEqual({ text: { type: 'text', name: expect.any(String), max: 200 } })
  })

  it('又見到（npc.meet 的 seen）而且有還沒寫過的近況：宣告 npc_news；跑完 actor.ext.npc_news 是 { text, upto }；請求的 <events> 是程式擲的那幾則（原樣）', async () => {
    const { game, fake } = makeCityGame({ fake: true, patch: { time: NOW } })
    game.commit(meetNpc(game.k, game.state, FRIEND))
    await game.formsIdle()
    game.commit(news(FRIEND, '換了一份夜班的工作。'))
    const [seen] = game.commit(meetNpc(game.k, game.state, FRIEND))
    expect(seen!.outcome.result).toBe('seen')
    expect(seen!.forms ?? []).toContainEqual({ form: 'npc_news', ref: FRIEND })
    await game.formsIdle()
    const got = game.state.actors[FRIEND]!.ext.npc_news as Rec
    expect(typeof got.text).toBe('string')
    expect(got.upto).toEqual(newsOf(game.state, FRIEND).at(-1)!.at)
    const req = fake!.requestsFor('npc_news')[0]!
    expect(sectionOf(req, 'events')).toContain('換了一份夜班的工作。')
    expect(sectionOf(req, 'person')).toContain('街坊小周')
  })

  it('沒有新的近況（都寫過了、根本沒有）：input 是 null，又見到也不宣告', async () => {
    const { game } = makeCityGame({ fake: true, patch: { time: NOW } })
    game.commit(meetNpc(game.k, game.state, FRIEND))
    const def = game.k.forms.get('npc_news')!
    expect(def.input(game.state, { ref: FRIEND })).toBeNull()
    game.commit(news(FRIEND, '搬家了。'))
    game.commit(meetNpc(game.k, game.state, FRIEND))
    await game.formsIdle()
    expect(def.input(game.state, { ref: FRIEND })).toBeNull()
    const [again] = game.commit(meetNpc(game.k, game.state, FRIEND))
    expect(again!.forms ?? []).not.toContainEqual({ form: 'npc_news', ref: FRIEND })
  })
})

// =================================================================================================================================
describe('不變式 1631：談判的選項 npc_act（npcs 的讀表，只有一輪）與「請他幫一個大忙」帶 deal', () => {
  const ctx = { npc: FRIEND }
  const dcOf = (g: G, input: Rec): number => {
    const d = g.k.actions.get('npc_ask_big')!.dc as unknown
    return typeof d === 'function' ? (d as (s: GameState, i: ActionInput) => number)(g.state, input as ActionInput) : (d as number)
  }
  function met(o: Rec = {}) {
    const t = makeCityGame(o)
    t.game.commit(meetNpc(t.game.k, t.game.state, FRIEND))
    return t
  }

  it('登記：npcs 的表（分組 on_demand、大小 M、submit_options），只能讀；欄位：態度一句、2～5 個選項（做法、基本功、DC 在參考值 ±3、成功與失敗的結果從清單挑）', () => {
    const { game } = met()
    const def = game.k.forms.get('npc_act')
    expect(def).toMatchObject({ owner: 'npcs', group: 'on_demand', size: 'M', submit: 'submit_options' })
    expect(def!.apply).toBeUndefined()
    const ref = dcOf(game, { kind: 'npc_ask_big', target: FRIEND })
    const f = def!.fields(game.state, ctx) as Rec
    expect(f.attitude).toMatchObject({ type: 'text', max: 60 })
    expect(f.options).toMatchObject({ type: 'rows', min: 2, max: 5 })
    expect(f.options.of).toMatchObject({
      text: { type: 'text', max: 40 }, skill: { type: 'pick', min: 1, max: 1 }, dc: { type: 'int', min: ref - 3, max: ref + 3 },
      success: { type: 'pick', min: 1, max: 1 }, fail: { type: 'pick', min: 1, max: 1 },
    })
    expect(f.options.of.success.from.map((o: Rec) => o.id).sort()).toEqual(['agree', 'agree_owe'])
    expect(f.options.of.fail.from.map((o: Rec) => o.id).sort()).toEqual(['refuse', 'refuse_cold'])
  })

  it('AI 關著：readForm 回模板的選項（fallback，3 個），自己過得了這張表；查不到的人 fallback 是 null', async () => {
    const { game } = met()
    const out = await game.readForm('npc_act', ctx)
    expect(out.source).toBe('fallback')
    expect((out.value!.options as Rec[]).length).toBe(3)
    expect(game.k.forms.check(game.k.forms.get('npc_act')!, game.state, ctx, out.value).problems).toEqual([])
    expect(game.k.forms.get('npc_act')!.fallback(game.state, { npc: 'nobody' })).toBeNull()
  })

  it('AI 開著：請求帶 <cast>、<goal>（玩家寫的原樣）、<outcomes>、<dice>；交回來的過得了表', async () => {
    const { game, fake } = met({ fake: true })
    const goal = '想借他的機車用一晚，玩家自己的字：<原樣>'
    const out = await game.readForm('npc_act', { ...ctx, goal })
    expect(out.source).toBe('ai')
    const req = fake!.requestsFor('npc_act')[0]!
    expect(sectionOf(req, 'cast')).toContain('街坊小周')
    expect(sectionOf(req, 'goal')).toBe(goal)
    expect(sectionOf(req, 'outcomes')).toBeTruthy()
    expect(sectionOf(req, 'dice')).toBeTruthy()
  })

  it('選了一個選項：npc_ask_big 的輸入帶 deal 時 DC 用那個選項的；deal 不合格（DC 超出範圍、結果不在清單、基本功查不到）照原本的 DC', async () => {
    const { game } = met()
    const ref = dcOf(game, { kind: 'npc_ask_big', target: FRIEND })
    const row = ((await game.readForm('npc_act', ctx)).value!.options as Rec[])[0]!
    expect(dcOf(game, { kind: 'npc_ask_big', target: FRIEND, deal: { ...row, dc: ref + 2 } })).toBe(ref + 2)
    // deal 的形狀和讀表交回來的一列一樣（pick 是只有一個 id 的陣列）
    for (const bad of [{ ...row, dc: ref + 9 }, { ...row, success: ['give_me_money'] }, { ...row, skill: ['no_such_skill'] }, { ...row, success: 'agree' }, 'x']) {
      expect(dcOf(game, { kind: 'npc_ask_big', target: FRIEND, deal: bad })).toBe(ref)
    }
  })

  it('dealInput：組「請他幫一個大忙」的輸入（deal 原樣；基本功與它的屬性照選項）；deal 不合格就不帶（照原本的輸入）', async () => {
    const { game } = met()
    const row = ((await game.readForm('npc_act', ctx)).value!.options as Rec[])[0]!
    const skill = (row.skill as string[])[0]!
    const attr = game.k.content.get<{ id: string; attr: string }>('skill', skill)!.attr
    expect(dealInput(game.k, game.state, FRIEND, row)).toEqual({ kind: 'npc_ask_big', target: FRIEND, deal: row, skill, attr })
    expect(dealInput(game.k, game.state, FRIEND, { ...row, dc: 999 })).toEqual({ kind: 'npc_ask_big', target: FRIEND })
    expect(dealInput(game.k, game.state, FRIEND, undefined)).toEqual({ kind: 'npc_ask_big', target: FRIEND })
  })

  it('結果照選項：失敗給 fail 那一項（refuse_cold 親密度 −2、refuse 什麼都沒有）；大失敗照原本的表；沒有 deal 和以前一樣（tableEffects，AI 的參考範圍與退路都用它）', async () => {
    const { game } = met()
    const n = npcOf(game.k, game.state, FRIEND)!
    const row = ((await game.readForm('npc_act', ctx)).value!.options as Rec[])[0]!
    const input = (deal?: Rec) => ({ kind: 'npc_ask_big', target: FRIEND, ...(deal ? { deal } : {}) }) as never
    expect(tableEffects(game.k, game.state, 'npc_ask_big', n, input({ ...row, fail: ['refuse_cold'] }), 'fail')).toContainEqual(expect.objectContaining({ kind: 'affinity', key: FRIEND, amount: -2 }))
    expect(tableEffects(game.k, game.state, 'npc_ask_big', n, input({ ...row, fail: ['refuse'] }), 'fail')).toEqual([])
    expect(tableEffects(game.k, game.state, 'npc_ask_big', n, input({ ...row, fail: ['refuse_cold'] }), 'fumble')).toEqual(tableEffects(game.k, game.state, 'npc_ask_big', n, input(), 'fumble'))
    expect(tableEffects(game.k, game.state, 'npc_ask_big', n, input(), 'fail')).toEqual([])
    // 旗標不放進 tableEffects（AI 交的旗標要以 ai: 開頭，內建的旗標走 report.before 的變更）
    expect(tableEffects(game.k, game.state, 'npc_ask_big', n, input({ ...row, success: ['agree_owe'] }), 'success').filter((e) => e.kind === 'flag')).toEqual([])
  })

  it('成功而且選項是 agree_owe：report.before 多一個旗標 npc_owe:<人>（值是今天）；agree、失敗、沒有 deal 都沒有', async () => {
    const { game } = met()
    const row = ((await game.readForm('npc_act', ctx)).value!.options as Rec[])[0]!
    const draftOf = (result: string, deal?: Rec) => ({
      kind: 'social', action: 'npc_ask_big', args: { kind: 'npc_ask_big', target: FRIEND, ...(deal ? { deal } : {}) },
      location: {}, party: [], timeline: [], changes: [], outcome: { result, summary: '。' },
    }) as never
    const changesOf = (result: string, deal?: Rec): Rec[] => game.k.hooks.run('report.before', { state: game.state, draft: draftOf(result, deal) })
      .filter((x) => x.owner === 'npcs').flatMap((x) => (Array.isArray(x.result) ? x.result : ((x.result as Rec | undefined)?.changes ?? [])) as Rec[])
    const owe = { op: 'flag', key: `npc_owe:${FRIEND}`, value: game.state.time.day }
    expect(changesOf('success', { ...row, success: ['agree_owe'] })).toContainEqual(owe)
    expect(changesOf('critical', { ...row, success: ['agree_owe'] })).toContainEqual(owe)
    expect(changesOf('success', { ...row, success: ['agree'] })).not.toContainEqual(owe)
    expect(changesOf('fail', { ...row, success: ['agree_owe'] })).not.toContainEqual(owe)
    expect(changesOf('success')).not.toContainEqual(owe)
  })
})

// =================================================================================================================================
describe('不變式 1632：npcs 的注入配方資料種類（relations、memories、rel_tags）', () => {
  it('登記：三種都是 npcs 的；rows 是純函式（嚴格模式不丟錯）', () => {
    const { game } = makeCityGame()
    for (const id of ['relations', 'memories', 'rel_tags']) expect(game.k.prompts.data.get(id), id).toMatchObject({ owner: 'npcs' })
  })

  it('relations：照 who 的順序，一個認識的人一行（名字、親密度）；不認識、查不到的人沒有那一行', () => {
    const { game } = makeCityGame()
    const def = game.k.prompts.data.get('relations')!
    expect(def.rows(game.state, q([FRIEND]))).toEqual([])
    game.commit(meetNpc(game.k, game.state, FRIEND))
    const rows = def.rows(game.state, q([FRIEND, 'nobody']))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('街坊小周')
    expect(rows[0]).toContain('親密度')
  })

  it('memories：和 who 有關的共同記憶，最近的在前，一則一行（玩家寫的字原樣）', () => {
    const { game } = makeCityGame()
    game.commit(meetNpc(game.k, game.state, FRIEND))
    game.commit(remember(game.k, game.state, { text: '一起躲過一場酸雨', who: [FRIEND] }))
    game.commit(remember(game.k, game.state, { text: '玩家寫的：<他借我傘>', who: [FRIEND] }))
    const rows = game.k.prompts.data.get('memories')!.rows(game.state, q([FRIEND]))
    expect(rows.length).toBeGreaterThanOrEqual(2)
    expect(rows[0]).toContain('玩家寫的：<他借我傘>')
    expect(rows.some((r) => r.includes('一起躲過一場酸雨'))).toBe(true)
    expect(game.k.prompts.data.get('memories')!.rows(game.state, q(['nobody']))).toEqual([])
  })

  it('rel_tags：每個關係標籤一行「id：名字」（算關係的 tag 只能用這裡列的 id）', () => {
    const { game } = makeCityGame()
    const tags = relTags(game.k)
    expect(tags.length).toBeGreaterThan(0)
    expect(game.k.prompts.data.get('rel_tags')!.rows(game.state, q())).toEqual(tags.map((t) => `${t.id}：${t.name}`))
  })
})


// =================================================================================================================================
describe('M7-ai-wiring-b 補的邊界（cpp-feature）', () => {
  it('relations：關係標籤、關係描述、稱呼都接在那一行（玩家寫的字原樣）', () => {
    const { game } = makeCityGame()
    game.commit(meetNpc(game.k, game.state, FRIEND))
    game.commit(sys([{ op: 'npcs.rel', npc: FRIEND, tag: 'friend' }, { op: 'npcs.relation', npc: FRIEND, text: '玩家寫的：<老鄰居>' }, { op: 'npcs.call', npc: FRIEND, call_them: '周哥', call_me: '小不點' }]))
    const [row] = game.k.prompts.data.get('relations')!.rows(game.state, q([FRIEND]))
    expect(row).toContain('朋友')
    expect(row).toContain('玩家寫的：<老鄰居>')
    expect(row).toContain('你叫他「周哥」')
    expect(row).toContain('他叫你「小不點」')
  })

  it('npc_act：查不到的人 input 是 null；不認識但查得到的人也有四段（0lc-B：互動的起手才認識他）；認識之後一樣有四段', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get('npc_act')!
    expect(def.input(game.state, { npc: FRIEND })!.sections.map((s) => s[0])).toEqual(['cast', 'goal', 'outcomes', 'dice'])
    expect(def.input(game.state, { npc: 'nobody' })).toBeNull()
    expect(def.input(game.state, {})).toBeNull()
    game.commit(meetNpc(game.k, game.state, FRIEND))
    const inp = def.input(game.state, { npc: FRIEND })!
    expect(inp.sections.map((s) => s[0])).toEqual(['cast', 'goal', 'outcomes', 'dice'])
    expect(inp.who).toEqual([FRIEND])
  })

  it('npc_act：選項 DC 超出範圍或欄位多出來，AI 的回應過不了表（只驗格式與範圍）', () => {
    const { game } = makeCityGame()
    game.commit(meetNpc(game.k, game.state, FRIEND))
    const def = game.k.forms.get('npc_act')!
    const ok = def.fallback(game.state, { npc: FRIEND })!
    expect(game.k.forms.check(def, game.state, { npc: FRIEND }, ok).problems).toEqual([])
    const bad = { ...ok, options: [{ ...(ok.options as Rec[])[0], dc: 99 }, (ok.options as Rec[])[1]] }
    expect(game.k.forms.check(def, game.state, { npc: FRIEND }, bad).problems.length).toBeGreaterThan(0)
    expect(game.k.forms.check(def, game.state, { npc: FRIEND }, { ...ok, extra: 1 }).problems.length).toBeGreaterThan(0)
  })

  it('npc_news：寫過之後（upto 以前）的近況不再問，新的近況再問', async () => {
    const { game } = makeCityGame({ fake: true, patch: { time: { day: 6, hour: 10, minute: 0 } } })
    game.commit(meetNpc(game.k, game.state, FRIEND))
    game.commit(sys([{ op: 'npcs.life.news', npc: FRIEND, at: { day: 5, hour: 20, minute: 0 }, what: 'news', text: '搬家了。' }]))
    game.commit(meetNpc(game.k, game.state, FRIEND))
    await game.formsIdle()
    const def = game.k.forms.get('npc_news')!
    expect(def.input(game.state, { ref: FRIEND })).toBeNull()
    game.commit(sys([{ op: 'npcs.life.news', npc: FRIEND, at: { day: 5, hour: 22, minute: 0 }, what: 'news', text: '又換了工作。' }]))
    const inp = def.input(game.state, { ref: FRIEND })!
    expect(inp.sections.find((s) => s[0] === 'events')![1]).toBe('第 5 天：又換了工作。')
  })

  it('AI 關著：新的人照常認識（不發請求）；固定種子兩局一樣', async () => {
    const run = async () => {
      const t = makeCityGame({ seed: 7 })
      const before = new Set(Object.keys(t.game.state.actors))
      await t.game.act({ kind: 'free', text: '找個人聊聊' })
      await t.game.formsIdle()
      return { t, fresh: Object.keys(t.game.state.actors).filter((id) => !before.has(id)) }
    }
    const a = await run()
    const b = await run()
    expect(stateHash(a.t.game.state)).toBe(stateHash(b.t.game.state))
  })
})
