// v0.1.7 F13：夥伴進隊之後能不能一起進網（變成角色、進名冊的那兩份報告，掛點會裝上他的橋、甲板與帶著的構裝；不另外給裝備）。
//   node tools/balance/v017-net-run.mjs v017-net-team-check.ts
import { newGame } from './v017-net-lib'
import { battleEntrants, clone } from '@engine/src'
import { actorOf } from '@engine/src/features/npcs'
import { makeActor } from '@engine/src/testkit/factory'
import { deckOf } from '@engine/src/features/deck'
export async function main(_: string[], { engine }: { engine: string }): Promise<void> {
  for (const n of newGame(engine, 1).k.content.list<any>('npc').filter((x) => x.kit)) {
    const g = newGame(engine, 5) as any
    const sys = (changes: unknown[]) => g.commit({ kind: 'system', action: 'test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
    try {
      g.state.actors.pc = makeActor({ id: 'pc', name: '主角', role: 'pc' } as never); g.state.pc = 'pc'
      sys(actorOf(g.k, g.state, n.id)); sys([{ op: 'roster.join', who: n.id, since: { ...g.state.time }, reliability: 60, pay: 'share' }]); g.state.actors[n.id].role = 'companion'; g.state.party = ['pc', n.id]
    } catch (e) { console.log(n.id, '進不了隊', String((e as Error).message).slice(0, 160)); continue }
    const e = battleEntrants(g.k, g.state, [n.id], 'net')
    const deck = deckOf(g.k, g.state, n.id) as any
    let arms = ''
    if (e.in.length) {
      g.startBattle({ mode: 'net', grade: 1, allies: [{ from: 'actor', id: n.id }], foes: [{ from: 'enemy_pick', faction: 'none', grade: 1, rank: 'minion', seed: 'x' }], origin: { escapable: true } }, { snapshot: false })
      const u = (Object.values(g.battle.units) as any[]).find((x) => x.side === 'ally')
      arms = u.weapons.map((w: any) => w.name).join('、') || '沒有武器構裝'
    }
    console.log(n.id, n.name, e.in.length ? '進得去' : e.out.map((x: any) => x.why).join(''), deck ? `甲板 ${deck.name ?? ''} ${deck.grade ?? ''} 級` : '沒有甲板', arms)
  }
}
