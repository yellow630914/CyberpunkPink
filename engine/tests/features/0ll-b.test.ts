// 0ll-B：r46 新手局回報的引擎／資料錯誤（dev/待修清單.md 0ll）。
//   2  出身的好感：建角選的勢力要真的是出身寫的好感（孤星 25），不是和別人一樣的 10
//   3  地標（水塔）不是人：進地標的小地圖，附近的人裡沒有叫「水塔」的人；掛在人身上的任務點不跟著站的那一格出現
//   6  開場任務的文字不叫自己「委託」（委託是另一個系統，委託欄與接案清單找不到）
//   11 診所分三種：縫縫（無照）、灰色診所、黑診所各是自己的設施種類；治療區寫這一間的名字，不是「診所」
//   13 出身頁的住處名字和遊戲裡的住處一致
//   燈 org_done 是好幾條線共用的旗標，說明句不指定是哪一條線的任務點
// 不變式 4376～4382：0ll-B-1～0ll-B-8（見 dev/invariants.md）。全部用正式包、AI 關著。
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { meterOf } from '../../src/core'
import { clinicHere } from '../../src/features/medical/common'
import { surgeons } from '../../src/features/cyberware'
import { counterOf, nearbyPeople } from '../../src/features/npcs'
import { hereMatches, questUses } from '../../src/features/quest'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { arrive, enterFacility } from '../../src/features/world'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport } from '../../src/features/creation'
import { byId, closeEvents, commitChanges, draftFor, listOf, packContent, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000 })

/** 指定出身開一局（packGame 只開蜂巢）：正式包、AI 關著。 */
function originGame(seed: number, o: { origin: string }): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, { origin: o.origin })) })
  closeEvents(g)
  return g
}

const goBlock = (g: ReturnType<typeof packGame>, block: string, marker?: string): void => {
  closeEvents(g)
  g.commit(arrive(g.k, g.state, block, marker))
}

describe('0ll-B-2 出身的好感進了遊戲', () => {
  it('蜂巢出身選孤星：孤星 25，野良與其他勢力還是 10', () => {
    const g = packGame(11)
    const origin = (g.state.actors.pc!.ext.origin as { favor: string; favorValue: number })
    expect(origin.favor).toBe('lonestar')
    const value = byId('origin').get('hive')!.favor.value as number
    expect(value).toBe(25)
    expect(meterOf(g.k, g.state, 'favor', 'lonestar')).toBe(25)
    expect(meterOf(g.k, g.state, 'favor', 'nora')).toBe(10)
  })

  it('七個出身，選定的勢力都是出身寫的數；不選的還是起始值', () => {
    for (const o of listOf('origin')) {
      const g = originGame(12, { origin: o.id as string })
      const fav = (g.state.actors.pc!.ext.origin as { favor: string }).favor
      expect(meterOf(g.k, g.state, 'favor', fav), `${o.id}:${fav}`).toBe(o.favor.value)
      for (const other of (o.favor.choose_one as string[]).filter((x) => x !== fav)) expect(meterOf(g.k, g.state, 'favor', other), `${o.id}:${other}`).toBe(10)
    }
  })
})

describe('0ll-B-3 水塔是地標，不是人', () => {
  it('屋頂村的水塔（landmark，沒有任何用途）進去之後，附近的人沒有叫「水塔」的', () => {
    const g = packGame(13)
    goBlock(g, 'b_hive_rooftop', 'F3')
    g.commit(enterFacility(g.k, g.state, 'F3'))
    expect(g.state.location.facility).toBe('F3')
    const all = nearbyPeople(g.k, g.state)
    expect([...all.near, ...all.folded].map((p) => p.name)).not.toContain('水塔')
    expect(counterOf(g.k, g.state)).toBeNull()
    expect(g.gridView()!.people.map((p) => p.id).filter((id) => id.startsWith('npcs:fixture:'))).toEqual([])
  })

  it('街區層的任務點開著（屋頂村「電梯的零件」）時進水塔：仍沒有叫「水塔」的人，任務點在門口那一格的「這裡」（r47 錯誤 2）', () => {
    const g = packGame(14)
    commitChanges(g, startPlan(g.k, g.state, 'org_hive')!.changes as Change[], 'quest.start')
    commitChanges(g, [{ op: 'flag', key: 'story:org_hive_lian', value: true } as Change, { op: 'flag', key: 'story:org_hive_xiaomai', value: true } as Change])
    goBlock(g, 'b_hive_rooftop', 'F3')
    closeEvents(g)
    g.commit(enterFacility(g.k, g.state, 'F3'))
    const all = nearbyPeople(g.k, g.state)
    expect([...all.near, ...all.folded].map((p) => p.name)).not.toContain('水塔')
    expect(counterOf(g.k, g.state)).toBeNull()
    expect(g.gridView()!.people.map((p) => p.id).filter((id) => id.startsWith('npcs:fixture:'))).toEqual([])
    expect(g.gridView()!.here.uses.map((u) => u.name)).toContain('任務：電梯的零件')
  })

  it('對照：有人顧的設施（桃子屋，顧店的是桃桃七號）進去之後，顧店的人照樣在', () => {
    const g = packGame(18)
    goBlock(g, 'b_hive_atrium', 'F2')
    closeEvents(g)
    g.commit(enterFacility(g.k, g.state, 'F2'))
    expect(g.state.location.facility).toBe('F2')
    expect(counterOf(g.k, g.state)).not.toBeNull()
  })

  it('掛在人身上的任務點不列在站的那一格（設施、地標）：隊上有小麥時，「任務：小麥的近路」不在水塔的項目裡', () => {
    const g = packGame(14)
    commitChanges(g, startPlan(g.k, g.state, 'org_hive')!.changes as Change[], 'quest.start')
    commitChanges(g, [{ op: 'flag', key: 'story:org_hive_lian', value: true } as Change])
    goBlock(g, 'b_hive_rooftop', 'F3')
    // 小麥在隊上時，hereMatches 對任何一格都成立（人就在身邊）；任務點仍只在她的對話選單，不在這一格的項目
    expect(g.state.actors.npc_xiaomai).toBeDefined()
    commitChanges(g, [{ op: 'party', id: 'npc_xiaomai' } as Change])
    expect(hereMatches(g.k, g.state, { where: 'npc', npc: 'npc_xiaomai' }, 'block')).toBe(true)
    const uses = questUses(g.k, g.state, 'block', 'F3')
    expect(uses.map((u) => u.name)).not.toContain('任務：小麥的近路')
  })
})

