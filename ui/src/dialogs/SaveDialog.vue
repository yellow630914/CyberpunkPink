<script setup lang="ts">
import { vRevealAsk } from '../lib/revealDetail'
import { computed, nextTick, onMounted, ref } from 'vue'
import { saveFile } from '../lib/fileDownload'
import Dialog from '../components/Dialog.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import SaveClashNote from '../components/SaveClashNote.vue'
import { useGame } from '../stores/game'
import { useEngine, type WorldKind } from '../stores/engine'
import { useEscCancel } from '../lib/useEscCancel'
import type { SavedWorld } from '../lib/engineSave'
import { useSaves } from '../stores/saves'
import { useUi } from '../stores/ui'
import { snapRows, type SnapRow } from '../lib/snapRows'
import { COMBAT_ROUTES } from '../lib/keys'
import { activityOf, activityPage } from '../lib/landingPage'
import { useGuides } from '../lib/useGuides'
import { afterLoadTarget } from '../lib/entry'
import { useRouter } from 'vue-router'

/**
 * 讀檔與存檔（UI 第 15 節、樣稿 docs/mockups/title.html 的「讀檔」「回退與快照」）。
 * 存檔：三個手動格、兩個自動格。匯出與匯入：一份 JSON 檔，匯入時有低於 18 的年齡整筆拒絕。
 * 帶圖（0ek-U，M1、M2，照 ElondiaRPG）：匯出可以勾「帶圖」（預設不勾）：這一局每張立繪與插圖目前的那一版；匯入時存檔帶著圖就問「還原形象圖與插圖（N 張）」（預設勾）。
 * 哪些圖要帶、還原哪些是引擎的（exportImages、importImages）；圖只看形狀，不看內容。存檔格子（瀏覽器）不帶圖。
 * 委託副本的快照（SERIES 第 6 節）：引擎的 state.snapshots，一份一列；按下去走引擎的撤退、回到階段開始、重來（lib/snapRows）。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; tab?: string }>()
const g = useGame()
const sv = useSaves()
const eng = useEngine()
const ui = useUi()
const router = useRouter()
useGuides().triggerUi('save')
const tab = ref(props.tab ?? 'slots')
/** 還沒有讀進來的局（標題畫面打開讀檔框）：沒有東西可以存，「存到這裡」灰掉並說原因（0ll-a） */
const noSaveWhy = computed(() => (eng.hasCharacter ? null : '還沒有讀進來的局，沒有東西可以存。'))
const TABS = [{ id: 'slots', label: '存檔' }, { id: 'io', label: '匯出與匯入' }, { id: 'snap', label: '委託副本的快照' }, { id: 'log', label: '紀錄的回退' }]
const importError = ref<string | null>(null)

