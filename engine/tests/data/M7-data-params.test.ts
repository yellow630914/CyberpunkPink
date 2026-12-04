// M7-data-params 的驗收（dev/work/M7-data-params.md；engine/schemas/README.md「參數表」；不變式 1473）。
// 每一種事件的效果、戰鬥的效果、條件各一張參數表（engine/data/schemas/params/<of>/<kind>.json），世界編輯器的子編輯器照它畫表單。
// M7-engine-followups-2 第 6 項：例子在「有內容的世界」裡驗（CORE_PACK 加下面的 PARAM_WORLD，EffectCtx 帶 content）；
// 例子引用的內容 id（拍賣行、店、設計圖、街區、機甲骨架……）要在 CORE_PACK 或 PARAM_WORLD 裡，新的就一起加進 PARAM_WORLD（engine/schemas/README.md「參數表」）。
// 要執行時的狀態才過得了的種類（STATEFUL：那個人要正派在外面、手上要有委託）只准剩下那一句。

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, EffectCtx, ParamOf, ParamTable } from '../../src'
import { CONDITION_GROUPS, PARAM_DISCRIMINATOR, PARAM_OF, kindCatalog, paramIndex, paramTableProblems } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

const DIR = fileURLToPath(new URL('../../data/schemas/params', import.meta.url))

/** 資料夾裡的每一張參數表：of 照資料夾、kind 照檔名。 */
function readTables(): Array<{ of: ParamOf; file: string; name: string; table: unknown }> {
  const out: Array<{ of: ParamOf; file: string; name: string; table: unknown }> = []
  for (const of of PARAM_OF) {
    const dir = join(DIR, of)
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      out.push({ of, file: `${of}/${f}`, name: basename(f, '.json'), table: JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown })
    }
  }
  return out
}

/**
 * 例子引用、CORE_PACK 又沒有的內容（每一種只放例子用到的那一筆，最小的寫法）。
 * 藥 it_x_drug（會成癮）、區 hive 與街區 b_hive_2（含地圖）、店 s_x、拍賣行 ah_x、流竄 AI ra_x、惡意韌體 mw_x、機甲骨架 mf_x、
 * 夜課技能 ns_x、調校 tn_x、車 vh_x、傾向標籤 submissive、義體的設計圖 bp_x。
 */
const PARAM_WORLD: ContentPack = {
  id: 'params_world',
  content: {
    item: [{
      id: 'it_x_drug', name: '醒腦劑', desc: '一劑。', category: 'drug', grade: 1, size: 0, legal: 'register',
      drug: { duration: { minutes: 60 }, effects: [{ attr: 'body', amount: 1 }], addiction: { per_dose: 20, withdrawal: { days: 3, effects: [{ attr: 'body', amount: -1 }] } } },
    }],
    district: [{ id: 'hive', name: '蜂巢', grade: 1, blocks: ['b_hive_2'] }],
    special_map: [{ id: 'map_hive_2', name: '蜂巢二號街', kind: 'block', sheets: [{ id: 'main', name: '主圖', size: [3, 3], layout: ['#E#', '#.#', '###'], cells: [{ id: 'E1', at: [1, 0], mark: 'E', name: '入口' }] }] }],
    block: [{ id: 'b_hive_2', district: 'hive', name: '蜂巢二號街', kind: 'block', map: 'map_hive_2' }],
    shop: [{ id: 's_x', type: 'market_stall', name: '攤子', district: 'hive' }],
    auction_house: [{ id: 'ah_x', name: '拍賣行', weekday: 5, segment: 'prime', lots: [3, 5], kinds: ['part'], bidders: [2, 4], member: {} }],
    rogue_ai: [{ id: 'ra_x', name: '流竄 AI', filter: 'ai:x', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } }],
    malware: [{ id: 'mw_x', name: '蠕蟲', desc: '一種韌體。', stages: { latent: { effects: [] }, active: { effects: [] }, spread: { effects: [] } } }],
    mech_frame: [{ id: 'mf_x', name: '偵察機', grade: 1, durability: 20, armor_bonus: 1, ap_bonus: 0, duration: 3, hardpoints: [1, 1, 1], backlash: [10, 25, 50, null] }],
    night_skill: [{ id: 'ns_x', name: '夜課' }],
    tuning: [{ id: 'tn_x', name: '靜水', desc: '一種調校。', effects: [] }],
    vehicle: [{ id: 'vh_x', name: '拼裝機車', class: 'motorcycle', brand: 'junk', grade: 1, price: 1800, trip_min: 14, cargo: 1, cover_hp: 20 }],
    tendency_tag: [{ id: 'submissive', name: '順從', axis: 'relation' }],
    blueprint: [{ id: 'bp_x', kind: 'cyberware', name: '皮下裝甲', desc: '一片皮下裝甲。', brand: 'hz', grade: 1, legal: 'free', price: 900, require: [], optional: [], slot: 'torso', invasiveness: 'light', sink_cost: 2 }],
  } as ContentPack['content'],
}

