// L6 功能：媒體的一條鏈——紀錄、素材、使用次數（M5-media-chain），剪、重剪、偽造、發布（M5-media-cut）
// （MEDIA 1.1 節、第 2、2.1、3、5 節；EVENTS 2.4 節的 footage；DATA 第 11 節；dev/adr/0020 第一節、第十三節、V1～V11、V54；dev/work/M5-media-chain.md、M5-media-cut.md）。
//
// 接上核心的地方：
//   內容  media_rule（規則表，overridable；id: default；model.ts 的 DEFAULT_MEDIA_RULES）、footage_angle（剪輯的角度，overridable；angles.ts 的 DEFAULT_ANGLES 七筆）
//   衍生數值  cut_pick（剪的時候讓看點或可信 +1）、forge_bonus（偽造擲骰加值）、forge_quality（偽造的品質加成）、forge_risk（假料上架的風險加減，負的才有用）：只定義，預設 0
//   衍生數值  rec_grade（錄影等級）、footage_quality、footage_cap：只定義，預設 0。**不加任何 provider、不讀背包**：錄影是義體的事（V64、使用者 2026-11-26 第 28 題）。
//             誰給 rec_grade：features/cyberware 的被動效果（來源 cyber）——好了、沒關掉的義體，成品的特性（設計圖的 traits 加零件的 traits）有 recording（內建錄影），
//             rec_grade 就是那件義體的等級，好幾件取最高（0ej；dev/adr/0109）。義體設計圖、零件、怪癖的 effects 直接寫 { stat: 'rec_grade', amount } 也照加（測試的世界用這個）
//   變更  media.rec、media.add、media.stage、media.make、media.use、media.clip、media.recut、media.retitle、media.charge（ops.ts；charge 記擅自發布扣過了）
//   效果  footage；條件  has_footage、rec_on（effects.ts）
//   掛鉤  activity.end（battle、scene、event 結束時記一則；scene 的 result.recording 是 true 時多一台場景裡的鏡頭，不看錄影的開關，0km-FU2）、report.before（commission.milestone 那一拍出階段的那一則）、
//         rewind.keep（回到快照）、game.new（空的庫、錄影開著）
//         defeat.options（既有的掛點，留著當保命符：publish.ts 的 keepOptions）
//   掛點  media.materials、media.spend、media.record（這個功能宣告並回答；格式在 model.ts 的 declare module；素材與片都答）
//   掛點  media.refund（這個功能宣告並詢問；refund.ts）：回到快照時問誰要退素材的使用次數（opinion 的重來這一場；M7-media-gaps）
//   狀態  state.ext.media：形狀見 model.ts 的 MediaState；只經由 media.* 變更（與回到快照時的 ext 變更）寫
// 報告（kind broadcast）：media.rec（開關錄影）、media.convert（轉成素材）、media.cut、media.recut、media.forge、media.upload、media.sell、media.deal；media.retitle（kind system，不花時間）。
// AI（M5-ai-media；ai.ts）：判讀 cut_angle（剪輯的自由行動：選得了的角度裡挑一個）、文字槽 footage_caption（素材的標題與說明）與 clip_caption（片的標題與簡介，玩家兩格都空著才寫）；
//   只挑清單裡的值、只換字，素材與片的品質、次數、三個數字都不動。
// 對外：mediaView、setRecording、recordingBlock、convertDraft、convertBlock、materialOf、materialsOf、spend（掛點 media.spend 的實作）；
//       angleOptions、cutPreview、cut、recut、retitle、forge、upload、uploadPreview、sell、sellPrice、deal、dealTargets（cut.ts、publish.ts）。
//
// 館方授權的料（M5-live-houses；V53）：素材與片的 tags 有 house: 開頭的（簾後館的內場帶：效果 footage 的 tags），upload 要選 via——house 只上內場（只有打賞）、public 過限幅上萬華鏡（訂閱與打賞 ×0.6）；
//   沒選擋下。規則 media_rule.upload.house_tip、public_mult。
//
// 擅自發布（M7-post-media；ADR 0026 第六節，暫定）：紀錄、素材、片記 unconsented（取得時沒有同意的人；record.ts）與 charged（已扣過的人）；media.spend 的 how 是 post、upload、episode 時（規則表 consent.hows；節目算發布是 M7-media-followups CP）
//   回答多一欄 consent，扣分的變更接在 media.use 之後（consent.ts）。
//
// 不碰別的功能：不讀別的功能的 state.ext；副本、場景、事件的資訊只從 activity.end 的 origin 與 result、報告的那一拍、核心的狀態拿。

