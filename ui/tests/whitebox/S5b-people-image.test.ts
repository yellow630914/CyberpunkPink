// 白箱 S5b：人物、成人場景的編排、生圖的畫面整理（ui/src/lib）。只加測試、不改程式。人物都是成年人；不送真的生圖請求。
// 規格：UI 3.16、10、11、15.4 節；PROMPTS 10.5、10.6；NPC_SYSTEM。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it, vi } from 'vitest'
import * as P from '../../src/lib/peopleView'
import * as I from '../../src/lib/imageView'
import * as Q from '../../src/lib/imageQueueView'
import { ACT_FAIL_TEXT, TURN_FAIL_TEXT, createSceneFlow, waitText, type StepResult } from '../../src/lib/scene/sceneFlow'
import * as V from '../../src/lib/scene/sceneView'

const look = { tag: (x: string) => `#${x}`, faction: (x: string) => `F${x}`, path: (x: string) => `P${x}`, item: (x: string) => x, place: (l: { district?: string; block?: string }) => (l.block === 'b1' ? '糖罐街' : l.district ? `區${l.district}` : l.block ?? '') }

describe('人物（UI 11、3.16 節；NPC_SYSTEM）', () => {
  it('親密度條：0 在中線、兩頭剛好滿、超過不溢出', () => {
    expect([0, 100, -100, 500, -1].map((v) => P.affinityBar(v))).toEqual([{ side: 'pos', pct: 0 }, { side: 'pos', pct: 50 }, { side: 'neg', pct: 50 }, { side: 'pos', pct: 50 }, { side: 'neg', pct: 0.5 }])
    for (const s of P.stageList()) expect(P.stageFull(s).length).toBeGreaterThan(1)
    expect(P.stageFull({ id: 'zz', name: '生' })).toBe('生')
    expect([P.signed(1), P.signed(-1), P.signed(0)]).toEqual(['+1', '−1', '0'])
    expect([P.heOf(null), P.heOf({}), P.heOf({ gender: 'zz' })].every((x) => x === P.heOf(undefined))).toBe(true)
  })
  it('已知的事：什麼都不知道全是問號；讀過而且沒有是另一種說法；亂寫的事略過；近況查地名', () => {
    const none = P.knownRows({} as never, ['亂寫'], look)
    expect(none.map((r) => [r.key, r.unknown])).toEqual([['tendency', true], ['bridge', true], ['contract', true], ['secret', true]])
    const all = P.knownRows({ bridge: null } as never, ['tendency:none', 'bridge', 'contract', 'secret:名字', 'recent:b1', 'recent:d9'], look)
    expect(all.map((r) => r.unknown)).toEqual([false, false, false, false, false])
    expect(all.map((r) => r.value)).toEqual(['沒有特別的傾向', '沒有橋', '讀到了', '名字', '最近去過糖罐街；最近去過區d9'])
    expect(P.knownRows({} as never, ['tendency:none', 'tendency:bold'], look)[0]!.value).toBe('#bold')
    // fix-v016：你是當事人（持約人，或你簽給了他）才指到契約面板
    expect(P.knownRows({} as never, ['contract'], look, true)[2]!.value).toBe('讀到了（詳情在契約面板）')
    expect([P.contractWithYou('a', [{ id: 'a' }], null), P.contractWithYou('a', [{ id: 'b' }], { npc: 'a' }), P.contractWithYou('a', [{ id: 'b' }], { npc: 'b' }), P.contractWithYou('a', [], undefined)]).toEqual([true, true, false, false])
  })
  it('互動與傳訊的列：沒有 DC、沒有成功率時留空；任務話題認得出線', () => {
    const v = (o: object) => ({ kind: 'k', name: 'n', ok: false, reason: '原因', dc: null, mods: [], chance: null, needs: null, ...o })
    const [a, b] = P.interactRows([v({}), v({ ok: true, dc: 12, chance: 0.5, mods: [{ label: 'x', value: -2 }, { label: 'y', value: 1 }], handoff: { to: 'npc_consult', also: ['abilities.tutorOptions'] }, topic: { id: 'quest:q1' }, note: '今天聊過了' })] as never)
    expect(a).toMatchObject({ dcText: '', dcTitle: '', chanceText: '', note: null, handoff: null, alsoTutor: false, topic: null, reason: '原因' })
    expect(b).toMatchObject({ dcText: 'DC 12', dcTitle: 'x −2；y +1', chanceText: '50%', handoff: 'npc_consult', alsoTutor: true, topic: 'q1' })
    const m = P.messageRows([v({ needs: 'place', topic: { id: 'zz' }, note: null }), v({ dc: 0, chance: 0, topic: { id: 'quest:a' }, note: 'x' })] as never)
    expect(m.map((r) => [r.needsPlace, r.topic, r.dcText, r.chanceText])).toEqual([[true, null, '', ''], [false, 'a', 'DC 0', '0%']])
  })
  it('描述、光紋、記憶、近況：缺的段不給', () => {
    expect([P.descRows(null), P.descRows({ desc: null }), P.descRows({ desc: null, look: { body: '高', outfit: ' ' } })].map((r) => r.length)).toEqual([0, 0, 1])
    expect(P.descRows({ desc: { appearance: 'a', outfit: 'b', personality: 'c' } }).map((r) => r.label)).toEqual(['外觀', '穿著', '性格'])
    expect([P.markTag(null), P.markTag({ look: { bridge_level: 'read' } }), P.markTag({ look: { bridge_level: 'limit' } })?.label, P.markTag({ look: { bridge_level: 'manage', mark_covered: true } })?.label]).toEqual([null, null, '限制級光紋', '管理級光紋（遮著）'])
    const at = { day: 1, minutes: 0 }
    const rows = P.memoryRows([{ id: 'm', at, where: { block: 'b1' }, weight: 3, text: '合併 4 筆：a' , merged: 4 }, { id: 'n', at, where: {}, weight: 9, text: 'x', pinned: true }] as never, look)
    expect([rows[0]!.weightName, rows[1]!.weightName, rows[1]!.pinned, P.waitingSummary(rows[0]!), P.waitingSummary({ ...rows[0]!, text: '寫好了' }), P.waitingSummary(rows[1]!)]).toEqual(['難忘', '', true, true, false, false])
    const news = [{ at, text: '1' }, { at, text: '2' }] as never
    expect(P.newsRows(news).map((n) => n.text)).toEqual(['2', '1']); expect(P.newsRows(news).map((n) => n.text)).toEqual(['2', '1'])
  })
  it('名單的篩選與人情；離隊、歸隊、招募；最喜歡的人不露內部 id', () => {
    const npc = (id: string, o: object = {}) => ({ npc: { name: id, kind: 'runner', occupation: undefined, ...o }, affinity: 0, stageName: '', rel: null, loyalty: null, member: false })
    const favors = { owed_to_pc: [{ id: 'f', who: 'b', size: 'small', at: { day: 1, minutes: 0 } }], owed_by_pc: [] } as never
    const get = (id: string) => ({ ...npc(id, id === 'c' ? { faction: 'x', occupation: '店員' } : {}), affinity: id === 'b' ? 5 : -5, rel: id === 'c' ? ({ watch: true } as never) : null, member: id === 'a' }) as never
    const rows = P.personRows(['a', 'b', 'c'], get, favors, look)
    expect(rows.map((r) => r.id)).toEqual(['b', 'a', 'c'])
    expect([rows[2]!.identity, rows[2]!.faction, rows[1]!.faction]).toEqual(['店員', 'Fx', ''])
    expect(P.FILTERS.map((f) => P.filterPersons(rows, f).map((r) => r.id).join(''))).toEqual(['bac', 'a', 'c', rows.filter((r) => r.kind === '行者').map((r) => r.id).join(''), '', '', 'b'])
    expect([P.favorLine({ owedToYou: 1, youOwe: 2 }), P.favorLine({ owedToYou: 0, youOwe: 0 }), P.favorTotals(favors)]).toEqual(['欠你 1・你欠 2', '', { owedToYou: 1, youOwe: 0 }])
    expect(P.favorRows(favors, 'owed_to_pc', (x) => `n${x}`)[0]).toMatchObject({ whoName: 'nb', note: '' })
    expect([P.crewAfter(['pc', 'a', 'b'], 'pc', ['c'], 'a', false), P.crewAfter(['pc', 'a'], 'pc', ['c'], 'c', true), P.crewAfter(['a'], null, [], 'a', true)]).toEqual([{ party: ['b'], tag: ['c'] }, { party: ['a', 'c'], tag: [] }, { party: ['a'], tag: [] }])
    expect(P.recruitIds([{ who: 'a' }, { who: 'm' }] as never, ['a', 'b', 'x'], ['m'], (id) => id !== 'x')).toEqual(['a', 'b'])
    expect([P.sexFavoriteName(null, undefined, null), P.sexFavoriteName('a', '甲', null), P.sexFavoriteName('tmp_3_a', undefined, { names: { tmp_3_a: '路人' } }), P.sexFavoriteName('tmp_3_a', undefined, { names: 3 }), P.sexFavoriteName('tmp_3_a', undefined, { names: { tmp_3_a: '' } })]).toEqual([null, '甲', '路人', '一位路過的人', '一位路過的人'])
    const members = P.memberRows([{ id: 'a', name: 'A', main_tier: 2, busy: [], pay: 'fee', fee: 100 }, { id: 'b', name: 'B', main_tier: 1, busy: ['出差'], pay: 'share', fee: 100 }] as never, (id) => (id === 'b' ? ({ paths: [{ path: 'y', slot: 'sub', tier: 1 }, { path: 'x', slot: 'main', tier: 3 }] } as never) : null), look)
    expect(members.map((m) => [m.paths, m.status, m.payText, m.payAmount])).toEqual([[['主職 2 階'], '有空', '出場費', 100], [['Px 3', 'Py 1'], '沒空', '分紅', null]])
  })
  it('招募灰掉一定有原因：站在旁邊、折疊、在別處、不確定', () => {
    const near = { near: [{ id: 'a' }], folded: [{ id: 'b', why: '隔著牆' }, { id: 'c', why: undefined }] } as never
    expect([P.recruitFarWhy('a', 'A', near, null), P.recruitFarWhy('b', 'B', near, null), P.recruitFarWhy('c', 'C', near, null), P.recruitFarWhy('d', 'D', near, { here: false, text: '家' }), P.recruitFarWhy('d', 'D', near, { here: true, text: '' }), P.recruitFarWhy('d', 'D', near, null)]).toEqual([null, '隔著牆', '要站到C旁邊才能招募。', 'D現在在家：要站到對方旁邊才能招募。', null, null])
  })
  it('地圖上的人：同一格合成一個、主角最後畫、設施不畫、沒有座標的不在圖上', () => {
    const p = (id: string, x: number, y: number, o: object = {}) => ({ id, name: `名${id}`, at: [x, y] as [number, number], by: 'npcs', dist: 1, near: false, ...o })
    const t = P.gridTokens([p('a', 1, 1, { role: 'staff' }), p('b', 1, 1, { near: true }), p('f', 2, 2, { role: 'fixture' })] as never, [1, 1], [{ id: 'x', x: 0, y: 0, label: '巡', kind: 'enemy' }])
    expect(t.map((x) => [x.id, x.kind, x.count])).toEqual([['x', 'enemy', undefined], ['people:1,1', 'staff', 2], ['me', 'me', 2]])
    expect(t[1]).toMatchObject({ title: '名a、名b', near: true })
    expect(P.gridTokens(undefined, [0, 0])).toEqual([{ id: 'me', x: 0, y: 0, label: '你', kind: 'me' }])
    expect([P.onMap({ at: [-1, -1] }), P.onMap({ at: [0, 0] }), P.roleName(undefined), P.roleName('npc'), P.personTag({ by: 'npcs', ref: 'host', role: 'npc' }), P.personTag({ by: 'npcs', ref: 'host', role: 'x' }), P.personTag({ role: 'resident' })]).toEqual([false, true, '', '', '顧店', '', '住戶'])
    expect([P.approachTarget({ approach: null } as never), P.approachTarget({ approach: { steps: 0, to: [1, 1] } } as never), P.walkToApproach({ approach: null } as never, () => ({ ok: true })).ok, P.walkToApproach({ approach: { steps: 2, to: [3, 4] } } as never, (to) => ({ ok: true, reason: String(to) }))]).toEqual([null, null, false, { ok: true, reason: '3,4' }])
    expect([P.useLabel('進店：糖罐', true), P.useLabel('進店：糖罐', false), P.useLabel('聊天', true)]).toEqual(['買賣：糖罐', '進店：糖罐', '聊天'])
    expect(P.questTopics({ topics: [{ id: 'quest:a', label: '談那件事' }, { id: 'quest:b', label: '任務：乙' }, { id: 'z', label: 'z' }] }, (q) => `<${q}>`)).toEqual([{ quest: 'a', name: '任務：<a>' }, { quest: 'b', name: '任務：乙' }])
    expect(P.questTopics({}, (x) => x)).toEqual([])
  })
  it('人的格子動作：每一條路都有結果，沒有畫面或沒給原因也說得出話', async () => {
    const api = (r: P.UseOutcome) => ({ net: { use: async () => r }, colony: { use: async () => r } })
    const go = (by: string, r: P.UseOutcome, here = false) => P.usePerson({ ...api(r), ...(here ? { here: { use: async () => r } } : {}) }, { by, ref: 'x' } as never, 'u')
    expect(await Promise.all([go('netrun', { status: 'applied' }), go('colony', { status: 'refused' }), go('npcs', { status: 'applied' }), go('npcs', { status: 'applied' }, true), go('zz', { status: 'applied' })])).toEqual([null, '現在做不了。', P.NO_PERSON_SCREEN, null, P.NO_PERSON_SCREEN])
    expect([P.passerLine([], []), P.passerLine([{ id: 'passerby:1', name: '路人' }, { id: 'n', name: 'x' }], []), P.passerLine([{ id: 'passerby:1', name: '路人' }], [{ id: 'passerby:1', doing: '關燈。' }]), P.passerLine([{ id: 'passerby:1', name: '路人' }], [])]).toEqual([null, null, '路人：關燈。路過的人，不會停下來和你說話。', '路人。路過的人，不會停下來和你說話。'])
  })
})

