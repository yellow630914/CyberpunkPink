// 白箱第 5a 批（W5a-34～W5a-40）：features/cyberware 沒走到的分支（裝、拆、修、偽造、換零件的每一條擋法；授權鎖紀錄的讀與校驗）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CYBERWARE 第 2 節（2.1 手術、2.2 部位的代號）、第 5 節（授權鎖：付清、破解、偽造）；DOWNTIME 3.1 節（修理）；CRAFTING 8.1 節（換零件）；dev/adr/0019 P1～P6、P11、P12、P45。
// 一局：makeBodyGame（bodyWorld 的義眼 II、義臂 III、皮下裝甲 II、橋；診所街 F1 正規診所）。身上的義體用內建來源的效果 cyber_install 直接裝上。

import { describe, expect, it } from 'vitest'
import type { Change, ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import {
  cyberOf, forgeProblems, forgeQuote, installProblems, modifyProblems, removeProblems, repairDraft, repairProblems, repairQuote,
} from '../../src/features/cyberware'
import { lockProblems, readLock } from '../../src/features/cyberware/lock'
import { BODY_BLOCKS, applyEffects, giveItem, giveProduct, makeActor, makeBodyGame, standAt } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeBodyGame>['game']

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
function install(g: G, fx: Rec): string {
  const before = new Set(cyberOf(g.state, 'pc').map((p) => p.uid))
  expect(applyEffects(g, [{ kind: 'cyber_install', ...fx }]).errors).toEqual([])
  return cyberOf(g.state, 'pc').find((p) => !before.has(p.uid))!.uid
}
function patchPieces(g: G, fn: (p: Rec) => Rec) {
  const ext = structuredClone(g.state.actors.pc!.ext.cyber) as Rec
  ext.pieces = ext.pieces.map(fn)
  g.commit(sys([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: ext }]))
}

describe('W5a-34 裝義體的擋法（CYBERWARE 2.1 節「手術」、2.2 節「部位的代號」；surgery.ts 的 planInstall）', () => {
  it('找不到角色、沒說誰動刀（via 不認得）：只回一句', () => {
    const { game: g } = makeBodyGame()
    giveProduct(g, 'bp_tw_eye', 'u_eye')
    expect(installProblems(g.k, g.state, { actor: 'nobody', uid: 'u_eye', via: 'clinic' })).toEqual(['找不到這個角色。'])
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_eye', via: 'doctor' as never })).toEqual(['要說是誰動刀。'])
  })

  it('背包裡的東西不是成品：零件是「這不是能裝的義體。」、武器的成品是「…不是義體。」', () => {
    const { game: g } = makeBodyGame()
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'nope', via: 'clinic' })).toEqual(['背包裡沒有這一件。'])
    giveProduct(g, 'bp_tw_pistol', 'u_gun')
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_gun', via: 'clinic' }).at(-1)).toMatch(/不是義體。$/)
  })

  it('換橋另走一條路；手臂不說左右要問；不用橋的皮下裝甲在沒有橋時不會被擋「要接在橋上」', () => {
    const { game: g } = makeBodyGame()
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    giveProduct(g, 'bp_tw_bridge', 'u_br')
    giveProduct(g, 'bp_tw_arm', 'u_arm')
    giveProduct(g, 'bp_tw_plating', 'u_pl')
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_br', via: 'clinic' })).toContain('換橋是另一種手術。')
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_arm', via: 'clinic' })).toContain('手臂要說是左邊還是右邊。')
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_pl', via: 'clinic' })).not.toContain('這件義體要接在橋上，你還沒有橋。')
  })

  it('同一個部位的槽滿了（眼睛 2 格）：第三顆義眼擋「眼睛的槽已經滿了。」', () => {
    const { game: g } = makeBodyGame()
    install(g, { blueprint: 'bp_tw_eye' })
    install(g, { blueprint: 'bp_tw_eye' })
    giveProduct(g, 'bp_tw_eye', 'u_eye3')
    expect(installProblems(g.k, g.state, { actor: 'pc', uid: 'u_eye3', via: 'clinic' }).some((p) => /槽已經滿了。$/.test(p))).toBe(true)
  })
})

