// v0.1.9 H12 真 AI 實玩找到的小修（dev/reports/retest-v019.md 的 B 節）。不變式 5183～5186：
//   1. 自由行動付的錢：付的是標價的整數倍、判定或玩家的話對得上件數或總額時照 AI 交的（買三瓶汽水當場分掉兩瓶）；其餘照舊換成標價 × 拿到的件數。
//   2. 護送委託出發之後，請求的 <here> 寫要護送的人同行；還沒出發、交出去之後、不是護送、本來就在隊上不寫；守在原地的那一種只有最後一段寫在場。
//   3. 任務點「約在這裡」的人，歷練點那一行不寫「沒有同行」；其他不在隊上的人照舊。
//   4. 判定卡：判定定案之後，數字、屬性、難度與成敗都是定案的那一次。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game, effectCtx, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { EXT as COMMISSION, chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { QUEST_ACTIVITY, actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { hereEscortRow } from '../../src/shell/ai/promptData'
import { netItems, reconcileSpend } from '../../src/shell/ai/rewardFormat'
import { judgingOf } from '../../src/shell/live'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

describe('H12-1 不變式 5183：付的錢對得上件數或總額時照 AI 交的', () => {
  const soda = { id: 'soda', name: '汽水', price: 5 }
  const paid = (pay: number, got: number, player: string, reason = '', degree = 'success', goods = [soda]): number =>
    ((reconcileSpend([{ kind: 'cash', amount: -pay }, { kind: 'item', id: 'soda', qty: got }], goods, player, { text: reason, degree }) as Rec[])[0]!).amount
  const three = '在東門外的路邊攤買三瓶汽水，分給小麥和雷，順便問攤販最近鏽帶有什麼消息。'

  it('買三瓶、當場分掉，背包只多一瓶請的：付 15 照付 15', () => {
    expect(paid(15, 1, three, '你三瓶汽水一次付清，一瓶五塊，共十五塊，攤販難得遇到不殺價的客人。攤販又塞給你一瓶，說算他請的。', 'critical')).toBe(-15)
    // 只有玩家的話寫了件數
    expect(paid(15, 1, three)).toBe(-15)
    // 玩家沒寫件數：判定寫了件數，或單價與總額都寫了
    expect(paid(15, 1, '買汽水分給小麥和雷', '你買了三瓶汽水。')).toBe(-15)
    expect(paid(15, 1, '買汽水分給小麥和雷', '一瓶五塊，共十五塊。')).toBe(-15)
    expect(paid(15, 1, '買汽水分給小麥和雷', '你拿了三瓶，付了十五塊。')).toBe(-15)
  })
  it('一次買兩樣，其中一樣當場吃掉：總和對得上玩家說的件數', () => {
    const noodle = { id: 'noodle', name: '街邊的麵', price: 4 }
    expect(paid(18, 2, '買兩瓶汽水和兩碗街邊的麵', '', 'success', [soda, noodle])).toBe(-18)
    expect(paid(17, 2, '買兩瓶汽水和兩碗街邊的麵', '', 'success', [soda, noodle])).toBe(-10)
  })
  it('買三瓶又當場分掉兩瓶（+3、−2）：合成一筆 +1，不拿原本的背包去查那 −2；沒有拿到的交出照舊', () => {
    const it3 = (id: string, qty: number): Rec => ({ kind: 'item', id, qty })
    expect(netItems([{ kind: 'cash', amount: -15 }, it3('soda', 3), it3('soda', -2)])).toEqual([{ kind: 'cash', amount: -15 }, it3('soda', 1)])
    expect(netItems([it3('soda', 2), it3('soda', -2)])).toEqual([])
    expect(netItems([it3('soda', 1), it3('soda', -3)])).toEqual([it3('soda', -2)])
    expect(netItems([it3('soda', -1), it3('tea', 2)])).toEqual([it3('soda', -1), it3('tea', 2)])
  })
  it('照舊擋：金額亂寫、不是整數倍、沒有對得上的字、一杯收兩杯的錢、白撿的不收', () => {
    expect(paid(14, 1, three)).toBe(-5)
    expect(paid(20, 1, three)).toBe(-5)
    expect(paid(15, 1, '買汽水')).toBe(-5)
    expect(paid(10, 1, '買一瓶汽水', '你付了十塊。')).toBe(-5)
    expect(paid(10, 1, '買汽水', '你付了十塊，三個人站在攤子前。')).toBe(-5)
    expect(paid(10, 2, '買一瓶汽水', '投下五塊，滾出兩瓶汽水。')).toBe(-5)
    expect(paid(2, 1, '買汽水')).toBe(-5)
    expect(paid(5, 2, '買兩瓶汽水')).toBe(-10)
  })
  it('沒買成那麼多（失敗）：玩家說的件數不算，判定寫了才算', () => {
    expect(paid(15, 1, three, '只剩一瓶。', 'fail')).toBe(-5)
    expect(paid(10, 2, '買一瓶汽水', '又多滾出一瓶沒人取走的。', 'fail')).toBe(-5)
    expect(paid(15, 1, three, '你付了三瓶汽水的錢，攤販只給得出一瓶。', 'fail')).toBe(-15)
  })
})

