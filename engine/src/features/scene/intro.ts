// L6 功能 scene：開場的交代（待修 0o；dev/work/0o-scene-opening.md；dev/adr/0080 第九節）。
// 場景一開始要讓玩家（和 AI）知道：在哪裡、和誰、為什麼開始、兩個人的位置與穿著、現在的狀態（還沒碰到彼此、主動權在誰手上）。
// 只讀的純函式：資料全部從場景的狀態與核心的登錄表來，不存進狀態（每次從狀態算，同一個狀態一定同一段字）。
// AI 關著：startScene 把 text 當開場那一拍；AI 開著：外殼的 briefOf 把同一份 SceneIntro 放進 scene_turn 的輸入。
// 每一句只在有資料時才出現；什麼都查不到就是原本那一句加「你們還沒有碰到彼此。」（簡短版）。
// 地點問核心的描述登錄表 k.prompts.desc（role place 的 here）；穿著問核心的 seenWear（掛點 image.subject，裝備功能回答；「看得到的穿著」的規則在核心，
// 寫正文的主角與夥伴的描述用同一份，0ei、dev/adr/0108）。不 import 別的功能。

import type { ActorId, Kernel, Origin } from '../../core'
import { isRecord, seenWear } from '../../core'
import { NATURE_NAME, NOTE_LEN, ROLE_NAME } from './model'
import type { Nature } from './model'
import type { Play } from './play'

/** 開場的交代：給畫面與 AI 的同一份資料。text 是程式組好的一段字（第一句和原本的開場一句逐字相同）。 */
export interface SceneIntro {
  text: string
  layer: 'meat' | 'net'
  nature_name: string
  /** 地點的名字（setup.place，或主角現在所在最內層的地點）；查不到沒有這個鍵 */
  place?: string
  /** private（私人的空間）、public（公共場所）、outside（室外）；沒寫沒有這個鍵 */
  place_kind?: string
  /** 起因（一句，不含句號）：玩家選的選項文字（「起因是：……」）、哪件事、哪個任務、誰接的委託，或照性質寫；一定有 */
  cause: string
  /** 主角的身分（客人、工作的人……）；沒有特別的身分沒有這個鍵 */
  role?: string
  /** 這一圈每個人：體位裡在上位還是下位、看得到的穿著（現實那一層才有；查不到沒有這個鍵） */
  people: Array<{ id: ActorId; name: string; upper?: boolean; wear?: string[] }>
  /** 體位的名字 */
  position?: string
  /** 開場的主動權在誰手上（角色的 id） */
  initiative: ActorId
  /** 這一圈每一對都還沒碰到彼此 */
  untouched: boolean
}

const PLACE_KIND_NAME: Record<string, string> = { private: '私人的空間', public: '公共場所', outside: '室外' }
/** 穿著一個人最多列幾件。 */
export const INTRO_WEAR_MAX = 6

/** 主角現在所在的最內層地點的名字：描述登錄表裡 role 是 place 的每一種，照 rank 問 here，最後一個問得到名字的（外到內）。 */
function placeNameOf(k: Kernel, p: Play): string | undefined {
  let name: string | undefined
  for (const def of k.prompts.desc.byRole('place')) {
    if (!def.here) continue
    for (const id of def.here(p.state)) {
      const t = def.read(p.state, id, { task: 'scene_turn', target: 'scene_turn', adult: true })
      if (t && t.name.trim() !== '') name = t.name
    }
  }
  return name
}

/**
 * 一個人看得到的穿著的名字（核心的 seenWear：裝備功能回答掛點 image.subject 的 gear.* 事實，別人看不到的不算：被外套蓋住、穿在裡面的內衣褲等；沒有人回答是空的），最多 INTRO_WEAR_MAX 件。
 * 成人場景，照成人路由問（標 adult 的事實照「身體的私密描寫」的開關；裝備的事實現在都不標）。名字是值的第一個「・」之後的整段（0ei 起；以前取最後一段，「夾克・街」會變成「街」）。
 */
function wearOf(k: Kernel, p: Play, id: ActorId): string[] {
  return seenWear(k, p.state, { kind: p.isPc(id) ? 'player' : 'npc', id }, { adult: true }).map((w) => w.name).slice(0, INTRO_WEAR_MAX)
}

/** 發起的人帶來的起因文字（origin.ext.cause；導演開場景時是玩家選的那個選項的文字）收下的樣子：去頭尾空白與句尾的標點，最多 NOTE_LEN 字（照字算）；沒有或全是空白的是 undefined。 */
export function causeText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const text = Array.from(raw.trim().replace(/[。.！!？?…\s]+$/u, '')).slice(0, NOTE_LEN).join('').trim()
  return text !== '' ? text : undefined
}

