// 驗收測試：dev/work/M5-fix-review.md 甲組的功能那一半：
//   第 8 項（rest.done 帶 spot、rest.sleep_bonus 掛點、拿掉狀態副本上的旗標 rest.sleeping_at）、第 14 項（rest_rule 的三個鍵搬走）、
//   第 15 項（家的地圖上只有家的用途；checkExtReads 的明確例外清單）、B046（偶像情境建得起來、種子重播用 m5_idol）。
// 規格：DOWNTIME 2.2、2.3、7.2、7.6；dev/adr/0020 「實作補記：M5 收尾修正批・甲組」。
// 內容用測試自帶的最小假資料（一間旅館的街區、一份只有一段的舒適度規則）；世界與家園來自 testkit 的 HOME_SETUPS。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { contentWarnings, gridView, meterOf } from '../../src'
import { DEFAULT_REST_RULES, restRules, sleepDraft, sleepOptions } from '../../src/features/rest'
import { MOVED_RULE_KEYS, ruleProblems, ruleWarnings } from '../../src/features/rest/model'
import { enterDraft, readHome } from '../../src/features/home'
import { EXT_READ_EXCEPTIONS, HOME_SETUPS, IDOL_BUDDY, MEDIA_SETUPS, checkExtReads, checkRepro, extOwners, makeGame, makeM5Named, standAt } from '../../src/testkit'

// ---- 內容 ----

/** 一間旅館（睡一晚不收錢、回復率 0.5）：新的區與街區，借用假世界的地圖。 */
const INN: ContentPack = {
  id: 'inn',
  content: {
    facility_type: [{ id: 'fac_test_inn', name: '旅館', sleep: { rate: 0.5, cost: 0 } } as never],
    district: [{ id: 'tw_inn', name: '旅館區', grade: 1, price_mult: 1, blocks: ['tw_test_inn'], factions: ['f_gang'] } as never],
    block: [{ id: 'tw_test_inn', district: 'tw_inn', name: '旅館街', kind: 'block', map: 'm_tw_smoke_stage', exits: {}, facilities: { F1: { type: 'fac_test_inn', name: '膠囊旅館' } } } as never],
  },
}
/** 舒適度只有一段：回復率 +10、感載上限 +5、安穩（每週沉溺多降 1，會寫 snug 計數器）。 */
const TIER: ContentPack = {
  id: 'tier',
  content: { home_rule: [{ id: 'default', tiers: [{ at: 1, name: '睡得好', recover_pct: 10, load_cap: 5, composure: 0, sink_decay: 1 }] } as never] },
}

type Spot = 'home' | 'facility' | 'wild'

/** 睡一覺之前先把生命壓到 1、掛上 treated（不被「低於一半最多回到一半」卡住），這樣回復量就是「回復率 × 上限」。 */
function sleepAt(spot: Spot, o: { seen?: Array<{ kind: string; spot?: string; flags: string[] }>; bonus?: Array<{ spot: string; flags: string[] }> } = {}) {
  const t = HOME_SETUPS.furnished({ content: [INN, TIER] })
  const g = t.game
  if (spot === 'facility') standAt(g, 'tw_test_inn', 'F1')
  // 觀察者：睡的時候兩個掛點看到的狀態裡有沒有旗標、spot 是什麼
  g.k.hooks.on('rest.done', 'spy', ({ state, kind, spot: at }) => { o.seen?.push({ kind, ...(at !== undefined ? { spot: at } : {}), flags: Object.keys(state.flags) }) })
  g.k.hooks.on('rest.sleep_bonus', 'spy', ({ state, spot: at }) => { o.bonus?.push({ spot: at, flags: Object.keys(state.flags) }) })
  g.state.actors.pc!.hp = 1
  g.state.actors.pc!.conditions.push({ id: 'treated' })
  const max = g.k.stats.stat(g.state, 'pc', 'max_hp')
  g.commit(sleepDraft(g.k, g.state, { spot }))
  return { g, gain: g.state.actors.pc!.hp - 1, max }
}

