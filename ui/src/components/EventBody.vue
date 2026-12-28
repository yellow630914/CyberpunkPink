<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Report } from '@engine/src'
import ScanDialog from '../dialogs/ScanDialog.vue'
import LogLiveText from './LogLiveText.vue'
import { useReportText } from '../lib/useReportText'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import type { EngineLogEntry } from '../lib/engineView'
import { POOL_NAME, rollMargin } from '../lib/lifeView'
import type { EventView } from '@engine/src/features/director'
import { withAdultMark } from '../lib/adultMark'

/**
 * 事件視窗的內容（UI.md 3.1 節；EVENTS 3.6 節）：正文、登場的人、選項（選不了的灰掉並寫引擎的原因；有檢定的寫基本功、難度、成功率、誰擲）、
 * 永遠有一個「我要做別的」的輸入框、選完的擲骰與結果。EventDialog 把它放進對話框；戰敗與戰鬥之後的面板把它嵌在自己裡面
 * （M2-ui-battle-after：戰敗事件、俘虜的處置）。選項、檢定、成功率、原因全部是引擎的（eventView、scanView），這裡只畫。
 * 判定中（M7-live-text-ui-2）選項與「做別的」灰掉，原因是引擎的 judgeWhy；AI 在背景寫的正文（事件開頭、選完的結果）在這裡串流顯示，
 * 同一個 LogLiveText（停止、重寫、思考），寫到的字換掉摘要。
 * result 由外面持有（對話框要靠它決定開不開）；沒有事件而有結果時，按「好」發 dismiss。
 */
const result = defineModel<EngineLogEntry | null>('result', { default: null })
const emit = defineEmits<{ (e: 'dismiss'): void }>()
const e = useEngine()
const ui = useUi()
const view = computed(() => e.event.view())
const scan = computed(() => e.event.scan())
const freeText = ref('')
/** 開頭的正文：AI 寫了（event.open 那一份有 narration.text）就顯示它取代模板的開頭，沒有就顯示引擎的 text；字原樣顯示（M7-ai-wiring-a） */
const openId = computed(() => e.event.openReport())
const openLive = computed(() => (openId.value ? e.liveOf(openId.value) : null))
const bodyText = computed(() => (openLive.value && openLive.value.text !== '' ? openLive.value.text : null) ?? e.event.openText() ?? view.value?.text ?? '')
/** 開頭是 AI 寫的才不經介面轉字；模板的開頭是遊戲內容，簡體介面照轉（0kx-C） */
const bodyIsAi = computed(() => (openLive.value !== null && openLive.value.text !== '') || e.event.openText() !== null)
/** 結果卡那一份報告有即時正文且已經有字：用它換掉摘要 */
// 0kz：結果卡是選完那一刻做的快照（prose 是當時的摘要）；字寫完存進報告後讀存好的那一份，不退回快照的摘要
const resultHasLive = useReportText(() => result.value?.id).has
const why = computed(() => e.judgeWhy)

