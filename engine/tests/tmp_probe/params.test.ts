import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { it } from 'vitest'
import type { ContentPack, EffectCtx, ParamTable } from '../../src'
import { PARAM_OF } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
const DIR = fileURLToPath(new URL('../../data/schemas/params', import.meta.url))
const row = (w: number, mid: string) => mid.padEnd(w, '.')
const PARAM_WORLD: ContentPack = { id: 'params_world', content: {
  item: [{ id: 'it_x_drug', name: '醒腦劑', desc: '一劑。', category: 'drug', grade: 1, size: 0, legal: 'register', drug: { duration: { minutes: 60 }, effects: [{ attr: 'body', amount: 1 }], addiction: { per_dose: 20, withdrawal: { days: 3, effects: [{ attr: 'body', amount: -1 }] } } } }],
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
} as never }
it('probe', () => {
  const g = makeGame({ features: allFeatures(), content: [CORE_PACK, PARAM_WORLD] } as never).game
  const ctx: EffectCtx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: g.k.content } as EffectCtx
  const bad: string[] = []
  for (const of of PARAM_OF) {
    const dir = join(DIR, of)
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const t = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ParamTable
      for (const ex of t.examples ?? []) {
        let problems: string[]
        try {
          problems = of === 'effect' ? g.k.effects.validate([ex], ctx) : of === 'condition' ? g.k.conditions.validate(ex) : g.k.battle.effectProblems([ex])
        } catch (e) { problems = ['THROW ' + (e as Error).message] }
        if (problems.length) bad.push(`${of}/${f}: ${JSON.stringify(ex)} => ${problems.join(' | ')}`)
      }
    }
  }
  console.log(`bad=${bad.length}\n` + bad.join('\n'))
})
