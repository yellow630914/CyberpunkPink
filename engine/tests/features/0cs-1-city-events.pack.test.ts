// 驗收測試（目前會失敗）：0cs-1 城市的大事「整張的驗收」（讀正式包；1A＋1B＋1C 都交回、重建正式包之後才會過）。
// 工單：dev/work/0cs-1-city-events.md（「整張的驗收」1～7；事件與旗標的對照照正式包實際讀的寫，見工單「介面（0cs 第 0 波定）」第 6 點）。
// 不變式 3653～3654：同 0cs-1-city-events.test.ts（一件大事只在一個階段；旗標與 state.ext.cityevent 一致）。
// 重建之前用 CPP_0CS_PACK=<暫存包> 跑。做完搬到 engine/tests/features/0cs-1-city-events.pack.test.ts（輔助 helpers/0cs-pack.ts 搬到 tests/helpers/）。

import { describe, expect, it, vi } from 'vitest'
import type { Effect } from '../../src'
import { districtStates } from '../../src'
import type { Game } from '../../src/shell/game'
import { cityEventsView, readCityEvents } from '../../src/features/cityevent'
import { eligibleEvents, scopeOf } from '../../src/features/director'
import { feedView } from '../../src/features/social'
import type { Rec } from '../helpers/0cs-pack'
import { applyEffects, byId, holds, listOf, nodes, pass, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const IDS = ['new_year', 'scarlet_night', 'council', 'sakura_fest', 'contract_season', 'flood', 'summer_fest', 'armistice', 'masquerade', 'bead_night', 'miss_coast', 'graduation', 'sandstorm', 'pink_night']

/** 正式包裡讀 city_event: 旗標的每一處（事件與任務；寫法有 { kind: flag, key }、{ flag: { key } }、flags／flags_any／not_flags 陣列）。 */
function cityFlagReads(): Array<{ kind: string; id: string; key: string }> {
  const out: Array<{ kind: string; id: string; key: string }> = []
  for (const kind of ['event', 'quest']) {
    for (const e of listOf(kind)) {
      for (const n of nodes(e)) {
        for (const [k, v] of Object.entries(n)) {
          const keys = typeof v === 'string' ? (k === 'key' ? [v] : []) : Array.isArray(v) && ['flags', 'flags_any', 'not_flags', 'set_flags'].includes(k) ? v.filter((x): x is string => typeof x === 'string') : []
          for (const key of keys) if (key.startsWith('city_event:') && k !== 'set_flags') out.push({ kind, id: e.id as string, key })
        }
      }
    }
  }
  return out
}

/** 一個旗標是哪一件大事、在哪個階段立的。 */
function ownerOf(key: string): { event: string; phase: 'soon' | 'on' } | null {
  for (const e of listOf('city_event')) {
    if (key === `city_event:${e.id}`) return { event: e.id, phase: 'on' }
    if (key === `city_event:${e.id}:soon`) return { event: e.id, phase: 'soon' }
  }
  for (const e of listOf('city_event')) if (((e.soon_flags ?? []) as string[]).includes(key)) return { event: e.id, phase: 'soon' }
  return null
}

const phase = (g: Game, id: string): string | null => cityEventsView(g.k, g.state).find((e) => e.id === id)?.phase ?? null

/** 過到下一個 hour 點（同一天還沒到就今天，過了就明天）。 */
function toHour(g: Game, hour: number): void {
  const now = g.state.time.hour * 60 + g.state.time.minute
  const want = hour * 60
  pass(g, want > now ? want - now : 1440 - now + want)
}

/** 走進這一塊街區時，這件事件進不進得了候選（director 的 eligibleEvents，不擲骰）。 */
function eligibleAt(g: Game, eventId: string, district: string, block: string): boolean {
  const e = byId('event').get(eventId)!
  const scope = scopeOf(g.k, e.scope as string)!
  return eligibleEvents(g.k, g.state, scope, 'enter_block', { where: { district, block } }).some((x) => x.id === eventId)
}

describe('0cs-1 整張：正式包的大事', () => {
  it('1. 正式包有 14 筆 city_event（id 照 LIFE 8.2）；每一處讀 city_event: 旗標的都對得到一件大事或它的 soon_flags', () => {
    expect(listOf('city_event').map((e) => e.id).sort()).toEqual([...IDS].sort())
    const missing = cityFlagReads().filter((r) => ownerOf(r.key) === null).map((r) => `${r.kind}/${r.id}：${r.key}`)
    expect(missing).toEqual([])
    // 緋夜祭的預告另外立 hiyasai_eve；理事會年會的預告也立同一個旗標
    expect(byId('city_event').get('scarlet_night')!.soon_flags).toContain('city_event:hiyasai_eve')
    expect(byId('city_event').get('council')!.soon_flags).toContain('city_event:council')
  })

  it('1b. 正式包載入 0 錯誤（strict）；W30（期限綁大事但沒人定義）不再出現', () => {
    const g = packGame(1)
    expect(g.loadReport.warnings.map((w) => w.msg).filter((m) => m.includes('W30'))).toEqual([])
  })
})

describe('0cs-1 整張：在實際遊戲裡', () => {
  it('2. 緋夜祭：效果開出預告 → hiyasai_eve 立著；三天後進行中 → 港區的 ev_st_port_hiyosai 進得了候選。夏祭進行中 → 歌舞伎 42 番的 ev_st_42_festival_block 進得了候選', () => {
    const g = packGame(1)
    expect(eligibleAt(g, 'ev_st_port_hiyosai', 'oldport', 'b_oldport_container_city')).toBe(false)
    applyEffects(g, [{ kind: 'city_event', id: 'scarlet_night' } as Effect, { kind: 'city_event', id: 'summer_fest' } as Effect])
    expect(phase(g, 'scarlet_night')).toBe('soon')
    expect(holds(g, { kind: 'flag', key: 'city_event:hiyasai_eve' })).toBe(true)
    for (let i = 0; i < 3; i++) pass(g, 1440)
    expect(phase(g, 'scarlet_night')).toBe('on')
    expect(holds(g, { kind: 'flag', key: 'city_event:hiyasai_eve' })).toBe(false)
    toHour(g, 10)
    expect(phase(g, 'scarlet_night')).toBe('on')
    expect(eligibleAt(g, 'ev_st_port_hiyosai', 'oldport', 'b_oldport_container_city')).toBe(true)
    expect(phase(g, 'summer_fest')).toBe('on')
    expect(eligibleAt(g, 'ev_st_42_festival_block', 'kabuki42', 'b_kabuki42_mid_north')).toBe(true)
  })

  it('3＋4. 每一處讀大事旗標的條件（14 件事件，0me 之後泥坑的賭約平常也開、pth_idol 與 nb_pudding 的任務點）：那件大事在對的階段時成立', () => {
    const reads = cityFlagReads()
    const g = packGame(2)
    const owners = [...new Set(reads.map((r) => ownerOf(r.key)!.event))]
    applyEffects(g, owners.map((id) => ({ kind: 'city_event', id, delay_days: 1 }) as Effect))
    const fails: string[] = []
    const check = (want: 'soon' | 'on') => {
      for (const r of reads) {
        const o = ownerOf(r.key)!
        if (o.phase !== want) continue
        if (phase(g, o.event) !== want) fails.push(`${r.kind}/${r.id}：${o.event} 不在 ${want}`)
        else if (!holds(g, { kind: 'flag', key: r.key })) fails.push(`${r.kind}/${r.id}：${r.key} 沒立`)
      }
    }
    check('soon')
    pass(g, 1440)
    check('on')
    expect(fails).toEqual([])
    // 逐件列（工單「一、盤點」的 15 件，少了泥坑的賭約）：每一件都至少有一處被上面驗到
    const covered = new Set(reads.filter((r) => r.kind === 'event').map((r) => r.id))
    for (const id of ['ev_st_hive_armistice_vet', 'si_wreck_signal', 'ev_ad_am_beads', 'ev_ad_am_mud_bout', 'ev_st_hive_bead_night', 'ev_st_crown_council_eve', 'ev_ad_bond_k',
      'ev_st_glass_masque', 'ev_st_glass_pageant', 'ev_st_sakura_scalper', 'ev_st_rust_sandstorm', 'wk_rose_s1_storm', 'ev_st_port_hiyosai', 'ev_st_42_festival_block']) {
      expect(covered.has(id), id).toBe(true)
    }
    expect(reads.some((r) => r.kind === 'quest' && r.id === 'pth_idol')).toBe(true)
    expect(reads.some((r) => r.kind === 'quest' && r.id === 'nb_pudding')).toBe(true)
  })

  it('5. 沙暴：固定種子快轉（最多三個種子、各 120 天），至少開過一次；進行中鏽帶有 sandstorm（source city）、ev_st_rust_sandstorm 的倍率條件成立', () => {
    let found = false
    for (const seed of [1, 2, 3]) {
      const g = packGame(seed)
      for (let d = 0; d < 120 && !found; d++) {
        pass(g, 1440)
        if (phase(g, 'sandstorm') !== 'on') continue
        found = true
        expect(districtStates(g.k, g.state, 'rustbelt').some((s) => s.id === 'sandstorm' && s.source === 'city')).toBe(true)
        const mod = (byId('event').get('ev_st_rust_sandstorm')!.weight_mods as Rec[])[0]!
        expect(holds(g, mod.if)).toBe(true)
      }
      if (found) break
    }
    expect(found).toBe(true)
  })

  it('6. 輿論戰：大事進行中 opinion.city 回答它的卡（緋夜祭 city_festival）', () => {
    const g = packGame(1)
    applyEffects(g, [{ kind: 'city_event', id: 'scarlet_night', delay_days: 0 } as Effect])
    pass(g, 1440)
    expect(phase(g, 'scarlet_night')).toBe('on')
    // 回答多一個 index（處理函式的序號），只比誰回的與回了什麼
    const answers = (g.k.hooks.run('opinion.city' as never, { state: g.state } as never) as unknown as Array<{ owner: string; result: unknown }>).map(({ owner, result }) => ({ owner, result }))
    expect(answers).toContainEqual({ owner: 'cityevent', result: { card: byId('city_event').get('scarlet_night')!.opinion_card } })
  })

  it('7. 動態牆在預告那天有一則城市傳聞', () => {
    const g = packGame(1)
    applyEffects(g, [{ kind: 'city_event', id: 'summer_fest' } as Effect])
    expect(readCityEvents(g.state).soon.summer_fest).toBeDefined()
    // 恰好一則：路人模板 ft_ce_soon_r1 已經照報告出一則，cityevent 自己的回答不再重複（r53 甲 10）
    expect(feedView(g.k, g.state).filter((p) => p.source === 'rumor' && p.text.includes('夏祭'))).toHaveLength(1)
  })
})
