<script setup lang="ts">
import { tidyTitle } from '../lib/displayName'
import { hintShown } from '../lib/hoursShown'
import { withAdultMark, withoutAdultMark } from '../lib/adultMark'
import { computed, inject, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import { inRunMode } from '../lib/runMode'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import LogLiveText from '../components/LogLiveText.vue'
import PrepPanel from '../components/opinion/PrepPanel.vue'
import type { Pick as OpPick } from '../components/opinion/PrepPanel.vue'
import { useReportText } from '../lib/useReportText'
import { useEngine } from '../stores/engine'
import { waitingOnAi } from '../lib/aiWait'
import { useUi } from '../stores/ui'
import type { CheckView } from '@engine/src/features/quest'
import { payLine } from '../lib/commissionView'
import { isPlainDone, questStoryLines } from '../lib/questResult'

/**
 * 任務視窗（UI 3.1；dev/adr/0021 第四節）：引擎有開著的任務點就自動打開。標題、地名、正文、選項（灰掉的帶原因）、檢定的結果；
 * 街區開頭那一幕「接下來／現在不管」；開出去的玩法（戰鬥、輿論戰、委託、場景）進行中顯示「等待中」，回來之後顯示結果；傳奇終幕只顯示引擎給的一句預告。
 * 任務點有 dress 時，視窗裡寫「這一點要你穿著……」（讀 dressView 的鎖）。
 * 判定中（M7-live-text-ui-2）選項灰掉、原因是引擎的 judgeWhy；結果卡那一份報告的正文寫作中時串流顯示（LogLiveText：停止、重寫、思考）。
 * 這裡只編排：選項能不能選、檢定的 DC 與成功率、擋下的原因、結算的字都是引擎的。
 */
const eng = useEngine()
const ui = useUi()
const intro = computed(() => eng.quest.intro())
const win = computed(() => eng.quest.window())
const result = computed(() => eng.quest.result())
const roll = computed(() => eng.quest.roll())
const why = computed(() => eng.judgeWhy)
/** 等 AI 的時候（0bk）：選了之後玩家沒有下一步，視窗先收起來（不卸載），主畫面日誌顯示判定卡；停在半路或跑完再回來 */
// 0ko：結果卡已經出來（字寫在視窗裡）之後，後面再跑的判定不收起視窗，字留在畫面上
const waiting = computed(() => waitingOnAi(eng.judging) && mode.value !== 'result')
/** 結果卡那一份報告的即時正文有字了：用它換掉結算的字 */
// 0kz：寫完之後即時正文被收掉、字存進報告：讀存好的那一份（useReportText），結果卡不會在寫完那一刻退回結算句
const resultHasLive = useReportText(() => result.value?.report).has

// 0ll-C：結果小窗也帶劇情與拿到的東西（和事件的結果同一份）：報告的開視窗那一拍（story 一按就結算）排在前面，變更列（現金、好感、道具……）排在後面
const resultReport = computed(() => (result.value ? eng.state.reports.find((r) => r.id === result.value!.report) : undefined))
const resultStory = computed(() => questStoryLines(resultReport.value))
const resultTexts = computed(() => (result.value?.texts ?? []).filter((t) => !(resultStory.value.length > 0 && isPlainDone(t))))
/** 結果卡那一份報告轉成日誌的卡：變更列，以及有 AI 正文時留在正文下面的結算句（和事件的結果卡 EventBody 同一種做法；fix-v016 S7） */
const resultEntry = computed(() => (resultReport.value ? eng.logEntry(resultReport.value) : null))
const resultChanges = computed(() => resultEntry.value?.changes ?? [])

/** 和戰鬥畫面、成人場景（0jd：結果小窗不疊在開場確認上，場景結束後再出現）、事件視窗、戰敗的畫面搶不到：那些在最上面時讓出來 */
// 0jn：場景結束後的結算頁（等玩家按「繼續」）還開著時也讓出來——不然結果小窗疊在結算頁上，沒按繼續就擋住字
const elsewhere = computed(() => eng.inBattle || eng.scene.active() || eng.scene.debrief() !== null || eng.eventInline > 0 || eng.event.view() !== null || ui.fronts.event)
// 「等待中」不再是蓋住畫面的視窗（M6-fix-ui 己 11b）：開出去的玩法（委託編輯台、輿論戰頁、戰鬥……）本身就是眼前的畫面，
// 視窗蓋在它們上面會擋操作；改成角落一張不吃點擊的小卡（badge）
const mode = computed<'intro' | 'window' | 'result' | null>(() => {
  if (elsewhere.value || ui.systemOpen) return null
  // 0ji：開頭小視窗不蓋在中間人的店上面；0jn（使用者決定）：改成不蓋全畫面遮罩的小窗（Dialog free），店開著也照樣出現、店的選項照樣點得到
  // 0jn：備忘錄開著時也先不跳（兩個視窗疊在一起，備忘錄被切成兩半露在後面）；關掉備忘錄再出現
  if (intro.value) return ui.top?.name === 'memo' ? null : 'intro'
  if (win.value) return win.value.step === 'wait' ? null : 'window'
  if (result.value) return 'result'
  return null
})
// 結果小窗開著時遭遇卡、選面視窗先讓（v0.1.7 C9a）；開頭的小窗不蓋全畫面，不用讓
watch(() => mode.value === 'window' || mode.value === 'result', (on) => ui.setFront('quest', on), { immediate: true, flush: 'sync' })
onBeforeUnmount(() => ui.setFront('quest', false))
/** 任務這一步開出去的玩法進行中：任務不蓋住畫面，只在角落留一張「等待中」的小卡 */
// 0ki：成人場景進行中（和場景結束後的結算頁）不放：任務點等場景結束才結算（視窗是 wait），小卡浮在場景畫面上沒有用，也擋字
const badge = computed(() => (win.value?.step === 'wait' && !eng.scene.active() && eng.scene.debrief() === null ? win.value : null))
const badgeText = computed(() => (badge.value ? `任務進行中：${tidyTitle(badge.value.title)}（等這一步做完，才會接下去）` : ''))
/**
 * 副本模式的主畫面（0ip-M）：上面的副本抬頭已經寫著這件委託在進行，小卡再浮在畫面下方正中，就蓋住中欄的自由行動框，還一直轉圈像卡在等 AI；那裡不放。
 * 沒有路由（單元測試）當不在主畫面。
 */
const route = inject(routeLocationKey, null)
const onRunBoard = computed(() => route?.path === '/' && inRunMode(eng.commission.view()))
const sub = computed(() => (mode.value === 'intro' ? undefined : win.value?.quest_title ?? (result.value ? eng.quest.titleOf(result.value.quest) : undefined)))

const KIND_NAME: Record<string, string> = { check: '檢定', combat: '戰鬥', netfight: '網內戰鬥', opinion: '輿論戰', commission: '委託' }
const kindName = (k: string | null | undefined): string => (k ? KIND_NAME[k] ?? k : '')
/** 唯一的一步按下去做什麼：卡片右邊寫成動詞，看得出這是按鈕（0hg：檢定像一張說明卡，視窗裡唯一的按鈕是「先放著」） */
const VERB: Record<string, string> = { check: '擲骰', combat: '開打', netfight: '連進內海', opinion: '開打輿論戰', commission: '接下委託' }
const verbOf = (k: string | null | undefined): string => (k ? VERB[k] ?? '做' : '做')
const checkText = (c: CheckView): string => `${c.attr_name}・${c.skill_name}，難度 ${c.dc}，成功率 ${c.chance}%${c.assist ? '（有人幫忙）' : ''}${c.roller_name ? `，${c.roller_name}擲` : ''}`
const locks = computed(() => (win.value ? eng.quest.dressLocks(win.value.quest, win.value.node) : []))
const missing = computed(() => (win.value?.allies_missing ?? []).map(id => eng.contentName('npc', id) ?? id))

/** 按下去卻開不起來的原因：除了一閃而過的提示，也留在視窗裡，看得到為什麼沒有動（v0.1.7 Q6）；再按一次或換了一步就清 */
const refused = ref<string | null>(null)
watch(() => `${win.value?.quest ?? ''}.${win.value?.node ?? ''}.${win.value?.step ?? ''}`, () => { refused.value = null; prepFor.value = null; clearPick() })
async function go(f: () => Promise<{ status: string; reason?: string }>) {
  refused.value = null
  const r = await f()
  if (r.status === 'applied') return
  refused.value = r.reason ?? '現在做不了。'
  ui.toast(refused.value, 'warn')
}
const choose = (label?: string) => go(() => eng.quest.act(label, prepFor.value === (label ?? '') ? picked() : {}))

/**
 * 輿論戰開打前選座位、帶料（v0.1.8 U1）：和委託的準備同一個面板（PrepPanel），收在「編輯台、帶料」裡，不打開就照原本一鍵開打。
 * prepFor 是展開的是哪一個（選項的 label；唯一的一步是空字串），收起來、換一個就從頭選；展開時按上面那一張卡或面板裡的「開打輿論戰」都帶著選的開打。
 */
const prepFor = ref<string | null>(null)
const opPick = reactive<OpPick>({ desk: [], bring: [], outsource: null })
const clearPick = (): void => { opPick.desk = []; opPick.bring = []; opPick.outsource = null }
const togglePrep = (key: string): void => { prepFor.value = prepFor.value === key ? null : key; clearPick() }
const picked = (): { desk?: string[]; bring?: string[] } => ({ ...(opPick.desk.length ? { desk: [...opPick.desk] } : {}), ...(opPick.bring.length ? { bring: [...opPick.bring] } : {}) })
const prep = computed(() => (mode.value === 'window' && prepFor.value !== null ? eng.quest.opinionPrep(prepFor.value || undefined, picked()) : null))
/** 可以展開的：接輿論戰、現在選得了的選項，或唯一的那一步 */
const opKeys = computed(() => (win.value?.step !== 'open' ? [] : win.value.options.length ? win.value.options.filter((o) => o.action === 'opinion' && !o.locked).map((o) => o.label) : win.value.action?.kind === 'opinion' && !win.value.action.locked ? [''] : []))
const leave = () => go(() => eng.quest.leave())
</script>

<template>
  <aside v-if="badge && !onRunBoard" class="qbadge" data-quest-wait-badge aria-live="polite" :title="badgeText"><span>{{ badgeText }}</span></aside>
  <Dialog v-if="mode" v-show="!waiting" :entry-id="0" :locked="mode === 'intro' || mode === 'window'" :free="mode === 'intro'" :title="tidyTitle(mode === 'intro' ? intro!.title : mode === 'result' ? '結果' : win!.title)" :sub="sub" size="md"
    @close="eng.quest.clearResult()">
    <template v-if="mode === 'window'" #header><Hint title="任務視窗">這一步要做完，才能做別的事；不想現在做，可以按「先放著」，任務點會一直開著。變灰的選項會寫出為什麼選不了。</Hint></template>

    <!-- 街區開頭那一幕 -->
    <div v-if="mode === 'intro'" class="q" data-quest-intro>
      <p class="text">{{ intro!.text }}</p>
      <p v-if="intro!.remaining > 0" class="note">之後還有 {{ intro!.remaining }} 件。</p>
      <div class="acts">
        <ReasonButton v-for="o in intro!.options" :key="o.id" :pri="o.id === 'accept'" :reason="o.locked" :data-intro="o.id" @go="go(o.id === 'accept' ? eng.quest.acceptIntro : eng.quest.skipIntro)">{{ o.label }}</ReasonButton>
      </div>
    </div>

        <!-- 結果 -->
    <div v-else-if="mode === 'result'" class="q" data-quest-result>
      <template v-if="!resultHasLive">
        <p v-for="(t, i) in resultStory" :key="`s${i}`" class="text" data-quest-result-story data-no-convert>{{ withoutAdultMark(t) }}</p>
        <p v-for="(t, i) in resultTexts" :key="i" class="text" data-no-convert>{{ withoutAdultMark(t) }}</p>
        <p v-if="!resultStory.length && !resultTexts.length" class="text">這一步做完了。</p>
      </template>
      <LogLiveText :report-id="result!.report" show-text />
      <p v-if="resultHasLive && resultEntry?.summary" class="t-fine sum" data-result-summary>{{ resultEntry.summary }}</p>
      <ul v-if="resultChanges.length" class="chg" data-quest-result-changes><li v-for="(c, i) in resultChanges" :key="i" :class="c.kind">{{ c.text }}</li></ul>
      <p v-if="result!.ended" class="end">這條任務線走完了。</p>
      <div class="acts"><button type="button" class="btn pri" data-quest-ok @click="eng.quest.clearResult()">好</button></div>
    </div>

    <!-- 任務點 -->
    <div v-else class="q" data-quest-window>
      <p v-if="win!.where" class="where">{{ win!.where.name }}</p>
      <p v-if="win!.where?.hint" class="hint" data-quest-where-hint>{{ hintShown(win!.where.hint) }}</p>
      <p class="text" data-quest-text>{{ win!.text }}</p>
      <p v-if="win!.hint" class="hint" data-quest-hint>{{ win!.hint }}</p>
      <p v-if="missing.length" class="note">還要帶：{{ missing.join('、') }}</p>
      <div v-for="(l, i) in locks" :key="i" class="lock" data-quest-dress><b>鎖</b><span>這一點要你穿著：{{ l.reason }}<small>{{ l.by }}・{{ l.until }}</small></span></div>
      <p v-if="roll" class="roll" data-quest-roll>{{ roll.text }}</p>
      <p v-if="refused" class="refused" role="alert" data-quest-refused>{{ refused }}</p>

      <div v-if="win!.options.length" class="opts">
        <button v-for="o in win!.options" :key="o.label" type="button" class="opt" :class="{ 'is-unavailable': !!(why || o.locked) }" :aria-disabled="why || o.locked ? 'true' : undefined" :title="why || o.locked || undefined" data-quest-option :data-label="o.label"
          @click="why || o.locked ? ui.toast((why || o.locked)!, 'warn') : choose(o.label)">
          <b :data-adult="o.adult ? '' : undefined">{{ withAdultMark(o.label, o.adult) }}</b><span v-if="o.action" class="k">{{ kindName(o.action) }}</span>
          <small v-if="o.text">{{ o.text }}</small>
          <small v-if="o.check" class="chk">{{ checkText(o.check) }}</small>
          <small v-if="o.pay" class="chk" data-quest-pay>{{ payLine(o.pay) }}</small>
          <small v-if="o.locked" class="why" data-quest-why>{{ o.locked }}</small>
        </button>
      </div>
      <div v-else-if="win!.action" class="opts">
        <button type="button" class="opt solo" :class="{ 'is-unavailable': !!(why || win!.action.locked) }" :aria-disabled="why || win!.action.locked ? 'true' : undefined" :title="why || win!.action.locked || undefined" data-quest-action
          @click="why || win!.action.locked ? ui.toast((why || win!.action.locked)!, 'warn') : choose()">
          <b>{{ kindName(win!.action.kind) }}</b>
          <small v-if="win!.action.check" class="chk">{{ checkText(win!.action.check) }}</small>
          <small v-if="win!.action.retry">{{ win!.action.retry }}</small>
          <small v-if="win!.action.pay" class="chk" data-quest-pay>{{ payLine(win!.action.pay) }}</small>
          <small v-if="win!.action.locked" class="why" data-quest-why>{{ win!.action.locked }}</small>
          <span class="go" aria-hidden="true" data-quest-verb>{{ verbOf(win!.action.kind) }} ▶</span>
        </button>
      </div>
      <div v-else class="acts"><button type="button" class="btn pri" :class="{ 'is-unavailable': !!why }" :aria-disabled="why ? 'true' : undefined" :title="why || undefined" data-quest-continue @click="why ? ui.toast(why, 'warn') : choose()">繼續</button></div>
      <div v-for="key in opKeys" :key="key" class="op" data-quest-op>
        <button type="button" class="btn sm" :aria-expanded="prepFor === key" data-quest-prep-toggle :data-label="key" @click="togglePrep(key)">{{ key ? `${key}：` : '' }}編輯台、帶料 {{ prepFor === key ? '▴' : '▾' }}</button>
        <PrepPanel v-if="prepFor === key && prep" :prep="prep.prep" :pick="opPick" data-quest-prep @update:pick="(p) => Object.assign(opPick, p)">
          <div class="acts"><ReasonButton pri :reason="why ?? prep.block" data-quest-prep-go @go="choose(key || undefined)">{{ VERB.opinion }}</ReasonButton></div>
        </PrepPanel>
      </div>
    </div>

    <template v-if="mode === 'window'" #footer>
      <ReasonButton :reason="win!.can_leave ? null : win!.leaveBlock" data-quest-leave @go="leave">先放著</ReasonButton>
    </template>
  </Dialog>
</template>

<style scoped>
.q { display: grid; gap: var(--space-4); }
.where { margin: 0; color: var(--ink-3); font-weight: 800; font-size: var(--fs-fine); letter-spacing: 1px; }
.text { margin: 0; font-size: var(--fs-md); line-height: 1.7; white-space: pre-wrap; }
.note { margin: 0; color: var(--ink-3); font-size: var(--fs-sm); }
.hint { margin: 0; padding: var(--space-4); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--ep); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.sum { margin: 0; color: var(--ink-3); overflow-wrap: anywhere; }
.end { margin: 0; color: var(--ok); font-weight: 800; }
.chg { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--space-3); flex-wrap: wrap; font-size: var(--fs-sm); font-weight: 800; }
.chg .plus { color: var(--ok); } .chg .minus { color: var(--warn); }
.refused { margin: 0; color: var(--warn); font-size: var(--fs-sm); font-weight: 800; }
.roll { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-term); font: 700 var(--fs-sm) var(--mono); color: var(--ink-2); }
.lock { display: flex; gap: var(--space-3); align-items: flex-start; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-ui); }
.lock b { flex: none; font-size: var(--fs-tiny); padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--warn); color: var(--on-a); }
.lock small { display: block; color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
.opts { display: grid; gap: var(--space-3); }
.opt { display: grid; gap: var(--space-2); text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; border-radius: 10px; color: var(--ink); font: 700 var(--fs-ui) var(--font); cursor: pointer; }
.opt:hover:not(.is-unavailable) { background: var(--bg-3); }
.opt b { font-size: var(--fs-md); }
.opt .k { justify-self: start; font-size: var(--fs-tiny); font-weight: 900; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); }
.opt small { color: var(--ink-2); font-size: var(--fs-sm); font-weight: 600; line-height: 1.5; }
.opt .chk { color: var(--ink-3); font-family: var(--mono); }
.opt .why { color: var(--warn); font-weight: 800; }
/* 唯一的一步：邊框與右下角的動詞，讓它像按鈕（0hg） */
.opt.solo { box-shadow: inset 0 0 0 2px var(--a); }
.opt .go { justify-self: end; padding: var(--space-2) var(--space-5); border-radius: 6px; background: var(--a); color: var(--on-a); font-size: var(--fs-ui); font-weight: 900; }
.opt.solo.is-unavailable { box-shadow: none; }
.op { display: grid; gap: var(--space-4); }
.op > .btn { justify-self: start; }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.wait { margin: 0; display: flex; align-items: center; gap: var(--space-3); font-size: var(--fs-section); font-weight: 900; color: var(--ap); }
.qbadge { pointer-events: none; position: fixed; left: 50%; transform: translateX(-50%); max-width: calc(100vw - var(--space-5) * 2); bottom: calc(var(--space-5) + var(--stage-bar-h, 44px)); z-index: var(--z-toast); display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-5); background: var(--bg-term); color: var(--ink); font: 800 var(--fs-ui) var(--font); box-shadow: inset 3px 0 0 var(--ap), 4px 4px 0 var(--scrim); }
/* 0i8：「任務等待中」原本貼在左下角，蓋住左欄的狀態列，也蓋住縮小後的階段底欄（左半截的字被擋掉）：往上讓出底欄的高度（--stage-bar-h）。
   0ik ⑩：後來放右下角，桌機蓋住右欄最下面的卡片（登出的說明、輔助面的人）；改放畫面下方正中（中欄，等任務判定時中欄的行動本來就是灰的） */
/* 窄畫面（手機、平板）：沒有空地可以浮，浮著一定蓋住按鈕（戰敗的選項、委託條、帳單）。改成排在頁面最底下的一列，不疊在任何東西上；
   整頁固定高度的畫面（主畫面、子網）與浮在底部的小窗讀 --qbadge-h 讓出這一列。一行放不下就「…」，全文在提示裡 */
@media (--bp-battle-phone) {
  :global(:root:has(.qbadge)) { --qbadge-h: 36px; }
  .qbadge { position: static; transform: none; box-sizing: border-box; height: var(--qbadge-h); max-width: none; padding-block: 0; pointer-events: auto; font-size: var(--fs-sm); box-shadow: inset 3px 0 0 var(--ap); }
  .qbadge span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
</style>