import type { Feature, Kernel } from '../../core'
import { modeOf } from '../../core'
import { ANGLE_KIND, ARM_REC_STAT, CAM_ACTION, RECUT_ACTION, blankMedia, CAP_STAT, DRONE_REC_STAT, CUT_PICK_STAT, EXT, FORGE_BONUS_STAT, FORGE_QUALITY_STAT, FORGE_RISK_STAT, OWNER, QUALITY_STAT, REC_ACTION, REC_STAT, RETITLE_ACTION, RULE_KIND, mediaValue, ruleProblems } from './model'
import { angleProblems } from './angles'
import { keepOptions } from './publish'
import { installOps } from './ops'
import { installEffects } from './effects'
import { onActivityEnd, onMilestone, onRecord, onRewind } from './record'
import { refundsOf } from './refund'
import { materialsOf, spend } from './chain'
import { lensInfos } from './lens'
import { armAction, endChanges } from './battle'
import { foundTriggers, migrateCams, usesOfPlace } from './cams'
import { installAi } from './ai'
import { installRide } from './ride'

export { ANGLE_INTENT as MEDIA_ANGLE_INTENT, CLIP_SLOT as MEDIA_CLIP_SLOT, FOOTAGE_BLURB_MAX, FOOTAGE_SLOT as MEDIA_FOOTAGE_SLOT, FOOTAGE_TITLE_MAX, clipRef } from './ai'
export type { AngleCtx } from './ai'
export { FOUND_POINT as MEDIA_FOUND_POINT, REMOVE_USE as MEDIA_REMOVE_USE, RETRIEVE_USE as MEDIA_RETRIEVE_USE, camBlock, camRows, dropCamera, foundTriggers, migrateCams, placedHere, retrieveBlock, retrieveCamera, setCamera, usesOfPlace } from './cams'
export { ARM_ACTION as MEDIA_ARM_ACTION } from './battle'
export type { CamInput, CamPlan, CamRow } from './cams'
export { ARM_MAX as MEDIA_ARM_MAX, adjustOf, armStock, camItem, defaultLens, downedDrones, lensInfos, lensesOf, wearers } from './lens'
export type { ArmUnitExt, Lens, LensAdjust } from './lens'
export { POV_KINDS, isPovKind, legacyPov, multiAngle, povKey, povParts, povSelf, povText, readPov } from './pov'
export type { Pov, PovKind } from './pov'
export { CAM_ACTION as MEDIA_CAM_ACTION, CAM_KINDS as MEDIA_CAM_KINDS, CAM_NAME as MEDIA_CAM_NAME, DRONE_REC_STAT as MEDIA_DRONE_REC_STAT, ARM_REC_STAT as MEDIA_ARM_REC_STAT } from './model'
export type { Cam, CamKind, CamPlace, LensInfo, Placed, PlacedKind } from './model'