describe('成人場景的編排（UI 10 節；0bj：等 AI 時停得下來）', () => {
  const setup = (o: { rules?: boolean; steps?: Array<StepResult>; turns?: string[]; hang?: boolean } = {}) => {
    const log: string[] = []; const toasts: string[] = []
    let who = 'pc', on = true
    const steps = [...(o.steps ?? [])]
    const e: any = {
      busy: false, judgeWhy: null, judging: null, stepName: (x: string) => `步驟${x}`,
      cancelJudging: () => { log.push('cancel'); e.busy = false },
      useRules: async (id: string) => { log.push(`useRules:${id}`); e.judging = null; who = 'pc'; return steps.shift() ?? { status: 'applied' } },
      scene: {
        turn: () => (on ? { turn: who, pc: 'pc' } : null),
        act: async () => { log.push('act'); const r = steps.shift() ?? { status: 'applied' }; if (r.status === 'applied') who = 'npc'; return r },
        next: async () => { log.push('next'); const r = steps.shift() ?? { status: 'applied' }; if (r.status === 'applied') who = 'pc'; return r },
        finish: async (x: { how: string }) => { log.push(`finish:${x.how}`); const r = steps.shift() ?? { status: 'applied' }; if (r.status === 'applied') on = false; return r },
      },
    }
    if (o.rules) e.scene.byRules = { act: async () => { log.push('R.act'); who = 'npc'; return { status: 'applied' } }, next: async () => { log.push('R.next'); who = 'pc'; return { status: 'applied' } }, finish: async () => { log.push('R.finish'); on = false; return { status: 'applied' } } }
    const flow = createSceneFlow(e, { wait: () => 0, toast: (m) => toasts.push(m), slowMs: 1000 })
    return { e, flow, log, toasts, set: (w: string) => { who = w } }
  }
  const act = { kind: 'end_turn' } as never
  it('一步走完接對方的；判定中只提示、不送', async () => {
    const s = setup(); const applied = vi.fn()
    await s.flow.act(act, { applied })
    expect([s.log, applied.mock.calls.length, s.flow.playing.value, s.flow.showBar.value]).toEqual([['act', 'next'], 1, false, false])
    s.e.judgeWhy = '判定中'; await s.flow.act(act); await s.flow.stop()
    expect([s.log.length, s.toasts]).toEqual([2, ['判定中', '判定中']])
  })
  it('沒走完：玩家的一步、對方的一步各留下原因（沒給原因也有字），重試接得回去', async () => {
    const s = setup({ steps: [{ status: 'failed' }] }); await s.flow.act(act)
    expect(s.flow.problem.value).toEqual({ kind: 'act', text: ACT_FAIL_TEXT })
    await s.flow.retry()
    expect([s.log, s.flow.problem.value]).toEqual([['act', 'act', 'next'], null])
    const t = setup({ steps: [{ status: 'applied' }, { status: 'paused' }] }); await t.flow.act(act)
    expect([t.flow.problem.value, t.flow.showBar.value]).toEqual([{ kind: 'partner', text: TURN_FAIL_TEXT }, true])
    await t.flow.retry(); expect(t.log).toEqual(['act', 'next', 'next'])
    const r = setup({ steps: [{ status: 'refused' }] }); await r.flow.act(act)
    expect([r.toasts, r.flow.problem.value]).toEqual([['現在做不了。'], null])
    const n = setup(); await n.flow.retry(); await n.flow.rules(); expect(n.log).toEqual([])
  })
  it('停下的四種：平常、對方回合沒有規則版（被打斷）、有規則版（照規則走完）、停不下來說原因', async () => {
    const a = setup(); await a.flow.stop(); expect(a.log).toEqual(['finish:stop'])
    const b = setup({ steps: [{ status: 'applied' }, { status: 'failed' }] }); await b.flow.act(act); await b.flow.stop(); expect(b.log.at(-1)).toBe('finish:interrupt')
    const c = setup({ rules: true, steps: [{ status: 'applied' }, { status: 'failed' }] }); await c.flow.act(act); await c.flow.stop(); expect(c.log.slice(-2)).toEqual(['R.next', 'R.finish'])
    const d = setup({ steps: [{ status: 'refused' }] }); await d.flow.stop(); expect(d.toasts).toEqual(['現在停不下來。'])
  })
  it('改用規則：停在半路用引擎的 useRules，不成留原因；卡住的對方回合改走規則版', async () => {
    const s = setup({ steps: [{ status: 'failed', reason: '還是不行' }] }); s.e.judging = { status: 'paused', failed: 'x' }
    expect([s.flow.paused.value, s.flow.canRules.value]).toEqual([{ id: 'x', name: '步驟x' }, true])
    await s.flow.rules(); expect([s.log, s.flow.problem.value?.text]).toEqual([['useRules:x'], '還是不行'])
    const c = setup({ rules: true, steps: [{ status: 'applied' }, { status: 'failed' }] }); await c.flow.act(act); await c.flow.rules(); expect([c.log, c.flow.problem.value]).toEqual([['act', 'next', 'R.next'], null])
    const d = setup({ rules: true, steps: [{ status: 'failed' }] }); await d.flow.act(act); await d.flow.rules(); expect(d.log).toEqual(['act', 'R.act', 'R.next'])
  })
  it('開場輪到對方先走完；等了幾秒、多久算慢', async () => {
    const s = setup(); s.set('npc'); await s.flow.opening(); expect(s.log).toEqual(['next'])
    const h = setup(); let done = (_: StepResult) => {}; h.e.scene.act = () => new Promise((r) => { done = r })
    const p = h.flow.act(act); h.flow.tick(Date.now() + 5000)
    expect([h.flow.secs.value >= 4, h.flow.slow.value, h.flow.waitingFor.value]).toEqual([true, true, '你的這一步'])
    void h.flow.act(act); await h.flow.abandon(); done({ status: 'applied' }); await p
    expect([h.log, h.flow.secs.value, h.flow.problem.value]).toEqual([[], 0, null])
    h.flow.startTimer(); h.flow.startTimer(); h.flow.stopTimer(); h.flow.stopTimer()
    expect([waitText('', 3), waitText('判定', 0)]).toEqual(['正在等 AI：這一步。已經等了 3 秒。', '正在等 AI：判定。已經等了 0 秒。'])
  })
  it('選部位的原因、預覽、收起來的部位編號、預設行動', () => {
    expect(V.partLabels(['a', 'b', 'c', 'z'], { a: '手', b: '頸' }, true, new Set(['b', 'c']))).toEqual({ a: '手', b: '部位①', c: '部位②', z: 'z' })
    const picks = [{ key: 'my_part', options: [{ value: 'a', blocks: [] }, { value: 'b', blocks: ['手銬著。'] }] }] as never, pairs = [{ my_part: 'a', their_part: 'x', blocks: [] }, { my_part: 'a', their_part: 'y', blocks: ['太遠。'] }] as never
    const m = (mine: string | null, who: 'pc' | 'partner', part: string) => V.pickMark(picks, pairs, mine, who, part)
    for (const r of [m(null, 'pc', 'b'), m(null, 'pc', 'q'), m(null, 'partner', 'x'), m('a', 'partner', 'y'), m('a', 'partner', 'q')]) { expect(r.pick).toBe('no'); expect(r.reason).toMatch(/。$/) }
    expect([m(null, 'pc', 'a').pick, m('a', 'pc', 'a').pick, m('a', 'partner', 'x').pick]).toEqual(['can', 'picked', 'can'])
    expect([V.previewLines(null, 'x'), V.previewLines({ target_load: { dice: '1d6', mult: 1, avg: 3, min: 1, max: 6 }, my_load: { dice: '−2', mult: 1, avg: 2, min: 2, max: 2 }, fit: 1, fit_max: 3, init: -1, link: true, per_round: { target_load: null, my_load: null, fit: 2 } } as never, 'N')].map((x) => x.length)).toEqual([0, 6])
    expect(V.previewLines({ target_load: null, my_load: null, fit: -1, init: 0, per_round: { fit: 0 } } as never, 'N')).toEqual(['契合 −1'])
    const b = (id: string, n: number) => ({ id, blocks: Array(n).fill('x') })
    expect([V.defaultAction(null, null), V.defaultAction({ contact: false } as never, null), V.defaultAction({ contact: false } as never, { basics: [b('a', 1), b('b', 0)] } as never), V.defaultAction({ contact: false } as never, { basics: [b('a', 1)] } as never)]).toEqual(['dominate', 'dominate', 'b', 'a'])
    expect([V.partState({ linked: true } as never), V.partState({ reach: true } as never), V.partState({} as never), V.hidesIntimate(['intimate_body']), V.needsPick({ picks: [] } as never), V.directionCount('😀字')]).toEqual(['link', 'reach', 'off', true, false, { used: 2, left: V.DIRECTION_LIMIT - 2 }])
  })
  it('戰報：單人、一對一、多人、缺資料都整理得出來，不露臨時人物的代號', () => {
    const rep = (data: object | null, changes: object[] = [], o: object = {}) => ({ id: 'r', actor: 'pc', timeline: data ? [{ tag: 'scene.end', data }] : [], outcome: { summary: 's', result: 'stop' }, changes, ...o }) as never
    const go = (r: never) => V.debriefOf(r, (c) => (c as unknown[]).map((_, i) => ['體悟 +1', '沉溺 −1', '其他'][i] ?? 'x'), (n) => `評${n}`)
    expect(go(rep(null))).toMatchObject({ fit: null, rating: '', rows: [], text: [], notices: [], insight: null, pace: null })
    expect(go(rep({ solo: true, pace: 3, fit: 1 }))).toMatchObject({ solo: true, pace: 3, rows: [] })
    expect(go(rep({ fit: 5 }))!.rows).toEqual([{ id: '', name: '對方', fit: 5, rating: '評5', affinity: null }])
    const one = go(rep({ fit: 5 }, [{ op: 'actor.ext', key: 'sex_record', id: 'tmp_4_a' }, { op: 'meter', kind: 'affinity', key: 'tmp_4_a', delta: 2 }], { narration: { text: '一\n\n\n二 ', results: ['r'], thinking: { judge: 'j' } } }))
    expect([one.rows[0], one.text, one.changes.map((c) => c.kind), one.thinking]).toEqual([{ id: 'tmp_4_a', name: '對方', fit: 5, rating: '評5', affinity: 2 }, ['一', '二'], ['plus', 'plus'], { judge: 'j' }]) // 沉溺往下是好事：照意思上色（fix-v016 S2）
    expect(go(rep({ pairs: { a: { fit: 3, rating: '好', affinity: 1 }, b: {} } })).rows).toEqual([{ id: 'a', name: 'a', fit: 3, rating: '好', affinity: 1 }, { id: 'b', name: 'b', fit: 0, rating: '評0', affinity: 0 }])
    expect([V.plainNotice('別的'), V.plainNotice('「真心」是往回拉的，方向和給的 +2 對不上，這一筆記成「其他」。'), V.plainNotice('「癮」是往下推的，方向和給的 -2 對不上，這一筆記成「其他」。')].map((x) => /沉溺原本標成/.test(x))).toEqual([false, true, true])
  })
})

