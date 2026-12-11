// 0ft（dev/work/0ft-load-stuck.md）：做完委託之後，人在天井市場卻「現在不在街區上」——左邊沒有格子，出口、任務、休息都動不了。
// 根因：副本每一階段做完都把那張副本地圖關了（maps.at 變 null），委託 finish 時沒有把人放回進去之前站的格子；location 還寫著街區，格子位置是空的。
// 修法：Run.back 記進去那一刻的格子，finish 放回去；讀檔修復（world 的 save.loaded）把「在街區上卻不在格子地圖上」的舊存檔站回街區入口。
// 不變式 2994：見工作紀錄。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { checkGoal, chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { readRun as readNetRun } from '../../src/features/netrun'
import { backCell } from '../../src/features/commission/run'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { exploreFeature } from '../../src/features/explore'
import { QUEST_ACTIVITY, acceptIntro, actNode, placeOfState, questMarkers } from '../../src/features/quest'
import { arrive, currentRoom, leaveFacility } from '../../src/features/world'
import { clone } from '../../src/core'
import type { GridKernel } from '../../src/core'
import { CURTAIN_NIGHTS, curtainEnter, curtainPrelude, fightOut, makeCurtainGame, playCurtainRun, reachStar, sceneCast, walkTo } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
function takeDeposit(g: Game) {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  const r = g.gridMove([mk!.at!.x, mk!.at!.y])
  expect(r.status, r.reason).toBe('applied')
  clearEvents(g)
  g.commit(acceptIntro(g.k, g.state))
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  return g.commit(actNode(g.k, g.state))
}