/** 要執行時的狀態才過得了的效果：例子只准剩下這一句（格式另外都要對）。 */
const STATEFUL: Record<string, RegExp> = {
  'effect:away_trouble': /現在沒有派在外面$/,
  'effect:scout_reveal': /手上沒有進行中的委託/,
}

const fullGame = () => makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
const worldGame = () => makeGame({ features: allFeatures(), content: [CORE_PACK, PARAM_WORLD] } as never).game

describe('M7-data-params：效果與條件的參數表', () => {
  it('每一張的格式合格（paramTableProblems）、檔名就是 kind、放在 of 的資料夾', () => {
    const tables = readTables()
    expect(tables.length, 'engine/data/schemas/params/ 底下還沒有參數表').toBeGreaterThan(0)
    for (const t of tables) {
      expect(paramTableProblems(t.table, t.name), t.file).toEqual([])
      expect((t.table as ParamTable).of, t.file).toBe(t.of)
    }
  })

  it('涵蓋：整組功能註冊的每一種事件的效果、戰鬥的效果、條件都有一張（all、any、not 是結構，不寫）；沒有註冊的種類不寫', () => {
    const g = fullGame()
    const have = new Set(readTables().map((t) => `${t.of}:${t.name}`))
    const cat = kindCatalog(g.k)
    const want = [...cat.effects.map((x) => `effect:${x.kind}`), ...cat.battle.map((x) => `battle:${x.kind}`), ...cat.conditions.map((x) => `condition:${x.kind}`)]
    const missing = want.filter((k) => !have.has(k))
    expect(missing, `還沒有參數表的種類（${missing.length} 種）`).toEqual([])
    const extra = [...have].filter((k) => !want.includes(k))
    expect(extra, '沒有人註冊的種類').toEqual([])
    for (const c of CONDITION_GROUPS) expect(have.has(`condition:${c}`)).toBe(false)
  })

  it('每一張至少一個例子；例子在有內容的世界裡過得了 kernel 的檢查（效果照 builtin 的來源、條件、戰鬥效果的 effectProblems）', () => {
    const g = worldGame()
    const ctx: EffectCtx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: g.k.content }
    const tables = readTables()
    expect(tables.length, 'engine/data/schemas/params/ 底下還沒有參數表').toBeGreaterThan(0)
    for (const t of tables) {
      const table = t.table as ParamTable
      const examples = table.examples ?? []
      expect(examples.length, `${t.file}：要有至少一個例子`).toBeGreaterThan(0)
      for (const ex of examples) {
        expect(ex[PARAM_DISCRIMINATOR[t.of]], t.file).toBe(t.name)
        const problems = t.of === 'effect' ? g.k.effects.validate([ex], ctx) : t.of === 'condition' ? g.k.conditions.validate(ex) : g.k.battle.effectProblems([ex])
        const allowed = STATEFUL[`${t.of}:${t.name}`]
        expect(problems.filter((p) => !allowed?.test(p)), `${t.file}：${JSON.stringify(ex)}`).toEqual([])
      }
    }
  })

  it('索引 engine/data/schemas/params/index.ts 匯出 PARAM_TABLES（每一張都在、不重複）；kindCatalog 收了之後每一種都有欄位與起手值', async () => {
    let mod: { PARAM_TABLES?: ParamTable[] } = {}
    try {
      mod = (await import('../../data/schemas/params/index')) as typeof mod
    } catch (e) {
      expect.fail(`還沒有 engine/data/schemas/params/index.ts：${String(e)}`)
    }
    const list = mod.PARAM_TABLES ?? []
    const files = readTables()
    expect(list.map((t) => `${t.of}:${t.kind}`).sort()).toEqual(files.map((t) => `${t.of}:${t.name}`).sort())
    const cat = kindCatalog(fullGame().k, paramIndex(list))
    for (const x of [...cat.effects, ...cat.battle, ...cat.conditions]) {
      expect(x.params, `${x.of}:${x.kind}`).not.toBeNull()
      expect(x.fields, `${x.of}:${x.kind}`).not.toBeNull()
      expect(x.label.trim(), `${x.of}:${x.kind}`).not.toBe('')
    }
  })
})
