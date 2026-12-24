// 白箱第 5c 批（W5c-6～W5c-10）：features/evergleam 沒走到的分支（規則表與園區的格式、壞的鍵退回預設、讀存檔的容錯、出口鈴／休息室／帳的擋法、
// netrun 掛點與收尾的退路）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CYBERSPACE 8.9 節（遊程、園區表、休息室、出口鈴、打輸會怎樣）；DATA 第 10 節；dev/adr/0021 第十一節、W70～W77；dev/work/M6-evergleam.md；M7-gaps-feature 第 5 項。
// 內容一律是測試自帶的假資料；需要整趟的路徑已由 tests/features/M6-evergleam*.test.ts 守著，這裡直接呼叫小函式。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, Kernel } from '../../src'
import { ActionBlocked, createKernel, readyFeatures } from '../../src'
import {
  DEFAULT_EVERGLEAM, evRules, evergleamFeature, evergleamRuleProblems as ruleProblems, evergleamZoneProblems as zoneProblems, readEvergleam, tollItemBlock, bellBlock, stayBlock, useHere, zoneAxis, zoneName, zoneOf,
} from '../../src/features/evergleam'
import { evergleamChange, evAfter } from '../../src/features/evergleam/model'
import { afterReport, descendHold, finishRequest, onActivityEnd, roundSink } from '../../src/features/evergleam/trip'
import { makeActor, makeState } from '../../src/testkit'

type Rec = Record<string, unknown>

function kernel(content: Rec = {}): Kernel {
  const k = createKernel([evergleamFeature])
  k.content.loadPack({ id: 'wb5c_ev', content } as unknown as ContentPack)
  return k
}
const RUN = { id: 'e1', door: 'welcome', zones: ['welcome', 'bath'], layer: 2, seed: 9, bells: [1, 2] }
function stateWith(ev: Rec | undefined, o: { battle?: boolean } = {}): GameState {
  const s = makeState({ actors: [makeActor({ id: 'c1', name: '同伴', role: 'companion', sink: 10 })] })
  if (ev) s.ext.evergleam = ev
  if (o.battle) s.battle = {} as never
  return s
}

// ===================================================================================================================

