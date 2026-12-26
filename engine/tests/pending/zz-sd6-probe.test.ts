import { it, vi } from 'vitest'
import { checkWorld, emptyPack, putEntry, replacePack, problemsOf } from '../../src'
import { ADULT, PACK, json, sd6, worldCtx, worldView, written, planItem, PLAN } from '../helpers/series-design'
vi.setConfig({ testTimeout: 300_000 })
import { appendFileSync } from 'node:fs'
const log = (...a: unknown[]) => appendFileSync('/tmp/claude-0/s/236196172884/scratchpad/sd6/out.txt', a.join(' ') + '\n')
const show = (name: string, d: any) => {
  const { entries } = sd6.assembleSeries(worldView(), d)
  let pack: any = emptyPack(PACK)
  for (const e of entries) pack = putEntry(pack, e.kind, e.entry)
  const ctx = worldCtx()
  const c = checkWorld({ ...ctx, packs: replacePack(ctx.packs, PACK, pack) }, { schema: [PACK] })
  log('=====', name, JSON.stringify(c.packs.at(-1)), c.loadError)
  for (const e of entries) for (const p of problemsOf(c, PACK, e.kind, String(e.entry.id))) log(e.kind, e.key, '|', p.level, p.source, '|', p.path, '|', p.msg)
  for (const p of c.problems.filter((x: any) => x.pack === PACK && x.kind === undefined)) log('PACK', p.msg)
}
it('probe', () => {
  const a = written(); a.events.regret!.options[1]!.success = [{ kind: 'item', who: '', amount: 0, item: 'it_fake', qty: 1 }]; a.events.regret!.options[0]!.check.skill = 'nope'; a.events.regret!.text = ''
  show('event', a)
  const b = written(); b.events.old!.hint = 'x'.repeat(80); b.events.shop!.options[0]!.success = [{ kind: 'affinity', who: 'npc_no', amount: 1, item: '', qty: 0 }]
  show('lead hint', b)
  const c = written(); c.plan!.title = ''
  show('series title', c)
  const d = written(); d.quests.find!.nodes![0]!.options[0]!.fight = { foes: [{ en: 'en_fake', n: 1 }], defeat: '' }
  show('quest', d)
  const e = written({ settings: ADULT }); e.plan!.items[0]!.who = ['npc_hebo', 'npc_lian', 'npc_nana', 'npc_jo']; e.events.meet!.options[0]!.scene = { when: 'success', nature: 'mutual', role: 'none', partner: '', partner_gender: '' } as never
  show('cast5', e)
  const f = written(); f.events.meet!.options[0]!.success = [{ kind: 'item', who: '', amount: 0, item: 'it_fake', qty: 1 }]; f.plan!.items[4]!.after = ['meet']; f.plan!.items[4]!.on = 'bad'
  show('chain', f)
  const g = written(); g.plan!.items.find((x) => x.key === 'regret')!.block = 'b_no'; g.plan!.items = g.plan!.items.filter((x) => x.key === 'regret')
  show('single', g)
  const h = written(); h.plan!.items.find((x) => x.key === 'regret')!.block = 'b_no'; h.links = { find: 'q_gone' }
  show('gone link', h)
  const p = written(); p.plan!.items[0]!.block = 'b_no'; p.plan!.items.push(planItem('meet', 'event'), planItem('loop', 'event', { after: ['nope', 'old'], on: 'good', affinity: 200, title: '' }), planItem('q9', 'quest', { moment: 'street' }))
  log(sd6.planProblems(p).join('\n'))
  void json; void PLAN
})