/** 押金（fx_lian_c_1a）照玩家的路打完三個階段到做完；回傳進去前一刻站的格子。 */
async function doDeposit(g: Game): Promise<unknown> {
  takeDeposit(g)
  const before = readRun(g.state)!.back
  for (let stage = 1; stage <= 3; stage++) {
    if (readRun(g.state)!.step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    // 0ew-2：守衛從遠處就看得到人，走到保全崗的路上先跳遭遇卡（fightOut 會選開戰）；打贏之後再走到 ★
    // 保全崗：資料可以寫 face.post；沒寫就是版面上第一個 G，引擎把實際站的崗位記在 ext.guards.main.members[0].post（0ew-3）
    const run = readRun(g.state)!
    const ext0 = g.state.maps.instances[g.state.maps.at!.map]?.ext as { guards?: { main?: { members?: Array<{ post: string }> } } } | undefined
    const post = (run.def.stages[run.stage - 1]!.faces.meat as unknown as { post?: string }).post ?? ext0?.guards?.main?.members?.[0]?.post
    const guarded = Object.keys(ext0?.guards ?? {}).length > 0 // 最後一段是動手的檢定時主遭遇不放守衛（0ew-3）
    let won = (await fightOut(g))?.outcome
    for (let i = 0; i < 4 && won !== 'win' && post && guarded; i++) {
      walkTo(g, post)
      won = (await fightOut(g))?.outcome
    }
    if (guarded) expect(won).toBe('win')
    clearEvents(g)
    await reachStar(g)
    clearEvents(g)
    // 0ew-3：打倒守衛之外的目標（這一段是「走到 T2」）要自己走到；打倒守衛的段 reachStar 已經走完
    const goal = (run.def.stages[run.stage - 1]!.faces.meat as unknown as { goal?: { kind: string; at?: string } }).goal
    if (goal?.kind === 'reach' && goal.at && readRun(g.state)?.step === 'play') {
      // T2 在主管室裡面，門鎖著：和最後一段一樣先到 K1 拿鑰匙開門（玩家的路）
      walkTo(g, 'K1'); clearEvents(g)
      await fightOut(g)
      g.commit(exploreFeature.useHere(g.k as unknown as GridKernel, g.state, 'key'))
      walkTo(g, goal.at)
      clearEvents(g)
    }
  }
  walkTo(g, 'K1'); clearEvents(g)
  await fightOut(g)
  g.commit(exploreFeature.useHere(g.k as unknown as GridKernel, g.state, 'key'))
  walkTo(g, 'T1'); clearEvents(g)
  await fightOut(g)
  for (let i = 0; i < 12 && readRun(g.state)?.step === 'play'; i++) {
    g.commit(checkGoal(g.k, g.state)); clearEvents(g); if (g.battle) await fightOut(g)
  }
  expect(readRun(g.state), '委託做完').toBeNull()
  return before
}

/** 人現在站的那一張圖的 E 標記（出口、店的門口）。 */
function exitsHere(g: Game): Array<{ id: string; at: [number, number] }> {
  const at = g.state.maps.at!
  const def = g.k.content.get<{ id: string; sheets: Array<{ id: string; cells?: Array<{ id: string; mark: string; at: [number, number] }> }> }>('special_map', g.state.maps.instances[at.map]!.def)
  return (def?.sheets.find((x) => x.id === at.sheet)?.cells ?? []).filter((c) => c.mark === 'E')
}

/** 「點出口」：在店裡先出店；走到街區圖上別的出口（E 標記），換到隔壁街區。 */
function walkOut(g: Game): void {
  const from = g.state.location.block
  expect(g.gridView(), '左邊有格子').not.toBeNull()
  expect(g.blockOf('grid.move')).toBeNull()
  if (currentRoom(g.state)) {
    g.commit(leaveFacility(g.k as unknown as GridKernel, g.state))
    expect(currentRoom(g.state)).toBeUndefined()
  }
  const here = g.state.maps.at!
  const exit = exitsHere(g).find((e) => e.at[0] !== here.x || e.at[1] !== here.y)
  expect(exit, '這張街區圖有別的出口').toBeTruthy()
  const r = g.gridMove(exit!.at)
  expect(r.status, r.reason).toBe('applied')
  clearEvents(g)
  expect(g.state.location.block, '出口走得動').not.toBe(from)
}

describe('0ft 做完委託回到街上：人站在進去之前的格子，能走、能讀檔再走', () => {
  it('押金做完：maps.at 回到進去之前的那一格（天井市場的街），location 不變；走得動出口', async () => {
    const g = formalGame(7)
    const back = (await doDeposit(g)) as { map: string; sheet: string; x: number; y: number }
    expect(back, '進去時記下站的格子').toMatchObject({ sheet: 'main' })
    expect(g.state.maps.at).toEqual(back)
    expect(g.state.location).toMatchObject({ block: 'b_hive_atrium' })
    expect(g.state.maps.instances[back.map]).toBeTruthy()
    walkOut(g)
  })

  it('做完、快速存檔、讀檔：還站在街上，出口走得動（K1：讀檔後「現在不在街區上」）', async () => {
    const g = formalGame(7)
    await doDeposit(g)
    const at = clone(g.state.maps.at)
    const raw = g.save('manual', 't')
    expect(g.load(raw)).toBeNull()
    expect(g.state.maps.at).toEqual(at)
    // 好的存檔不會多一份修復報告
    expect(g.state.reports.some((r) => r.action === 'save.repair')).toBe(false)
    walkOut(g)
  })

  it('已經壞掉的舊存檔（做完委託後 maps.at 是 null）：讀檔時站回街區入口，修復報告一份，之後走得動', async () => {
    const g = formalGame(7)
    await doDeposit(g)
    const file = JSON.parse(g.save('manual', 't')) as { state: { maps: { at: unknown }; location: { block: string } } }
    file.state.maps.at = null // 舊版做完委託後的樣子
    const block = file.state.location.block
    expect(g.load(JSON.stringify(file))).toBeNull()
    expect(g.state.maps.at, '站回格子地圖上').not.toBeNull()
    expect(g.state.location.block).toBe(block)
    expect(g.gridView()).not.toBeNull()
    const fix = g.state.reports.filter((r) => r.action === 'save.repair')
    expect(fix).toHaveLength(1)
    // 沿用街區原本那一份實例（看過的格子留著），不另開一份
    expect(Object.values(g.state.maps.instances).filter((i) => i.owner === 'world' && (i.ext as { block?: string } | undefined)?.block === block)).toHaveLength(1)
    walkOut(g)
    // 修過再存再讀：不會再修
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(g.state.reports.filter((r) => r.action === 'save.repair')).toHaveLength(1)
  })

  it('不該修的：副本進行中、副本兩個階段之間（活動在進行）、新局（還沒有街區）；讀檔不多出修復報告', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    // 副本進行中、人在副本地圖上
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(g.state.reports.some((r) => r.action === 'save.repair')).toBe(false)
    // 副本兩個階段之間（地圖關了、maps.at 是 null，活動還在）：維持 null
    const file = JSON.parse(g.save('manual', 't')) as { state: { maps: { at: unknown } } }
    file.state.maps.at = null
    expect(g.load(JSON.stringify(file))).toBeNull()
    expect(g.state.maps.at).toBeNull()
    expect(g.state.reports.some((r) => r.action === 'save.repair')).toBe(false)
  })

  it('backCell：沒有記格子、人已經站在別的地圖上、那份實例不見了，都不放', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    const run = readRun(g.state)!
    expect(run.back).toBeTruthy()
    const s = clone(g.state)
    s.maps.at = null
    expect(backCell(s, run)).toEqual(run.back)
    expect(backCell(s, { ...run, back: undefined })).toBeNull()
    expect(backCell(g.state, run), '人還站在副本地圖上').toBeNull()
    const gone = clone(s)
    delete gone.maps.instances[run.back!.map]
    expect(backCell(gone, run)).toBeNull()
  })
})

describe('0ft 簾後館（網內的行程）走完：人放回報名時站的格子，不留在「不在任何格子地圖上」', () => {
  it('一趟走完：maps.at 回到簾口那一格，存讀前後相同，不多修復報告', async () => {
    const g = makeCurtainGame({ seed: 3, actors: sceneCast('ann') }).game
    curtainPrelude(g, { dive: false })
    const before = clone(g.state.maps.at)
    expect(before).not.toBeNull()
    curtainEnter(g, CURTAIN_NIGHTS.a)
    await playCurtainRun(g, { extras: true })
    expect(readNetRun(g.state)).toBeNull()
    expect(g.state.maps.at).toEqual(before)
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(g.state.maps.at).toEqual(before)
    expect(g.state.reports.some((r) => r.action === 'save.repair')).toBe(false)
  })
})