describe('生圖（PROMPTS 10.5、10.6；UI 15.4 節）', () => {
  const ver = (version: string, o: object = {}) => ({ version, from: 'generate', current: false, positive: 'p', params: { w: 10, h: 20 }, ...o }) as never
  const caps = (o: object = {}) => ({ negative: false, seed: true, steps: null, cfg: null, samplers: [], schedulers: ['a'], img2img: false, inpaint: false, references: 0, sizes: { fixed: [{ w: 1, h: 1 }] }, ...o }) as never
  it('服務不支援的欄位灰掉一定有原因；接不上時全灰', () => {
    const all = ['negative', 'seed', 'steps', 'cfg', 'sampler', 'scheduler', 'size', 'img2img', 'inpaint', 'refs'] as const
    expect(all.filter((f) => I.fieldWhy(caps(), f) === null)).toEqual(['seed', 'scheduler', 'size'])
    expect(all.every((f) => I.fieldWhy(null, f) === I.NOT_SUPPORTED)).toBe(true)
    expect([I.sizeChoices(null), I.sizeChoices(caps()), I.sizeChoices(caps({ sizes: { min: 1, max: 2 } }))]).toEqual([null, [{ w: 1, h: 1 }], null])
  })
  it('版本：沒有、一版、到頭、找不到目前的；序號與字', () => {
    const v = [ver('1'), ver('2', { from: 'tweak', current: true })]
    expect([I.stepVersion([], null, 1), I.stepVersion(v, '1', -1), I.stepVersion(v, '2', 1), I.stepVersion(v, 'gone', -1), I.stepVersion(v, '1', 1)]).toEqual([null, '1', '2', '1', '2'])
    expect([I.versionLabel(v, '2'), I.versionLabel(v, 'gone'), I.versionNumber(v, '2'), I.versionNumber(v, 'gone')]).toEqual(['第 2／2 版・微調・目前', '', 2, 1])
    expect([I.placeAfter(5, 3), I.placeAfter(0, 3), I.placeAfter(2, 0)]).toEqual([3, 1, 0])
    expect(I.presetSpots([{ after: 3, stale: false }, { after: 1, stale: false }, { after: 1, stale: false }, { after: 9, stale: false }, { after: 2, stale: true }], 5, 1)).toEqual([1])
  })
  const form = I.formOf(ver('1', { params: { w: 10, h: 20, seed: 42 } }))
  it('前提：進階把那一版的種子帶進表單（42），勾選預設沒勾；玩家自己填的種子照用', () => {
    expect([form.seed, form.keepSeed, form.mode]).toEqual(['42', false, 'redraw'])
    expect(I.requestOfForm({ ...form, seed: '7' }, { adult: false, size: { w: 1, h: 1 } }).params.seed).toBe(7)
    expect(I.requestOfForm({ ...form, keepSeed: true }, { adult: false, size: { w: 1, h: 1 } }).params.seed).toBe(42)
  })
  it('S5b-10 進階的重畫沒勾「沿用這一版的種子」、也沒改種子欄：要換新的種子（ImageStudio 的說明「沒勾就換新的」）', () => {
    expect(I.requestOfForm(form, { adult: false, size: { w: 1, h: 1 } }).params.seed).toBeUndefined()
  })
  it('表單：不是數字的當沒填、空的不放；沒有底圖不帶強度與遮罩', () => {
    const r = I.requestOfForm({ ...form, seed: 'abc', w: 'x', steps: '9', cfg: '', negative: 'n', sampler: ' ', mode: 'inpaint' }, { adult: false, size: { w: 3, h: 4 }, mask: 'm' })
    expect([r.params, r.init, r.mask, r.negative, r.refs]).toEqual([{ w: 3, h: 20, steps: 9 }, undefined, { key: 'm' }, 'n', undefined])
    expect(I.formOf(ver('1', { params: { w: 1, h: 1, steps: 0, cfg: 0, strength: 0 }, seed: 0 }))).toMatchObject({ seed: '0', steps: '0', cfg: '0', strength: '0' })
  })
  it('工作的字：排隊、等待、一組裡的第幾張、規則組的；過期的舊失敗', () => {
    const j = (o: object) => I.jobText({ kind: 'scene', status: 'render', text: '畫圖中', ...o } as never)
    expect([j({}), j({ part: { n: 2, of: 3 } }), j({ part: { n: 1, of: 1 } }), j({ status: 'done', part: { n: 2, of: 3 } }), j({ status: 'review', prep: 'rules' })]).toEqual(['畫圖中', '畫圖中（第 2／3 張）', '畫圖中', '畫圖中', '用規則組組好了（AI 全關），等你確認'])
    expect(j({ status: 'queued' })).toBe(j({ status: 'queued', ahead: 0 })); expect(j({ status: 'waiting', ahead: 2 })).toContain('2'); expect(j({ kind: 'scenes', batch: { done: 1, total: 4 } })).toContain('4')
    expect([I.failLead({ part: { n: 2, of: 3 } } as never), I.failLead({} as never)]).toEqual(['第 2／3 張：', ''])
    expect([I.isStaleNoService({ error: '還沒有設定生圖服務' } as never, () => true), I.isStaleNoService({ text: '成人場景沒有設定生圖服務' } as never, (a) => !a), I.isStaleNoService({} as never, () => true)]).toEqual([true, false, false])
    expect([I.isStaleNoSource({ errorKind: 'service' } as never, () => true), I.isStaleNoSource({ errorKind: 'no_source', error: '預處理沒來源' } as never, (t) => t === 'image_prompt'), I.isStaleNoSource({ errorKind: 'no_source', adult: true } as never, (t, a) => t === 'storyboard' && a)]).toEqual([false, true, true])
    expect(new Set([I.reviewLead('rules'), I.reviewLead('none'), I.reviewLead(undefined)]).size).toBe(3)
    expect([I.figureCaption(null, () => 'x'), I.figureCaption({ rating: 'zz', plan: { characters: [{ ref: 'a' }, { ref: 'b' }] } } as never, (r) => (r === 'a' ? '甲' : undefined))]).toEqual(['', '甲・一般'])
    expect([I.isCustomTweak(null), I.isCustomTweak({ id: 'custom' })]).toEqual([false, true])
  })
  it('佇列：每一種狀態的按鈕、標題查不到不露 id、數字', () => {
    for (const s of ['queued', 'preprocess', 'review', 'waiting', 'render', 'done', 'failed', 'canceled', 'paused'] as const) { for (const a of Q.actionsOf(s)) expect(Q.ACTION_TEXT[a]).toBeTruthy(); expect(Q.actionsOf(s).length === 0).toBe(s === 'done') }
    expect([Q.actionsOf('failed', 'scenes'), Q.draggable('queued'), Q.draggable('render')]).toEqual([['retry'], true, false])
    const t = (o: object, r?: () => string | undefined) => Q.jobTitle({ kind: 'portrait', ...o } as never, () => undefined, r)
    expect([t({ subject: { kind: 'npc', id: 'tmp_1' } }), t({ report: 'r9' }), t({ report: 'r9' }, () => '昨晚'), t({})]).toEqual(['立繪・這個人物', '立繪・一則紀錄', '立繪・昨晚', '立繪'])
    expect([Q.reportLabel({ time: '', place: '' }), Q.reportLabel({ time: 'T', place: 'P', summary: '一二三四五六七八九十一二三四五六七' })]).toEqual(['', 'T P「一二三四五六七八九十一二三四五六…」'])
    const jobs = [{ id: '1', status: 'done' }, { id: '2', status: 'render' }, { id: '3', status: 'canceled' }] as never
    expect([Q.unfinished(jobs), Q.toDiscard(jobs)]).toEqual([1, ['2']])
  })
})