// ---- 用引擎走 ----
const LINE = {
  id: 'fx_h12', title: '迷路的包裹', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' },
  nodes: [
    { id: 'a', title: '在市場打聽', kind: 'choice', at: { where: 'npc', npc: 'npc_xiaomai' }, options: [{ label: '問', success: { set_flags: ['fx_h12_a'], xp: 3 } }, { label: '算了', success: { set_flags: ['fx_h12_a'] } }] },
    { id: 'b', title: '回家', kind: 'story', requires: { flags: ['fx_h12_a'] }, at: { where: 'npc', npc: 'npc_xiaomai' }, text: '燈關了。', success: { xp: 3, complete: true } },
  ],
}
const ROSTER = ['npc_xiaomai', 'npc_ray']
function newGame(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }, { id: 'h12', content: { quest: [LINE] } }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 17 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '林夏', role: 'pc', gender: 'female', sink: 120 } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  g.state.actors.npc_xiaomai = makeActor({ id: 'npc_xiaomai', name: '小麥', role: 'npc' } as never)
  g.state.actors.npc_ray = makeActor({ id: 'npc_ray', name: '雷', role: 'npc' } as never)
  // 名冊上的人：只要條件 in_roster 成立
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'in_roster' ? ROSTER.includes(c.who) : c?.kind === 'npc_near' || c?.kind === 'npc_here' ? true : test(c as never, ctx))) as never
  return g
}
const calm = (g: Game): void => { delete g.state.ext.director }
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'test.set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })

