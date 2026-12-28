// v0.1.7 平衡分析：四週的錢、街頭信譽、歷練。委託的等級、規模與報酬問引擎的中間人生成；打工、直播、帳單照規則表的公式。
//   node tools/balance/v017-net-run.mjs v017-econ-weeks.ts [--runs=400] [--rep=now|soft|cap]（soft：II 級以上的委託信譽減半；cap：一天最多 +4）
// 是玩法的模型，不是真的玩：每天做幾件、贏多少、評價分布是假設（dev/reports/long-run-summary.md 實測 2.5 天 8 件用來校準），寫在下面 STYLES。
import { argsOf, mean, newGame, quant } from './v017-net-lib'
import { party } from './v017-net-build'
import { offersFor } from '@engine/src/features/fixer/gen'
import { repTierOf } from '@engine/src/core'

const REP = [0, 15, 35, 55, 75, 90], GRADE = [1, 1, 2, 3, 4, 5]
/** 每週帳單：低標＝只有房租與抑制劑；目標＝文件 BALANCE 2.8 節的每週帳單 */
const BILL = [0, 250, 700, 2400, 7800, 25000]
/** 換一級裝備要花的錢（一件同級裝備 1,000／3,000／10,000／32,000，換 3 件；V 級不賣，照 IV） */
const GEAR = [0, 0, 9000, 30000, 96000, 0]
const XP: Record<string, number> = { small: 20, medium: 35, large: 60 }
interface Style { name: string; perDay: number; win: number; lift: boolean; sideDay: number; subs?: boolean; mates: number }
const STYLES: Style[] = [
  { name: '全力接委託（一天 3 件，和真 AI 長跑一樣快）', perDay: 3, win: 0.88, lift: false, sideDay: 0, mates: 0 },
  { name: '全力接委託，專挑高一級的', perDay: 3, win: 0.7, lift: true, sideDay: 0, mates: 0 },
  { name: '一般（一天 1 件，另外打工 4 小時）', perDay: 1, win: 0.88, lift: false, sideDay: 4 * 12, mates: 0 },
  { name: '一般，帶兩個拿分紅的夥伴', perDay: 1, win: 0.95, lift: false, sideDay: 0, mates: 2 },
  { name: '悠閒（兩天 1 件，其餘劇情與約會）', perDay: 0.5, win: 0.88, lift: false, sideDay: 0, mates: 0 },
  { name: '不接委託，只打工（一天 8 小時，時薪 12）', perDay: 0, win: 0, lift: false, sideDay: 96, mates: 0 },
  { name: '不接委託，只直播（一天 1 小時三場以內）', perDay: 0, win: 0, lift: false, sideDay: 45, mates: 0 },
]
const RATE: Array<[string, number, number]> = [['S', 0.2, 0.2], ['A', 0.35, 0.1], ['B', 0.3, 0], ['C', 0.15, -0.1]]

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), runs = Number(a.runs ?? 400), soft = a.rep === 'soft'
  const g = newGame(engine, 5) as any, k = g.k, s = g.state
  party(g, 1, 0)
  // 每個信譽階抽一批真的委託
  const pool: Array<Array<{ g: number; sc: string; r: number }>> = REP.map((rep) => {
    s.meters.rep = { _: rep }
    const rows: Array<{ g: number; sc: string; r: number }> = []
    for (let seed = 0; seed < 8; seed++) { s.rng = { seed: 77 + seed, cursor: 0 }; for (const f of k.content.list('fixer')) for (let day = 1; day <= 4; day++) for (const o of offersFor(k, s, f, day)) rows.push({ g: Number(o.commission.grade), sc: o.commission.scale, r: o.reward }) }
    return rows
  })
  let x = 12345
  const rnd = (): number => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return ((x >>> 8) & 0xffffff) / 0x1000000 }
  for (const st of STYLES) {
    const reach: number[][] = REP.map(() => []), at: Record<number, Array<{ m: number; m2: number; rep: number; xp: number }>> = { 7: [], 14: [], 28: [] }
    const inc: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [] }
    let broke = 0
    for (let r = 0; r < runs; r++) {
      let m = 1500, m2 = 1500, rep = 0, xp = 200, tierGear = 1, owe = 0, was = false, week = 0
      for (let day = 1; day <= 28; day++) {
        let jobs = Math.floor(st.perDay) + (rnd() < st.perDay % 1 ? 1 : 0)
        const start = m, rep0 = rep
        while (jobs-- > 0) {
          const t = repTierOf(rep), have = GRADE[t]!
          let list = pool[t]!.filter((o) => st.lift ? o.g >= have : o.g === have)
          if (st.lift && list.some((o) => o.g > have) ) list = list.filter((o) => o.g > have)
          const o = list[Math.floor(rnd() * list.length)]!
          const win = o.g > have ? st.win : Math.min(0.97, st.win)
          if (rnd() < win) {
            let q = rnd(), k2 = 0
            while (k2 < 3 && (q -= RATE[k2]![1]) > 0) k2++
            const [name, , b] = RATE[k2]!
            const net = o.r * (1 + b) * 0.85 * 0.9 * 2 / (2 + st.mates)
            m += net; m2 += net
            rep += (o.g > have ? 4 : o.g === have ? 2 : 0) * (soft && have >= 2 ? 0.5 : 1) + (name === 'S' ? 1 : 0)
            xp += XP[o.sc]! + (0)
          } else rep = Math.max(0, rep - 3)
          rep = Math.min(100, a.rep === 'cap' ? Math.min(rep, rep0 + 4) : rep)
        }
        m += st.sideDay; m2 += st.sideDay
        inc[Math.ceil(day / 7)]!.push(m - start)
        REP.forEach((need, i) => { if (rep >= need && reach[i]!.length <= r) { reach[i]![r] ??= day } })
        const gr = GRADE[repTierOf(rep)]!
        if (gr > tierGear && m2 >= GEAR[gr]!) { m2 -= GEAR[gr]!; tierGear = gr }
        if (day % 7 === 0) {
          week++
          m -= 230; if (m < 0) { owe++; was = true; m = 0 }
          m2 -= BILL[gr]!; if (m2 < 0) m2 = 0
          if (at[day]) at[day]!.push({ m, m2, rep, xp })
        }
      }
      if (was) broke++
    }
    const mid = (v: number[]): string => `${Math.round(quant(v, 0.5))}（${Math.round(quant(v, 0.1))}～${Math.round(quant(v, 0.9))}）`
    console.log(`## ${st.name}`)
    for (const d of [7, 14, 28]) console.log(`  第 ${d} 天  存款（只付房租與抑制劑）${mid(at[d]!.map((q) => q.m))}  存款（付同級帳單、換同級裝備 3 件）${mid(at[d]!.map((q) => q.m2))}  信譽 ${mid(at[d]!.map((q) => q.rep))}  累計歷練 ${mid(at[d]!.map((q) => q.xp))}`)
    console.log('  到各階的天數  ', ['熟面孔 15', '有號 35（II）', '搶手 55（III）', '頂尖 75（IV）', '傳說 90（V）'].map((nm, i) => { const v = reach[i + 1]!.filter((z) => z !== undefined); return `${nm}：${v.length >= runs / 2 ? '第 ' + quant(v, 0.5) + ' 天' : `四週內 ${Math.round(100 * v.length / runs)}% 到`}` }).join('；'))
    console.log(`  平均一天進帳  第1週 ${Math.round(mean(inc[1]!))}、第2週 ${Math.round(mean(inc[2]!))}、第3週 ${Math.round(mean(inc[3]!))}、第4週 ${Math.round(mean(inc[4]!))}；四週內付不出基本帳單的比例 ${Math.round(100 * broke / runs)}%`)
  }
}
