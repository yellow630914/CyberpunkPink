// L6 功能 media 的效果與條件（EVENTS 2.4 節的 footage；dev/work/M5-media-chain.md「新的格式與鍵」）。
//   效果 footage { type, quality?, title?, involves?, forged?, exclusive?, origin?, tags?, consent? }：給一段素材（3 次）。consent: true 是涉及的人都同意（預設都沒有，別人拍的、被派去拍的；只有內建的能寫，M7-post-media）。tags 是內容標籤（館方的素材帶 house:<館>，M5-live-houses；內容篩選認它）。內建的照寫；
//                AI 的來源（ctx.level === 'cap'）一件事最多一段、品質不超過所在那一區的等級。素材放進素材庫，不進背包。
//   條件 has_footage { faction?, type?, min_quality?, usable? }：素材庫裡有沒有符合的一段（usable: true 只看還有次數的）。被捕時素材是證據用它問。
//   條件 rec_on：現在真的在錄（錄影開著、隊伍裡有人錄得到、這個地方准錄）。「被發現在錄」是事件的內容，引擎只給條件。
//   效果 cam_lost { id }（ai: false；M6-fix-carry W91）：留在現場的攝影臂或針孔被人發現、拿走了——拿掉 placed 那一筆，攝影臂不回背包。事件的 cam_found_chance 觸發點帶 where.placed 就是這個 id。
// 效果的格式與條件的說明句（describe）都寫完整的句子；沒有任何一個入口給街頭信譽（V54）。

import type { Condition, ConditionCtx, Effect, EffectStepCtx, Kernel } from '../../core'
import { isRecord, isSafeInt, toMinutes } from '../../core'
import type { Pov } from './pov'
import { POV_KINDS, readPov } from './pov'
import type { FootageInit } from './ops'
import type { MediaType, Origin } from './model'
import { OWNER, ORIGINS, TYPES, TYPE_NAME, isOrigin, isText, isType, mediaRules, readMedia } from './model'
import { isRecording } from './record'

const FOOTAGE = 'footage'
const HAS_FOOTAGE = 'has_footage'
const REC_ON = 'rec_on'
const CAM_LOST = 'cam_lost'
/** 效果沒寫品質時的預設 */
const DEFAULT_QUALITY = 2
const TITLE_MAX = 60

interface FootageEffect extends Effect {
  type: MediaType
  quality?: number
  title?: string
  involves?: { factions?: string[]; people?: string[] }
  forged?: boolean
  exclusive?: boolean
  origin?: Origin
  /** 內容標籤（簾後館的內場帶寫 house:curtain；上架時帶館標籤的素材要選地方） */
  tags?: string[]
  /** 視角（事件給監視器、別人的 POV 的入口；沒寫是「主角的 POV」，MEDIA 2.2） */
  pov?: Pov
  /** true：涉及的人都同意了（預設都沒有；只有內建的來源能寫，clamp 拿掉別人的） */
  consent?: boolean
}

interface HasFootage extends Condition { faction?: string; type?: MediaType; min_quality?: number; usable?: boolean }