/** 起因：發起的人帶了選項文字（origin.ext.cause）就用它；否則看發起的人是誰（origin.by），查不到名字或不是已知的發起人，就照這一場的性質寫。 */
function causeOf(k: Kernel, p: Play): string {
  const o = p.s.origin
  const ext = isRecord(o.ext) ? o.ext : {}
  const said = causeText(ext.cause)
  if (said) return `起因是：${said}`
  const nameOf = (kind: string, id: unknown): string | undefined => {
    // 事件、任務的名字：事件寫 name，任務寫 title
    const e = typeof id === 'string' ? k.content.get<{ id: string; name?: unknown; title?: unknown }>(kind, id) : undefined
    const n = typeof e?.name === 'string' && e.name.trim() !== '' ? e.name : e?.title
    return typeof n === 'string' && n.trim() !== '' ? n : undefined
  }
  if (o.by === 'director') {
    const name = nameOf('event', o.ref)
    if (name) return `起因是事件「${name}」`
  } else if (o.by === 'quest') {
    const name = nameOf('quest', ext.quest)
    return name ? `起因是任務「${name}」` : '起因是你正在做的任務'
  } else if (o.by === 'commission') return '起因是你接的委託'
  else if (o.by === 'live') return '起因是直播的時段'
  const byNature: Partial<Record<Nature, string>> = {
    mutual: '起因是雙方都願意', trade: '起因是一筆交易', work: '起因是一份工作', contract: '起因是契約的要求', forced: '起因是你被迫走到這一步', captive: '起因是你俘虜了對方',
  }
  return byNature[p.s.nature] ?? `起因是這一場的${NATURE_NAME[p.s.nature]}`
}

/**
 * 目的是誰定的（0fr C13；開場確認框在「目的」旁邊寫出來）：看發起的人（origin.by）。誘惑、交易這類行動帶出來的場景，目的是 scene_gate 依情境判的（AI 關著照行動寫好的設定）；
 * 事件、任務、委託、直播等是它們自己寫的。不是已知的發起人就寫「這一場的開場設定」。
 */
export function goalSourceOf(k: Pick<Kernel, 'content'>, origin: Origin): string {
  const ext = isRecord(origin.ext) ? origin.ext : {}
  const named = (kind: string, id: unknown): string | undefined => {
    const e = typeof id === 'string' ? k.content.get<{ id: string; name?: unknown; title?: unknown }>(kind, id) : undefined
    const n = typeof e?.name === 'string' && e.name.trim() !== '' ? e.name : e?.title
    return typeof n === 'string' && n.trim() !== '' ? n : undefined
  }
  switch (origin.by) {
    case 'adult_action': return '這次互動的判定（AI 開著時由 AI 依情境定；關著時照行動寫好的設定）'
    case 'director': { const n = named('event', origin.ref); return n ? `事件「${n}」寫好的` : '事件寫好的' }
    case 'quest': { const n = named('quest', ext.quest); return n ? `任務「${n}」寫好的` : '任務寫好的' }
    case 'commission': return '委託這一階段的目標'
    case 'live': return '直播的時段設定'
    default: return '這一場的開場設定'
  }
}

/** 這一場的開場交代（單人沒有，回傳 null）。 */
export function introOf(p: Play): SceneIntro | null {
  if (p.solo) return null
  const k = p.k
  const s = p.s
  const others = p.ids.filter((id) => id !== s.pc)
  const names = others.map((id) => p.name(id)).join('、')
  const natureName = NATURE_NAME[s.nature]
  const placeKind = s.place_kind !== undefined ? s.place_kind : undefined
  const kindName = placeKind !== undefined ? PLACE_KIND_NAME[placeKind] : undefined
  const place = s.place ?? placeNameOf(k, p)
  const role = s.role !== 'none' ? ROLE_NAME[s.role] : undefined
  const cause = causeOf(k, p)
  const holder = p.decider()
  const untouched = others.every((id) => !p.hasContact(s.pc, id))
  const people = p.ids.map((id) => {
    const wear = s.layer === 'meat' ? wearOf(k, p, id) : []
    return { id, name: p.name(id), upper: p.isUpper(id), ...(wear.length > 0 ? { wear } : {}) }
  })
  const hasUpper = people.some((x) => x.upper)

  // 第一句和原本的開場逐字相同（性質、有寫 place 的話加地點）
  const lines: string[] = [`你和${names}進入了這一場（${natureName}${s.place ? `，${s.place}` : ''}）。`]
  // 在哪裡
  if (s.layer === 'net') lines.push(`這一場在內海裡${place && place !== s.place ? `（${place}）` : ''}。`)
  else if (place && kindName && place !== s.place) lines.push(`你們在${place}（${kindName}）。`)
  else if (place && place !== s.place) lines.push(`你們在${place}。`)
  else if (kindName) lines.push(place ? `這裡是${kindName}。` : `你們在${kindName}。`)
  // 為什麼開始
  lines.push(`${cause}。`)
  if (role) lines.push(`你的身分是${role}。`)
  // 位置與穿著
  if (p.positionName()) {
    lines.push(`體位是「${p.positionName()}」${hasUpper ? `：${people.map((x) => `${x.name}在${x.upper ? '上位' : '下位'}`).join('，')}` : ''}。`)
  }
  const worn = people.filter((x) => x.wear)
  if (worn.length > 0) lines.push(`${worn.map((x) => `${x.name}穿著${x.wear!.join('、')}`).join('；')}。`)
  // 現在的狀態
  lines.push(`開場的主動權在${p.name(holder)}手上。`)
  if (untouched) lines.push('你們還沒有碰到彼此。')

  return {
    text: lines.join(''), layer: s.layer, nature_name: natureName, ...(place ? { place } : {}), ...(placeKind !== undefined ? { place_kind: placeKind } : {}), cause,
    ...(role ? { role } : {}), people, ...(p.positionName() ? { position: p.positionName() } : {}), initiative: holder, untouched,
  }
}