describe('H12-2 不變式 5184：護送委託出發之後，<here> 寫要護送的人同行', () => {
  const com = (id: string): Rec => PACK.content.commission!.find((q) => q.id === id)!
  /** 直接把副本擺到第 n 段的那一步（milestone 做完一段就是下一段的 face；全部做完是 done）；play 真的進圖 */
  const put = (g: Game, stage: number, step: 'face' | 'play' | 'done'): void => {
    const x = g.state.ext[COMMISSION] as Rec
    const raw = (x.run ?? x) as Rec
    raw.stage = stage
    raw.step = step === 'done' ? 'done' : 'face'
    if (step !== 'play') return
    calm(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    calm(g)
    if (readRun(g.state)!.step !== 'play') g.commit(chooseBranch(g.k, g.state, readRun(g.state)!.def.stages[stage - 1]!.faces.meat!.branches[0]!.id))
    calm(g)
    expect(readRun(g.state)!.step).toBe('play')
  }
  const start = (def: Rec): Game => { const g = newGame(); g.launch('commission', { def: def as never }, { by: 'test' }); calm(g); return g }
  /** 每一段：還沒選面、進去之後各問一次 */
  const walk = (def: Rec): Array<string | undefined> => {
    const g = start(def)
    const out: Array<string | undefined> = []
    for (let n = 1; n <= def.stages.length; n++) {
      for (const step of ['face', 'play'] as const) { put(g, n, step); out.push(hereEscortRow(g.state)) }
    }
    put(g, def.stages.length + 1, 'done')
    out.push(hereEscortRow(g.state))
    return out
  }
  const row = (who: string): string => `同行：${who}（要護送的，跟著你一起走）`

  it('第一段是出發前的安排，不寫；第二段選了面開始寫，到交出去為止', () => {
    const def = { ...com('fx_mara_c_2'), id: 'cm_h12', who: '要換東家的技師柯頓' }
    const w = row('要換東家的技師柯頓')
    expect(walk(def)).toEqual([undefined, undefined, undefined, w, w, w, undefined])
  })
  it('守在原地的那一種（最後一段不是送到哪）：只有最後一段寫在場', () => {
    const w = '在場：半夢的人偶與保管櫃（要護送的）'
    const out = walk(com('fx_monroe_c_fourth'))
    expect(out.slice(0, -2).every((x) => x === undefined)).toBe(true)
    expect(out.slice(-2)).toEqual([w, undefined])
  })
  it('不是護送、沒寫 who、那個人本來就在隊上：不寫', () => {
    const def = com('fx_mara_c_2')
    const no = JSON.parse(JSON.stringify(def)) as Rec
    delete no.who
    expect(walk({ ...no, id: 'cm_h12_no' }).every((x) => x === undefined)).toBe(true)
    const g = start({ ...def, id: 'cm_h12_mate', who: '小麥' })
    put(g, 2, 'play')
    expect(hereEscortRow(g.state)).toBe(row('小麥'))
    g.state.party.push('npc_xiaomai')
    expect(hereEscortRow(g.state)).toBeUndefined()
    expect(hereEscortRow(newGame().state)).toBeUndefined()
  })
  it('請求的 <here> 在「隊伍」後面只多這一行', () => {
    const g = start({ ...com('fx_mara_c_2'), id: 'cm_h12_req', who: '柯頓' })
    put(g, 1, 'play')
    const rows = (): string[] => g.k.prompts.data.get('here')!.rows(g.state, { who: [], ids: [] } as never) as string[]
    expect(rows().some((r) => r.includes('同行：'))).toBe(false)
    put(g, 2, 'play')
    const all = rows()
    const i = all.findIndex((r) => r.startsWith('隊伍：'))
    expect(all[i + 1]).toBe(row('柯頓'))
    expect(all.filter((r) => r.startsWith('同行：'))).toHaveLength(1)
  })
})

describe('H12-3 不變式 5185：約在這裡的人不寫「沒有同行」', () => {
  function begin(): Game {
    const g = newGame()
    const s = readStore(g.state)
    s.active.fx_h12 = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    commit(g, [storeChange(s) as Change])
    g.launch(QUEST_ACTIVITY, { quest: 'fx_h12', node: 'a' })
    return g
  }
  it('任務點結算（與當場走完的故事點）的歷練點：對象不寫，其他留在家的照舊；拿到的點數不變', () => {
    const g = begin()
    const r = g.commit(actNode(g.k, g.state, '問'))[0]!
    expect(r.outcome.summary).toContain('歷練點 +3；小麥 +1、雷（沒有同行） +1')
    const s = JSON.stringify(g.launch(QUEST_ACTIVITY, { quest: 'fx_h12', node: 'b' }))
    expect(s).toContain('小麥 +1、雷（沒有同行） +1')
    expect(s).not.toContain('小麥（沒有同行）')
  })
  it('視窗開著時的自由行動（算回報的歷練點）也一樣；沒有開著的任務點照舊寫', () => {
    const line = (g: Game): string => g.k.effects.resolve([{ kind: 'xp', amount: 10 }], effectCtx(g.k as never, g.state, { source: 'ai' })).lines[0]!
    expect(line(begin())).toBe('歷練點 +10；小麥 +3、雷（沒有同行） +3')
    expect(line(newGame())).toBe('歷練點 +10；小麥（沒有同行） +3、雷（沒有同行） +3')
  })
})

describe('H12-4 不變式 5186：判定卡的數字、難度與成敗是同一次', () => {
  const roll = (attr: string, label: string, mod: number, dc: number, degree: string) => ({ natural: 11, total: 11 + mod, dc, degree, parts: [{ label, value: mod, source: 'attr' }], attr })
  const pending = { input: { kind: 'free', text: '點一杯咖啡' }, actor: 'pc', attr: 'intellect', refDc: 13, roll: roll('intellect', '智識', 1, 13, 'fail'), reroll: 0, history: [], minutes: 10, maxMinutes: 60, grade: 1 }
  const view = (draft: Rec): Rec => {
    const g = newGame()
    const run = { status: 'running', id: 'r1', template: { chain: 'free_action' }, steps: [], draft: { roll: pending, ...draft }, input: {}, stepName: (id: string) => id, isTextStep: () => false }
    return judgingOf(g.k, g.state, run as never, '自由行動', new Map([['free:11:0', []]]))!.check as Rec
  }
  it('判定換了屬性與難度：總值、加值、DC、成敗都照判定的那一次；參考難度不變', () => {
    const judged = view({ judge: { judgment: { degree: 'success', attr: 'charm', dc: 12, roll: roll('charm', '魅力', 4, 12, 'success') } } })
    expect(judged).toMatchObject({ natural: 11, total: 15, dc: 12, refDc: 13, degree: '成功', parts: [{ label: '魅力', value: 4 }] })
  })
  it('還沒定案：是先擲的那一次，整組一致', () => {
    expect(view({})).toMatchObject({ natural: 11, total: 12, dc: 13, degree: '失敗', parts: [{ label: '智識', value: 1 }] })
  })
})
