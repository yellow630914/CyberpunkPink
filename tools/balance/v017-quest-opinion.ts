// v0.1.7 F13：任務線的輿論戰（任務點的 opinion）。只量。
//   node tools/balance/v017-net-run.mjs v017-quest-opinion.ts --n=200 [--quests=fc_police/2a,fc_angel/2a] [--grades=1,2] [--paths=none,streamer] [--strs=0,1] [--desks=solo,penny,ray] [--eps=0,3] [--rule=ep_base:3,empty_def:1] [--act=lawyer:0] [--pr=-1] [--limit=deny:1] [--deny=0] [--part=1/4] [--compact]
// quests 除了 任務/任務點，還能寫 all（全部）、hard（最難的六場；v0.1.8 G1 量輪流先手用）。lead 是「最後一回合你按結束的那一刻領先」的場次裡有幾場沒贏。
// 任務開的輿論戰不帶座位（desk）：只有主角一個人坐，隊上有幾個人都一樣。desks 的 penny、ray 是「要是能帶一個人坐」；strs 是強度改成幾（0 照任務寫的）；eps 是主角的編輯點改成幾（0 照算式）。
// rule 試改規則表 opinion_rule 的數字；act 試改公關行動的 amount；pr 是標準難度對手公關點的加減；wind0、voice0 是開場的風向、聲量加幾；city=city_blackout 是城市的大事進行中（固定翻那一張）；compact 把全部任務合成一列。
import { argsOf, mean, newGame, winText } from './v017-net-lib'
import { playWar, seat } from './v017-net-opinion'
import { actorOf } from '@engine/src/features/npcs'
/** 最難的六場（balance-v017-retest.md「最後一回合被翻盤」） */
const HARD = ['fx_chihaya/5d', 'cp_jo/4', 'cp_shiori/4', 'cp_akari/4', 'cp_mashiro/3', 'cp_penny/2']
const lead = (rs: any[]): string => { const led = rs.filter((r) => r.led), bad = led.filter((r) => !/win|major|minor/.test(r.outcome)); return `領先 ${led.length}、沒贏 ${bad.length}（占領先的 ${led.length ? Math.round(100 * bad.length / led.length) : 0}%、占全部的 ${Math.round(100 * bad.length / Math.max(1, rs.length))}%）` }
/** 打不完就被清空的敗場：第 2 回合以內、之後各幾場 */
const wiped = (rs: any[]): string => { const x = rs.filter((r) => r.outcome === 'lost' && r.wiped); return `第 2 回合以內 ${x.filter((r) => r.rounds <= 2).length}、之後 ${x.filter((r) => r.rounds > 2).length}（共 ${rs.length} 場）` }
export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), n = Number(a.n ?? 200)
  const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const kv = (k: string): Array<[string, number]> => (a[k] ? L(k, '').map((x) => { const [n, v] = x.split(':'); return [n!, Number(v)] }) : [])
  const game = newGame(engine, 3, (_c, r) => {
    for (const [k, v] of kv('rule')) r.opinion_rule![0]![k] = v
    for (const [k, v] of kv('act')) r.pr_action!.find((x) => x.id === k)!.amount = v
    for (const [k, v] of kv('cost')) r.pr_action!.find((x) => x.id === k)!.cost = v
    // drop=hizakura:counter：把某一家的某種行動從性格表拿掉；nosig=hizakura：拿掉招牌
    if (a.drop) for (const x of L('drop', '')) { const [w, d] = x.split(':'); const o = (_c.pr_opponent as any[]).find((y) => y.id === `pr_${w}`); o.actions = o.actions.filter((y: any) => y.do !== d) }
    if (a.nosig) for (const x of L('nosig', '')) delete (_c.pr_opponent as any[]).find((y) => y.id === `pr_${x}`).signature
    // limit=deny:1：這個行動每回合最多幾次；deny=0：每個對手的否認改成風向高過這個數字才做
    for (const [k, v] of kv('limit')) r.pr_action!.find((x) => x.id === k)!.limit = { per: 'turn', n: v }
    if (a.deny) for (const o of _c.pr_opponent as any[]) for (const x of o.actions) if (x.do === 'deny') x.when = `wind > ${a.deny}`
    if (a.pr) r.opinion_rule![0]!.pr_by_difficulty.normal = Number(a.pr)
  }) as any
  if (a.city) game.k.hooks.on('opinion.city', 'balance', () => ({ card: a.city }))
  const all = game.k.content.list('quest').flatMap((q: any) => q.nodes.flatMap((x: any) => [x, ...(x.options ?? [])].filter((o: any) => o.opinion).map((o: any) => ({ key: `${q.id}/${x.id}`, setup: o.opinion.setup }))))
  // 任務委託裡的輿論面：照 opinion_setup 的底子開（沒有拿到任何連動，最難的那一種）
  for (const q of game.k.content.list('quest') as any[]) for (const x of q.nodes) {
    const o = typeof x.commission === 'string' ? game.k.content.get('commission', x.commission)?.opinion_setup : undefined
    if (!o || typeof o.topic !== 'string' || !o.opponent) continue
    const b = o.base ?? {}
    all.push({ key: `${q.id}/${x.id}`, setup: { topic: o.topic, ...(game.k.content.get('pr_opponent', o.opponent.id) ? { foe: o.opponent.id } : {}), strength: o.opponent.strength, opens: [{ owner: 'base', line: '底子', ...(b.voice ? { voice: b.voice } : {}), ...(b.wind ? { wind: b.wind } : {}), ...(b.cells ? { cells: b.cells } : {}) }] } })
  }
  const keys = a.quests === 'hard' ? HARD : L('quests', 'fc_police/2a,fc_angel/2a')
  // part=1/4：全部任務分成幾份跑（只跑第幾份），免得一次跑太久
  const [part, parts] = (a.part ?? '1/1').split('/').map(Number)
  const want = (a.quests === 'all' ? all : all.filter((x: any) => keys.includes(x.key))).filter((_x: any, i: number) => i % parts! === part! - 1)
  const blank = structuredClone(game.state)
  const sum = new Map<string, any[]>()
  for (const q of want) for (const path of L('paths', 'none,streamer')) for (const g of L('grades', '1,2').map(Number)) for (const desk of L('desks', 'solo')) for (const str of L('strs', '0').map(Number)) for (const ep of L('eps', '0').map(Number)) {
    const rs = Array.from({ length: n }, (_, i) => {
      game.state.rng = { seed: 9000 + i, cursor: 0 }; game.state.reports = []; game.state.meters = structuredClone(blank.meters); game.undo?.clear?.()
      seat(game, path, g)
      if (path === 'none') Object.assign(game.state.actors.pc.skills, { perform: 1, negotiate: g, investigate: 1 })
      if (desk !== 'solo') { game.k.changes.applyAll(game.state, actorOf(game.k, game.state, `npc_${desk}`)); game.state.party.push(`npc_${desk}`) }
      const pc = ep ? { actor: 'pc', ep } : 'pc'
      return playWar(game, { ...structuredClone(q.setup), ...(str ? { strength: str } : {}), ...(desk !== 'solo' || ep ? { desk: desk === 'solo' ? [pc] : [pc, `npc_${desk}`] } : {}), ...(a.voice0 || a.wind0 ? { opens: [...(q.setup.opens ?? []), { owner: 't', line: '測', voice: Number(a.voice0 ?? 0), wind: Number(a.wind0 ?? 0) }] } : {}) }, a.policy ?? 'smart')
    })
    if (a.compact) { const key = JSON.stringify({ path, g, desk, str: str || '照寫的', ep }); sum.set(key, [...(sum.get(key) ?? []), ...rs.map((r) => ({ ...r, q: q.key }))]); continue }
    const w = rs.filter((r) => /win|major|minor/.test(r.outcome)).length
    console.log(JSON.stringify({ q: q.key, foe: q.setup.foe, str: str || q.setup.strength || '資料', path, g, desk, ep: +mean(rs.map((r) => r.ep)).toFixed(1), win: winText(w, n), draw: rs.filter((r) => r.outcome === 'draw').length, diff: +mean(rs.map((r) => r.you - r.foeS)).toFixed(1), lead: lead(rs) }))
  }
  for (const [key, rs] of sum) {
    const won = (list: any[]): number => list.filter((r) => /win|major|minor/.test(r.outcome)).length
    console.log(JSON.stringify({ ...JSON.parse(key), change: [a.rule, a.act, a.cost && `花費 ${a.cost}`, a.drop && `拿掉 ${a.drop}`, a.nosig && `拿掉招牌 ${a.nosig}`, a.limit && `每回合最多 ${a.limit}`, a.deny && `風向>${a.deny} 才否認`, a.pr && `pr${a.pr}`, a.voice0 && `voice+${a.voice0}`, a.wind0 && `wind+${a.wind0}`].filter(Boolean).join(' ') || '現在', win: winText(won(rs), rs.length), lead: lead(rs), wiped: wiped(rs), each: want.map((q: any) => { const x = rs.filter((r) => r.q === q.key); return `${q.key.replace(/^.*?_/, '')} ${Math.round(100 * won(x) / x.length)}` }).join(' ') }))
  }
}
