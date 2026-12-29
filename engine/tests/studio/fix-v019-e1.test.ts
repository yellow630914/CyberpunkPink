// v0.1.9 E1：編輯器外殼要引擎給的四件事。欄位表與內建世界用真的。
// 不變式 5132：沒寫明是哪一筆的提醒歸得到人：空的玩家包沒有任何「其他地方」；玩家的包蓋掉內建那一筆而產生的提醒算玩家的。
// 不變式 5133：試載入的問題帶得出位置（at），path 與 msg 照舊。
// 不變式 5134：整句就是名字的搜尋結果排在只是含這幾個字的前面，繁簡不分。
// 不變式 5135：新增時給 tag：代號是「前綴＋tag」、不重複、不是範例的代號；名稱與內文是空的。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ContentEntry, WorldContext, WorldPack } from '../../src'
import { buildView, checkEntryInPack, checkWorld, entryCheckOf, newEntry, problemAt, putEntry, searchWorld } from '../../src'
import { allFeatures } from '../../src/features'
import { FIELD_TABLES } from '../../data/schemas'
import { RULES_PACK } from '../../data'

const BASE = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as WorldPack
const pack = (content: WorldPack['content'] = {}): WorldPack => ({ format: 'cpp-worldpack', id: 'mine', name: '我的', version: 1, role: 'player', content })
const ctx = (p: WorldPack = pack()): WorldContext => ({ tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, BASE], packs: [p] })

describe('提醒歸到寫它的包', () => {
  it('空的包：沒有任何「其他地方」；內建的提醒照樣查得到、歸在內建', () => {
    const w = checkWorld(ctx(), { schema: ['mine'] })
    expect(entryCheckOf(w, 'mine', 'npc', 'x').elsewhere).toEqual([])
    const q = w.problems.filter((p) => p.msg.startsWith('quirk/'))
    expect(q.length).toBeGreaterThan(0)
    expect(q.every((p) => p.pack === 'base' && p.kind === 'quirk')).toBe(true)
  }, 60_000)
  it('玩家的包蓋掉內建那一筆，同一句提醒算玩家的', () => {
    const id = 'cq_squeaky'
    const e = BASE.content.quirk!.find((x) => x.id === id) as ContentEntry
    const r = checkEntryInPack(ctx(), 'mine', 'quirk', { ...e, note: '我的' })
    expect(r.self.some((p) => p.level === 'warning' && p.msg.includes(id))).toBe(true)
    const w = checkWorld(ctx(pack({ quirk: [e] })), { schema: ['mine'] })
    expect(entryCheckOf(w, 'mine', 'npc', 'x').elsewhere.map((p) => p.id)).toContain(id)
  }, 60_000)
})

describe('試載入的問題帶位置', () => {
  it('欄位名開頭、寫了路徑、引用斷掉三種都拆得出來；拆不出來就沒有', () => {
    const t = FIELD_TABLES.quest!
    const q = { id: 'q', title: 'x', nodes: [{ id: '1', success: { text: 'y' } }], start: { kind: 'npc', npc: 'npc_zz' } } as unknown as ContentEntry
    expect(problemAt(t, q, 'quest/q：nodes[0].success：要寫')).toBe('nodes[0].success')
    expect(problemAt(t, q, 'quest/q：nodes[0].success.effects[3].kind 不對')).toBe('nodes[0].success.effects')
    expect(problemAt(t, q, 'quest/q：nodes：沒有任何任務點')).toBe('nodes')
    expect(problemAt(t, q, 'quest/q：引用了不存在的 npc/npc_zz')).toBe('start.npc')
    expect(problemAt(t, { ...q, giver: 'fac_zz' }, 'quest/q：勢力 fac_zz 不存在')).toBe('giver')
    expect(problemAt(t, q, 'quest/q：勢力 zzz 不存在')).toBeUndefined()
    expect(problemAt(t, q, 'quest/q：zzz 要是文字')).toBeUndefined()
  })
  it('整組檢查：path 照舊是空的，at 是位置', () => {
    const r = checkEntryInPack(ctx(), 'mine', 'quest', { id: 'oth_x', title: '任', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: 'a', kind: 'combat', combat: { foes: ['zz'] } }], endings: [] })
    const p = r.self.find((x) => x.source === 'load' && x.msg.includes('要寫 success'))!
    expect([p.path, p.at]).toEqual(['', 'nodes[0].success'])
    expect(p.msg).toContain('nodes[0].success：')
  }, 60_000)
})

describe('搜尋與新增', () => {
  it('整句就是名字的排在只含這兩個字的前面；輸入簡體也一樣', () => {
    const view = buildView(ctx())
    const fold = (s: string): string => s.replaceAll('蓮', '莲')
    for (const q of ['阿蓮', '阿莲']) {
      const titles = searchWorld(view, q, { tables: FIELD_TABLES, fold }).map((h) => `${h.kind}:${h.title}`)
      expect(titles.indexOf('npc:阿蓮')).toBeGreaterThanOrEqual(0)
      expect(titles.indexOf('npc:阿蓮')).toBeLessThan(titles.indexOf('event:阿蓮的跑腿'))
      expect(titles[0]).toMatch(/:阿蓮$/)
    }
  })
  it('給 tag：每一種都取得到合格、不重複、不是範例的代號；沒給照舊', () => {
    expect(newEntry(FIELD_TABLES.npc!, new Set(), { tag: 'k3' })).toMatchObject({ id: 'npc_k3', name: '' })
    expect(newEntry(FIELD_TABLES.npc!, new Set(['npc_k3']), { tag: 'k3' }).id).toBe('npc_k3_2')
    expect(newEntry(FIELD_TABLES.event!, new Set(), { tag: 'k3' })).toMatchObject({ id: 'event_k3', name: '', text: '' })
    expect(newEntry(FIELD_TABLES.quest!, new Set(), { tag: 'k3' })).toMatchObject({ id: 'quest_k3', title: '' })
    for (const t of Object.values(FIELD_TABLES)) {
      if (t.properties.id?.enum) continue // 代號是固定清單的種類（屬性）
      const e = newEntry(t, new Set(), { tag: 'k3' })
      expect(e.id, t.kind).toMatch(/k3$/)
    }
    expect(newEntry(FIELD_TABLES.event!).id).toBe('new')
    expect(putEntry(pack(), 'npc', newEntry(FIELD_TABLES.npc!, new Set(), { tag: 'a' }) as ContentEntry).content.npc).toHaveLength(1)
  })
})
