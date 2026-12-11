// L7 外殼：注入配方的內建資料種類（PROMPTS 3.2 節的表；dev/adr/0027 第六節）。只靠核心狀態（與外殼讀人物的 people.ts）就算得出來的幾類；
// 其餘（relations、memories、faction、inventory、commission、board、stream……）由擁有那份資料的功能用 k.prompts.data.define 登記。
// 玩家自己寫的字（稱呼、描述）原樣放進去，不篩選、不改寫。
//
// 描述與數字分開（M7-context-core；dev/adr/0036；PROMPTS 3.1 節「三層與場景層」）：注入的資料只放數字與身分；外觀、性格這類描述在場景層（scene.ts）。
// 外殼內建的兩個描述（registerBuiltinDescribers）：pc（主角與夥伴的外觀與現在的穿著）與 faction（內容 faction 的描述欄位）。

import type { ActorId, GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { DescribeDef } from '../../core/action/describe'
import type { FactionEntry } from '../../core/content/kinds'
import { FACTION_DESC_FIELDS } from '../../core/content/desc'
import { isRecord } from '../../core/util/sanitize'
import { segmentOf } from '../../core/util/time'
import { insideOf } from '../../features/home'
import { netFrameOf } from './net'
import { SLOT_NAME } from './vars'
import { PC_LOOK_FIELD, PC_WEAR_FIELD, PERSON_LOOK_MAX, PERSON_WEAR_MAX, bystandersFor, hasGearRecord, originFixerName, originFixerRole, peopleFor, profileFor } from './people'

const loc = (s: GameState): Record<string, unknown> => (isRecord(s.location) ? s.location : {})

/** `here` 的時間那一行（0ge）：「時間：第 1 天 08:30，上午」。沒有時間（預覽的範例狀態）時沒有。 */
export function hereTimeRow(s: GameState): string | undefined {
  if (!s.time) return undefined
  const t = s.time
  const slot = SLOT_NAME[segmentOf(t)] ?? ''
  return `時間：第 ${t.day} 天 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}${slot ? `，${slot}` : ''}`
}

/**
 * 主角現在人在自己家裡（進了家的門、在家的地圖上）時的那一行；功能沒裝或不在家裡沒有（0ge）。
 * 0gp（0ge 重驗：全裸打「整理一下儀容，準備出門」，正文 1/10 讓主角開門走去樓梯間排隊，人其實還在家）：多一句出門的事實與正面的寫法——
 * 出門是玩家自己在家的畫面上走出大門的事（home.exit），這一步結束時人還在屋裡，玩家說要出門就寫到準備好、站在門前為止。不列禁止清單（0bq）。
 */
export const HERE_HOME_ROW = '在家裡：人在自己住處的室內，不在街上；下面的區與街區是這間屋子所在的外頭。走出大門是玩家自己在家的畫面上做的事，這一步結束時人還在屋裡：玩家說要出門，寫到準備好、站在門前為止'
export function hereHomeRow(k: Kernel, s: GameState): string | undefined {
  return k.features.includes('home') && insideOf(s) ? HERE_HOME_ROW : undefined
}

/** 一個人的一行：id：名字（關係）。描述（性格、外觀）在場景層，不在這裡（M7-context-core）。 */
function personLine(k: Kernel, state: GameState, id: ActorId): string | null {
  const a = state.actors[id]
  if (!a) return null
  const rel = peopleFor(k, state, [id])[0]?.rel
  return `${id}：${a.name}${rel ? `（${rel}）` : ''}`
}

/**
 * 外殼內建的資料種類（Game.prepareKernel 呼叫；PROMPTS 3.2 節的表）：
 *   actor       主角摘要：名字、出身的中間人（有才有；0e5，people.ts 的 originFixerName）、六屬性、基本功（外觀在場景層的 pc 描述）
 *   cast        這一次涉及的人（任務給的 who，不含主角）：一人一行「id：名字（關係）」或「id：名字」
 *   here        所在地：區、街區、設施一行（在網內時先一行「在網內：」網內的地點，外到內；有帶 ref 的網內地點時不寫區與街區；0cv），接著視野內的人（一人一行）；
 *               最前面多兩種事實（0ge）：「時間：第 N 天 HH:MM，時段」（請求原本沒有時刻，08:15 被寫成傍晚的風）、人在自己家裡時「在家裡：…」（區與街區是屋子所在的外頭，正文卻把人寫在街上）
 *   continuity  上一段正文的結尾（最多 300 字）、之後沒寫成正文的紀錄（一份一行，最近的在前）
 * 已經有人登記同一個種類（功能自己的版本）就不登記內建的。
 */
export function registerBuiltinData(k: Kernel): void {
  const d = k.prompts.data
  const define = (def: Parameters<typeof d.define>[0]): void => { if (!d.has(def.id)) d.define(def) }
  define({
    id: 'actor', owner: 'shell', name: '主角摘要',
    rows: (s) => {
      const id = s.pc
      const a = id ? s.actors[id] : undefined
      if (!id || !a) return []
      const attrs = Object.entries(a.attrs ?? {}).map(([key, v]) => `${key} ${v}`).join('、')
      const skills = Object.entries(a.skills ?? {}).filter(([, v]) => typeof v === 'number' && v > 0).map(([key, v]) => `${key} ${v}`).join('、')
      // 出身的中間人（0e5；dev/adr/0105）：有才有，排在名字後面（配方照字數截時先截後面的屬性與基本功，不先截它）
      const fixer = originFixerName(k, s)
      const fixerRole = fixer ? originFixerRole(k, s) : undefined
      return [`名字：${a.name}`, ...(fixer ? [`出身的中間人：${fixer}${fixerRole && fixerRole !== fixer ? `（${fixerRole}）` : ''}`] : []), ...(attrs ? [`屬性：${attrs}`] : []), ...(skills ? [`基本功：${skills}`] : [])]
    },
  })
  define({
    id: 'cast', owner: 'shell', name: '出場的人',
    rows: (s, q) => q.who.filter((id) => id !== s.pc).flatMap((id) => { const l = personLine(k, s, id); return l ? [l] : [] }),
  })
  define({
    id: 'here', owner: 'shell', name: '所在地與身邊的人',
    rows: (s) => {
      // 主角在網內（掛點 ai.net 回了地點；0cv）：先寫網內的地點（外到內）；有地點帶 ref（網內的區、深海、群落）時不寫區與街區（那是身體躺著、或潛入時走進來的地方，和場景層同一個規矩）
      const net = netFrameOf(k, s)
      const l = loc(s)
      const where = net.refs.length > 0 ? '' : ['district', 'block', 'facility'].map((f) => (typeof l[f] === 'string' ? l[f] as string : '')).filter((x) => x !== '').join(' / ')
      const near = bystandersFor(k, s, s.pc ? [s.pc] : []).map((b) => (b.role ? `${b.name}（${b.role}）` : b.name))
      // 時間與人在不在家（0ge）：事實放最前面；主角在網內時身體在現實的接入點，不算在家裡（網內的那一行已經說了）
      const time = hereTimeRow(s)
      const home = net.places.length > 0 ? undefined : hereHomeRow(k, s)
      return [...(time ? [time] : []), ...(home ? [home] : []), ...(net.places.length > 0 ? [`在網內：${net.places.map((p) => p.name).join(' / ')}`] : []), ...(where ? [`在：${where}`] : []), ...near.map((n) => `身邊：${n}`)]
    },
  })
  define({
    id: 'continuity', owner: 'shell', name: '上一段的結尾',
    rows: (s) => {
      const reports = s.reports.filter((r) => !r.retracted && r.kind !== 'system')
      let at = -1
      for (let i = reports.length - 1; i >= 0; i--) if (reports[i]!.narration?.text) { at = i; break }
      const tail = at >= 0 ? Array.from(reports[at]!.narration!.text!).slice(-300).join('') : ''
      // 沒寫成正文的紀錄：最近的在前（筆數照配方截，留下的是最近的那幾份）
      const after = reports.slice(at + 1).map((r) => r.outcome.summary).filter((x) => x !== '').reverse()
      return [...(tail ? [`上一段的結尾：${tail}`] : []), ...after.map((x) => `之後：${x}`)]
    },
  })
}

/**
 * 外殼內建的描述（Game.prepareKernel 在功能都裝好之後呼叫；M7-context-core 第 8 項）。已經有人登記同一個 kind 就不登記：
 *   pc       role person、rank 10：主角與夥伴的外觀 look（照 profileFor 的規則：私處只在成人路由、而且內容篩選沒有關掉「身體的私密描寫」）
 *            與現在穿著 wear（0ei；dev/adr/0108：people.ts 的 wearFor，核心 seenWear 的看得到的穿著，被外套蓋住、穿在裡面看不到的不算；在網內、什麼都沒穿時沒有這一欄）。
 *            兩欄照登記的順序（外觀在前）；有穿著時外觀讓出位子，兩行合起來在 PERSON_LOOK_MAX 以內（寫正文一個人的上限放得下）
 *   faction  role faction、rank 10：內容 faction 的描述欄位（FACTION_DESC_FIELDS）；name 是勢力的全名
 * 描述的字原樣送（不篩選、不改寫）。
 */
export function registerBuiltinDescribers(k: Kernel): void {
  const d = k.prompts.desc
  const define = (def: DescribeDef): void => { if (!d.has(def.kind)) d.define(def) }
  define({
    kind: 'pc', name: '主角與夥伴', owner: 'shell', role: 'person', rank: 10,
    fields: [{ id: 'look', name: PC_LOOK_FIELD, suggest: 300, max: PERSON_LOOK_MAX }, { id: 'wear', name: PC_WEAR_FIELD, suggest: 120, max: PERSON_WEAR_MAX }],
    read: (s, id, q) => {
      const a = s.actors[id]
      // 主角、夥伴，以及有自己的裝備紀錄的名冊成員（role 是 npc；進名冊給的衣物與玩家的穿脫寫在 ext.gear）：後者只有「現在穿著」，外觀與描述照舊由 npcs 的人物描述回答（0gz①）
      if (!a || (a.role !== 'pc' && a.role !== 'companion' && !hasGearRecord(a))) return null
      const p = profileFor(k, s, id, { adult: q.adult })
      const fields: Array<[string, string]> = [...(p.look ? [['look', p.look] as [string, string]] : []), ...(p.wear ? [['wear', p.wear] as [string, string]] : [])]
      return fields.length > 0 ? { name: a.name, fields } : null
    },
  })
  define({
    kind: 'faction', name: '勢力', owner: 'shell', role: 'faction', rank: 10, fields: FACTION_DESC_FIELDS,
    read: (_s, id) => {
      const e = k.content.get<FactionEntry>('faction', id) as (FactionEntry & Record<string, unknown>) | undefined
      if (!e) return null
      const fields = FACTION_DESC_FIELDS.flatMap((f): Array<[string, string]> => (typeof e[f.id] === 'string' && (e[f.id] as string).trim() !== '' ? [[f.id, e[f.id] as string]] : []))
      return { name: e.name, fields }
    },
  })
}
