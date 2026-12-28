import { readFileSync, writeFileSync } from 'node:fs'
const E = '/tmp/claude-0/s/689122939558/scratchpad/wt-48/engine'
export const M = async () => {
  const core = await import(E + '/src')
  const { RULES_PACK } = await import(E + '/data')
  const feats = await import(E + '/src/features')
  const fixer = await import(E + '/src/features/fixer')
  const fboard = await import(E + '/src/features/fixer/board')
  const comm = await import(E + '/src/features/commission')
  const defeat = await import(E + '/src/features/defeat')
  const director = await import(E + '/src/features/director')
  const rest = await import(E + '/src/features/rest')
  const quest = await import(E + '/src/features/quest')
  const qrun = await import(E + '/src/features/quest/run')
  const home = await import(E + '/src/features/home')
  const tk = await import(E + '/src/testkit')
  const scene = await import(E + '/src/features/scene')
  const meters = await import(E + '/src/core/state/meters')
  const bills = await import(E + '/src/features/bills')
  const roster = await import(E + '/src/features/roster')
  const FORMAL = JSON.parse(readFileSync(E + '/packs/base/pack.json', 'utf8'))
  return { roster, bills, core, RULES_PACK, feats, fixer, fboard, comm, defeat, director, rest, quest, qrun, home, tk, scene, meters, FORMAL }
}
export type MM = Awaited<ReturnType<typeof M>>
export function newGame(m: MM) {
  return new (m.core.Game as any)({ features: m.feats.allFeatures(), content: [{ id: 'rules', content: m.RULES_PACK.content }, { id: 'base', content: m.FORMAL.content }], strict: true, ai: { ai: 0 } })
}
export function loadUi(m: MM, path: string) {
  const g = newGame(m)
  const ui = JSON.parse(readFileSync(path, 'utf8'))
  const r = g.load(ui.engine)
  if (r) throw new Error('load failed ' + JSON.stringify(r))
  return { g, ui }
}
export function saveUi(g: any, ui: any, path: string, label: string) {
  const engine = g.save('manual', new Date().toISOString(), label)
  const em = JSON.parse(engine).meta
  const t = g.state.time
  const out = { ...ui, meta: { ...ui.meta, label: label, day: t.day, time: `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`, savedAt: new Date().toISOString() }, engine }
  writeFileSync(path, JSON.stringify(out))
  return em
}