describe('W5c-6 evergleam_zone 與 evergleam_rule 的格式錯誤一條一個原因（CYBERSPACE 8.9「園區表」；DATA 第 10 節）', () => {
  it('園區：id 不是園區、axis 不認得、name 空的；give、take 不是物件或鍵不認得、數字超出範圍、step_sink、旗標不是 true', () => {
    expect(zoneProblems({ id: 'welcome', axis: 'costume' })).toEqual([])
    expect(zoneProblems({ id: 'moon', axis: 'mind', name: '' })).toEqual([
      'id 要是園區（welcome、bath、specimen、parade）', 'axis 要是 relation、sense、body、look 其中一個（costume 也收，等於 look）', 'name 要有名字',
    ])
    expect(zoneProblems({ id: 'bath', axis: 'sense', give: 3 })).toEqual(['give 要是一個物件（可以寫：battle_hp_pct、battle_load、sediment_plus、rest_full_hp、spotlight）'])
    expect(zoneProblems({ id: 'bath', axis: 'sense', give: { battle_hp_pct: 101, battle_load: -51, sediment_plus: 6, rest_full_hp: 1, spotlight: -1, odd: 1 } })).toEqual([
      'give.battle_hp_pct 要是 0～100 的整數', 'give.battle_load 要是 −50～50 的整數（負的是排掉）', 'give.sediment_plus 要是 0～5 的整數',
      'give.rest_full_hp 要是 true', 'give.spotlight 要是 0～100 的整數', 'give.odd 不是可以用的鍵（battle_hp_pct、battle_load、sediment_plus、rest_full_hp、spotlight）',
    ])
    expect(zoneProblems({ id: 'bath', axis: 'sense', take: { battle_sink: 7, leave_toll: 11, no_load_decay: false, step_sink: { every: 0, add: 1 }, spotlight: 101 } })).toEqual([
      'take.battle_sink 要是 0～6 的整數', 'take.leave_toll 要是 0～10 的整數', 'take.no_load_decay 要是 true', 'take.step_sink 要是 { every: 1～50, add: 1～6 }', 'take.spotlight 要是 0～100 的整數',
    ])
    expect(zoneProblems({ id: 'bath', axis: 'sense', take: { step_sink: 3 } })).toEqual(['take.step_sink 要是 { every: 1～50, add: 1～6 }'])
  })

  it('規則表：region、layers、doors、bells、stay、defeat、calm_at、sediment、foes 的每一種壞寫法', () => {
    expect(ruleProblems({ region: 3 })).toEqual(['region 要是 net_region 的那一筆（物件）'])
    expect(ruleProblems({ region: { map_kind: 'subnet', pressure: 'trace' } })).toEqual(["region.map_kind 要是 'evergleam'", "region.pressure 要是 'sink'（永晝園的壓力條是沉溺）"])
    expect(ruleProblems({ layers: [] })[0]).toMatch(/^layers 要是 4 層/)
    expect(ruleProblems({ layers: [{ name: 'a', grade: 1 }, { name: '', grade: 1 }, { name: 'c', grade: 6 }, 'x'] })).toEqual([
      'layers[1] 要是 { name, grade（1～5）}', 'layers[2] 要是 { name, grade（1～5）}', 'layers[3] 要是 { name, grade（1～5）}',
    ])
    expect(ruleProblems({ doors: 'x' })).toEqual(['doors 要是 { 門: [園區 A, 園區 B] }'])
    expect(ruleProblems({ doors: { moon: ['welcome', 'bath'], welcome: ['welcome', 'welcome'], bath: ['bath'] } })).toEqual([
      'doors.moon 不是園區（welcome、bath、specimen、parade）', 'doors.welcome 要是兩個不同園區的陣列 [A, B]', 'doors.bath 要是兩個不同園區的陣列 [A, B]',
    ])
    expect(ruleProblems({ bells: [0, 5] })).toEqual(['bells 要是層（1～4）的陣列'])
    expect(ruleProblems({ stay: 1 })).toEqual(['stay 要是 { sink, tendency, clear }'])
    expect(ruleProblems({ stay: { sink: 21, tendency: 2, clear: [''] } })).toEqual(['stay.sink 要是 0～20 的整數', 'stay.tendency 要是 0 或 1（一件事同一個標籤最多長一點）', 'stay.clear 要是 id 的陣列（狀況 id 的前綴）'])
    expect(ruleProblems({ defeat: 'x' })).toEqual(['defeat 要是 { event, sink, down, habit_days, loss }'])
    expect(ruleProblems({ defeat: { event: '', sink: [1, 4], down: 21, habit_days: 0, loss: [4, 1] } })).toEqual([
      'defeat.event 要是戰敗事件的 id', 'defeat.sink 要是 [骰數, 面數, 加值]（1d4＋4 寫成 [1, 4, 4]）', 'defeat.down 要是 0～20 的整數', 'defeat.habit_days 要是 1～365 的整數',
      'defeat.loss 要是 [最小, 最大]（d6 擲到這個範圍丟東西）',
    ])
    expect(ruleProblems({ calm_at: 101 })).toEqual(['calm_at 要是 0～100 的整數'])
    expect(ruleProblems({ sediment: [] })).toEqual(['sediment 要是六列（d6）'])
    expect(ruleProblems({ sediment: ['x', { items: [1] }, { zone: 3 }, { zone: { welcome: 'a' } }, { items: [], fallback: 7, name: '' }, {}] })).toEqual([
      'sediment[0] 要是 { items?, zone?, fallback?, name? }', 'sediment[1].items 要是 id 的陣列', 'sediment[2].zone 要是 { 園區: [物品 id] }', 'sediment[3].zone.welcome 要是 id 的陣列',
      'sediment[4].fallback 要是 1～6 的整數', 'sediment[4].name 要有名字', 'sediment[5] 要寫 items 或 zone',
    ])
    expect(ruleProblems({ foes: 'x' })).toEqual(['foes 要是 { yard: [敵人 id], boss: [敵人 id] }'])
    expect(ruleProblems({ foes: { yard: [''], boss: 'x' } })).toEqual(['foes.yard 要是 id 的陣列', 'foes.boss 要是 id 的陣列'])
  })
})