describe('0ll-B-6 開場任務的文字不叫自己「委託」', () => {
  it('七條出身線第一個任務點的文字沒有「小委託」「第一件委託」', () => {
    const bad: string[] = []
    for (const q of listOf('quest').filter((x) => String(x.id).startsWith('org_') && x.line === 'origin')) {
      const first = (q.nodes as Array<{ text?: string }>)[0]!
      if (/小委託|第一件委託/.test(first.text ?? '')) bad.push(q.id as string)
    }
    expect(bad).toEqual([])
  })
})

describe('0ll-B-11 診所分三種', () => {
  const kindsOf = (block: string): Record<string, string> => Object.fromEntries(Object.entries((byId('block').get(block)!.facilities as Record<string, { type: string; name: string }>)).filter(([, f]) => f.type.startsWith('clinic')).map(([, f]) => [f.name, f.type]))

  it('資料：縫縫診所與灰色診所是無照、後巷與無名是黑診所、清和與其他是正規', () => {
    expect(kindsOf('b_hive_tower4')['縫縫診所（地下室）']).toBe('clinic_unlicensed')
    const alley = kindsOf('b_kabuki42_knife_alley')
    expect(alley['正規診所「清和」']).toBe('clinic')
    expect(['灰色診所（一）', '灰色診所（二）', '灰色診所（三）'].map((n) => alley[n])).toEqual(['clinic_unlicensed', 'clinic_unlicensed', 'clinic_unlicensed'])
    expect(alley['黑診所「後巷」']).toBe('clinic_black')
    expect(kindsOf('b_oldport_night_market')['黑診所「無名」']).toBe('clinic_black')
    const types = byId('facility_type')
    expect((types.get('clinic_unlicensed')!.clinic as { grade: string }).grade).toBe('unlicensed')
    expect((types.get('clinic_black')!.clinic as { grade: string }).grade).toBe('black')
  })

  it('站在縫縫診所：「誰來做」是無照診所；站在無名：黑診所；治療區的名字是這一間的名字', () => {
    const g = packGame(15)
    commitChanges(g, [{ op: 'cash', delta: 5000 } as Change])
    goBlock(g, 'b_hive_tower4', 'F4')
    expect(g.state.location.facility).toBe('F4')
    expect(surgeons(g.k, g.state, 'pc').map((s) => s.id)).toContain('unlicensed')
    expect(surgeons(g.k, g.state, 'pc').map((s) => s.id)).not.toContain('clinic')
    expect(clinicHere(g.k, g.state)).toMatchObject({ grade: 'unlicensed', name: '縫縫診所（地下室）' })
    goBlock(g, 'b_oldport_night_market', 'F2')
    expect(surgeons(g.k, g.state, 'pc').map((s) => s.id)).toContain('black')
    expect(clinicHere(g.k, g.state)).toMatchObject({ grade: 'black', name: '黑診所「無名」' })
    goBlock(g, 'b_kabuki42_knife_alley', 'F1')
    expect(surgeons(g.k, g.state, 'pc').map((s) => s.id)).toContain('clinic')
    expect(clinicHere(g.k, g.state)).toMatchObject({ grade: 'clinic', name: '正規診所「清和」' })
  })
})

describe('0ll-B-13 出身頁的住處', () => {
  it('櫻町出身的住處寫千本通的老公寓，和遊戲裡的住處同名', () => {
    const o = byId('origin').get('sakura')!
    const res = byId('residence').get(o.residence as string)!
    expect(o.home).toBe(res.name)
  })
})

describe('0ll-B 燈的「談那件事」：org_done 的說明句', () => {
  it('櫻町出身還沒做完開場任務時，讀到的原因不指名蜂巢那條線的「回到四號塔」', () => {
    const g = originGame(17, { origin: 'sakura' })
    const why = startBlock(g.k, g.state, 'pth_idol')
    expect(why).not.toBeNull()
    expect(why).not.toContain('回到四號塔')
    expect(why).toContain('出身的開場任務')
  })
})
