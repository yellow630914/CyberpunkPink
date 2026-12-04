// L6 功能 auction 的 AI 接縫（M5-ai-media 第 6 項；M4-plan「第五波留給 M5 的」、M4-plan 第 27 題；dev/adr/0019 P84；dev/adr/0020 第十一節）。兩個文字槽，只換字，規則一個字都不改：
//   auction_cert    每件拍品一句鑑定書（60 字以內）。ref 是拍品的鍵（lotKey：<拍賣行>:<場次>:<第幾件>）；寫進 state.ext.auction.certs（最多 100 筆），
//                   目錄、進行中的畫面與主持人報這一件的那一句都先看它、沒有才用資料的 cert。進場的報告帶這一場每一件的代辦；
//                   目錄是純函式（每次現抽），打開目錄時由介面對 certRefs(…) 呼叫 Game.fillTexts('auction_cert', refs)。
//   auction_patter  主持人每一回合一句口白（40 字以內）。ref 是 <拍品的鍵>#<第幾回合>；進場與每一份喊價報告帶「下一回合」的代辦；
//                   寫進進行中那一場的 run.patter，auctionView.host 只在對得上現在這一件這一回合時用它、不然用程式的句子（報告裡的主持人文字照舊是程式的句子）。
// 不在上下文裡的：仿品的記號、競標者的預算（mult）、底價、市價——這些連畫面都不給（檔頭 bid.ts、catalog.ts 有寫）。上下文只有拍品的種類、名字、描述、資料的鑑定書，
// 與玩家在畫面上看得到的（現價、最高的人、第幾回合、倒數）。寫回去用一次 ext 變更整份換 state.ext.auction（apply 是純函式）。

import type { Change, GameState, Kernel } from '../../core'
import { catalogOf } from './catalog'
import { PC, patterRef, readRun } from './bid'
import { CERT_KEEP, CERT_SLOT, EXT, OWNER, PATTER_SLOT, auctionOf, houseOf, kindName } from './model'
import type { LotKind } from './model'

/** 鑑定書、口白的字數上限（工單：60、40）。 */
export const CERT_MAX = 60
export const PATTER_MAX = 40

interface LotInfo {
  key: string
  name: string
  kind: LotKind
  desc?: string
  cert: string
}

/** 拍品的鍵拆成拍賣行、場次、第幾件（拍賣行的 id 可以含冒號：從右邊拆）。 */
function parseKey(key: string): { house: string; day: number; index: number } | null {
  const parts = key.split(':')
  if (parts.length < 3) return null
  const index = Number(parts[parts.length - 1]), day = Number(parts[parts.length - 2])
  const house = parts.slice(0, -2).join(':')
  return house !== '' && Number.isInteger(index) && Number.isInteger(day) ? { house, day, index } : null
}

/** 這一件拍品現在的樣子：進行中的一場先看（那一場自己抄的），不然看目錄（仿品的記號與預算不讀）。 */
function lotInfo(k: Kernel, state: GameState, key: string): LotInfo | null {
  const run = readRun(state)
  const rl = run?.lots.find((l) => l.key === key)
  if (rl) return { key, name: rl.name, kind: rl.kind, ...(rl.desc !== undefined ? { desc: rl.desc } : {}), cert: rl.cert }
  const p = parseKey(key)
  const c = p ? catalogOf(k, state, p.house) : null
  const l = c && c.session.day === p?.day ? c.lots.find((x) => x.key === key) : undefined
  return l ? { key, name: l.name, kind: l.kind, ...(l.desc !== undefined ? { desc: l.desc } : {}), cert: l.cert } : null
}

/** 這家拍賣行現在的目錄裡還沒有 AI 鑑定書的拍品（ref）：介面打開目錄時交給 Game.fillTexts('auction_cert', …)。 */
export function certRefs(k: Kernel, state: GameState, houseId: string): string[] {
  const certs = auctionOf(state).certs ?? {}
  return (catalogOf(k, state, houseId)?.lots ?? []).filter((l) => certs[l.key] === undefined).map((l) => l.key)
}

export function installAi(k: Kernel): void {
  k.texts.define({
    id: CERT_SLOT, owner: OWNER, name: '拍賣的鑑定書', describe: '替拍賣行的一件拍品寫一句鑑定書（拍賣行附的、一句話的來歷與狀況說明；只寫 context 裡有的事，不要談價錢，也不要保證真偽）。',
    limits: { cert: { max: CERT_MAX } },
    input(state, ref) {
      const l = lotInfo(k, state, ref)
      return l ? { context: { 種類: kindName(l.kind, state), 名字: l.name, ...(l.desc !== undefined ? { 描述: l.desc } : {}), 原本的鑑定書: l.cert }, names: [] } : null
    },
    apply(state, ref, out) {
      if (!lotInfo(k, state, ref)) return []
      const a = auctionOf(state)
      const entries = Object.entries(a.certs ?? {}).filter(([key]) => key !== ref)
      entries.push([ref, out.cert as string])
      a.certs = Object.fromEntries(entries.slice(-CERT_KEEP))
      return [{ op: 'ext', key: EXT, value: a } as Change]
    },
  })

  k.texts.define({
    id: PATTER_SLOT, owner: OWNER, name: '拍賣的口白', describe: '替拍賣會的主持人寫這一回合的一句口白（喊價、報現價、催場或倒數；只用 context 裡有的事，不要揭露任何人的底牌）。',
    limits: { line: { max: PATTER_MAX } },
    input(state, ref) {
      const run = readRun(state)
      const lot = run ? run.lots[run.at] : undefined
      if (!run || !lot || patterRef(lot) !== ref) return null
      const holder = lot.holder === null ? null : lot.holder === PC ? '玩家' : (run.bidders.find((b) => b.id === lot.holder)?.name ?? lot.holder)
      const bidders = run.bidders.map((b) => b.name)
      return {
        context: {
          拍賣行: houseOf(k, run.house)?.name ?? run.house, 這是第幾件: lot.lot + 1, 共幾件: run.lots.length, 種類: kindName(lot.kind, state), 名字: lot.name, 現價: lot.price,
          現在最高的人: holder ?? '還沒有人出價', 第幾回合: lot.round + 1, 倒數中: lot.quiet === 1,
        },
        names: [...new Set([...bidders, ...(state.pc && state.actors[state.pc] ? [state.actors[state.pc]!.name] : [])])],
      }
    },
    apply(state, ref, out) {
      const run = readRun(state)
      const lot = run ? run.lots[run.at] : undefined
      if (!run || !lot || patterRef(lot) !== ref) return []
      const a = auctionOf(state)
      a.run = { ...(a.run as Record<string, unknown>), patter: { ref, text: out.line as string } }
      return [{ op: 'ext', key: EXT, value: a } as Change]
    },
  })
}