describe('W5c-7 規則表與園區讀的時候：壞的鍵退回預設、好的照蓋（CYBERSPACE 8.9；DATA 第 10 節的 overridable 規則表）', () => {
  it('evRules：沒有內容是預設；壞的頂層鍵退回預設、其餘照蓋；region 只蓋寫了的欄位，sink 與 layer 往下合併一層', () => {
    expect(evRules(kernel())).toEqual(DEFAULT_EVERGLEAM)
    const k = createKernel([evergleamFeature])
    // 格式壞的規則表載入時就擋；讀的那一端也要撐得住（內容從別的地方進來時）：直接塞進登錄表
    const bad = { id: 'default', calm_at: 101, bells: [1], region: { sight: 3, sink: { enter: 5 }, layer: 'x' } }
    ;(k.content as unknown as { get: unknown; hasKind: unknown }).get = () => bad
    ;(k.content as unknown as { hasKind: unknown }).hasKind = () => true
    const r = evRules(k)
    expect(r.calm_at).toBe(DEFAULT_EVERGLEAM.calm_at)
    expect(r.bells).toEqual([1])
    expect(r.region.sight).toBe(3)
    expect((r.region.sink as Rec).enter).toBe(5)
    expect((r.region.sink as Rec).battle).toBe(1)
    expect(r.region.layer).toBe('x')
  })

  it('zoneOf：沒有 id 是 null；內容合格的照內容（give、take 沒寫是空的）；壞的退回預設；兩邊都沒有的園區是 null。名字與軸跟著退', () => {
    const k = kernel({ evergleam_zone: [{ id: 'specimen', axis: 'body', name: '標本室（測）' }] })
    expect(zoneOf(k, null)).toBeNull()
    expect(zoneOf(k, '')).toBeNull()
    expect(zoneOf(k, 'specimen')).toEqual({ id: 'specimen', axis: 'body', name: '標本室（測）', give: {}, take: {} })
    expect(zoneOf(k, 'parade')).toBeNull()
    expect(zoneName(k, 'parade')).toBe('遊行大道')
    expect(zoneName(k, 'moon')).toBe('moon')
    expect(zoneAxis(k, 'parade')).toBe('look')
    expect(zoneAxis(k, 'moon')).toBe('relation')
    expect(zoneOf(kernel(), 'welcome')!.take.leave_toll).toBe(2)
  })
})

