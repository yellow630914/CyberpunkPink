import type { Change, ContentEntry, GameState, Kernel } from '@engine/src'
import { toMinutes } from '@engine/src'

/**
 * 示意世界包的媒體部分（M5-ui-media；dev/work/M5-ui-media.md 第 5 項、dev/adr/0020 第一節與「M4 對帳」D1）：
 * 一張帶「內建錄影」的義眼設計圖（錄影只認義體：被動效果 rec_grade）、一場可以打的小戰鬥（遭遇的 `record` 欄位寫出那一場留下什麼紀錄）。
 * 「開局就已經有」的東西是示意捷徑，只做成開新局的選項、只有示意模式開著才出現：開局就裝著那隻義眼（和甲板一樣直接在身上、不經手術）、素材庫裡一段現成的素材。
 * 整份是資料：沒有任何規則（品質、次數、三個數字都是引擎的 media_rule 預設）。數字是示意的。不放進 engine/data。測試自帶更小的一份。
 */
type Rec = Record<string, unknown>

export const DEMO_REC_EYE = 'bp_eye_rec'
export const DEMO_REC_EYE_UID = 'E_REC'
export const DEMO_REC_ENCOUNTER = 'enc_demo_rec'
/** 示意的素材拍到的勢力（引擎的勢力內容 hizakura） */
export const DEMO_FOOTAGE_FACTION = 'hizakura'

const blueprint: Rec[] = [{
  id: DEMO_REC_EYE, kind: 'cyberware', name: '義眼「錄影師」II', desc: '示意用的義眼：內建錄影，一件事結束時替你記下一則紀錄。', brand: '織女', grade: 2, legal: 'free', price: 1100, require: [{ type: 'sensor' }], optional: [],
  slot: 'eye', invasiveness: 'light', sink_cost: 3, effects: [{ stat: 'rec_grade', amount: 2 }], stock: { sensor: 'pt_lens' },
}]

// 一場小戰鬥：兩隻野良的狗（I 級）；record 是這一場留下的紀錄的資料（類型、拍到的勢力）
const encounter: Rec[] = [{
  id: DEMO_REC_ENCOUNTER, name: '示範的小戰鬥：街角的野良', grade: 1, kind: 'normal', cover: 'medium', traits: false,
  foes: [{ enemy: 'en_nora_hound' }, { enemy: 'en_nora_hound' }],
  record: { type: 'battle' },
}]

export function mediaContent(): Record<string, ContentEntry[]> {
  return { blueprint, encounter } as unknown as Record<string, ContentEntry[]>
}

interface Piece { uid: string; slot?: string; sink?: number; [k: string]: unknown }

/**
 * 開新局的選項「錄影的義眼」：義眼已經裝在身上（換掉原本在眼睛那一格的那件，沉溺的下限跟著改），素材庫裡多一段現成的素材。
 * state 要是已經套上建角與示意身體的那一份（withPeople 先把前面的變更套在一份複本上再問）；沒有主角時只給素材。
 */
export function demoMediaChanges(_k: Kernel, state: GameState): Change[] {
  const out: Change[] = []
  const pc = state.pc
  if (pc && state.actors[pc]) {
    const cyber = (state.actors[pc]!.ext.cyber ?? {}) as { pieces?: Piece[] }
    const pieces = Array.isArray(cyber.pieces) ? cyber.pieces : []
    const old = pieces.filter((p) => p.slot === 'eye')
    const piece: Piece = { uid: DEMO_REC_EYE_UID, bp: DEMO_REC_EYE, kind_of: 'blueprint', slot: 'eye', parts: { sensor: 'pt_lens' }, sink: 3, at: 0, registered: true }
    const delta = piece.sink! - old.reduce((s, p) => s + (p.sink ?? 0), 0)
    out.push({ op: 'actor.ext', id: pc, key: 'cyber', value: { ...cyber, pieces: [...pieces.filter((p) => p.slot !== 'eye'), piece] } } as unknown as Change)
    if (delta !== 0) out.push({ op: 'actor.track', id: pc, track: 'sink', delta } as unknown as Change)
  }
  out.push({
    op: 'media.make',
    footage: {
      title: '碼頭的交貨', text: '碼頭的交貨。畫面很清楚。視角：主角的 POV。', type: 'crime', quality: 3, authentic: 'real', exclusive: true,
      involves: { factions: [DEMO_FOOTAGE_FACTION], people: [] }, uses: 3, made_at: toMinutes(state.time), origin: 'own', celebrity: false, self: false, adult: false,
      pov: { kind: 'follow' },
    },
  } as unknown as Change)
  return out
}