export { convertBlock, convertDraft, materialOf, materialsOf, recordingBlock, setRecording, spend } from './chain'
export { mediaView } from './view'
export type { ClipRow, FootageRow, MediaView, RecordRow } from './view'
export { DEFAULT_ANGLES, angleOf, anglesOf } from './angles'
export type { AngleEntry, AngleGroup, CardKind, UploadTemplate } from './angles'
export { angleOptions, clipNumbers, cut, cutBlock, cutPreview, editPlace, FORGE_TYPES, forge, forgeBlock, forgeQuote, partsOf, recut, recutBlock, retitle, retitleBlock } from './cut'
export type { AngleOption, CutDetail, CutInput, CutPreview, EditPlace, ForgeInput, ForgeQuote, Numbers, Part, RecutInput } from './cut'
export { HOUSE_TAG_PREFIX as MEDIA_HOUSE_TAG_PREFIX, UPLOAD_VIA as MEDIA_UPLOAD_VIA, deal, dealBlock, dealTargets, houseOf as materialHouse, keepMaterial, sell, sellBlock, sellPrice, upload, uploadBlock, uploadPreview } from './publish'
export type { DealOpts, DealSkill, DealTarget, UploadOpts, UploadPreview, UploadVia as MediaUploadVia } from './publish'
export { SCENE_CAM_GRADE as MEDIA_SCENE_CAM_GRADE, battleMarks, hintOf, isRecording, lensStatus, noRecHere, recStatus, recordInits, sceneCamLens, unconsentedOf } from './record'
export { consentCheck } from './consent'
export type { RecLens, RecordInput, RecordOpts } from './record'
export {
  ANGLE_KIND as MEDIA_ANGLE_KIND, AUTHENTIC, CAP_STAT as MEDIA_CAP_STAT, CLIP_INTRO_MAX, CLIP_TITLE_MAX, CONVERT_ACTION as MEDIA_CONVERT_ACTION, CUT_ACTION as MEDIA_CUT_ACTION, CUT_PICK_STAT as MEDIA_CUT_PICK_STAT,
  DEAL_ACTION as MEDIA_DEAL_ACTION, FORGE_ACTION as MEDIA_FORGE_ACTION, FORGE_BONUS_STAT as MEDIA_FORGE_BONUS_STAT, FORGE_QUALITY_STAT as MEDIA_FORGE_QUALITY_STAT, FORGE_RISK_STAT as MEDIA_FORGE_RISK_STAT,
  RECUT_ACTION as MEDIA_RECUT_ACTION, RETITLE_ACTION as MEDIA_RETITLE_ACTION, SELL_ACTION as MEDIA_SELL_ACTION, UPLOAD_ACTION as MEDIA_UPLOAD_ACTION, materialOfClip, partyMin, DEFAULT_MEDIA_RULES, EXT as MEDIA_EXT, FRESH, MARKS as MEDIA_MARKS, MISSES, OWNER as MEDIA_OWNER, ORIGINS as MEDIA_ORIGINS,
  QUALITY_STAT as MEDIA_QUALITY_STAT, REC_ACTION as MEDIA_REC_ACTION, REC_STAT as MEDIA_REC_STAT, RULE_KIND as MEDIA_RULE_KIND, TYPES as MEDIA_TYPES, TYPE_NAME as MEDIA_TYPE_NAME,
  blankMedia, freshOf, materialOfFootage, mediaRules, partyMax, qualityParts, readMedia, recorderOf,
} from './model'
export type {
  Authentic, CardInfo, Clip, ConsentAnswer, Footage, Fresh, Involves, Mark as MediaMark, Material, MediaRules, MediaState, MediaType, Miss, Origin as FootageOrigin, RecordEntry, RecordHint, RecordSource, SpendAnswer, StagePending,
} from './model'

