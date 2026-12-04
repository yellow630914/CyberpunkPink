import { it } from 'vitest'
import { allFeatures } from '../../src/features'
import { makeGame, bodyWorld } from '../../src/testkit'
import { CORE_PACK } from '../../data'
it('bw', () => {
  const bw = bodyWorld()
  const c = bw.content as Record<string, Array<Record<string, unknown>>>
  for (const k of ['auction_house','shop','blueprint','rogue_ai','malware','mech_frame','block','district','tuning','vehicle','tendency_tag','item','npc','night_skill']) {
    const l = c[k] ?? []
    console.log(k, l.length, l.slice(0, 8).map((e) => e.id).join(','))
  }
  console.log('drugs', (c.item ?? []).filter((e) => e.drug).map((e) => `${e.id}:${JSON.stringify(e.drug)}`).slice(0,4).join(' '))
  try { makeGame({ features: allFeatures(), content: [CORE_PACK, bw] } as never); console.log('CORE+BW ok') } catch (e) { console.log('CORE+BW fail', String(e).slice(0, 600)) }
})