/** 這一步提交的報告裡的事件那一份（擲骰與結果）轉成要顯示的卡 */
function cardOf(reports: Report[] | undefined): EngineLogEntry | null {
  const r = reports?.find(x => x.action?.startsWith('event.')) ?? reports?.[0]
  return r ? e.logEntry(r) : null
}
async function choose(id: string) {
  const r = await e.event.choose(id)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在選不了這個。', 'warn'); return }
  const card = cardOf(r.reports)
  result.value = card
  // 視窗在選完那一刻可能已經卸載（事件收掉了、結果還沒寫上）：同時交給 ui，讓事件視窗接回去；嵌在戰敗與戰鬥之後面板裡的不用。
  // 這裡要用 card 不能讀 result.value：v-model 由外面持有時，讀回來的還是舊值（0ju-B：0js-B 寫成 result.value，永遠是 null，結果小窗沒開）
  if (e.eventInline === 0) ui.eventResult = card
}
async function freeAction() {
  if (why.value) { warn(why.value); return }
  const text = freeText.value.trim()
  if (!text) { ui.toast('先寫下想做什麼。事件要回應才會結束（這個視窗沒有關閉鈕）：選一個選項，或寫下你要做的別的事。', 'warn'); return }
  // 0kg：以前只有 refused 會說話；busy（上一條鏈還在跑）、paused（判定停在半路）、cancelled，以及引擎丟錯，都是靜靜地什麼也沒發生，玩家以為按鈕壞了。
  // 沒做成就留著寫好的字，說出原因；做成了事件卻還開著，也說一聲
  let r: Awaited<ReturnType<typeof e.event.free>>
  try { r = await e.event.free(text) } catch (err) { ui.toast(`這一步沒做成：${err instanceof Error ? err.message : String(err)}`, 'warn'); return }
  const note = FREE_NOT_DONE[r.status as string]
  if (r.status === 'refused' || r.status === 'busy') { ui.toast(r.reason ?? note ?? '現在做不了這件事。', 'warn'); return }
  if (note) { ui.toast(note, 'warn'); return }
  freeText.value = ''
  if (e.event.view() !== null) ui.toast('你寫的做完了，但這件事還沒結束：選一個選項，或換個寫法再試一次。', 'warn')
}
/** 「我要做別的」沒做成時的說明（引擎沒給原因的狀態；0kg） */
const FREE_NOT_DONE: Record<string, string> = {
  paused: '這一步停在半路沒跑完（寫的字還留著）：用畫面上的「重試」或「改用規則」接著做。',
  cancelled: '這一步被取消了，事件還開著：再寫一次，或選一個選項。',
  idle: '這一步沒有開始，事件還開著：再按一次。',
  running: '上一條任務鏈還在跑，等它跑完再試。',
}
function ok() { result.value = null; ui.eventResult = null; emit('dismiss') }
const warn = (why: string) => ui.toast(why, 'warn')
/** 選項會扣的錢（引擎 eventView 的 pay）：要付得起才選得了的寫「付 …」；直接扣的（loss）寫「現金晶片 −30」；金額看結果的寫範圍「30～80」 */
const payText = (pay: NonNullable<EventView['options'][number]['pay']>): string => pay.map((p) => `${p.loss ? '' : '付 '}${POOL_NAME[p.wallet]} ${p.loss ? '−' : ''}${p.amount.toLocaleString('en-US')}${p.up_to === undefined ? '' : `～${p.up_to.toLocaleString('en-US')}`}`).join('、').replace(/、付 /g, '、')
</script>

