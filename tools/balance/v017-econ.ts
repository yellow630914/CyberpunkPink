// v0.1.7 平衡分析：錢從哪裡來、到哪裡去。數字全部問引擎（中間人生成的委託、店家的報價、直播與節目的預覽、帳單）。
//   node tools/balance/v017-net-run.mjs v017-econ.ts --part=offers|trade|live|show|bills|sell [--patch=ratio80|ratio75|cheap2|cheap2r80]   （不寫 part 全跑）
import { argsOf, mean, newGame, quant } from './v017-net-lib'
import { party } from './v017-net-build'
import { PATCHES } from './v017-net-patches'
import { offersFor } from '@engine/src/features/fixer/gen'
import { cargoResale, quote } from '@engine/src/features/trade/model'
import { slotPreview } from '@engine/src/features/live/slot'
import { gradeChances } from '@engine/src/features/channel/episode'
import { currentLines } from '@engine/src/features/bills/model'

const log = (...a: unknown[]): void => console.log(...a)
const J = (o: unknown): void => log(JSON.stringify(o))

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv)
  const on = (p: string): boolean => a.part === undefined || a.part.split(',').includes(p)
  const g = newGame(engine, 5, a.patch ? PATCHES[a.patch] : undefined) as any
  const k = g.k, s = g.state
  if (on('bills')) { log('# 開局的帳單'); J(currentLines(k, s).map((l: any) => [l.name, l.kind, l.amount, l.pay])); J({ money: s.money, district: s.location.district }) }
  if (on('offers')) {
    log('# 中間人的委託：各信譽階（報酬是談價前、還沒算評價）')
    party(g, 1, 0)
    for (const rep of [0, 15, 35, 55, 75, 90]) {
      s.meters.rep = { _: rep }; g.k.stats.clear?.()
      const rows: any[] = []
      for (let seed = 0; seed < 6; seed++) { s.rng = { seed: 77 + seed, cursor: 0 }; for (const f of k.content.list('fixer')) if ((f.min_rep ?? 0) <= rep) for (let day = 1; day <= 4; day++) for (const o of offersFor(k, s, f, day)) rows.push({ f: f.id, g: Number(o.commission.grade), sc: o.commission.scale, st: o.commission.stages.length, r: o.reward }) }
      const by = (key: (r: any) => string): Record<string, string> => { const m: Record<string, number[]> = {}; for (const r of rows) (m[key(r)] ??= []).push(r.r); return Object.fromEntries(Object.entries(m).sort().map(([x, v]) => [x, `${v.length} 件 平均 ${Math.round(mean(v))}（${quant(v, 0.1)}～${quant(v, 0.9)}）`])) }
      J({ rep, fixers: new Set(rows.map((r) => r.f)).size, n: rows.length, stages: +mean(rows.map((r) => r.st)).toFixed(2), reward: Math.round(mean(rows.map((r) => r.r))), perStageHour: Math.round(mean(rows.map((r) => r.r / (r.st * 2)))) })
      J(by((r) => `${r.g}級 ${r.sc}`))
    }
    s.meters.rep = { _: 0 }
  }
  if (on('trade')) {
    log('# 貨物轉手：每種貨最便宜的買點、最貴的賣點（賣 1、4 件的平均；敵對、好感、折扣都是 0）')
    const shops = k.content.list('shop'), rowsAll: any[] = []
    for (const c of k.content.list('item').filter((i: any) => i.category === 'cargo')) {
      s.inventory = [{ id: c.id, qty: 9 }]
      const buy = shops.filter((x: any) => (x.fixed ?? []).includes(c.id)).map((x: any) => ({ x, p: quote(k, s, x, c.id, 'buy').price, black: k.content.get('shop_type', x.type)?.black === true }))
      const sell = shops.filter((x: any) => { const t = k.content.get('shop_type', x.type); return (t?.buys ?? []).some((b: string) => b === 'cargo' || (c.tags ?? []).includes(b)) && !cargoResale(k, s, x, c.id) && !(c.grade > t.grade_max && t.buys.includes('cargo') && !t.buys.some((b: string) => b === c.trade_category)) && !(t.platform === true) })
        .map((x: any) => { const ps = [0, 1, 2, 3].map((t) => quote(k, s, x, c.id, 'sell', { taken: t } as never).price); return { x, p: ps[0]!, avg: Math.round(mean(ps)), black: k.content.get('shop_type', x.type)?.black === true } })
      const access = (y: any): string => [y.x.hours ? '' : '', k.content.get('shop_type', y.x.type)?.grade_max ? `收到 ${k.content.get('shop_type', y.x.type).grade_max} 級` : ''].filter(Boolean).join('')
      const B = buy.sort((p: any, q: any) => p.p - q.p)[0], S = sell.sort((p: any, q: any) => q.avg - p.avg)[0]
      rowsAll.push({ name: c.name, 合法: c.legal, price: c.price, stock: k.content.get('trade_rule', 'default')?.cargo_stock?.[Math.min(2, (c.grade ?? 1) - 1)], 買: B ? `${B.x.name}（${B.x.district}）${B.p}${B.black ? '黑' : ''}` : '沒有店固定賣', 賣: S ? `${S.x.name}（${S.x.district}）${S.p}／四件均 ${S.avg}${S.black ? '黑' : ''}（${access(S)}）` : '沒有店收', 每件賺: B && S ? S.avg - B.p : null, 報酬率: B && S ? `${Math.round(100 * (S.avg - B.p) / B.p)}%` : null })
    }
    rowsAll.forEach(J)
    const legal = rowsAll.filter((r) => r['每件賺'] > 0 && r['合法'] !== 'banned')
    J({ 合法貨一天全部買光轉手大約賺: Math.round(legal.reduce((t, r) => t + r['每件賺'] * mean(r.stock ?? [1]), 0)), 明細: legal.map((r) => `${r.name} ${Math.round(r['每件賺'] * mean(r.stock ?? [1]))}`) })
    s.inventory = []
  }
  if (on('sell')) {
    log('# 裝備轉賣：買價與賣回價（同一區的店）')
    for (const cat of ['clothing', 'accessory', 'tool', 'drug', 'toy']) for (const gr of [1, 2, 3, 4]) {
      const items = k.content.list('item').filter((i: any) => i.category === cat && i.grade === gr && i.price > 0 && !i.no_sell).slice(0, 12)
      const sh = k.content.list('shop').filter((x: any) => (k.content.get('shop_type', x.type)?.buys ?? []).includes(cat) && !k.content.get('shop_type', x.type)?.black)
      const rs: number[] = []
      for (const i of items) { s.inventory = [{ id: i.id, qty: 2 }]; for (const x of sh) rs.push(quote(k, s, x, i.id, 'sell').price / i.price) }
      J({ cat, 等級: gr, 樣本: items.length, 店: sh.length, 目錄價平均: Math.round(mean(items.map((i: any) => i.price))), 賣回比例: `平均 ${Math.round(100 * mean(rs))}%（最高 ${Math.round(100 * Math.max(0, ...rs))}%）` })
    }
    s.inventory = []
  }
  if (on('live')) {
    log('# 時段直播（雜談、才藝）：預覽的期望打賞')
    party(g, 1, 0); s.actors.pc.attrs.charm = 16; s.actors.pc.skills.perform = 3
    for (const subs of [100, 1000, 10000, 100000]) for (const hours of [1, 2, 3]) for (const pop of [0, 50]) {
      s.meters.subs = { _: subs }; s.meters.popularity = { pc: pop }
      const p = slotPreview(k, s, { kind: 'talent', hours } as never)
      if (!p.chance || !p.tips) { J({ subs, hours, blocks: p.blocks }); continue }
      const e = Object.entries(p.chance).reduce((t, [r, c]) => t + (c as number) / 100 * (p.tips as any)[r], 0)
      const h = Object.entries(p.chance).reduce((t, [r, c]) => t + (c as number) / 100 * (p.heat as any)[r], 0)
      J({ subs, pop, hours, 期望打賞: Math.round(e), 每小時: Math.round(e / hours), 期望熱度: +h.toFixed(1), 新訂閱: Math.round(h * 6 + subs * 0.05 / 400) , 擋: p.blocks.length ? p.blocks[0] : undefined })
    }
  }
  if (on('show')) {
    log('# 頻道節目與公演（照引擎的公式與規則表；公信力 50、全年齡；4 小時一集）')
    const cr = k.content.get('channel_rule', 'default') as any
    const shows = k.content.list('show')
    const G = ['flop', 'ok', 'good', 'hit'] as const
    for (const [who, bonus, dc] of [['新手（檢定 +5、難度 12）', 5, 12], ['養成（檢定 +10、難度 12）', 10, 12], ['熟手（檢定 +14、難度 12）', 14, 12]] as const) {
      const ch = gradeChances(bonus, dc)
      for (const subs of [100, 1000, 3000, 10000]) {
        const ev = G.reduce((t, x) => t + ch[x] / 100 * (Math.floor(subs * cr.grades[x].views * cr.ad.unit) + Math.floor(subs * cr.grades[x].views * cr.tip_rate)), 0)
        const grow = G.reduce((t, x) => t + ch[x] / 100 * subs * cr.grades[x].subs / 100, 0)
        const row: Record<string, unknown> = { who, subs, 廣告加打賞: Math.round(ev), 訂閱成長: Math.round(grow) }
        for (const sh of shows) {
          if (typeof sh.cost === 'number') row[sh.name] = Math.round(ev - sh.cost)
          else for (const pop of [10, 50, 90]) row[`公演人氣${pop}`] = Object.entries(sh.cost).map(([size, c]) => { const t = sh.tickets; const tk = G.reduce((q, x) => q + ch[x] / 100 * (c as number) * t.grades[x] * (t.base + pop / t.pop_div), 0); return `${size} ${Math.round(ev + tk - (c as number))}` }).join('、')
        }
        J(row)
      }
    }
  }
}
