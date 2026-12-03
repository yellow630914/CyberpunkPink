// 驗收測試：M5 收尾修正批 B044（dev/work/M5-fix-bugs.md）。channel 回答輿論戰的 opinion.passives 與 opinion.open（features/channel/opinion.ts）：
// 編制「製作」編輯點 +1、「公關」每場抵銷對手一次律師函或下架、自有的串流伺服器抵銷一次下架或降流、「線人」牌庫多一張基本的料牌；欠薪、沒開頻道不給；拿掉 channel 時 opinion 照樣跑。
// 規格：OPINION 第 2 節與 4.3b 節的表；MEDIA 4.5、4.6 節；使用者 2026-12-03 裁決（自有串流伺服器＝頻道設備裡架著的串流類；欠薪的位子不給加成）。
// 一局：M5 的素材庫情境（真的全部功能；頻道開著），自己發起一場輿論戰，讀 war.passives、war.shield、牌庫與編輯點。

import { describe, expect, it } from 'vitest'
import type { Change, ReportDraft } from '../../src'
import { readChannel, seatStaff } from '../../src/features/channel'
import { readWar } from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { MEDIA_SETUPS, makeActor, makeBodyGame, mediaWorld, opinionSetupOf } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

type Rec = Record<string, any>

const STAFF = [
  makeActor({ id: 'a_prod', name: '製作人阿製', role: 'npc', ext: {} }),
  makeActor({ id: 'a_pr', name: '公關小鈴', role: 'npc', ext: {} }),
  makeActor({ id: 'a_src', name: '線人老鼠', role: 'npc', ext: {} }),
]

const sys = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })

const make = (): Game => MEDIA_SETUPS.library({ actors: STAFF }).game
const seat = (g: Game, role: 'producer' | 'source' | 'pr', who: string): void => void g.commit(seatStaff(g.k, g.state, { role, who }))
const begin = (g: Game): War => {
  g.launch('opinion', opinionSetupOf(g, false), { by: 'shell' })
  return readWar(g.state)!
}
/** 主角位子的編輯點（編輯點加在第一個座位） */
const epOf = (w: War): number => w.desk[0]!.ep
const owners = (w: War): string[] => w.passives.map((p) => p.owner)
const unpay = (g: Game, role: string): void => void g.commit(sys([{ op: 'channel.staff_set', role, unpaid_weeks: 2 } as unknown as Change]))
const cardsOf = (w: War): number => w.deck.length + w.hand.length + w.discard.length

describe('B044：channel 答 opinion.passives（OPINION 4.3b 的表）', () => {
  it('編制「製作」：編輯點 +1（加在第一個座位）；沒有人坐就沒有', () => {
    const plain = begin(make())
    expect(owners(plain)).not.toContain('channel')
    const g = make()
    seat(g, 'producer', 'a_prod')
    const w = begin(g)
    expect(w.passives.find((p) => p.id === 'channel:producer')).toMatchObject({ owner: 'channel', name: '編制：製作', mods: [{ kind: 'ep', amount: 1 }] })
    expect(epOf(w)).toBe(epOf(plain) + 1)
  })

  it('編制「公關」：每場抵銷對手一次律師函或下架，兩種共用同一個次數（war.shield 一筆、n 1）', () => {
    const g = make()
    seat(g, 'pr', 'a_pr')
    const w = begin(g)
    expect(w.passives.find((p) => p.id === 'channel:pr')).toMatchObject({ mods: [{ kind: 'shield', what: ['lawyer', 'takedown'], n: 1 }] })
    expect(w.shield).toEqual([{ what: ['lawyer', 'takedown'], left: 1 }])
  })

  it('自有的串流伺服器（頻道設備裡架著一件串流類）：抵銷對手的下架或降流；沒架就沒有', () => {
    const g = make()
    expect(owners(begin(g))).not.toContain('channel')
    const h = make()
    mountStream(h)
    const w = begin(h)
    expect(w.passives.find((p) => p.id === 'channel:stream_server')).toMatchObject({ name: '自有的串流伺服器', mods: [{ kind: 'shield', what: ['takedown', 'mute'], n: 1 }] })
    expect(w.shield).toEqual([{ what: ['takedown', 'mute'], left: 1 }])
  })

  it('公關與串流伺服器都有：兩筆各自的次數（下架先用公關那一筆，降流用伺服器那一筆）', () => {
    const g = make()
    seat(g, 'pr', 'a_pr')
    mountStream(g)
    expect(begin(g).shield).toEqual([{ what: ['lawyer', 'takedown'], left: 1 }, { what: ['takedown', 'mute'], left: 1 }])
  })

  it('欠薪的位子不給（使用者 2026-12-03）；領得到薪水就給', () => {
    const g = make()
    seat(g, 'producer', 'a_prod')
    seat(g, 'pr', 'a_pr')
    unpay(g, 'producer')
    const w = begin(g)
    expect(w.passives.map((p) => p.id)).toEqual(['channel:pr'])
    expect(readChannel(g.state).staff.producer!.unpaid_weeks).toBe(2)
  })

  it('沒開頻道：什麼都不給（編制還在狀態裡也一樣）', () => {
    const g = make()
    seat(g, 'producer', 'a_prod')
    seat(g, 'pr', 'a_pr')
    mountStream(g)
    g.commit(sys([{ op: 'ext', key: 'channel', value: { ...(g.state.ext.channel as Rec), open: false } } as unknown as Change]))
    expect(owners(begin(g))).not.toContain('channel')
  })
})

describe('B044：channel 答 opinion.open（線人）', () => {
  it('編制「線人」：牌庫多一張基本的料牌（目錄裡 kind 是 fuel、basic > 0、花費最低的一張）；開場紀錄有那一句', () => {
    const plain = begin(make())
    const g = make()
    seat(g, 'source', 'a_src')
    const w = begin(g)
    expect(cardsOf(w)).toBe(cardsOf(plain) + 1)
    const open = g.state.reports.at(-1)!.timeline.find((b) => b.tag === 'opinion.open' && (b.data as Rec)?.owner === 'channel:source')
    expect(open?.text).toContain('線人遞來一份料：牌庫多了一張「採訪」。')
  })

  it('欠薪的線人不帶料；沒有線人不帶料', () => {
    const g = make()
    seat(g, 'source', 'a_src')
    unpay(g, 'source')
    const w = begin(g)
    expect(cardsOf(w)).toBe(cardsOf(begin(make())))
  })
})

describe('B044：拿掉 channel，opinion 照樣跑（M5-removal）', () => {
  it('沒有 channel 功能的一局：開一場輿論戰成立、沒有 channel 的被動', () => {
    const g = makeBodyGame({ without: ['channel'], world: mediaWorld() }).game
    g.launch('opinion', { topic: { id: 'tp_x', name: '議題', kind: 'ignite', scores: {}, involves: { factions: [], people: [], types: ['scandal'] } }, foe: { id: 'pr_x', name: '對手', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] } as never, strength: 1 }, { by: 'shell' })
    const w = readWar(g.state)
    expect(w).not.toBeNull()
    expect(w!.passives.some((p) => p.owner === 'channel')).toBe(false)
  })
})

/** 在頻道裝一件串流類設備（直接寫一列設備；這一局的內容沒有串流類的道具）。 */
function mountStream(g: Game): void {
  g.commit(sys([{ op: 'channel.gear_add', gear: { uid: 'gr_t1', item: 'stream_rig', cls: 'stream', grade: 2, portable: false } } as unknown as Change]))
}