describe('W5a-35 拆義體的擋法（CYBERWARE 2.1 節；第 5 節「授權鎖」；surgery.ts 的 planRemove）', () => {
  it('找不到角色、via 不認得、身上沒有這一件：各只回一句', () => {
    const { game: g } = makeBodyGame()
    expect(removeProblems(g.k, g.state, { actor: 'nobody', uid: 'x', via: 'clinic' })).toEqual(['找不到這個角色。'])
    expect(removeProblems(g.k, g.state, { actor: 'pc', uid: 'x', via: 'vet' as never })).toEqual(['要說是誰動刀。'])
    expect(removeProblems(g.k, g.state, { actor: 'pc', uid: 'x', via: 'clinic' })).toEqual(['身上沒有這一件義體。'])
  })

  it('橋不能用一般的拆；被授權鎖鎖住的要先解鎖；兩條都列，不提前收工', () => {
    const { game: g } = makeBodyGame()
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    // 橋不能用效果裝（「橋不能這樣裝」），直接在存檔裡放一座：拿一件義眼改成橋的設計圖與槽
    const br = install(g, { blueprint: 'bp_tw_plating' })
    const eye = install(g, { blueprint: 'bp_tw_eye', lock: { kind: 'subscription', owed: 30 } })
    patchPieces(g, (p) => (p.uid === eye ? { ...p, off: { why: 'lock' } } : p.uid === br ? { ...p, bp: 'bp_tw_bridge', slot: 'bridge', parts: {} } : p))
    expect(removeProblems(g.k, g.state, { actor: 'pc', uid: br, via: 'clinic' })).toContain('橋不能這樣拆，換橋是另一種手術。')
    expect(removeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' })).toContain('有授權鎖，要先解鎖。')
  })
})

describe('W5a-36 修理的擋法（DOWNTIME 3.1 節「修理」；CYBERWARE 第 5 節；repair.ts 的 planRepair）', () => {
  function broken() {
    const { game: g } = makeBodyGame()
    const eye = install(g, { blueprint: 'bp_tw_eye' })
    return { g, eye }
  }

  it('找不到角色、via 不認得、身上沒有：各只回一句；沒壞的「沒有壞。」', () => {
    const { g, eye } = broken()
    expect(repairProblems(g.k, g.state, { actor: 'nobody', uid: eye, via: 'clinic' })).toEqual(['找不到這個角色。'])
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'garage' as never })).toEqual(['要說是誰修。'])
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: 'nope', via: 'clinic' })).toEqual(['身上沒有這一件義體。'])
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' })).toContain('義眼 II沒有壞。')
  })

  it('不在那一級的診所：「這裡沒有正規診所。」；站上正規診所就沒有這一條，報價收修理費', () => {
    const { g, eye } = broken()
    patchPieces(g, (p) => ({ ...p, off: { why: 'broken' } }))
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' })).toContain('這裡沒有正規診所。')
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' })).toEqual([])
    expect(repairQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' })!.fee).toBeGreaterThan(0)
  })

  it('自己修：動手的人不存在、不在隊上各一句；不在診所也不在住處要說地方；擋下時 repairDraft 丟第一條、狀態不動', () => {
    const { g, eye } = broken()
    patchPieces(g, (p) => ({ ...p, off: { why: 'broken' } }))
    g.commit(sys([{ op: 'actor.add', actor: makeActor({ id: 'stranger', name: '路人', role: 'companion' }) } as unknown as Change]))
    const ghost = repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'self', by: 'ghost' })
    expect(ghost).toContain('找不到動手的人。')
    expect(repairQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'self', by: 'ghost' })!.self).toBeUndefined()
    if (g.state.actors.stranger && !g.state.party.includes('stranger')) {
      expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'self', by: 'stranger' })).toContain('動手的人要是主角或隊上的人。')
    }
    const own = repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'self' })
    expect(own.some((p) => /^自己修要在/.test(p))).toBe(true)
    const before = JSON.stringify(g.state.actors.pc!.ext.cyber)
    expect(reasonOf(() => repairDraft(g.k, g.state, { actor: 'pc', uid: eye, via: 'self' }))).toBe(own[0])
    expect(JSON.stringify(g.state.actors.pc!.ext.cyber)).toBe(before)
    // 診所裡自己修：地方的那一條沒有了，報價帶自己修的 DC
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    expect(repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'self' })).toEqual([])
    expect(repairQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'self' })!.self).toMatchObject({ by: 'pc' })
  })
})