/** 存到已有存檔、而且存的是另一個世界的格子：先問（SaveClashNote），確認了才覆蓋 */
const clash = ref<{ slot: number; saved: SavedWorld; now: WorldKind } | null>(null)
async function save(i: number, confirmed = false) {
  const c = confirmed ? null : sv.worldClash(i)
  if (c) { clash.value = { slot: i, ...c }; return }
  clash.value = null
  const e = await sv.saveTo(i); ui.toast(e ?? `存到了第 ${i + 1} 格。`, e ? 'warn' : 'info')
}
/** 讀檔成功：對話框一律關掉；在標題畫面讀的再導到遊戲畫面，在遊戲中讀的留在原頁（使用者 2026-12-11 裁決，取代待修清單 0l 的舊做法）。失敗不會走到這裡，視窗留著顯示原因 */
function landed() {
  const to = afterLoadTarget(router?.currentRoute.value.path ?? '')
  ui.closeAll()
  // 0jg：世界包對不上時，從讀檔畫面讀也和 F9 一樣打開載入報告
  // 0ji：標題畫面讀的要等換頁完成才打開（App 換頁時會 closeAll，先開會一閃就被關掉）
  if (to !== null && router) void router.replace(to).then(() => nextTick()).then(() => sv.reopenPackReport())
  else sv.reopenPackReport()
}
/** 刪一份存檔（手動格、快速格、自動格）：寫不進瀏覽器就說原因，格子維持原樣 */
async function del(what: Promise<string | null>) { const e = await what; if (e) ui.toast(e, 'warn') }
async function autosaveNow() { const why = await sv.autosaveResult(); ui.toast(why ?? '自動存了一份。', why ? 'warn' : 'info') }
function loadQuick() { const e = sv.quickLoad(); ui.toast(e ?? '讀回來了。', e ? 'warn' : 'info'); if (!e) landed() }
function load(list: 'slots' | 'autos' | 'current', i: number) { const e = sv.loadFrom(list, i); ui.toast(e ?? '讀回來了。', e ? 'warn' : 'info'); if (!e) landed() }
// 帶圖（M1）：勾了才取圖、換成存檔裡的文字；預設不勾（圖會讓檔案變很大）
const withImages = ref(false)
const imageCount = ref(0)
const exporting = ref(false)
onMounted(() => { void eng.images.countImages().then((n) => { imageCount.value = n }).catch(() => { imageCount.value = 0 }) })
async function exportFile() {
  if (exporting.value) return
  exporting.value = true
  let images
  try { images = withImages.value ? await eng.images.saveImages() : undefined } catch { images = undefined; ui.toast('圖取不出來，這一份先不帶圖。', 'warn') }
  exporting.value = false
  let raw
  try { raw = sv.pack('手動', images).raw } catch { ui.toast('這一局打包不起來，沒有匯出。', 'warn'); return }
  saveFile(`cyberpunkpink-第${g.day}天.json`, new Blob([raw], { type: 'application/json' }))
}
/** 選了檔案、而且存檔帶著圖：先問要不要還原（M2），預設勾 */
const pendingImport = ref<{ raw: string; name: string; n: number } | null>(null)
const restoreImages = ref(true)
function readIn(raw: string, name: string, restore: boolean) {
  const err = sv.loadRaw(raw, { restoreImages: restore })
  importError.value = err
  pendingImport.value = null
  if (!err) { ui.toast(`讀了「${name}」。`); landed() }
}
async function importFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  const raw = await f.text()
  ;(e.target as HTMLInputElement).value = ''
  const n = sv.imageCountOf(raw)
  // 先問一次再讀（匯入會把現在這一局換掉）：取消就不動
  importError.value = null; restoreImages.value = true; pendingImport.value = { raw, name: f.name, n }
}
const snaps = computed(() => (eng.hasCharacter ? snapRows(eng) : []))
const KIND_COLOR: Record<SnapRow['kind'], string> = { 戰鬥: 'var(--hp)', 輿論戰: 'var(--hp)', 入口: 'var(--ap)', 階段: 'var(--ram)' }
const askSnap = ref<string | null>(null)
const asked = computed(() => snaps.value.find((s) => s.id === askSnap.value) ?? null)
useEscCancel(() => clash.value !== null, () => { clash.value = null })
useEscCancel(() => pendingImport.value !== null, () => { pendingImport.value = null })
useEscCancel(() => asked.value !== null, () => { askSnap.value = null })
async function useSnap(s: SnapRow) {
  askSnap.value = null
  const why = await s.run()
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(`${s.action}：回到${s.label}。`)
  ui.closeAll()
  // 停在戰鬥頁、輿論戰頁而那一場已經收回去了：換到現在該在的那一頁
  const page = activityPage(activityOf(eng))
  const path = router?.currentRoute.value.path ?? ''
  if (COMBAT_ROUTES.has(path) && path !== page && !eng.inBattle) void router.replace(page)
}
/** 最近幾樓：引擎留著的回退步驟（最新的在前；多少步是引擎的），名字是那一步做了什麼 */
const steps = computed(() => eng.undoLabels())
/** 最新一樓的重試：引擎說哪一步能重試（stepActions）；都不能就用引擎對「正文」那一步的原因 */
const retryStep = computed(() => eng.chainSteps.find(st => eng.stepActions(st.id).retry === null)?.id ?? null)
const retryWhy = computed(() => (retryStep.value ? null : eng.stepActions('text').retry ?? '這一樓沒有可以重試的步驟。'))
async function retryLatest() {
  if (!retryStep.value) return
  const r = await eng.retryStep(retryStep.value)
  ui.toast(r.status === 'refused' ? (r.reason ?? '現在重試不了。') : '重試了。', r.status === 'refused' ? 'warn' : 'info')
}
function undoTo(n: number) {
  if (eng.undoTo(n)) ui.toast(n === 1 ? '回退了一樓。' : `回退了 ${n} 樓。`)
  else ui.toast(eng.undoWhy ?? '現在回退不了。', 'warn')
}
const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('zh-TW', { hour12: false }) : '')
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="讀檔與存檔" :sub="eng.hasCharacter ? `${eng.pc?.name ?? g.character.name}・第 ${g.day} 天 ${g.timeLabel}` : '還沒有讀進來的局'" size="lg">
    <template #header><Tabs v-model="tab" :tabs="TABS" /></template>
    <section class="panel cut pad">
      <template v-if="tab === 'slots'">
        <p v-if="!sv.ready" class="setgrp" data-saves-loading>讀取存檔中…</p>
        <p v-else-if="sv.loadError" class="setgrp" data-saves-error>{{ sv.loadError }}</p>
        <p class="setgrp">手動存檔<Hint>存檔只存在這台機器的瀏覽器裡；要換機器就用「匯出與匯入」。設定的「存檔」分頁用的是同一組格子。</Hint></p>
        <div class="grid2">
        <div v-for="(slot, i) in sv.slots" :key="'m' + i" class="setrow">
          <span class="nm">第 {{ i + 1 }} 格</span>
          <span class="val">{{ slot ? slot.label : '空' }}<small v-if="slot?.savedAt" class="when">{{ fmtTime(slot.savedAt) }}</small></span>
          <span class="segs">
            <ReasonButton sm :reason="noSaveWhy" data-save-slot @go="save(i)">存到這裡</ReasonButton>
            <ReasonButton sm :reason="slot ? null : '這一格是空的。'" @go="load('slots', i)">讀取</ReasonButton>
          </span>
        </div>
        </div>
        <SaveClashNote v-if="clash" :slot="clash.slot" :saved="clash.saved" :now="clash.now" @yes="save(clash.slot, true)" @no="clash = null" />
        <p class="setgrp">快速存檔<Hint>F5 存進這一格、F9 讀這一格；自己一格，不會被自動存檔蓋掉，也不佔手動格。</Hint></p>
        <div class="grid2">
        <div class="setrow" data-quick-slot>
          <span class="nm">快速存檔</span>
          <span class="val">{{ sv.quick ? sv.quick.label : '空' }}<small v-if="sv.quick?.savedAt" class="when">{{ fmtTime(sv.quick.savedAt) }}</small></span>
          <span class="segs">
            <ReasonButton sm :reason="sv.quick ? null : '還沒有快速存檔。'" data-quick-load @go="loadQuick()">讀取</ReasonButton>
            <ReasonButton sm :reason="sv.quick ? null : '這一格是空的。'" data-quick-del @go="del(sv.removeQuick())">刪除</ReasonButton>
          </span>
        </div>
        </div>
        <p class="setgrp">自動存檔<Hint>「最近一局」每走一步就自動更新，重新整理或關掉分頁也不會消失；標題畫面的「繼續」會讀它。長休之後，與抵達一個新的區時，各存一次，只留最近的兩份。</Hint></p>
        <div class="grid2">
        <div class="setrow" data-current-slot>
          <span class="nm">最近一局</span>
          <span class="val">{{ sv.current ? sv.current.label : '空' }}<small v-if="sv.current?.savedAt" class="when">{{ fmtTime(sv.current.savedAt) }}</small></span>
          <span class="segs"><ReasonButton sm :reason="sv.current ? null : '還沒有進行過的局。'" data-current-load @go="load('current', 0)">讀取</ReasonButton></span>
        </div>
        <div v-for="(slot, i) in sv.autos" :key="'a' + i" class="setrow">
          <span class="nm">自動 {{ i + 1 }}</span>
          <span class="val">{{ slot ? slot.label : '空' }}</span>
          <span class="segs">
            <ReasonButton sm :reason="slot ? null : '這一格是空的。'" @go="load('autos', i)">讀取</ReasonButton>
            <ReasonButton sm :reason="slot ? null : '這一格是空的。'" data-auto-del @go="del(sv.removeAuto(i))">刪除</ReasonButton>
          </span>
        </div>
        </div>
        <div class="go"><ReasonButton sm :reason="noSaveWhy" data-autosave-now @go="autosaveNow()">現在自動存一次</ReasonButton><button type="button" class="btn sm" data-open-packs @click="ui.open('packs')">世界包與載入報告</button></div>
      </template>

      <template v-else-if="tab === 'io'">
        <p class="setgrp">匯入<Hint>匯入同樣會檢查：格式不對、版本比這個遊戲新、或有任何低於 18 歲的角色，整份存檔都不會讀入，也不會自動改成 18。</Hint></p>
        <div class="setrow"><span class="nm">從別台機器來的檔案</span><label class="btn sm file">選一個檔案<input type="file" accept="application/json,.json" @change="importFile"></label><span /></div>
        <div v-if="pendingImport" class="setrow io-img" v-reveal-ask data-import-images>
          <span class="nm">讀入「{{ pendingImport.name }}」？</span>
          <span class="val" data-import-confirm>會換掉現在這一局{{ eng.hasCharacter ? `（第 ${g.day} 天・${g.placeLabel}；沒存的進度會沒有）` : '' }}。要留著現在這一局，先到「存檔」存好。
            <label v-if="pendingImport.n > 0"><input v-model="restoreImages" type="checkbox" data-restore-images>還原形象圖與插圖（{{ pendingImport.n }} 張）</label></span>
          <span class="segs"><button type="button" class="btn sm pri" data-import-go @click="readIn(pendingImport.raw, pendingImport.name, pendingImport.n > 0 && restoreImages)">讀入</button><button type="button" class="btn sm" data-import-cancel @click="pendingImport = null">取消</button></span>
        </div>
        <div v-if="importError" class="blocking">{{ importError }}</div>
        <p class="setgrp">匯出<Hint>匯出的檔案是一份 JSON：包含存檔的格式標記、版本、摘要與整份狀態；不含這台機器的設定（顯示、AI 來源與金鑰）。</Hint></p>
        <div class="setrow" data-export-row><span class="nm">這一局</span><span class="val">{{ eng.hasCharacter ? `第 ${g.day} 天・${g.placeLabel}` : '還沒有讀進來的局' }}</span><ReasonButton sm pri :reason="eng.hasCharacter ? null : '還沒有讀進來的局可以匯出：先讀檔，或在標題畫面按「繼續」。'" free data-export-file @go="exportFile()">匯出成檔案</ReasonButton></div>
        <label class="setrow io-img" data-export-images><span class="nm">帶圖<Hint>勾了，匯出的檔案多帶這一局每張立繪與插圖<b>目前的那一版</b>（不含舊版與記住的描述）。圖會讓檔案變很大，所以預設不勾；沒帶圖的檔案照樣讀得進來，只是沒有圖。</Hint></span><span class="val"><input v-model="withImages" type="checkbox" :disabled="imageCount === 0" data-export-with-images>匯出時帶圖（這一局有 {{ imageCount }} 張）</span><span /></label>
      </template>

      <template v-else-if="tab === 'snap'">
        <p class="setgrp">委託副本的快照<Hint>每個階段開始時和每場戰鬥開打前各存一個快照。戰敗之後選「重來這場戰鬥」回到開打前；「回到這個階段開始時」委託沒有失敗，可以換一條分支或換一個面再走；撤退回到進入入口的那一刻，委託還在手上。回退時保留紀錄與性經歷記錄，其餘回到那個時間點。</Hint></p>
        <div v-if="!snaps.length" class="empty-note">現在沒有快照。進入委託的副本時會存入口與階段的快照。</div>
        <div class="grid2">
        <div v-for="s in snaps" :key="s.id" class="setrow snap" data-snap-row>
          <span class="nm"><span class="kc" :style="{ '--c': KIND_COLOR[s.kind] }">{{ s.kind }}</span>{{ s.label }}</span>
          <ReasonButton sm :pri="s.kind === '戰鬥'" :reason="s.reason" data-snap-go @go="askSnap = s.id">{{ s.action }}</ReasonButton>
        </div>
        </div>
        <div v-if="asked" class="setrow snap" v-reveal-ask data-snap-ask>
          <span class="nm">{{ asked.action }}？時間與錢會回到「{{ asked.label }}」，之後的紀錄標成被收回。</span>
          <span class="segs"><button type="button" class="btn sm pri" data-snap-yes @click="useSnap(asked)">{{ asked.action }}</button><button type="button" class="btn sm" data-snap-no @click="askSnap = null">取消</button></span>
        </div>
        <div class="lockline"><span class="lk">固定</span><b>重來與回退一律可以。</b><Hint>不管選哪個難度，戰敗之後都可以重來這場戰鬥，或回到這個階段開始時。這一條不是存檔規則，所以設定裡沒有開關。</Hint></div>
      </template>

      <template v-else>
        <p class="setgrp">紀錄的回退<Hint>每一樓（一次提交）做之前，遊戲都會留一份狀態，回退就是換回那一份；回退一樓時，那一樓之後的樓與它們的任務鏈會一起收回。只有最新一樓在套用之後還能重試：先用套用前的狀態收回這一次，再重跑。讀檔或開新局之後就留不住，要重新做起。</Hint></p>
        <p v-if="!steps.length" class="empty-note" data-undo-empty>{{ eng.undoWhy ?? '現在沒有可以回退的樓。' }}</p>
        <div v-for="(label, i) in steps" :key="i" class="setrow" data-undo-row>
          <span class="nm mono">{{ i === 0 ? '最新' : `前 ${i}` }}</span>
          <span class="val">{{ label }}</span>
          <span class="acts">
            <ReasonButton v-if="i === 0" sm data-act="retry" :reason="retryWhy" @go="retryLatest">重試</ReasonButton>
            <ReasonButton sm data-act="undo" :reason="eng.undoWhy" @go="undoTo(i + 1)">回退</ReasonButton>
          </span>
        </div>
      </template>
    </section>
  </Dialog>
</template>

<style scoped>
.when { display: block; color: var(--ink-3); font: 600 var(--fs-fine) var(--font); }
.file { position: relative; overflow: hidden; }
.file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.lockline { margin-top: var(--space-4); }
.io-img .val { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
/* 窄畫面兩欄：名稱與內容同一列，按鈕自己一列（名稱不被擠成一個字一行） */
@media (--bp-map-narrow) {
  .setrow { grid-template-columns: fit-content(45%) minmax(0, 1fr); }
  .setrow > :nth-child(n + 3) { grid-column: 1 / -1; justify-self: start; }
}
.setrow.snap { grid-template-columns: minmax(0, 1fr) auto; margin-top: var(--space-2); }
.acts { display: flex; gap: var(--space-2); flex-wrap: wrap; }
</style>
