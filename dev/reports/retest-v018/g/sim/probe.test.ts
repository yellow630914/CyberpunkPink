import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { M, loadUi } from './lib'
it('probe', async () => {
  const m = await M()
  const { g } = loadUi(m, '/tmp/claude-0/s/689122939558/scratchpad/R62/g/saves/day01-start.json')
  const L: string[] = []
  const log = (...a: unknown[]) => L.push(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '))
  try {
  const a = g.state.actors[g.state.pc]
  log('pc keys', Object.keys(a), JSON.stringify(a).slice(0, 600))
  log('meters keys', Object.keys(g.state.meters))
  log('party', g.state.party)
  const { leaveHome } = await import('/tmp/claude-0/s/689122939558/scratchpad/wt-48/engine/tests/helpers/leaveHome')
  leaveHome(g)
  const v = m.fixer.board(g.k, g.state, 'fx_lubo')
  const row = (v.offers as any[])[2]
  const opts = m.fboard.payOptions(g.k, row.offer, 'npc_lubo')
  log('payopts', opts)
  g.commit(m.fixer.accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts[0] as any).id } as never))
  const job = m.fixer.latestJob(g.state)
  log('job', JSON.stringify(job).slice(0, 800))
  // walk
  for (const k of ['往夜市碼頭']) {}
  log('exits', (m.FORMAL.content.block.find((b: any) => b.id === g.state.location.block) as any).exits)
  // walk to pier
  const path=['E1']; 
  m.tk.walkTo(g,'E1'); log('at', g.state.location)
  for (const [k,e] of Object.entries((m.FORMAL.content.block.find((b: any) => b.id === g.state.location.block) as any).exits)) log('ex', k, e)
  log('hireOptions', JSON.stringify(m.fixer.hireOptions(g.k, g.state, job.id)).slice(0,800))
  try { log('hireBlocks', JSON.stringify(m.fixer.hireBlocks(g.k, g.state, job.id)).slice(0,400)) } catch(e) { log('hb err', (e as Error).message) }
  try { log('goBlock', m.fixer.goBlock(g.k, g.state, job.id)) } catch(e) { log('gb err', (e as Error).message) }

  } catch (e) { log('ERR', (e as Error).message) }
  writeFileSync('/tmp/claude-0/s/689122939558/scratchpad/R62/g/sim/probe.out', L.join('\n'))
})