describe('W5c-8 讀存檔時 state.ext.evergleam 壞掉的部分丟掉、不丟錯（dev/adr/0021 第十一節；M7-gaps-feature 第 5 項）', () => {
  const read = (v: unknown) => readEvergleam({ ext: { evergleam: v } } as never)

  it('不是物件是空的；seq 負數或小數當 0；last 的 how 不認得或 layer 不是整數整筆不要', () => {
    expect(read('x')).toEqual({ seq: 0 })
    expect(read({ seq: -1 })).toEqual({ seq: 0 })
    expect(read({ seq: 2.5, last: { how: 'flee', layer: 2 } })).toEqual({ seq: 0 })
    expect(read({ seq: 1, last: { how: 'bell', layer: 'x' } })).toEqual({ seq: 1 })
  })

  it('last：max_layer 比 layer 淺或超出 4 用 layer；sink、got、lost 壞的一筆丟掉，名字沒有用 id', () => {
    const r = read({ seq: 1, last: {
      how: 'defeat', layer: 3, max_layer: 2,
      sink: [{ id: 'pc', from: 1, to: 9 }, { id: 'c1', name: '同伴', from: 'x', to: 2 }, 'x'],
      got: [{ item: 'it_a', qty: 2 }, { item: '', qty: 1 }, { item: 'it_b', qty: 0 }], lost: 'x',
    } })
    expect(r.last).toEqual({ how: 'defeat', layer: 3, max_layer: 3, sink: [{ id: 'pc', name: 'pc', from: 1, to: 9 }], got: [{ item: 'it_a', name: 'it_a', qty: 2 }], lost: [] })
    expect(read({ seq: 1, last: { how: 'clear', layer: 2, max_layer: 5 } }).last!.max_layer).toBe(2)
    expect(read({ seq: 1, last: { how: 'logout', layer: 2, max_layer: 4, sink: 'x' } }).last!.max_layer).toBe(4)
  })

  it('run：必要欄位壞了整個 run 不要；選填的壞了各自丟掉（map、net、toll、boss_tag、leaving、stayed、steps0、downed、sink0、max_layer、舊的 spot）', () => {
    expect(read({ seq: 1, run: { ...RUN, zones: ['welcome'] } }).run).toBeUndefined()
    expect(read({ seq: 1, run: { ...RUN, door: 'moon' } }).run).toBeUndefined()
    const r = read({ seq: 1, run: {
      ...RUN, bells: [1, 'x'], map: '', net: 3, toll: [{ item: 'it_a' }, { item: '' }, 'x'], boss_tag: '', leaving: 'walk', stayed: [2, 'x'], steps0: 'x',
      downed: ['pc', 3], sink0: { pc: 5, c1: -1, '': 3, x: 'y' }, max_layer: 9, spot: ['a1'],
    } }).run!
    expect(r).toEqual({ id: 'e1', door: 'welcome', zones: ['welcome', 'bath'], layer: 2, seed: 9, bells: [1], toll: [{ item: 'it_a' }], stayed: [2], downed: ['pc'], sink0: { pc: 5 } })
    const r2 = read({ seq: 1, run: { ...RUN, bells: 'x', toll: [], stayed: 'x', downed: 'x', sink0: 'x' } }).run!
    expect(r2.bells).toEqual([])
    expect(r2.toll).toBeUndefined()
    expect(r2.stayed).toBeUndefined()
    expect(r2.downed).toBeUndefined()
    expect(r2.sink0).toBeUndefined()
    expect(read({ seq: 1, run: { ...RUN, toll: 'x' } }).run!.toll).toBeUndefined()
  })

  it('evergleamChange：什麼都沒有寫成 null（清掉）；evAfter：草稿沒寫用現在的、寫了用最後一筆', () => {
    expect(evergleamChange({ seq: 0 })).toEqual({ op: 'ext', key: 'evergleam', value: null })
    const s = stateWith({ seq: 3 })
    expect(evAfter(s, [])).toEqual({ seq: 3 })
    expect(evAfter(s, [{ op: 'ext', key: 'evergleam', value: { seq: 4 } }, { op: 'ext', key: 'evergleam', value: { seq: 5 } }] as never)).toEqual({ seq: 5 })
  })
})

