// fix-v017 F14（dev/work/fix-v017-waves.md；EVENTS_CITY 的家園事件）：`rest` 觸發點坐著喘口氣與睡醒都會丟，寫「你醒過來」的事件只在真的剛睡醒時抽。讀正式包。
// 不變式 4870：home 範圍、`rest` 觸發的事件裡，開頭寫人剛醒的，睡一覺之後條件成立、坐著喘口氣之後不成立；刺客另有醒著的那一件，兩件不會同時抽得到。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Condition, Game } from '../../src'
import { allFeatures } from '../../src/features'
import { breathDraft, sleepDraft } from '../../src/features/rest'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const REST = C.event!.filter((e) => e.scope === 'home' && (e.triggers as string[]).includes('rest'))
const WAKING = REST.filter((e) => /醒/.test(e.text as string))
const SLEPT = 'slept_within'

const game = (): Game => makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never }).game
const ofSleep = (e: Rec): Condition[] => (e.requires.of as Rec[]).filter((c) => c.kind === SLEPT || (c.kind === 'not' && c.of.kind === SLEPT)) as never
const met = (g: Game, e: Rec): boolean => ofSleep(e).every((c) => g.k.conditions.test(c, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }))
const get = (id: string): Rec => REST.find((e) => e.id === id)!

describe('不變式 4870：fix-v017 F14：家門事件的開頭照人在不在睡分開', () => {
  it('寫剛醒的都要剛睡醒；清單裡有刺客、半夜的談話、家用機娘、監視器', () => {
    expect(WAKING.map((e) => e.id)).toEqual(expect.arrayContaining(['hm_door_assassin', 'hm_res_night_talk', 'hm_res_droid', 'hm_sleep_alarm']))
    for (const e of WAKING) expect(ofSleep(e), e.id).toHaveLength(1)
    expect(get('hm_door_assassin_awake').text).not.toMatch(/醒|睡/)
  })

  it('沒睡過、坐著喘口氣：只有醒著的那一件；睡一覺醒來反過來；醒來再坐一小時又換回醒著的', () => {
    const g = game()
    const pair = (): boolean[] => [met(g, get('hm_door_assassin')), met(g, get('hm_door_assassin_awake'))]
    g.commit(breathDraft(g.k, g.state))
    expect(pair()).toEqual([false, true])
    for (const e of WAKING) expect(met(g, e), e.id).toBe(false)
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(pair()).toEqual([true, false])
    for (const e of WAKING) expect(met(g, e), e.id).toBe(true)
    g.commit(breathDraft(g.k, g.state))
    expect(pair()).toEqual([false, true])
  })
})