export const mediaFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    // 素材與媒體的紀錄越玩越多：凍結共用，不每步複製（dev/adr/0146）。變更都是整份換掉（ops.ts 的 write）
    k.sealed.ext(EXT, OWNER)
    // 錄影開關、改片的標題簡介：設定，不寫正文、不算一樓（M7-quiet-moves）。剪片、鏡頭、上架、賣斷、談判照舊寫
    k.chainRoutes.route({ action: REC_ACTION, chain: 'daily', owner: OWNER })
    k.chainRoutes.route({ action: RETITLE_ACTION, chain: 'daily', owner: OWNER })
    // 重剪、架鏡頭與收鏡頭：整理與擺設，不寫正文、不算一樓（M7-quiet-moves-2）
    k.chainRoutes.route({ action: RECUT_ACTION, chain: 'daily', owner: OWNER })
    k.chainRoutes.route({ action: CAM_ACTION, chain: 'daily', owner: OWNER })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: ANGLE_KIND, owner: OWNER, overridable: true, validate: angleProblems })
    // 三個衍生數值只定義、預設 0（不加任何 provider）：義體與零件的被動效果加它們
    k.stats.defineStat({ id: REC_STAT, owner: OWNER, name: '錄影等級', base: () => 0, min: 0, max: 5 })
    k.stats.defineStat({ id: QUALITY_STAT, owner: OWNER, name: '剪輯的功夫', base: () => 0, min: 0, max: 3 })
    k.stats.defineStat({ id: CAP_STAT, owner: OWNER, name: '素材品質的上限加成', base: () => 0, min: 0, max: 2 })
    // 隊上帶著的錄影無人機（感測器帶內建錄影）的等級：只定義、預設 0，由裝備或組裝成品的效果 { stat: 'drone_rec' } 給（M5-media-pov；組裝成品還沒有無人機這一類，見實作補記）
    k.stats.defineStat({ id: DRONE_REC_STAT, owner: OWNER, name: '錄影無人機的等級', base: () => 0, min: 0, max: 5 })
    // 戴在身上的攝影臂的等級（0～3）：攝影臂是飾品，戴在通用格時的被動效果（來源 gear）{ stat: 'arm_rec', amount: 等級 } 讓戴的人有一個隨身鏡頭（M5-media-cam）
    k.stats.defineStat({ id: ARM_REC_STAT, owner: OWNER, name: '攝影臂的等級', base: () => 0, min: 0, max: 3 })
    // 剪與偽造的衍生數值：技能（假料工坊、聚光燈）的日常寫它們；只定義、預設 0，不加任何 provider
    k.stats.defineStat({ id: CUT_PICK_STAT, owner: OWNER, name: '剪輯的巧思', base: () => 0, min: 0, max: 1 })
    k.stats.defineStat({ id: FORGE_BONUS_STAT, owner: OWNER, name: '偽造的手藝', base: () => 0, min: 0, max: 5 })
    k.stats.defineStat({ id: FORGE_QUALITY_STAT, owner: OWNER, name: '偽造的品質加成', base: () => 0, min: 0, max: 2 })
    k.stats.defineStat({ id: FORGE_RISK_STAT, owner: OWNER, name: '假料的風險加減', base: () => 0, min: -5, max: 5 })
    installOps(k)
    installEffects(k)
    installAi(k)

    k.hooks.on('game.new', OWNER, () => [{ op: 'ext', key: EXT, value: mediaValue(blankMedia()) }])
    k.hooks.on('activity.end', OWNER, (p) => onActivityEnd(k, p))
    k.hooks.on('report.before', OWNER, ({ state, draft }) => {
      const changes = onMilestone(k, state, draft)
      // 走進放著攝影臂或針孔的地點：帶觸發點 cam_found_chance（範圍 street；不自己擲被發現，W91）
      const triggers = foundTriggers(state, draft)
      return triggers.length > 0 ? { changes: changes ?? [], triggers } : changes
    })
    // 舊存檔：夾著的資料在 cams 裡，讀檔時搬進 placed（物品若還在背包照舊扣一件，W91）
    k.hooks.on('save.loaded', OWNER, ({ state }) => migrateCams(k, state))
    // 回到放著攝影臂或針孔的地點：列「收回攝影臂」「拆掉針孔」（不在那個地點沒有）
    k.grid.usesOf(OWNER, (ctx, marker) => usesOfPlace(ctx.k as Kernel, ctx.state, marker))
    k.hooks.on('rewind.keep', OWNER, ({ current, restored, reason }) => onRewind(current, restored, reason, refundsOf(k, current, restored)))
    k.hooks.on('media.materials', OWNER, ({ state, kinds }) => materialsOf(k, state, kinds))
    k.hooks.on('media.spend', OWNER, ({ state, ref, how, all, blur }) => spend(k, state, { ref, how, ...(all !== undefined ? { all } : {}), ...(blur !== undefined ? { blur } : {}) }))
    k.hooks.on('media.record', OWNER, (p) => onRecord(k, p))
    k.hooks.on('media.cameras', OWNER, ({ state }) => lensInfos(k, state))
    // 車上能做的事（掛點 transit.ride_uses；ride.ts）：看帶子
    installRide(k)
    // 攝影臂：戴著不佔行動點；戰鬥中收合與拆裝是一個行動，花 cam.arm_ap 點（battle.ts）。戰鬥結束時夾上、收走的寫進狀態
    k.battle.action(armAction)
    k.battle.onEnd(OWNER, ({ state, battle }) => {
      if (modeOf(k.content, battle.mode)?.layer !== 'meat') return undefined
      return endChanges(k, state, battle)
    })
    // 留著當保命符：被贏的那一方的勢力俘虜時，手上有對得上的罪證就多一個選項（V11）
    k.hooks.on('defeat.options', OWNER, ({ state, pending }) => keepOptions(k, state, pending.faction))
  },
}
