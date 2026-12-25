// v0.1.7 平衡分析：試改的內容（只在記憶體裡蓋掉，不動檔案）。名字用 --patch= 指定。
import type { Patch } from './v017-net-lib'
const item = (c: any, id: string): any => c.item.find((i: any) => i.id === id)
const ab = (c: any, id: string): any => c.ability.find((i: any) => i.id === id)
const cheap = (c: any): void => { item(c, 'cargo_starbelle_surplus_barrel_crate').price = 1000; item(c, 'cargo_stripper_used_cyber_crate').price = 2500 }
export const PATCHES: Record<string, Patch> = {
  // 輿論：追擊改 2 編輯點／每場 2 次；每個人的基本編輯點 3；自訂的五張 2 點料牌聲量 5 改 4；證詞類改 2 點風向 2
  chase2: (c) => { ab(c, 'sk_streamer_chase').use.opinion.edit = 2 },
  chasewar: (c) => { ab(c, 'sk_streamer_chase').use.opinion = { edit: 1, per_war: 2 } },
  ep3: (_c, r) => { r.opinion_rule![0]!.ep_base = 3 },
  ep3chase2: (c, r) => { ab(c, 'sk_streamer_chase').use.opinion.edit = 2; r.opinion_rule![0]!.ep_base = 3 },
  // 故事 −1→−3、簡單 −1→−2、傳奇 +2→+1
  prdif: (_c, r) => { Object.assign(r.opinion_rule![0]!.pr_by_difficulty, { story: -3, easy: -2, legend: 1 }) },
  nochase: (c) => { ab(c, 'sk_streamer_chase').use.opinion = { edit: 1, per_war: 1 }; ab(c, 'sk_streamer_headline').use.opinion = { edit: 2, per_war: 1 } },
  draw3: (_c, r) => { r.opinion_rule![0]!.draw = 3 },
  ratio80: (_c, r) => { r.trade_rule![0]!.cargo_ratio = 0.8 },
  ratio75: (_c, r) => { r.trade_rule![0]!.cargo_ratio = 0.75 },
  cheap2: (c) => cheap(c),
  cheap2r80: (c, r) => { cheap(c); r.trade_rule![0]!.cargo_ratio = 0.8 },
}
/** 開戰後改單位：對決修正的「生命倍率」也乘在內海的感載條上（單人精英 ×0.8、首領 ×0.35；兩人首領 ×0.8）；duel50 是首領改乘 0.5。 */
const duel = (elite: number, boss: number, boss2 = 0.8) => (game: any): void => {
  const us = Object.values(game.battle.units) as any[]
  const n = us.filter((u) => u.side === 'ally').length
  for (const u of us) {
    if (u.side !== 'foe' || !u.load) continue
    const rank = u.rank ?? game.k.content.get('enemy', u.enemy)?.rank
    const f = rank === 'boss' ? (n === 1 ? boss : n === 2 ? boss2 : 1) : rank === 'elite' && n === 1 ? elite : 1
    u.load.max = Math.max(1, Math.round(u.load.max * f))
  }
}
export const UNIT_PATCH: Record<string, (game: any) => void> = {
  duel: duel(0.8, 0.35), duel50: duel(0.8, 0.5), duel60: duel(0.8, 0.6),
  duel2: duel(0.8, 0.35, 0.5),
  duel25: duel(0.8, 0.25, 0.5),
}
