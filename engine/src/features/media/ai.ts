// L6 功能 media 的 AI 接縫（M5-ai-media；dev/adr/0020 第十一節；MEDIA 1.1 節的素材標題、第 3 節最後一條（剪輯的自由行動）；AI_TASKS 3.21、4.5 節）。
// 一個判讀、兩個文字槽，全都只「宣告」：AI 只挑清單裡的值、只換字，不改素材的品質與次數、片的三個數字與 card（核心與外殼各擋一層）。
//   判讀  cut_angle      玩家寫的「你想怎麼講這個故事」→ 這一組素材選得了的角度（angleOptions 裡沒被擋的）。入口不變：介面拿結果當 cut 的 angle。
//                        退路：紀實（紀實選不了就是清單的第一個）。「成功程度」設計書提了一句、沒有規則，不做。
//   文字槽  footage_caption  media.convert 的報告帶代辦（ref 是紀錄的 id）：素材的標題與說明；名字只能是那一則紀錄涉及的人與勢力。
//           clip_caption     media.cut 的報告帶代辦（ref 是 <片>:<來源>:<角度>）：片的標題與簡介。只在玩家兩格都空著時宣告；寫回之後 titled 仍然沒有
//                            （玩家之後照樣可以用 retitle 改）；還在路上的時候玩家改了，回來時 input 回 null，不蓋掉。
// 寫回的是一次 ext 變更整份換 state.ext.media（apply 是純函式：先讀出新的複本再改）。

import type { Change, GameState, Kernel } from '../../core'
import { angleOptions } from './cut'
import { MARK_TEXT } from './chain'
import type { Clip, Footage } from './model'
import { CLIP_INTRO_MAX, CLIP_TITLE_MAX, EXT, OWNER, TYPE_NAME, isText, mediaValue, readMedia, realFactions } from './model'
import { angleOf } from './angles'

export const ANGLE_INTENT = 'cut_angle'
export const FOOTAGE_SLOT = 'footage_caption'
export const CLIP_SLOT = 'clip_caption'
/** 素材的標題與說明的字數上限（工單：20、60）。 */
export const FOOTAGE_TITLE_MAX = 20
export const FOOTAGE_BLURB_MAX = 60

/** cut_angle 的情境：這一組素材（素材的 id，一到三段）。 */
export interface AngleCtx extends Record<string, unknown> {
  parts?: string[]
}

const DOCUMENTARY = 'documentary'
const GROUP_NAME: Record<string, string> = { neutral: '中性', positive: '正面', dispute: '爭議' }

function nameOfPerson(k: Kernel, state: GameState, id: string): string {
  const n = state.actors[id]?.name ?? (k.content.hasKind('npc') ? k.content.get('npc', id)?.name : undefined)
  return isText(n) ? n : id
}

function nameOfFaction(k: Kernel, id: string): string {
  const f = k.content.hasKind('faction') ? k.content.get('faction', id) : undefined
  const n = f?.short ?? f?.name
  return isText(n) ? n : id
}

/** 涉及的人與勢力的名字（給 AI 看的 names；畫面裡有主角時加上主角的名字）。 */
function involvedNames(k: Kernel, state: GameState, inv: { factions: string[]; people: string[] }, self: boolean): string[] {
  const out = [...inv.people.map((p) => nameOfPerson(k, state, p)), ...realFactions(k, inv.factions).map((f) => nameOfFaction(k, f))]
  if (self && state.pc && state.actors[state.pc]) out.push(state.actors[state.pc]!.name)
  return [...new Set(out.filter((n) => n !== ''))]
}

/** 片的 ref：<片的 id>:<來源素材>:<角度>。cut 的報告寫的時候片還沒出生，所以把來源與角度也寫進去：input 對不上就當這一格不在（不會寫到別支片上）。 */
export const clipRef = (id: string, from: readonly string[], angle: string): string => `${id}:${from.join('+')}:${angle}`

function clipOf(state: GameState, ref: string): Clip | null {
  const [id, from, angle] = ref.split(':')
  const c = id ? readMedia(state).clips[id] : undefined
  return c && from === c.from.join('+') && angle === c.angle ? c : null
}