describe('W5c-9 出口鈴、休息室、帳、格子上的項目的擋法（CYBERSPACE 8.9「休息室」「出口鈴」「歡迎回來廳的帳」）', () => {
  const k = kernel()
  const ev = readEvergleam({ ext: { evergleam: { seq: 1, run: RUN } } } as never).run!

  it('出口鈴：戰鬥中、正在收尾、這一層沒有鈴各一句；第 2 層有鈴放行', () => {
    expect(bellBlock(stateWith(undefined, { battle: true }), { ev })).toBe('正在戰鬥，先把這一場打完。')
    expect(bellBlock(stateWith(undefined), { ev: { ...ev, leaving: 'bell' } })).toBe('這一趟正在收尾。')
    expect(bellBlock(stateWith(undefined), { ev: { ...ev, layer: 3 } })).toBe('這一層沒有出口鈴。')
    expect(bellBlock(stateWith(undefined), { ev })).toBeNull()
  })

  it('留一會兒：戰鬥中、正在收尾、這一層留過各一句', () => {
    expect(stayBlock(stateWith(undefined, { battle: true }), { ev })).toBe('正在戰鬥，先把這一場打完。')
    expect(stayBlock(stateWith(undefined), { ev: { ...ev, leaving: 'bell' } })).toBe('這一趟正在收尾。')
    expect(stayBlock(stateWith(undefined), { ev: { ...ev, stayed: [2] } })).toBe('這一層已經留過一會兒了。')
    expect(stayBlock(stateWith(undefined), { ev: { ...ev, stayed: [1] } })).toBeNull()
  })

  it('交出那一件：沒有帳、戰鬥中、身上已經沒有那一件（名字查不到用 id）', () => {
    expect(tollItemBlock(k, stateWith(undefined), ev)).toBe('這一層沒有帳要結。')
    expect(tollItemBlock(k, stateWith(undefined, { battle: true }), { ...ev, toll: [{ item: 'it_a' }] })).toBe('正在戰鬥，先把這一場打完。')
    expect(tollItemBlock(k, stateWith(undefined), { ...ev, toll: [{ item: 'it_a' }] })).toBe('身上已經沒有it_a了，只能用沉溺抵。')
  })

  it('不站在那一格就做：出口鈴、留一會兒、結帳各丟一句 ActionBlocked；不認得的項目也是', () => {
    const s = stateWith({ seq: 1, run: RUN })
    const blocked = (id: string): string => {
      try {
        useHere(k, s, id)
      } catch (e) {
        expect(e).toBeInstanceOf(ActionBlocked)
        return (e as Error).message
      }
      throw new Error('沒有擋')
    }
    expect(blocked('evergleam.bell')).toBe('要站在出口鈴上。')
    expect(blocked('evergleam.stay')).toBe('要站在休息室才能留一會兒。')
    expect(blocked('evergleam.toll:item')).toBe('要走到閘門上才能結帳。')
    expect(blocked('evergleam.toll:sink')).toBe('要走到閘門上才能結帳。')
    expect(blocked('evergleam.toll:gold')).toBe('這裡沒有「evergleam.toll:gold」可以做。')
    expect(blocked('evergleam.enter:moon')).toBe('這裡沒有「evergleam.enter:moon」可以做。')
  })
})