describe('第 8 項：這一覺睡在哪（rest.done 的 spot）——家的加成只在睡在家時出現', () => {
  it('回復率：在家 +10 個百分點（0.6 + 0.1）、在旅館是旅館的 0.5、露宿是 0.1（人在家卻選露宿也不套家的加成）', () => {
    const home = sleepAt('home')
    const inn = sleepAt('facility')
    const wild = sleepAt('wild')
    expect(home.gain).toBe(Math.floor(home.max * 0.7))
    expect(inn.gain).toBe(Math.floor(inn.max * 0.5))
    expect(wild.gain).toBe(Math.floor(wild.max * 0.1))
  })

  it('狀況 rested_*、安穩的計數器 snug:<週>：只有睡在家才有；睡在別處把舊的拿掉', () => {
    expect(sleepAt('home').g.state.actors.pc!.conditions.map((c) => c.id).sort()).toEqual(['rested_1', 'treated'])
    for (const spot of ['facility', 'wild'] as const) {
      const g = sleepAt(spot).g
      expect(g.state.actors.pc!.conditions.map((c) => c.id), spot).toEqual(['treated'])
      expect(Object.keys(g.state.counters).filter((key) => key.startsWith('snug:')), spot).toEqual([])
    }
    const g = sleepAt('home').g
    expect(Object.keys(g.state.counters).filter((key) => key.startsWith('snug:'))).toHaveLength(1)
    // 隔天（16 小時之後）露宿一覺：舊的 rested_ 拿掉、不換新的
    g.commit({ kind: 'system', action: 'test.pass', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 17 * 60 }], outcome: { result: 'ok', summary: '過了半天。' } })
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(g.state.actors.pc!.conditions.some((c) => c.id.startsWith('rested_'))).toBe(false)
  })

  it('掛點看到的是真的狀態：rest.done 帶 spot（睡覺才帶），狀態裡沒有 rest.sleeping_at 這個旗標；存檔裡也沒有', () => {
    for (const spot of ['home', 'facility', 'wild'] as const) {
      const seen: Array<{ kind: string; spot?: string; flags: string[] }> = []
      const bonus: Array<{ spot: string; flags: string[] }> = []
      const { g } = sleepAt(spot, { seen, bonus })
      expect(seen, spot).toEqual([{ kind: 'sleep', spot, flags: [] }])
      expect(bonus.length, spot).toBeGreaterThan(0)
      for (const b of bonus) expect(b, spot).toEqual({ spot, flags: [] })
      expect(g.state.flags['rest.sleeping_at']).toBeUndefined()
      expect(g.save('manual', 'spot')).not.toContain('sleeping_at')
    }
  })

  it('平常查衍生數值（不是睡覺）時 home 不再有 sleep_recover_pct 的提供者；掛點只在 spot 是 home 時答', () => {
    const t = HOME_SETUPS.furnished({ content: [TIER] })
    const g = t.game
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(0)
    // HookBus.run 的每一筆另外帶 index（M6 收尾甲一 F1：同輪重算要知道是第幾個處理函式），這裡只比誰回了什麼
    const ask = (spot: string) => g.k.hooks.run('rest.sleep_bonus', { state: g.state, who: 'pc', spot }).map(({ owner, result }) => ({ owner, result }))
    expect(ask('home')).toEqual([{ owner: 'home', result: { pct: 10, label: '家的舒適度（睡得好）' } }])
    expect(ask('facility')).toEqual([])
    expect(ask('wild')).toEqual([])
    // 站在街上（家門口）：照人所在的那一處算，這一覺睡在別處就不算
    expect(sleepOptions(g.k, g.state).map((o) => o.id)).toEqual(['home', 'wild'])
  })

  it('掛點的回答格式不對（沒有 pct、label 空、pct 不是有限的數字）：睡一覺丟錯、點名是誰，狀態不變', () => {
    for (const bad of [{ label: '沒有數字' }, { pct: 5, label: '' }, { pct: Number.NaN, label: 'x' }, { pct: '5', label: 'x' }, 5]) {
      const bogus: Feature = { id: 'bogus', install: (k) => k.hooks.on('rest.sleep_bonus', 'bogus', () => bad as never) }
      const t = makeGame({ features: [bogus] })
      expect(() => sleepDraft(t.game.k, t.game.state), JSON.stringify(bad)).toThrow()
    }
  })

  it('別的功能的回答照加：回 +25 的替身加在 home 的 +10 上（和衍生數值並列）', () => {
    const t = HOME_SETUPS.furnished({ content: [INN, TIER] })
    const g = t.game
    g.k.hooks.on('rest.sleep_bonus', 'extra', ({ spot }) => (spot === 'wild' ? { pct: 25, label: '露宿的好運' } : undefined))
    g.state.actors.pc!.hp = 1
    g.state.actors.pc!.conditions.push({ id: 'treated' })
    const max = g.k.stats.stat(g.state, 'pc', 'max_hp')
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(g.state.actors.pc!.hp - 1).toBe(Math.floor(Math.round(max * 0.35 * 1e6) / 1e6))
  })
})