describe('W5a-37 偽造授權的擋法（CYBERWARE 第 5 節「偽造」；forge.ts 的 plan）', () => {
  it('找不到角色、via 不認得、身上沒有：各只回一句；沒有鎖的那一件「沒有授權鎖可以偽造。」', () => {
    const { game: g } = makeBodyGame()
    const plain = install(g, { blueprint: 'bp_tw_plating' })
    expect(forgeProblems(g.k, g.state, { actor: 'nobody', uid: plain, via: 'partner' })).toEqual(['找不到這個角色。'])
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: plain, via: 'clinic' as never })).toEqual(['要說是請夥伴辦還是請中間人辦。'])
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: 'nope', via: 'broker' }).at(-1)).toBe('身上沒有這一件義體。')
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: plain, via: 'broker' })).toContain('皮下裝甲 II沒有授權鎖可以偽造。')
  })

  it('請夥伴：沒選人、選的人不在、不在隊上各一句，報價不算 DC；選了自己算出 DC 與機率', () => {
    const { game: g } = makeBodyGame()
    const eye = install(g, { blueprint: 'bp_tw_eye', lock: { kind: 'contract', holder: 'f_corp', owed: 10 } })
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'partner' })).toContain('要選一位夥伴來偽造。')
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'partner', by: 'ghost' })).toContain('要選一位夥伴來偽造。')
    g.commit(sys([{ op: 'actor.add', actor: makeActor({ id: 'stranger', name: '路人', role: 'companion' }) } as unknown as Change]))
    if (g.state.actors.stranger && !g.state.party.includes('stranger')) {
      expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'partner', by: 'stranger' })).toContain('偽造的人要是主角或隊上的人。')
    }
    expect(forgeQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'partner' })!.dc).toBeNull()
    const q = forgeQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'partner', by: 'pc' })!
    expect(q.dc).toBeGreaterThan(0)
    expect(q.chance).toBeGreaterThanOrEqual(0)
    expect(q.holder).toBe('f_corp')
  })

  it('請中間人：錢不夠擋（指定付現金而現金不夠）；價錢照成品價 × forge_fee', () => {
    const { game: g } = makeBodyGame({ patch: { money: { cred: 0, cash: 0 } } })
    const eye = install(g, { blueprint: 'bp_tw_eye', lock: { kind: 'subscription', owed: 10 } })
    const q = forgeQuote(g.k, g.state, { actor: 'pc', uid: eye, via: 'broker', pay: 'cash' })!
    expect(q.fee).toBeGreaterThan(0)
    expect(q.pay).toBeNull()
    expect(forgeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'broker', pay: 'cash' }).some((p) => p.includes('偽造的價錢'))).toBe(true)
  })
})

describe('W5a-38 換零件的擋法（CRAFTING 8.1 節「換零件」；modify.ts 的 planModify）', () => {
  it('找不到角色、via 不認得、身上沒有：各只回一句', () => {
    const { game: g } = makeBodyGame()
    expect(modifyProblems(g.k, g.state, { actor: 'nobody', uid: 'x', type: 'sensor', part: 'pt_tw_lens', via: 'clinic' })).toEqual(['找不到這個角色。'])
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: 'x', type: 'sensor', part: 'pt_tw_lens', via: 'x' as never })).toEqual(['要說是誰動刀。'])
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: 'x', type: 'sensor', part: 'pt_tw_lens', via: 'clinic' })).toEqual(['身上沒有這一件義體。'])
  })

  it('沒有這一類的槽、槽的位置超出、背包沒有零件、背包的東西不是零件、有授權鎖：各一句', () => {
    const { game: g } = makeBodyGame()
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    const eye = install(g, { blueprint: 'bp_tw_eye' })
    const locked = install(g, { blueprint: 'bp_tw_eye', lock: { kind: 'subscription', owed: 0 } })
    giveItem(g, 'pt_tw_lens')
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'plate', part: 'pt_tw_lens', via: 'clinic' }).some((p) => /的槽。$/.test(p) && p.startsWith('這張設計圖沒有'))).toBe(true)
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: 'pt_tw_lens', via: 'clinic', index: 3 }).some((p) => p.includes('的槽沒有第 4 個位置。'))).toBe(true)
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: 'pt_none', via: 'clinic' })).toContain('背包裡沒有可以拿來換的零件「pt_none」。')
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: '', via: 'clinic' })).toContain('背包裡沒有可以拿來換的零件「」。')
    giveProduct(g, 'bp_tw_plating', 'u_pl')
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: 'u_pl', via: 'clinic' })).toContain('背包裡的「u_pl」不是零件。')
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: locked, type: 'sensor', part: 'pt_tw_lens', via: 'clinic' })).toContain('有授權鎖的義體要先解鎖。')
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: 'pt_tw_lens', via: 'clinic' })).toEqual([])
  })

  it('身上那一件的設計圖不見了（存檔裡的 bp 改名）：「…沒有零件可以換。」', () => {
    const { game: g } = makeBodyGame()
    const eye = install(g, { blueprint: 'bp_tw_eye' })
    patchPieces(g, (p) => (p.uid === eye ? { ...p, bp: 'bp_gone' } : p))
    expect(modifyProblems(g.k, g.state, { actor: 'pc', uid: eye, type: 'sensor', part: 'pt_tw_lens', via: 'clinic' })).toEqual(['bp_gone沒有零件可以換。'])
  })
})