<template>
  <div class="ev-body" data-event-body>
    <section v-if="result" class="result" aria-live="polite" data-result>
      <p class="h">{{ view ? '剛才' : '結果' }}</p>
      <template v-if="!resultHasLive"><p v-for="(p, i) in result.prose" :key="i" class="prose" :data-no-convert="result.hasText ? '' : undefined" data-result-prose>{{ p }}</p></template>
      <LogLiveText :report-id="result.id" :thinking="result.thinking" show-text />
      <!-- 正文換掉摘要之後，引擎的結算句（感載、狀態、生命這些沒有變更列的）用小字留在下面（長局 L9） -->
      <p v-if="(resultHasLive || result.hasText) && result.summary" class="t-fine sum" data-result-summary>{{ result.summary }}</p>
      <div v-if="result.roll" class="roll" data-roll>
        <span class="mono">{{ result.roll.skill }} 1d20({{ result.roll.die }}){{ result.roll.mod >= 0 ? '+' : '' }}{{ result.roll.mod }} 對 DC{{ result.roll.dc }} → {{ result.roll.result }}（{{ rollMargin(result.roll) }}）<template v-if="result.roll.hurt">・{{ result.roll.hurt.join('、') }}</template></span>
      </div>
      <ul v-if="result.changes.length" class="chg"><li v-for="(c, i) in result.changes" :key="i" :class="c.kind">{{ c.text }}</li></ul>
      <!-- 引擎「整筆拿掉並提醒」的那幾則（報告的 clamps；0iz-A：例如事件開不出委託時寫為什麼），原樣畫 -->
      <p v-for="(n, i) in result.notices" :key="`n${i}`" class="note" data-result-notice>{{ n }}</p>
      <button v-if="!view" type="button" class="btn pri" data-result-ok @click="ok">好</button>
    </section>

    <template v-if="view">
      <ScanDialog v-if="scan" :view="scan" :busy="!!why" @choose="choose" @locked="warn" />
      <template v-else>
        <div v-if="view.cast.length" class="cast" role="group" :data-cast="view.cast.length" aria-label="登場的人"><span v-for="c in view.cast" :key="c.role" class="tag" :data-cast-role="c.role">{{ c.name }}</span></div>
        <p v-for="(p, i) in bodyText.split('\n')" :key="i" class="prose" data-text :data-no-convert="bodyIsAi ? '' : undefined">{{ p }}</p>
        <LogLiveText v-if="openId" :report-id="openId" />
        <div class="opts" role="group" aria-label="選項">
          <button v-for="o in view.options" :key="o.id" type="button" class="opt" :class="{ 'is-unavailable': !!(why || o.locked) }" :aria-disabled="why || o.locked ? 'true' : undefined" :title="why ?? o.locked ?? undefined" :data-opt="o.id" @click="why ? warn(why) : o.locked ? warn(o.locked) : choose(o.id)">
            <span class="ot" :data-adult="o.scene ? '' : undefined">{{ withAdultMark(o.text, o.scene) }}</span>
            <small v-if="o.check" class="chk">{{ o.check.skill_name }}（{{ o.check.attr_name }}）對 DC {{ o.check.dc }}・成功率 {{ o.check.chance }}%・{{ o.check.roller_name }}擲<template v-if="o.check.assist">・隊友協力 +2</template></small>
            <small v-if="o.pay" class="chk" data-opt-pay>{{ payText(o.pay) }}</small>
            <small v-if="o.locked" class="why">{{ o.locked }}</small>
          </button>
        </div>
      </template>
      <form class="free" @submit.prevent="freeAction">
        <label class="sr-only" for="ev-free">我要做別的</label>
        <input id="ev-free" v-model="freeText" placeholder="我要做別的：寫下你想做什麼……" autocomplete="off" :disabled="!!why" :title="why ?? undefined">
        <button type="submit" class="btn sm" :class="{ 'is-unavailable': !!why }" :aria-disabled="why ? 'true' : undefined" :title="why ?? undefined" data-ev-free>做別的</button>
        <small v-if="why" class="t-fine" role="status" data-judge-why>{{ why }}</small>
      </form>
    </template>
  </div>
</template>

<style scoped>
.ev-body { min-width: 0; }
.cast { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-3); min-width: 0; }
/* 登場角色最多 4 位（M7-engine-A）：窄螢幕一個一個往下排，長名字在標籤裡換行，不撐破視窗 */
.cast .tag { max-width: 100%; overflow-wrap: anywhere; white-space: normal; }
.prose { margin: 0 0 var(--space-3); line-height: var(--lh-prose); overflow-wrap: anywhere; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: var(--space-3); margin: var(--space-4) 0; }
.opt { display: grid; gap: var(--space-1); text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); cursor: pointer; font: inherit; min-width: 0; box-shadow: inset 3px 0 0 var(--line-2); }
.opt:hover { background: var(--bg-3); }
.opt .ot { overflow-wrap: anywhere; font-weight: 700; }
.opt small { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.opt .why { color: var(--warn); font-weight: 700; }
.free { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); min-width: 0; }
.free input { flex: 1; min-width: 0; background: transparent; border: 0; color: var(--ink); font: 500 var(--fs-md) var(--font); outline: none; }
.free input::placeholder { color: var(--ink-3); }
.sum { margin: 0 0 var(--space-3); color: var(--ink-3); overflow-wrap: anywhere; }
.result { margin-bottom: var(--space-4); padding: var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--a); min-width: 0; }
.roll { border-left: 3px solid var(--a); padding-left: var(--space-3); margin: var(--space-3) 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.chg { list-style: none; margin: 0 0 var(--space-3); padding: 0; display: flex; gap: var(--space-3); flex-wrap: wrap; font-size: var(--fs-sm); font-weight: 800; }
.chg .plus { color: var(--ok); } .chg .minus { color: var(--warn); }
.result .note { margin: 0 0 var(--space-3); font-size: var(--fs-fine); font-weight: 700; color: var(--ink-3); overflow-wrap: anywhere; }
/* 手機：選項直向排、不超出畫面 */
@media (max-width: 720px) {
  .opts { grid-template-columns: minmax(0, 1fr); }
  .free { flex-wrap: wrap; }
  .free input { flex-basis: 100%; }
}
</style>
