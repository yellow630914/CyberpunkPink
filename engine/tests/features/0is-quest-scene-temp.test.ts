// 0is（dev/work/0is.md；dev/adr/0119）：任務成人場景的臨時對象。不變式（待編號）見工單第三節。
// 使用者 2026-12-16：「直接塞一個臨時 NPC 進去就好」——$a～$d 在場景開始時放一個生成的人，性別照設計書寫的對象與內容篩選，
// 只為這一場存在，不進名冊、不留關係。
// 一、載入檢查（cast 的格式）；二、生成（sceneSetupOf、sceneCastOpen）；三、正式世界走一遍（fc_nightingale 2a「讓它留客」：生成、開場、擋認識與互動、場景結束丟掉）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState } from '../../src'
import { ActionBlocked, Game, clone, openExt, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { SCENE_TEMP, TEMP_FLAG, interactBlock, meetNpc, readNpcs } from '../../src/features/npcs'
import { QUEST_ACTIVITY, actNode, questCast, questProblems, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { sceneCastOpen, sceneSetupOf } from '../../src/features/quest/roles'
import { sceneInterrupt, sceneRawOf } from '../../src/features/scene'
import { arrive } from '../../src/features/world'

vi.setConfig({ testTimeout: 180_000 })

/** 走過去的街區（四十二番街・中段北）。 */
const STREET = 'b_kabuki42_mid_north'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', 'hive')
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed = 3): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 線寫成進行中、立好任務點要的旗標，走到一個街區開那一點的視窗（fc_nightingale 2a 不寫 at，站在街區上就開得了）。 */
function openNode(g: Game, quest: string, node: string, flags: string[]) {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  for (const f of flags) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  g.commit(arrive(g.k, g.state, STREET))
  clearEvents(g)
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}

const addOf = (changes: readonly Change[]): Rec[] => changes.filter((c) => c.op === 'actor.add').map((c) => (c as Rec).actor)

// =================================================================================================================================
describe('0is 一：載入檢查（任務點、選項的 cast；DATA 14.12）', () => {
  const g = formalGame()
  const SCENE = { when: 'always', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', '$a']] }
  const entry = (opt: Rec): Rec => ({
    id: 'fx_zz', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' },
    nodes: [{ id: 'c', title: '搭上', kind: 'choice', options: [{ label: '好', tags: ['ntr'], success: { complete: 'good' }, ...opt }, { label: '改天', success: { complete: 'good' } }] }],
    endings: [{ id: 'good', title: '好結局' }],
  })
  const probs = (opt: Rec): string[] => questProblems(g.k, entry(opt), 'load').filter((p) => /adult_scene|cast/.test(p))

  it('寫對的：沒有錯誤', () => {
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', gen: { gender: ['female', 'futa'], occupation: '主管', wealth_min: 2, age: [25, 40] } }] })).toEqual([])
    expect(probs({ adult_scene: { ...SCENE, circles: [['$pc', 'npc_x']] } })).toEqual([])
  })

  it('用了 $a 沒寫 cast；cast 沒寫 $a 用到的那一位；不認得的代號', () => {
    expect(probs({ adult_scene: SCENE }).join('\n')).toMatch(/用了 \$a，同一處要寫 cast/)
    expect(probs({ adult_scene: { ...SCENE, circles: [['$pc', '$a', '$b']] }, cast: [{ role: 'a' }] }).join('\n')).toMatch(/用了 \$b，cast 沒有寫這一位/)
    expect(probs({ adult_scene: { ...SCENE, circles: [['$pc', '$x']] } }).join('\n')).toMatch(/\$x 不是對象的代號/)
  })

  it('cast 的格式：沒有 adult_scene、不是 1～4 位、role 不對或重複或沒用到、多的鍵、gen 的值', () => {
    expect(probs({ cast: [{ role: 'a' }] }).join('\n')).toMatch(/cast：同一處沒有 adult_scene/)
    expect(probs({ adult_scene: SCENE, cast: [] }).join('\n')).toMatch(/cast：要是 1～4 位的陣列/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a' }, { role: 'a' }] }).join('\n')).toMatch(/role：a 重複/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a' }, { role: 'b' }] }).join('\n')).toMatch(/circles、with 裡沒有 \$b/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'e' }] }).join('\n')).toMatch(/role：要是 a、b、c、d/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', npc: 'npc_x' }] }).join('\n')).toMatch(/cast\[0\]\.npc：不認得/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', gen: { gender: 'girl' } }] }).join('\n')).toMatch(/gender：要是性別/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', gen: { kind: 'citizen' } }] }).join('\n')).toMatch(/gen\.kind：不認得/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', gen: { age: 17 } }] }).join('\n')).toMatch(/age：要是 18～75/)
    expect(probs({ adult_scene: SCENE, cast: [{ role: 'a', gen: { wealth_min: 6 } }] }).join('\n')).toMatch(/wealth_min：要是 0～5/)
  })
})

