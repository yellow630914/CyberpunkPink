<script setup lang="ts">
import { type Component, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { settleClosesOnLeave } from '../lib/settleCard'
import { OUT_OF_GAME } from '../lib/landingPage'
import { useUi, type DialogName } from '../stores/ui'
import BagDialog from '../dialogs/BagDialog.vue'
import CharacterDialog from '../dialogs/CharacterDialog.vue'
import TalkDialog from '../dialogs/TalkDialog.vue'
import ShopDialog from '../dialogs/ShopDialog.vue'
import SettingsDialog from '../dialogs/SettingsDialog.vue'
import PeopleDialog from '../dialogs/PeopleDialog.vue'
import SkillTreeDialog from '../dialogs/SkillTreeDialog.vue'
import CraftDialog from '../dialogs/CraftDialog.vue'
import ContractDialog from '../dialogs/ContractDialog.vue'
import BillsDialog from '../dialogs/BillsDialog.vue'
import GuideDialog from '../dialogs/GuideDialog.vue'
import MemoDialog from '../dialogs/MemoDialog.vue'
import PendingDialog from '../dialogs/PendingDialog.vue'
import SaveDialog from '../dialogs/SaveDialog.vue'
import CityDialog from '../dialogs/CityDialog.vue'
import TransitDialog from '../dialogs/TransitDialog.vue'
import FixerDialog from '../dialogs/FixerDialog.vue'
import LiveDialog from '../dialogs/LiveDialog.vue'
import MediaDialog from '../dialogs/MediaDialog.vue'
import MechDialog from '../dialogs/MechDialog.vue'
import ClinicDialog from '../dialogs/ClinicDialog.vue'
import GarageDialog from '../dialogs/GarageDialog.vue'
import DifficultyDialog from '../dialogs/DifficultyDialog.vue'
import DyeDialog from '../dialogs/DyeDialog.vue'
import WorkDialog from '../dialogs/WorkDialog.vue'
import RestDialog from '../dialogs/RestDialog.vue'
import DiveDialog from '../dialogs/DiveDialog.vue'
import ReefDialog from '../dialogs/ReefDialog.vue'
import EvergleamSettle from './outside/EvergleamSettle.vue'
import LessonDialog from '../dialogs/LessonDialog.vue'
import CurtainDialog from '../dialogs/CurtainDialog.vue'
import PartOrderDialog from '../dialogs/PartOrderDialog.vue'
import AuctionDialog from '../dialogs/AuctionDialog.vue'
import RepairDialog from '../dialogs/RepairDialog.vue'
import BodyRepairDialog from '../dialogs/BodyRepairDialog.vue'
import EventDialog from '../dialogs/EventDialog.vue'
import BoardDialog from '../dialogs/BoardDialog.vue'
import QuestDialog from '../dialogs/QuestDialog.vue'
import PackReportDialog from '../dialogs/PackReportDialog.vue'
import ArenaDialog from '../dialogs/ArenaDialog.vue'
import ImageQueueDialog from '../dialogs/ImageQueueDialog.vue'
import SceneSplitDialog from '../dialogs/SceneSplitDialog.vue'
import LiveSettle from './live/LiveSettle.vue'
import { useEngine } from '../stores/engine'
import { waitKey } from '../lib/aiWait'

/** 對話框層：照 ui.stack 的順序畫。Esc 關最上面那一個（App.vue 的全域快捷鍵）。 */
const REGISTRY: Record<DialogName, Component> = {
  board: BoardDialog, bag: BagDialog, character: CharacterDialog, talk: TalkDialog, shop: ShopDialog, settings: SettingsDialog,
  roster: PeopleDialog, relations: PeopleDialog, skills: SkillTreeDialog, craft: CraftDialog, channel: MediaDialog, contract: ContractDialog,
  bills: BillsDialog, guide: GuideDialog, memo: MemoDialog, pending: PendingDialog, saves: SaveDialog, city: CityDialog, transit: TransitDialog,
  fixer: FixerDialog, live: LiveDialog, cut: MediaDialog, mech: MechDialog, clinic: ClinicDialog, garage: GarageDialog, difficulty: DifficultyDialog, dye: DyeDialog, work: WorkDialog, rest: RestDialog, dive: DiveDialog, lesson: LessonDialog, curtain: CurtainDialog, repair: RepairDialog, bodyrepair: BodyRepairDialog, partorder: PartOrderDialog, auction: AuctionDialog, social: MediaDialog, reef: ReefDialog, packs: PackReportDialog, arena: ArenaDialog, imagequeue: ImageQueueDialog, scenesplit: SceneSplitDialog,
}
/** 人脈與媒體的外殼視窗：打開時停在哪個分頁（名字就是分頁） */
const TAB_OF = new Set<DialogName>(['roster', 'relations', 'cut', 'channel', 'social'])
const ui = useUi()
const eng = useEngine()
const route = useRoute()
/** 標題、開新局、編輯器、工坊不畫局裡自動打開的視窗（事件、任務、結算卡）：引擎裡那件事還留著，回到遊戲再畫（r51） */
const inGame = computed(() => !OUT_OF_GAME.has(route?.path ?? ''))

// ---- 收播結算卡（浮在右下）：玩家離開那一頁就收掉（0kd-B；lib/settleCard.ts）----
let settleShownAt = 0
watch(() => eng.live.settled()?.seq, (seq) => { if (seq !== undefined) settleShownAt = Date.now() }, { immediate: true, flush: 'sync' })
watch(() => route?.path, () => { if (eng.live.settled() && settleClosesOnLeave(settleShownAt, Date.now())) eng.live.dismissSettled() })

// ---- 做完寫了日誌就關（0be）：每個對話框第一次出現時記下當時的 feed 序號；之後引擎提交了日誌看得到的報告，
// 關掉在那之後才打開的、規則說要關的那幾個（lib/closeOnLog.ts 的表）。這一步自己打開的（帳單、事件）序號和它一樣，不關 ----
const openedAt = new Map<number, number>()
watch(() => ui.stack.map((d) => d.id), (ids) => {
  for (const id of ids) if (!openedAt.has(id)) openedAt.set(id, eng.feed.seq)
  for (const id of [...openedAt.keys()]) if (!ids.includes(id)) openedAt.delete(id)
}, { immediate: true, flush: 'sync' })
watch(() => eng.feed.seq, (seq) => {
  ui.closeOnLog(eng.feed.reports, (id) => (openedAt.get(id) ?? seq) < seq)
})

// ---- 等 AI 的時候先回主畫面（0bk）：引擎開始問 AI（判定中）時，玩家在這個視窗沒有下一步的就先關（日誌先顯示判定卡，AI 跑完再補）。
// waitingAction 是 store 給的「這一步的行動名」；讀不到是 null，只有規則表寫 close 的視窗先關，其餘等報告提交 ----
watch(() => waitKey(eng.judging), (k) => { if (k) ui.closeOnWait(eng.waitingAction) })
</script>

<template>
  <component :is="REGISTRY[d.name]" v-for="(d, i) in ui.stack" :key="d.id" :entry-id="d.id" :stacked="i > 0" v-bind="{ ...d.props, ...(TAB_OF.has(d.name) ? { initial: d.name } : {}) }" />
  <!-- 事件視窗不在對話框的堆疊裡：引擎有開著的事件就自動打開、擋住別的操作（沒有關閉鈕、Esc 不關） -->
  <EventDialog v-if="inGame" />
  <!-- 任務視窗：引擎有開著的任務點（或街區開頭那一幕在等回答、剛結算的結果）就打開；開出去的玩法進行中顯示「等待中」 -->
  <QuestDialog v-if="inGame" />
  <!-- 直播收播的結算卡（宿主結束時收播，畫面可能已經換頁）：浮在右下；時段直播的對話框開著時由對話框自己畫 -->
  <LiveSettle v-if="inGame && eng.live.settled() && ui.top?.name !== 'live'" :card="eng.live.settled()!" floating @close="eng.live.dismissSettled()" />
  <!-- 永晝園的散場結算頁（evergleam.end、evergleam.close）：散場時畫面會換頁，所以不放在對話框的堆疊裡；按「好」關掉 -->
  <EvergleamSettle v-if="inGame && eng.evergleam.settled()" :data="eng.evergleam.settled()!" @close="eng.evergleam.dismissSettled()" />
  <!-- 開場小窗（右下、縮小）開著時，提示放到左上，不疊在小窗的字上（0ju-B） -->
  <div class="toasts" :class="{ 'with-intro': eng.quest.intro() !== null }" aria-live="polite">
    <div v-for="t in ui.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.text }}</div>
  </div>
</template>

<style scoped>
.toasts { position: fixed; left: 50%; top: 64px; transform: translateX(-50%); z-index: var(--z-toast); display: grid; gap: var(--space-3); width: min(420px, calc(100vw - 24px)); pointer-events: none; }
.toasts.with-intro { left: var(--space-5); top: 64px; transform: none; width: min(420px, 45vw); }
/* 平板與手機橫放：放到最上面，只疊在頂列上，不蓋住地圖、方向鍵與欄位的標題（v0.1.7） */
@media (--bp-map-narrow) and (min-width: 721px) { .toasts, .toasts.with-intro { top: var(--space-1); } }
@media (--bp-phone-low) { .toasts, .toasts.with-intro { top: var(--space-1); } }
.toast { background: #120D19; color: #F3E9FF; box-shadow: inset 3px 0 0 #45D6C5, 4px 4px 0 #0E0A14; padding: var(--space-4) var(--space-5); font-size: var(--fs-ui); font-weight: 700; }
.toast.warn { box-shadow: inset 3px 0 0 #FF8A5C, 4px 4px 0 #0E0A14; }
</style>
