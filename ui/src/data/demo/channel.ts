import type { Change, ContentEntry, GameState, Kernel } from '@engine/src'
import { toMinutes } from '@engine/src'
import { wageOf } from '@engine/src/features/channel'

/**
 * 示意世界包的頻道部分（M5-ui-channel；dev/work/M5-ui-channel.md 第 8 項、dev/adr/0020 第一節與「M4 對帳」）：
 * 兩件帶 `studio` 欄位的設備（物品：便攜的專業收音麥、棚內的專業燈組）、一件會給贊助的事件（效果 `sponsor`，只有內建的事件資料能用）。
 * 「開局就已經有」的東西是示意捷徑，只做成開新局的選項、只有示意模式開著才出現：開局就開好一個頻道（幾百訂閱）、設備裝著、
 * 一位坐著製作的夥伴、一份贊助。整份是資料：沒有任何規則（機率、評價、薪水都是引擎的）。數字是示意的。不放進 engine/data。
 */
type Rec = Record<string, unknown>

export const DEMO_MIC = 'it_studio_mic'
export const DEMO_LIGHT = 'it_studio_light'
/** 示意的金主：引擎的勢力內容 hizakura */
export const DEMO_SPONSOR = 'hizakura'
export const DEMO_SPONSOR_EVENT = 'ev_street_sponsor'

const item: Rec[] = [
  { id: DEMO_MIC, name: '專業指向收音麥', desc: '頻道的設備：便攜的專業級收音。出門也帶得走。', category: 'misc', grade: 2, size: 1, legal: 'free', price: 900, studio: { cls: 'mic', grade: 2, portable: true } },
  { id: DEMO_LIGHT, name: '棚內燈組', desc: '頻道的設備：棚內的專業級燈光。只在自己的住處算數。', category: 'misc', grade: 2, size: 2, legal: 'free', price: 1200, studio: { cls: 'light', grade: 2, portable: false } },
]

const sponsor = { kind: 'sponsor', faction: DEMO_SPONSOR, every_weeks: 2, amount: 1500, plug_every: 3, plug_pay: 300, tiers_off: ['edgy', 'adult'] }

const event: Rec[] = [{
  id: DEMO_SPONSOR_EVENT, scope: 'street', triggers: ['enter_block'], category: 'favor', requires: { kind: 'channel_open' }, repeat_days: 14,
  text: '一個穿西裝的人在街口攔住你，遞來一張名片：「我們在看你的頻道。每兩週撥一筆贊助給你，條件是每三集掛一次我們的業配，擦邊與成人檔不接。」',
  options: [
    { id: 'accept', text: '收下名片，談定贊助。', outcomes: { any: [sponsor] } },
    { id: 'refuse', text: '客氣地婉拒。', outcomes: { any: [] } },
  ],
}]

export function channelContent(): Record<string, ContentEntry[]> {
  return { item, event } as unknown as Record<string, ContentEntry[]>
}

/**
 * 開新局的選項「頻道」：開局就開好一個頻道（幾百訂閱）、兩件設備已經裝著、一位坐著製作的夥伴（隊伍裡的第一位夥伴，沒有就挑認識的人）、一份贊助（公帳已經撥了一筆）。
 * state 要是已經套上建角與示意名冊的那一份（withPeople 先把前面的變更套在一份複本上再問）；薪水與是不是雇來的由引擎的 wageOf 算。
 */
export function demoChannelChanges(k: Kernel, state: GameState): Change[] {
  const at = toMinutes(state.time)
  const out: Change[] = [
    { op: 'channel.open', name: '夜班之後', at },
    { op: 'meter', kind: 'subs', key: '_', set: 420 },
    { op: 'channel.budget', pool: 'own', cred: 1200, cash: 300 },
    { op: 'channel.gear_add', gear: { uid: 'gr_demo1', item: DEMO_MIC, cls: 'mic', grade: 2, portable: true } },
    { op: 'channel.gear_add', gear: { uid: 'gr_demo2', item: DEMO_LIGHT, cls: 'light', grade: 2, portable: false } },
  ] as unknown as Change[]
  const mate = state.party.find((id) => id !== state.pc && state.actors[id]) ?? Object.keys(state.actors).find((id) => id !== state.pc)
  if (mate) {
    const { hired, wage } = wageOf(k, state, mate)
    out.push({ op: 'channel.staff', role: 'producer', staff: { who: mate, hired, wage } } as unknown as Change)
  }
  out.push(...([
    { op: 'channel.sponsor', sponsor: { faction: DEMO_SPONSOR, every_weeks: 2, amount: 1500, plug_every: 3, plug_pay: 300, tiers_off: ['edgy', 'adult'], since: at, weeks_left_to_pay: 1, eps_since_plug: 0 } },
    { op: 'channel.budget', pool: DEMO_SPONSOR, cred: 1500, quota: 300 },
  ] as unknown as Change[]))
  return out
}