/** 玩家兩格都空著（沒有寫過標題或簡介）才讓 AI 補。 */
const untouched = (c: Clip): boolean => c.titled !== true && c.own_title !== true && c.own_intro !== true

function footageOfRecord(state: GameState, ref: string): Footage | null {
  const m = readMedia(state)
  const made = m.records[ref]?.made
  return made !== undefined ? m.footage[made] ?? null : null
}

export function installAi(k: Kernel): void {
  k.intents.define({
    id: ANGLE_INTENT, owner: OWNER, name: '剪片的角度', describe: '玩家想怎麼講這個故事：從這一組素材選得了的剪輯角度裡挑一個最接近的。',
    fields: (state, ctx) => {
      const opts = angleOptions(k, state, Array.isArray((ctx as AngleCtx).parts) ? ((ctx as AngleCtx).parts as string[]) : []).filter((o) => o.can)
      return { angle: { name: '剪輯的角度', from: opts.map((o) => ({ id: o.id, name: o.name, hint: GROUP_NAME[o.group] ?? '' })), min: opts.length > 0 ? 1 : 0, max: 1 } }
    },
    fallback: (state, ctx) => {
      const opts = angleOptions(k, state, Array.isArray((ctx as AngleCtx).parts) ? ((ctx as AngleCtx).parts as string[]) : []).filter((o) => o.can)
      const pick = opts.find((o) => o.id === DOCUMENTARY) ?? opts[0]
      return { angle: pick ? [pick.id] : [] }
    },
  })

  k.texts.define({
    id: FOOTAGE_SLOT, owner: OWNER, name: '素材的標題', describe: '替一段剛做好的素材寫標題與一句說明（像影片的標題與說明欄；只寫畫面裡有的事）。',
    limits: { title: { max: FOOTAGE_TITLE_MAX }, blurb: { max: FOOTAGE_BLURB_MAX } },
    input(state, ref) {
      const rec = readMedia(state).records[ref]
      const f = footageOfRecord(state, ref)
      if (!rec || !f) return null
      return {
        context: {
          這一則紀錄: rec.label, 類型: TYPE_NAME[f.type], 畫面的特徵: rec.marks.map((m) => MARK_TEXT[m]), 原本的標題: f.title, 原本的說明: f.text,
        },
        names: involvedNames(k, state, f.involves, f.self),
      }
    },
    adult: (state, ref) => footageOfRecord(state, ref)?.adult === true,
    apply(state, ref, out) {
      const m = readMedia(state)
      const f = footageOfRecord(state, ref)
      if (!f) return []
      m.footage[f.id] = { ...f, title: out.title as string, text: out.blurb as string }
      return [{ op: 'ext', key: EXT, value: mediaValue(m) } as Change]
    },
  })

  k.texts.define({
    id: CLIP_SLOT, owner: OWNER, name: '剪片的標題', describe: '替一支剛剪好的片寫標題與簡介（像影片的標題與簡介；角度是什麼就寫成什麼口氣）。',
    limits: { title: { max: CLIP_TITLE_MAX }, intro: { max: CLIP_INTRO_MAX } },
    input(state, ref) {
      const c = clipOf(state, ref)
      if (!c || !untouched(c)) return null
      const m = readMedia(state)
      const sources = c.from.map((id) => m.footage[id]).filter((f): f is Footage => !!f)
      return {
        context: {
          角度: angleOf(k, c.angle)?.name ?? c.angle, 類型: c.types.map((t) => TYPE_NAME[t]), 素材: sources.map((f) => ({ 標題: f.title, 說明: f.text })), 原本的標題: c.title, 原本的簡介: c.intro,
        },
        names: involvedNames(k, state, c.involves, c.self),
      }
    },
    adult: (state, ref) => clipOf(state, ref)?.adult === true,
    apply(state, ref, out) {
      const m = readMedia(state)
      const c = clipOf(state, ref)
      if (!c || !untouched(c)) return []
      m.clips[c.id] = { ...c, title: out.title as string, intro: out.intro as string }
      return [{ op: 'ext', key: EXT, value: mediaValue(m) } as Change]
    },
  })
}