describe('W5a-39 授權鎖的紀錄（CYBERWARE 第 5 節「授權鎖」；dev/adr/0019 P11；lock.ts 的 readLock、lockProblems）', () => {
  it('readLock：不是物件、kind 不認得是 undefined；owed 不是正整數當 0；holder、weekly 壞掉就不帶', () => {
    expect(readLock(null)).toBeUndefined()
    expect(readLock({ kind: 'rent', owed: 3 })).toBeUndefined()
    expect(readLock({ kind: 'contract', owed: -5 })).toEqual({ kind: 'contract', owed: 0 })
    expect(readLock({ kind: 'contract', owed: 1.5, holder: '', weekly: -1 })).toEqual({ kind: 'contract', owed: 0 })
    expect(readLock({ kind: 'subscription', owed: 7, holder: 'f_corp', weekly: 0 })).toEqual({ kind: 'subscription', owed: 7, holder: 'f_corp', weekly: 0 })
  })

  it.each<[string, unknown, string[]]>([
    ['不是物件', 'subscription', ['lock 要是 { kind, holder?, weekly?, owed? }']],
    ['kind 不認得', { kind: 'rent' }, ['lock.kind 只能是 subscription、contract']],
    ['holder 是空字串', { kind: 'contract', holder: '' }, ['lock.holder 要是勢力或 NPC 的 id']],
    ['weekly 是負數', { kind: 'contract', weekly: -1 }, ['lock.weekly 要是 0 以上的整數']],
    ['owed 是小數', { kind: 'contract', owed: 0.5 }, ['lock.owed 要是 0 以上的整數']],
    ['全部合格', { kind: 'subscription', holder: 'f_corp', weekly: 0, owed: 0 }, []],
  ])('lockProblems：%s', (_n, raw, want) => {
    expect(lockProblems(raw)).toEqual(want)
  })

  it('cyber_install 帶壞掉的 lock：校驗擋下，不裝', () => {
    const { game: g } = makeBodyGame()
    const n = cyberOf(g.state, 'pc').length
    const r = applyEffects(g, [{ kind: 'cyber_install', blueprint: 'bp_tw_eye', lock: { kind: 'rent' } }])
    expect(r.errors.length).toBeGreaterThan(0)
    expect(cyberOf(g.state, 'pc').length).toBe(n)
  })
})

describe('W5a-40 存讀檔前後（dev/adr/0019 P45：身上的義體與鎖都在 actor.ext 裡）', () => {
  it('壞掉、鎖住的義體讀檔後擋法一樣', async () => {
    const { game: g } = makeBodyGame()
    const eye = install(g, { blueprint: 'bp_tw_eye', lock: { kind: 'subscription', owed: 30 } })
    patchPieces(g, (p) => (p.uid === eye ? { ...p, off: { why: 'lock' } } : p))
    const before = { rm: removeProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' }), rp: repairProblems(g.k, g.state, { actor: 'pc', uid: eye, via: 'clinic' }) }
    const loaded = JSON.parse(JSON.stringify(g.state))
    expect({ rm: removeProblems(g.k, loaded, { actor: 'pc', uid: eye, via: 'clinic' }), rp: repairProblems(g.k, loaded, { actor: 'pc', uid: eye, via: 'clinic' }) }).toEqual(before)
    expect(before.rm).toContain('有授權鎖，要先解鎖。')
  })
})
