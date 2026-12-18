// 工單 0ks-engine 第 2 項（dev/adr/0129；docs/art/UI.md 1.1 節「繁簡轉換」）：引擎裡的搜尋繁簡不分。
// 世界編輯器 ⌘K（searchWorld 的 SearchOptions.fold）與任務設計師找人（designerPeopleGroups 的第四個參數）用同一把比對鍵：
// 原文先找，找不到再兩邊換成比對鍵（ui 給逐字轉成簡體；這裡用 testkit 的 TEST_TEXT_FOLD）；只有英數的詞不換；沒給比對鍵和以前一樣。
// 不變式 3974–3980（dev/invariants.md）。

import { describe, expect, it } from 'vitest'
import { buildView, designerPeopleGroups, searchWorld } from '../../src'
import { TEST_TEXT_FOLD, makePack } from '../../src/testkit'

const F = TEST_TEXT_FOLD

const view = () => buildView({
  builtin: [makePack('base', {
    district: [{ id: 'd_neon', name: '霓虹區' }, { id: 'd_port', name: '舊港' }],
    npc: [
      { id: 'npc_ming', name: '小鳴', occupation: '修車師傅', home: { district: 'd_neon' } },
      { id: 'npc_lan', name: '藍姐', home: { district: 'd_port' }, note: '在後巷開酒吧' },
    ],
    t_item: [{ id: 'it_cola', name: '販賣機的汽水', desc: '冰過的，打開會噴出來。' }],
  })],
  packs: [],
})

describe('0ks-engine：⌘K 的 searchWorld 繁簡不分', () => {
  it('簡體的詞找得到繁體的名字與內文；前後文照原文取', () => {
    const v = view()
    expect(searchWorld(v, '贩卖机').map((h) => h.id)).toEqual([])
    const hit = searchWorld(v, '贩卖机', { fold: F })
    expect(hit.map((h) => h.id)).toEqual(['it_cola'])
    expect(hit[0]!.fields).toEqual([{ path: 'name', snippet: '販賣機的汽水' }])
    expect(searchWorld(v, '打开', { fold: F })[0]!.fields).toEqual([{ path: 'desc', snippet: '冰過的，打開會噴出來。' }])
    // 名字命中照舊比只在內文的排前面；繁體的詞照舊找得到
    expect(searchWorld(v, '小鸣', { fold: F }).map((h) => h.id)).toEqual(['npc_ming'])
    expect(searchWorld(v, '小鳴', { fold: F }).map((h) => h.id)).toEqual(['npc_ming'])
  })

  it('只有英數的詞不換（比對鍵一次都不叫）；空白隔開的幾個詞照舊要全部對得上', () => {
    let calls = 0
    const counting = (s: string): string => { calls++; return F(s) }
    expect(searchWorld(view(), 'npc_', { fold: counting }).map((h) => h.id)).toEqual(['npc_ming', 'npc_lan'])
    expect(calls).toBe(0)
    expect(searchWorld(view(), '蓝姐 后巷', { fold: F }).map((h) => h.id)).toEqual(['npc_lan'])
    expect(searchWorld(view(), '蓝姐 小鸣', { fold: F })).toEqual([])
  })
})

describe('0ks-engine：任務設計師找人（designerPeopleGroups）繁簡不分', () => {
  it('名字、本業（沒有本業看說明）、區名都比；和 ⌘K 用同一把比對鍵；沒給照舊只比原文', () => {
    const v = view()
    const ids = (q: string, fold = true) => designerPeopleGroups(v, [], q, fold ? F : undefined).flatMap((g) => g.rows.map((r) => r.id))
    expect(ids('小鸣')).toEqual(['npc_ming'])
    expect(ids('修车')).toEqual(['npc_ming'])
    expect(ids('后巷')).toEqual(['npc_lan'])
    expect(ids('霓虹区')).toEqual(['npc_ming'])
    expect(ids('小鸣', false)).toEqual([])
    expect(ids('小鳴', false)).toEqual(['npc_ming'])
  })
})