// ===================================================================================================================
describe('第 14 項：rest_rule 的 deposit_weeks、lock_weeks、rent_order 搬到 home_rule 了', () => {
  it('預設與格式表都沒有這三個鍵；rest_rules.json 也沒有；全部規則逐格對預設', () => {
    for (const key of MOVED_RULE_KEYS) expect(DEFAULT_REST_RULES, key).not.toHaveProperty(key)
    expect(Object.keys(restRules(HOME_SETUPS.furnished().game.k)).sort()).toEqual(Object.keys(DEFAULT_REST_RULES).sort())
  })

  it('舊資料包還寫著這三個鍵：載得進來（不擋），ruleProblems 沒有問題，restRules 不讀它；contentWarnings 給一句「這個鍵搬到 home_rule 了」', () => {
    const OLD: ContentPack = { id: 'old_rest', content: { rest_rule: [{ id: 'default', deposit_weeks: 1, lock_weeks: 3, rent_order: 2, wild_rate: 0.2 } as never] } }
    expect(ruleProblems({ id: 'default', deposit_weeks: 1, lock_weeks: 3, rent_order: 2 })).toEqual([])
    const t = HOME_SETUPS.furnished({ content: [OLD] })
    const k = t.game.k
    expect(restRules(k).wild_rate).toBe(0.2) // 其餘的鍵照常蓋
    expect(Object.keys(restRules(k))).not.toContain('deposit_weeks')
    const warns = contentWarnings(k).filter((w) => w.includes('rest_rule'))
    expect(warns).toHaveLength(3)
    for (const key of MOVED_RULE_KEYS) expect(warns.some((w) => w.includes(key) && w.includes('搬到 home_rule'))).toBe(true)
    // 乾淨的資料沒有警告
    expect(contentWarnings(HOME_SETUPS.furnished().game.k).filter((w) => w.includes('rest_rule'))).toEqual([])
    expect(ruleWarnings({ id: 'default', wild_rate: 0.1 })).toEqual([])
  })
})

