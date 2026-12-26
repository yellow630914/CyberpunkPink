// 0gz⑤／0ey（建議組合不選橋、選了沒有橋之後第 9 步放進要橋的甲板）、0gz⑥（露宿醒來遇到「門鈴響、你拉開門」的在家事件）。
// dev/work/0gz-0gj-0gg.md；CHARACTER 2.2 節（建議組合的資料）、EVENTS_CITY 的 hm_ 事件。
// 不變式 3074：①每個出身的建議組合都有橋（企業、車族、歡場補了蜂巢通用型-100）；②草稿已經選了「沒有橋」時，建議組合不放需要橋的裝備（入門甲板），
//   裝備步按建議不會卡住下一步；草稿沒選橋或選的是建議的那座橋時，建議組合照舊。③ hm_ 六件在家事件都要「人在家」（requires 有 at_home）：睡在外面（rest 觸發點照樣會丟）不抽。
//
// 用正式包（engine/packs/base/pack.json；環境變數 CPP_0GZ_PACK 可以換成建到 scratchpad 的包）。資料還沒重建的那幾條（①③）照 skipIf 跳過，重建之後就跑。
// ②用正式包的蜂巢（有入門甲板）：不靠這一次的資料改動。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentEntry } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { creationLimits, cyberStepBlock, gearStepBlock, suggestedKit } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

type Rec = Record<string, unknown>
const PACK_PATH = process.env.CPP_0GZ_PACK || fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const pack = JSON.parse(readFileSync(PACK_PATH, 'utf-8')) as { content: Record<string, Rec[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const game = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
function baseDraft(g: Game, origin: string, extra: Partial<CreationDraft> = {}): CreationDraft {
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
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], ...extra } as CreationDraft
}

const dataReady = (pack.content.origin as Array<{ id: string; suggested?: { bridge?: string | null } }>).every((o) => o.suggested?.bridge !== undefined)

describe.skipIf(!dataReady)('0gz⑤：每個出身的建議組合都有橋（按「出身的建議組合」第 6 步就完整）', () => {
  for (const origin of ORIGINS) {
    it(`${origin}：suggestedKit.bridge 有值，按下去之後橋與義體那一步沒有「要選一座橋」的擋`, () => {
      const g = game()
      const draft = baseDraft(g, origin)
      const kit = suggestedKit(g.k, g.state, draft)
      expect(kit.has).toBe(true)
      expect(typeof kit.bridge).toBe('string')
      // 補了橋之後點數仍放得下：企業、車族、歡場的建議裝備沒有因此被裁
      if (['corp', 'nomad', 'pleasure'].includes(origin)) expect(kit.trimmed).toEqual([])
      const applied = { ...draft, bridge: kit.bridge, cyber: kit.cyber, gear: kit.gear } as CreationDraft
      expect(cyberStepBlock(g.k, g.state, applied)?.reason ?? null).toBeNull()
    })
  }
})

describe('0ey F2：草稿選了「沒有橋」，裝備步的建議組合不放要橋的入門甲板', () => {
  it('蜂巢：沒選橋時建議組合帶入門甲板；選了沒有橋（bridge: null）之後甲板被裁掉、其餘照放，裝備步不再被擋', () => {
    const g = game()
    const open = suggestedKit(g.k, g.state, baseDraft(g, 'hive'))
    expect(open.gear.map((x) => x.id)).toContain('cyb_starter_deck_100')
    const none = suggestedKit(g.k, g.state, baseDraft(g, 'hive', { bridge: null }))
    expect(none.gear.map((x) => x.id)).not.toContain('cyb_starter_deck_100')
    expect(none.trimmed).toContain('cyb_starter_deck_100')
    expect(none.gear.length).toBe(open.gear.length - 1)
    // 套進草稿：裝備步沒有因為甲板而擋
    const applied = baseDraft(g, 'hive', { bridge: null, gear: none.gear })
    const reason = gearStepBlock(g.k, g.state, applied)?.reason ?? null
    const baseline = gearStepBlock(g.k, g.state, baseDraft(g, 'hive', { bridge: null, gear: [] }))?.reason ?? null
    expect(reason === null || reason === baseline).toBe(true)
  })

  it('選的是建議的那座橋：照舊帶甲板（不誤裁）', () => {
    const g = game()
    const sg = (g.k.content.get('origin', 'hive') as ContentEntry & { suggested?: { bridge?: string } }).suggested!.bridge!
    const kit = suggestedKit(g.k, g.state, baseDraft(g, 'hive', { bridge: sg }))
    expect(kit.gear.map((x) => x.id)).toContain('cyb_starter_deck_100')
    expect(kit.trimmed).not.toContain('cyb_starter_deck_100')
  })
})

describe.skipIf(!(pack.content.event as Array<{ id: string; requires?: unknown }>).some((e) => e.id === 'hm_res_hiding' && JSON.stringify(e.requires ?? {}).includes('at_home')))('0gz⑥：在家事件要人在家', () => {
  const HM = ['hm_door_assassin', 'hm_nb_leak', 'hm_res_night_talk', 'hm_res_droid', 'hm_sleep_alarm', 'hm_res_hiding']
  it('六件 hm_ 在家事件的 requires 都有 at_home（rest 觸發點睡在外面也會丟，沒有它就會在千本通醒來聽見門鈴）', () => {
    const events = pack.content.event as Array<{ id: string; scope: string; requires?: unknown }>
    for (const id of HM) {
      const e = events.find((x) => x.id === id)!
      expect(e, id).toBeDefined()
      expect(e.scope).toBe('home')
      expect(JSON.stringify(e.requires), id).toContain('"kind":"at_home"')
    }
  })

  it('home 範圍的所有事件：沒有 at_home 的只剩寫明要在外面也行的（兩件生活系列的電話與聽說）', () => {
    // 寫明在外面也行的：生活系列（docs/content/LIFE_SERIES.md）的 ev_lf_help「手頭緊」是一通電話、ev_lx_news「聽來的近況」是別人轉述，
    // 內容都不要求人在住處（觸發是 npc_life：那個人的近況，不是自己家裡的東西）。0cs-3C 之後才進包，舊測試的「目前沒有」過時。
    // hm_door_eden_recovery：欠繳滿四週的回收員一定找得到人，在家在街上都來（v0.1.7 F18，使用者 2026-12-26）。
    const OUTSIDE_OK = ['ev_lf_help', 'ev_lx_news', 'hm_door_eden_recovery']
    const events = pack.content.event as Array<{ id: string; scope: string; triggers: string[]; requires?: unknown }>
    const loose = events.filter((e) => e.scope === 'home' && (e.triggers.includes('rest') || e.triggers.includes('npc_life')) && !JSON.stringify(e.requires ?? {}).includes('at_home')).map((e) => e.id)
    expect(loose.filter((id) => !OUTSIDE_OK.includes(id))).toEqual([])
    // 清單不能有過時的（改成要在家、或搬走了就從清單拿掉）
    expect(OUTSIDE_OK.filter((id) => !loose.includes(id))).toEqual([])
  })
})