describe('W5c-10 netrun 的掛點與收尾只管這一趟（CYBERSPACE 8.9「打輸會怎樣」；dev/adr/0021 W71～W77）', () => {
  const k = kernel()
  const mine = { by: 'evergleam', ref: 'e1' }

  it('往下一層：不是這一趟（沒有 run、origin 不是永晝園、ref 不同）不擋；有帳擋 TOLL_BLOCK，沒帳放行', () => {
    expect(descendHold(stateWith(undefined), { origin: mine })).toBeNull()
    expect(descendHold(stateWith({ seq: 1, run: { ...RUN, toll: [{ item: 'a' }] } }), { origin: { by: 'deep', ref: 'e1' } })).toBeNull()
    expect(descendHold(stateWith({ seq: 1, run: { ...RUN, toll: [{ item: 'a' }] } }), { origin: { by: 'evergleam', ref: 'e9' } })).toBeNull()
    expect(descendHold(stateWith({ seq: 1, run: { ...RUN, toll: [{ item: 'a' }] } }), { origin: mine })).toMatch(/這一層的帳還沒結清/)
    expect(descendHold(stateWith({ seq: 1, run: RUN }), { origin: mine })).toBeNull()
  })

  it('湯屋每 N 個探索回合：不是這個功能開的、沒有 run、這一層沒有 step_sink、steps 不是數字、還沒到第 N 個都不加；剛好到第 N 個每人加', () => {
    const s = stateWith({ seq: 1, run: { ...RUN, steps0: 2 } })
    expect(roundSink(k, s, { origin: { by: 'deep' } as never, layer: 2, sink: { steps: 5 } })).toBeUndefined()
    expect(roundSink(k, stateWith(undefined), { origin: mine, layer: 2, sink: { steps: 5 } })).toBeUndefined()
    // layer 是 netrun 的（從 0 數）：1 是園區 A（歡迎回來廳，沒有 step_sink）
    expect(roundSink(k, s, { origin: mine, layer: 1, sink: { steps: 5 } })).toBeUndefined()
    expect(roundSink(k, s, { origin: mine, layer: 2, sink: {} })).toBeUndefined()
    expect(roundSink(k, s, { origin: mine, layer: 2, sink: { steps: 2 } })).toBeUndefined()
    expect(roundSink(k, s, { origin: mine, layer: 2, sink: { steps: 4 } })).toBeUndefined()
    const out = roundSink(k, s, { origin: mine, layer: 2, sink: { steps: 5 } })!
    expect(out.filter((c) => c.op === 'actor.track').map((c) => (c as unknown as { id: string }).id).sort()).toEqual(['c1', 'pc'])
  })

  it('收掉的要求：不是這個功能開的、地圖不同、找不到地圖實例都不要求；站上出口鈴（leaving: bell）要求', () => {
    expect(finishRequest(stateWith({ seq: 1, run: { ...RUN, map: 'm1' } }), { map: 'm1', layer: 1, origin: { by: 'deep' } })).toBeUndefined()
    expect(finishRequest(stateWith({ seq: 1, run: { ...RUN, map: 'm1' } }), { map: 'm2', layer: 1, origin: { by: 'evergleam' } })).toBeUndefined()
    expect(finishRequest(stateWith({ seq: 1, run: { ...RUN, map: 'm1' } }), { map: 'm1', layer: 1, origin: { by: 'evergleam' } })).toBeUndefined()
    expect(finishRequest(stateWith({ seq: 1, run: { ...RUN, map: 'm1', leaving: 'bell' } }), { map: 'm1', layer: 1, origin: { by: 'evergleam' } })).toBe(true)
  })

  it('netrun 收掉：別人的不理；done 加 leaving 是出口鈴、done 是通關、其餘是登出；記 last（沉溺從進場到現在，進場時沒記的人不列）', () => {
    const s = stateWith({ seq: 1, run: { ...RUN, sink0: { pc: 0 }, max_layer: 3 } })
    expect(onActivityEnd(k, stateWith(undefined), 'netrun', mine, 'done')).toBeUndefined()
    expect(onActivityEnd(k, s, 'netrun', { by: 'evergleam', ref: 'e9' }, 'done')).toBeUndefined()
    expect(onActivityEnd(k, s, 'colony', mine, 'done')).toBeUndefined()
    const clear = onActivityEnd(k, s, 'netrun', mine, 'done')!
    expect(clear.lines).toEqual(['接待員為你們散場：出口自動打開，東西都帶著。'])
    expect((clear.changes![0] as unknown as { value: Rec }).value).toEqual({ seq: 1, last: { how: 'clear', layer: 2, max_layer: 3, sink: [{ id: 'pc', name: '測試主角', from: 0, to: 0 }], got: [], lost: [] } })
    const bell = onActivityEnd(k, stateWith({ seq: 1, run: { ...RUN, leaving: 'bell' } }), 'netrun', mine, 'done')!
    expect(bell.lines).toEqual(['出口鈴響了：你們出來了，東西都帶著。'])
    expect(((bell.changes![0] as unknown as { value: Rec }).value.last as Rec).sink).toEqual([])
    expect(onActivityEnd(k, s, 'netrun', mine, 'unplug')!.lines).toEqual(['你們離開了園子：這一趟永晝園到這裡為止。'])
  })

  it('戰敗：沒接受、不是這一趟開的那一場不理；接受了每人沉溺 +骰＋倒下的（已經倒下的不重複）、層主的標籤是中文名字時找同名的傾向標籤、沒有就用流竄 AI；記 last defeat', () => {
    const link = (run: string) => ({ by: 'battle', ref: 'b1', ext: { evergleam: { run } } }) as never
    const s = stateWith({ seq: 1, run: { ...RUN, downed: ['c1'], boss_tag: 'tg_dote' } })
    expect(onActivityEnd(k, s, 'defeat', link('e1'), 'refuse')).toBeUndefined()
    expect(onActivityEnd(k, s, 'defeat', link('e9'), 'accept')).toBeUndefined()
    expect(onActivityEnd(k, s, 'defeat', { by: 'battle', ref: 'b1' } as never, 'accept')).toBeUndefined()
    const r = onActivityEnd(k, s, 'defeat', link('e1'), 'accept')!
    expect(r.lines![0]).toBe('你們倒在園裡：這一趟永晝園到這裡為止。')
    expect(r.lines!.find((l) => l.startsWith('同伴'))).toMatch(/（含倒下的 2）/)
    expect(r.lines!.find((l) => l.startsWith('你') && l.includes('沉溺'))).not.toMatch(/含倒下/)
    const habit = r.changes!.find((c) => c.op === 'actor.condition') as unknown as { condition: string; until: number }
    expect(habit.condition).toBe('habit:tg_dote')
    expect(r.lines!.at(-1)).toBe('帶回了一段不是自己的習慣（tg_dote），7 天。')
    const last = r.changes!.find((c) => c.op === 'ext' && (c as unknown as { key: string }).key === 'evergleam') as unknown as { value: { last: Rec } }
    expect(last.value.last.how).toBe('defeat')
    // 標籤寫成中文名字：找同名的傾向標籤的 id
    const k2 = createKernel([evergleamFeature, { id: 'tags', install: (kk) => kk.content.defineKind({ kind: 'tendency_tag', owner: 'tags', validate: () => [] }) }])
    k2.content.loadPack({ id: 't', content: { tendency_tag: [{ id: 'tg_dote', name: '溺愛' }] } } as never)
    const named = onActivityEnd(k2, stateWith({ seq: 1, run: { ...RUN, boss_tag: '溺愛' } }), 'defeat', link('e1'), 'accept')!
    expect((named.changes!.find((c) => c.op === 'actor.condition') as unknown as { condition: string }).condition).toBe('habit:tg_dote')
    // 名字也對不上、又沒有地圖可找層主：不帶回習慣
    const none = onActivityEnd(k2, stateWith({ seq: 1, run: { ...RUN, boss_tag: '沒有這個' } }), 'defeat', link('e1'), 'accept')!
    expect(none.changes!.some((c) => c.op === 'actor.condition')).toBe(false)
    expect(onActivityEnd(k, stateWith({ seq: 1, run: RUN }), 'defeat', link('e1'), 'accept')!.changes!.some((c) => c.op === 'actor.condition')).toBe(false)
  })

  it('收尾之後的報告：回退的、自己的三種報告不接；run 還在或 ext 沒寫的不接；last 讀不出來不接', () => {
    const s = stateWith({ seq: 1 })
    const rep = (action: string, changes: unknown[], o: Rec = {}) => ({ id: 'r1', action, changes, ...o }) as never
    expect(afterReport(k, s, rep('netrun.finish', [], { rewind: true }))).toBeUndefined()
    for (const a of ['evergleam.end', 'evergleam.close', 'evergleam.layer']) expect(afterReport(k, s, rep(a, []))).toBeUndefined()
    expect(afterReport(k, s, rep('netrun.finish', []))).toBeUndefined()
    expect(afterReport(k, s, rep('netrun.finish', [{ op: 'ext', key: 'evergleam', value: { seq: 1, run: RUN } }]))).toBeUndefined()
    expect(afterReport(k, s, rep('netrun.finish', [{ op: 'ext', key: 'evergleam', value: { seq: 1 } }]))).toBeUndefined()
  })
})