// ===================================================================================================================
describe('第 15 項：順手確認', () => {
  it('家的地圖上能做的事只有家的（work、trade、dive 不會在家的地圖上被誤列）：有家具的家、一樓開著酒吧的家各看一遍', () => {
    for (const make of [() => HOME_SETUPS.furnished(), () => HOME_SETUPS.shop()]) {
      const g = make().game
      g.commit(enterDraft(g.k, g.state))
      expect(Object.values(readHome(g.state).bases).length).toBeGreaterThan(0)
      const at = g.state.maps.at!
      const view = gridView(g.k, g.state)!
      expect(view.here.marker).not.toBeNull()
      const sheetId = at.sheet
      const ids = new Set<string>()
      // 站到這張圖的每一個有標記的格子上看：列出來的用途都是 home. 開頭的
      const here = g.state.maps.instances[at.map]!
      expect(here).toBeTruthy()
      for (let y = 0; y < view.size[1]; y++) {
        for (let x = 0; x < view.size[0]; x++) {
          g.state.maps.at = { ...at, sheet: sheetId, x, y }
          const v = gridView(g.k, g.state)
          if (v?.here.marker) for (const u of v.here.uses) ids.add(u.id)
        }
      }
      expect(ids.size).toBeGreaterThan(0)
      for (const id of ids) expect(id.startsWith('home.'), id).toBe(true)
    }
  })

  it('checkExtReads 的明確例外清單：寫在清單上的（功能、鍵）不算違規；沒寫的照抓；LEGACY_ 開頭的常數不當成「這個鍵是我的」', () => {
    expect(EXT_READ_EXCEPTIONS.map((e) => `${e.feature}:${e.key}`)).toEqual(['home:rest'])
    for (const e of EXT_READ_EXCEPTIONS) expect(e.why.length).toBeGreaterThan(5)
    const files = {
      'features/a/model.ts': "export const EXT = 'a_state'",
      'features/b/model.ts': "export const EXT = 'b_state'\nexport const LEGACY_EXT = 'a_state'",
      'features/b/migrate.ts': "export const m = { op: 'ext', key: LEGACY_EXT, value: null }\nconst LEGACY_EXT = 'a_state'",
    }
    // LEGACY_EXT 不算 b 擁有 a_state：擁有者還是 a
    expect(extOwners(files)).toEqual({ a_state: 'a', b_state: 'b' })
    // 用變更寫別人的鍵：沒有例外時抓得到，列了例外就放過
    expect(checkExtReads(files, []).map((v) => `${v.feature}→${v.owner}:${v.key}`)).toEqual(['b→a:a_state'])
    expect(checkExtReads(files, [{ feature: 'b', key: 'a_state' }])).toEqual([])
    expect(checkExtReads(files, [{ feature: 'c', key: 'a_state' }]).map((v) => v.feature)).toEqual(['b'])
  })

  it('真的原始碼：預設的例外清單下沒有違規（home 搬舊存檔的 rest 欄位在清單上）', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const root = join(__dirname, '../../src')
    const files: Record<string, string> = {}
    const walk = (dir: string): void => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files[p.slice(root.length + 1)] = readFileSync(p, 'utf-8') } }
    walk(root)
    expect(checkExtReads(files).map((v) => v.message)).toEqual([])
    expect(Object.keys(extOwners(files)).length).toBeGreaterThanOrEqual(15)
  })
})

// ===================================================================================================================
describe('B046：偶像情境 MEDIA_SETUPS.idol（具名 m5_idol）建得起來；種子重播用得到它', () => {
  it('夥伴偶像的人氣是 45（量表照人記，鍵是夥伴的 id）；具名情境建得起來', () => {
    const t = MEDIA_SETUPS.idol()
    expect(meterOf(t.game.k, t.game.state, 'popularity', IDOL_BUDDY)).toBe(45)
    const named = makeM5Named('m5_idol', { seed: 8 })
    expect(meterOf(named.game.k, named.game.state, 'popularity', IDOL_BUDDY)).toBe(45)
  })

  it('M5 的每一個具名情境（repro.setup.named）都建得起來（不變式 787：沒有任何測試用過的情境會一直壞著沒人發現）', () => {
    const names = ['m5_recorder', 'm5_library', 'm5_idol', 'm5_opinion_basic', 'm5_opinion_hard', 'm5_commission', 'm5_commission_lose', 'm5_home', 'm5_away'] as const
    for (const name of names) expect(() => makeM5Named(name, { seed: 8 }), name).not.toThrow()
  })

  it('種子重播（repro.setup.named: m5_idol）：沒有輸入、不變式成立、跑兩次的結果一樣；期望人氣 45', async () => {
    const problems = await checkRepro({
      id: 'm5-idol-min', note: '基準（不是 bug）：偶像情境能用種子重播的 named 建起來（B046）。', seed: 8,
      setup: { named: 'm5_idol' }, inputs: [{ type: 'save_load' }],
      expect: { paths: { [`meters.popularity.${IDOL_BUDDY}`]: 45 } },
    })
    expect(problems).toEqual([])
  })
})
