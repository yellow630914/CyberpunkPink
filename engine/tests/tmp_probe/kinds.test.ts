import { it } from 'vitest'
import { CORE_PACK } from '../../data'
it('k', () => {
  const c = CORE_PACK.content as Record<string, Array<Record<string, unknown>>>
  for (const k of ['auction_house','shop','blueprint','rogue_ai','malware','mech_frame','block','night_skill','night_lesson','tuning','vehicle','district_state','tendency_tag','item','district','npc']) {
    const l = c[k] ?? []
    console.log(k, l.length, l.slice(0, 6).map((e) => e.id).join(','))
  }
  console.log('drugs', (c.item ?? []).filter((e) => e.drug).map((e) => `${e.id}:${JSON.stringify((e.drug as any).addiction ?? null)}`).slice(0,10).join(' '))
  console.log('kinds', Object.keys(c).sort().join(' '))
})