describe('W5c-11 載入的檢查：沉積與敵人寫到查不到的 id（CYBERSPACE 8.9「沉積」「原點與前庭的敵人」）', () => {
  it('sediment 的 items、zone 與 foes.yard、foes.boss 查不到各一條 ContentError', () => {
    const k = createKernel([evergleamFeature, { id: 'kinds', install: (kk) => kk.content.defineKind({ kind: 'enemy', owner: 'kinds', validate: () => [] }) }])
    k.content.loadPack({ id: 'p', content: {
      enemy: [],
      evergleam_rule: [{ id: 'default', foes: { yard: ['en_gone'], boss: ['en_gone2'] }, sediment: [{ zone: { welcome: ['it_gone'] } }, { items: [] }, { items: ['it_gone2'] }, { items: [] }, { items: [] }, { items: [] }] }],
    } } as never)
    let msg = ''
    try { readyFeatures(k) } catch (e) { msg = String((e as Error).message) }
    expect(msg).toContain('sediment[0].zone.welcome 的物品 it_gone 不在內容裡')
    expect(msg).toContain('sediment[2] 的物品 it_gone2 不在內容裡')
    expect(msg).toContain('foes.yard 的敵人 en_gone 不在內容裡')
    expect(msg).toContain('foes.boss 的敵人 en_gone2 不在內容裡')
  })
})