const unknownFields = (raw: Record<string, unknown>, allowed: readonly string[]): string[] =>
  Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !allowed.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${allowed.join('、')}）`)

const idList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

function init(k: Kernel, e: FootageEffect, ctx: EffectStepCtx): FootageInit {
  const rules = mediaRules(k)
  const title = isText(e.title) ? e.title.trim() : `一段${TYPE_NAME[e.type]}的畫面`
  const quality = e.quality ?? DEFAULT_QUALITY
  const unconsented = e.consent === true ? [] : [...new Set(e.involves?.people ?? [])].filter((who) => who !== ctx.state.pc)
  return {
    title, text: `${title}。`, type: e.type, quality, authentic: e.forged === true ? 'forged' : 'real', exclusive: e.exclusive !== false,
    involves: { factions: [...(e.involves?.factions ?? [])], people: [...(e.involves?.people ?? [])] }, uses: rules.uses, made_at: toMinutes(ctx.state.time),
    origin: e.origin ?? 'event', celebrity: e.type === 'celebrity', self: false, adult: false, ...(e.pov ? { pov: e.pov } : {}),
    ...(Array.isArray(e.tags) && e.tags.length > 0 ? { tags: [...new Set(e.tags.filter(isText))] } : {}),
    // 別人拍的、被派去拍的：涉及的人（主角除外）預設都沒有同意
    ...(unconsented.length > 0 ? { unconsented } : {}),
  }
}

export function installEffects(k: Kernel): void {
  k.effects.register<FootageEffect>({
    kind: FOOTAGE, owner: OWNER,
    guide: { name: '素材', fields: { type: `${TYPES.join('、')} 其中一個（必填）`, quality: '1～5 的整數（選填）', title: '一句話的標題（選填）', involves: '{ factions?, people? }，各是 id 的陣列（選填）', forged: 'true 或 false，是不是偽造的（選填）' } },
    validate(raw, ctx) {
      const p = unknownFields(raw, ['type', 'quality', 'title', 'involves', 'forged', 'exclusive', 'origin', 'pov', 'tags', 'consent'])
      if (raw.tags !== undefined && !(Array.isArray(raw.tags) && raw.tags.length <= 8 && raw.tags.every(isText))) p.push('tags 要是字串的陣列（最多八個）')
      if (raw.pov !== undefined && readPov(raw.pov) === null) p.push(`pov 要是 { kind, who? }（kind 是 ${POV_KINDS.join('、')} 其中一個）`)
      if (!isType(raw.type)) p.push(`type 要是 ${TYPES.join('、')} 其中一個`)
      if (raw.quality !== undefined && !(isSafeInt(raw.quality) && raw.quality >= 1 && raw.quality <= 5)) p.push('quality 要是 1～5 的整數')
      if (raw.title !== undefined && !(isText(raw.title) && Array.from(raw.title).length <= TITLE_MAX)) p.push(`title 要是 ${TITLE_MAX} 字以內的一句話`)
      if (raw.involves !== undefined) {
        const inv = raw.involves
        if (!isRecord(inv) || (inv.factions !== undefined && !idList(inv.factions)) || (inv.people !== undefined && !idList(inv.people)) || Object.keys(inv).some((f) => f !== 'factions' && f !== 'people')) p.push('involves 要是 { factions?, people? }（各是 id 的陣列）')
        else if (ctx.content.hasKind('faction')) for (const f of (inv.factions as string[] | undefined) ?? []) if (!ctx.content.has('faction', f)) p.push(`involves.factions 查不到勢力 ${f}`)
      }
      for (const key of ['forged', 'exclusive', 'consent'] as const) if (raw[key] !== undefined && typeof raw[key] !== 'boolean') p.push(`${key} 要是 true 或 false`)
      if (raw.origin !== undefined && !isOrigin(raw.origin)) p.push(`origin 要是 ${ORIGINS.join('、')} 其中一個`)
      return p
    },
    // AI 一件事最多給一段（合計上限）；內建的與玩家明說要的照寫
    budget: (e, ctx) => (ctx.level === 'cap' ? { group: FOOTAGE, amount: 1, min: 0, max: 1, resize: () => e, notice: () => '一件事最多給一段素材，多的沒有收。' } : null),
    // AI 給的品質不超過所在那一區的等級
    clamp(e, ctx) {
      // consent（涉及的人都同意）只有內建的來源能寫：別的來源（AI、玩家明說要的）一律拿掉，不提醒
      if (ctx.level !== 'builtin' && e.consent !== undefined) { const { consent: _consent, ...rest } = e; e = rest as FootageEffect }
      if (ctx.level !== 'cap') return { effect: e }
      // 館方授權的標籤（house:）只有內建的來源能給（AI 不能自己宣稱一段素材是館方的）
      // 一併拿掉 pov（拍攝視角）、origin（來歷）、exclusive（獨家）：這幾個只有內建的來源能給（AI 不能宣稱一段素材是監視器拍的、獨家的）；forged 留著（故事需要）
      const { tags: _tags, pov: _pov, origin: _origin, exclusive: _exclusive, ...plain } = e
      const quality = e.quality ?? DEFAULT_QUALITY
      if (quality <= ctx.grade) return { effect: plain as FootageEffect }
      return { effect: { ...plain, quality: ctx.grade } as FootageEffect, note: { from: quality, to: ctx.grade, limit: ctx.grade, notice: '這一帶拍得到的素材品質有限，品質降到這一區的等級。' } }
    },
    toChanges: (e, ctx) => [{ op: 'media.make', footage: init(k, e, ctx) }],
    describe: (e) => `拿到一段素材：「${isText(e.title) ? e.title.trim() : `一段${TYPE_NAME[e.type]}的畫面`}」。`,
  })

  // 被人發現拿走：拿掉那一筆，物品不回背包（攝影臂就這樣丟了）；沒有那一筆就沒事（已經收回、已經被拿走），不丟錯
  k.effects.register<Effect & { id: string }>({
    kind: CAM_LOST, owner: OWNER, ai: false,
    validate: (raw) => [...unknownFields(raw, ['id']), ...(isText(raw.id) ? [] : ['id 要是留在現場那一筆的 id（觸發點 cam_found_chance 的 where.placed）'])],
    toChanges: (e, ctx) => (readMedia(ctx.state).placed.some((p) => p.id === e.id) ? [{ op: 'media.cam', drop: e.id }] : []),
    describe: (e, ctx) => {
      const p = readMedia(ctx.state).placed.find((x) => x.id === e.id)
      return p ? (p.kind === 'arm' ? '夾在這裡的攝影臂被人拿走了。' : '藏在這裡的針孔被人拆走了。') : '那一台已經不在現場了。'
    },
  })

  k.conditions.register<HasFootage>({
    kind: HAS_FOOTAGE, owner: OWNER,
    validate(raw) {
      const p = unknownFields(raw, ['faction', 'type', 'min_quality', 'usable'])
      if (raw.faction !== undefined && !isText(raw.faction)) p.push('faction 要是勢力的 id')
      if (raw.type !== undefined && !isType(raw.type)) p.push(`type 要是 ${TYPES.join('、')} 其中一個`)
      if (raw.min_quality !== undefined && !(isSafeInt(raw.min_quality) && raw.min_quality >= 1 && raw.min_quality <= 5)) p.push('min_quality 要是 1～5 的整數')
      if (raw.usable !== undefined && typeof raw.usable !== 'boolean') p.push('usable 要是 true 或 false')
      return p
    },
    test: (c, ctx: ConditionCtx) => Object.values(readMedia(ctx.state).footage).some((f) =>
      (c.faction === undefined || f.involves.factions.includes(c.faction)) && (c.type === undefined || f.type === c.type)
      && (c.min_quality === undefined || f.quality >= c.min_quality) && (c.usable !== true || f.uses > 0)),
    describe(c) {
      const fac = c.faction !== undefined ? `涉及${isText(k.content.get('faction', c.faction)?.name) ? (k.content.get('faction', c.faction)!.name as string) : c.faction}的` : ''
      const type = c.type !== undefined ? `${TYPE_NAME[c.type]}類的` : ''
      const q = c.min_quality !== undefined ? `（品質 ${c.min_quality} 以上）` : ''
      return `要有一段${fac}${type}素材${q}${c.usable === true ? '，而且還能用' : ''}`
    },
  })

  k.conditions.register<Condition>({
    kind: REC_ON, owner: OWNER,
    validate: (raw) => unknownFields(raw, []),
    test: (_c, ctx: ConditionCtx) => isRecording(k, ctx.state),
    describe: () => '要正在錄影（錄影開著、在場有鏡頭：錄影義體、錄影無人機或架好的攝影機，這個地方准錄）',
  })
}