// =================================================================================================================================
describe('0is 二：生成（sceneSetupOf、sceneCastOpen）', () => {
  const SCENE = { when: 'always', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', '$a', '$b']] }
  const CAST = [{ role: 'a', gen: { gender: 'female' } }, { role: 'b', gen: { gender: 'female' } }]

  it('sceneCastOpen：寫了性別的看那幾種，沒寫的照五種；全被對象篩選關掉才是 false', () => {
    const off = (...tags: string[]) => ({ contentOff: tags }) as never
    expect(sceneCastOpen(off(), [])).toBe(true)
    expect(sceneCastOpen(off('female_partner'), [{ role: 'a', gen: { gender: 'female' } }])).toBe(false)
    expect(sceneCastOpen(off('female_partner'), [{ role: 'a', gen: { gender: ['female', 'futa'] } }])).toBe(true)
    expect(sceneCastOpen(off('female_partner', 'male_partner', 'femboy_partner', 'trans_partner'), [{ role: 'a' }])).toBe(true)
    expect(sceneCastOpen(off('female_partner', 'male_partner', 'femboy_partner', 'trans_partner', 'futa_partner'), [{ role: 'a' }])).toBe(false)
  })

  it('兩位依序生成：新的角色、名字不重複、照寫的性別、帶 scene_temp 與 event_temp；$a／$b 換成 id；uid 推進一次；不改傳進來的', () => {
    const g = formalGame()
    const before = clone(SCENE)
    const r = sceneSetupOf(g.k, g.state as GameState, SCENE, 'fx_zz', CAST)!
    expect(SCENE).toEqual(before)
    const added = addOf(r.changes)
    expect(added).toHaveLength(2)
    const [a, b] = added as [Rec, Rec]
    expect(a.id).not.toBe(b.id)
    expect(a.name).not.toBe(b.name)
    for (const x of added) {
      expect(g.state.actors[x.id], '原本沒有這個人').toBeUndefined()
      expect(x.gender).toBe('female')
      expect(x.ext[SCENE_TEMP]).toBe(true)
      expect(x.ext[TEMP_FLAG]).toBe(true)
      expect(x.age).toBeGreaterThanOrEqual(18)
    }
    expect((r.setup.circles as string[][])[0]).toEqual([g.state.pc, a.id, b.id])
    expect(r.changes.filter((c) => c.op === 'uid')).toEqual([{ op: 'uid', advance: 1 }])
  })

  it('寫的性別全被對象篩選關掉：回 null（這一場不開，一筆變更都不給）', () => {
    const g = formalGame()
    const state = { ...clone(g.state), rules: { ...g.state.rules, contentOff: [...g.state.rules.contentOff, 'female_partner'] } } as GameState
    expect(sceneSetupOf(g.k, state, SCENE, 'fx_zz', CAST)).toBeNull()
  })

  it('沒寫性別：避開被關掉的性別', () => {
    const g = formalGame()
    const off = ['female_partner', 'male_partner', 'femboy_partner', 'trans_partner']
    const state = { ...clone(g.state), rules: { ...g.state.rules, contentOff: [...g.state.rules.contentOff, ...off] } } as GameState
    const r = sceneSetupOf(g.k, state, { ...SCENE, circles: [['$pc', '$a']] }, 'fx_zz', [{ role: 'a' }])!
    expect(addOf(r.changes).map((x) => x.gender)).toEqual(['futa'])
  })
})

// =================================================================================================================================
describe('0is 三：正式世界 fc_nightingale 2a「讓它留客」（cast：$a 女性）', () => {
  const LINE = 'fc_nightingale'
  const NODE = '2a'
  const LABEL = '讓它留客'

  it('選了：生成一位女性的臨時對象、場景開成；寫正文的登場角色有她；不能認識、不能互動；場景結束連關係條目一起丟，不進名冊', () => {
    const g = formalGame()
    const win = openNode(g, LINE, NODE, ['fc_nightingale_fought'])
    expect(win.options.some((o) => o.label === LABEL && !o.locked)).toBe(true)
    const d = actNode(g.k, g.state, LABEL)
    const launched = (d.launch ?? []).filter((l) => l.kind === 'scene')
    expect(launched).toHaveLength(1)
    const temp = addOf(d.changes)
    expect(temp).toHaveLength(1)
    const id = temp[0]!.id as string
    expect(temp[0]!.gender).toBe('female')
    expect(temp[0]!.ext[SCENE_TEMP]).toBe(true)
    expect((launched[0]!.setup as Rec).circles).toEqual([[g.state.pc, id]])
    expect(questCast(g.k, g.state, d)).toContain(id)

    g.commit(d)
    expect(sceneRawOf(g.state), '場景沒開起來').not.toBeNull()
    expect(g.state.actors[id]).toBeDefined()
    // 0ki：結果（旗標）等場景結束才給
    expect(g.state.flags['story:fc_nightingale_tester'] ?? g.state.flags.fc_nightingale_tester).toBeFalsy()
    // 不能認識、不能另外互動（認識了會在場景結束時升格）
    expect(() => meetNpc(g.k, g.state, id)).toThrow(ActionBlocked)
    expect(() => meetNpc(g.k, g.state, id)).toThrow(/只在這一場/)
    expect(interactBlock(g.k as never, g.state, 'npc_chat', id, null, null)).toMatch(/只在這一場/)
    // 場景裡寫了關係條目也一樣丟（一般的臨時角色有條目會升格）
    openExt(g.state, 'npcs')
    readNpcs(g.state).rel[id] = {} as never
    expect(readNpcs(g.state).rel[id]).toBeDefined()

    g.commit(sceneInterrupt(g.k, g.state))
    expect(sceneRawOf(g.state)).toBeNull()
    expect(g.state.flags['story:fc_nightingale_tester'] ?? g.state.flags.fc_nightingale_tester, '場景結束後才結算').toBeTruthy()
    expect(g.state.actors[id]).toBeUndefined()
    const s = readNpcs(g.state)
    expect(s.gen[id]).toBeUndefined()
    expect(s.rel[id]).toBeUndefined()
    for (const r of Object.values(s.rosters) as Rec[]) expect(r.ids, '不進名冊').not.toContain(id)
  })

  it('女性的對象被篩選關掉：選項照列、結果照給（旗標立起），場景不開、不生人，不走 retry', () => {
    const g = formalGame()
    g.state.rules.contentOff = [...g.state.rules.contentOff, 'female_partner']
    const win = openNode(g, LINE, NODE, ['fc_nightingale_fought'])
    expect(win.options.some((o) => o.label === LABEL && !o.locked)).toBe(true)
    const d = actNode(g.k, g.state, LABEL)
    expect((d.launch ?? []).filter((l) => l.kind === 'scene')).toEqual([])
    expect(addOf(d.changes)).toEqual([])
    expect(d.outcome.result).not.toBe('retry')
    g.commit(d)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(g.state.flags['story:fc_nightingale_tester'] ?? g.state.flags.fc_nightingale_tester).toBeTruthy()
    expect(Object.values(g.state.actors).filter((a) => a.ext[SCENE_TEMP] === true)).toEqual([])
  })
})
