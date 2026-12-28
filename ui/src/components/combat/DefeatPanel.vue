<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import HoldButton from './HoldButton.vue'
import EventBody from '../EventBody.vue'
import LogLiveText from '../LogLiveText.vue'
import SceneGate from './SceneGate.vue'
import DirectionField from '../scene/DirectionField.vue'
import { DEFEAT_NAME, TIER_HINT, TIER_NAME, asking, choiceGroups, commissionKept, consequences, defeatStory, defeatStoryId, glossaryFor } from '../../lib/afterBattleView'
import { defeatNetRows } from '../../lib/netView'
import { useEngine } from '../../stores/engine'

/**
 * 戰敗事件（UI.md 4.1 節；COMBAT_SYSTEM 8.3、8.4 節；dev/work/M2-ui-battle-after.md）：全隊倒下或投降時取代戰鬥畫面。
 * 抬頭（在哪裡、誰贏了、哪一件事件）、開頭的敘事（橘色左線）；引擎先問要不要看時兩個按鈕；事件演的時候用事件視窗的內容嵌在面板裡；
 * 事件做完之後才亮「接受結果」（灰的時候寫引擎的原因）；「重來這場戰鬥」「回到這個階段開始時」一直在（要長按：一碰就丟掉這一場）；
 * 別的功能多給的選項（被贖回）照引擎回的列出來（名字、說明、選不了的原因）。後果兩格全是引擎 defeatView 的欄位。
 * 這裡不算接受之後會怎樣、不判斷能不能做：一切讀 store 的 defeatFlow。
 * 事件結束或選項選完要離開、重來、回到階段時，發 leave、retry、stage 給戰鬥畫面（它管紀錄與換頁）。
 */
defineProps<{ /** 戰鬥畫面回報的原因（重來、回到階段被擋下時） */ note?: string }>()
const emit = defineEmits<{ (e: 'leave'): void; (e: 'retry'): void; (e: 'stage'): void }>()
const engine = useEngine()
const hint = ref('')

const v = computed(() => engine.defeatFlow.view())
const groups = computed(() => (v.value ? choiceGroups(v.value) : null))
const story = computed(() => defeatStory(engine.state.reports))
/** 開頭敘事那一份報告的即時正文（M7-live-text-ui-2）：有字就換掉摘要，停止、重寫、思考在它底下 */
const storyId = computed(() => defeatStoryId(engine.state.reports))
const storyLive = computed(() => !!storyId.value && !!engine.liveOf(storyId.value)?.text)
const glossary = computed(() => (cons.value ? glossaryFor(cons.value.now.lines, engine.contract.conditionText) : []))
/** 這一件委託失敗會扣多少街頭信譽（引擎的規則值）；任務線的委託不是中間人的工作，不扣，沒有這一行 */
const repLoss = computed(() => (engine.fixer.jobs().some((j) => j.commission.id === engine.defeatFlow.commission()?.id) ? engine.fixer.repFailed() : 0))
const cons = computed(() => (v.value ? consequences(v.value, engine.defeatFlow.commission(), repLoss.value, engine.defeatFlow.quest()) : null))
const keptNote = computed(() => (v.value ? commissionKept(v.value, engine.defeatFlow.commission()) : null))
const place = computed(() => engine.battlePlace())
/** 內海的戰敗多顯示被定位、被扣線（引擎的 defeatView；現實是空的） */
const netRows = computed(() => (v.value ? defeatNetRows(v.value) : []))
/** 誰得勝：沒有勢力（faction 是 'none' 或空）就不寫這一格，不露程式字（0in） */
const winner = computed(() => {
  const f = engine.defeat?.faction
  if (!f || f === 'none') return ''
  return engine.contentName('faction', f) ?? ''
})
const accept = computed(() => groups.value?.final.find((c) => c.id === 'accept'))
const retryBtn = computed(() => groups.value?.final.find((c) => c.id === 'retry'))
const stageBtn = computed(() => groups.value?.final.find((c) => c.id === 'stage'))
/** 事件的內容（演的時候與演完的結果）要不要放：不演（只列結果）時不放 */
const showEvent = computed(() => !!v.value && !v.value.skipped && v.value.step !== 'ask')
const showStory = computed(() => !!story.value && v.value?.step !== 'playing')

onMounted(() => engine.hostEvent(true))
onBeforeUnmount(() => engine.hostEvent(false))

function say(why: string | null): boolean { hint.value = why ?? ''; return why === null }
const watchIt = (): void => void say(engine.defeatFlow.watch())
const skipIt = (): void => void say(engine.defeatFlow.skip())
function choose(id: string): void { if (say(engine.defeatFlow.choose(id))) emit('leave') }
function acceptIt(): void { if (say(engine.defeatFlow.accept())) emit('leave') }
</script>

<template>
  <section v-if="v && groups && cons" class="panel cut bt-end lose da" data-defeat :data-step="v.step">
    <header class="da-head">
      <h3>{{ DEFEAT_NAME[v.outcome] ?? v.outcome }}</h3>
      <span v-if="place" class="tag" data-defeat-place>{{ place }}</span>
      <span v-if="winner" class="tag" data-defeat-winner>{{ winner }}得勝</span>
      <span class="tag hot" data-defeat-event>{{ v.event.name }}</span>
      <span v-if="v.event.tier" class="tag" data-defeat-tier :title="TIER_HINT[v.event.tier]">{{ TIER_NAME[v.event.tier] ?? v.event.tier }}</span>
      <span v-if="v.event.adult" class="tag warn">成人向</span>
    </header>
    <p v-if="v.event.tier && v.event.tier !== 'generic' && TIER_HINT[v.event.tier]" class="t-fine tier-note" data-defeat-tier-hint>這一版戰敗事件是「{{ TIER_NAME[v.event.tier] ?? v.event.tier }}」：{{ TIER_HINT[v.event.tier] }}</p>

    <div class="da-main">
      <div class="da-left">
        <p v-if="keptNote" class="kept" role="status" data-defeat-kept>{{ keptNote }}</p>
        <p v-if="showStory && !storyLive" class="story" data-defeat-story data-no-convert>{{ story }}</p>
        <LogLiveText v-if="storyId && v?.step !== 'playing'" :report-id="storyId" show-text live-only class="story" data-defeat-live />

        <section v-if="asking(v)" class="da-ask" data-defeat-ask>
          <b class="h">戰敗事件</b>
          <div class="bt-btns">
            <ReasonButton v-for="c in groups.ask" :key="c.id" :reason="c.why" :pri="c.id === 'watch'" :data-defeat-choice="c.id" @go="c.id === 'watch' ? watchIt() : skipIt()">{{ c.name }}</ReasonButton>
          </div>
          <p v-for="c in groups.ask.filter((x) => x.why)" :key="c.id" class="t-fine why" :data-why="c.id">{{ c.name }}：{{ c.why }}</p>
        </section>

        <DirectionField v-model="engine.defeatFlow.direction" :live="engine.scene.route() !== 'pure'" label="想怎麼發生（選填）" hint="寫給 AI 的寫法指令：照它寫戰敗事件的經過與文風。它不會改變結果與任何數字；事件每走一步，這一格寫的字就跟著送一次。" data-defeat-direction />

        <section v-if="showEvent" class="da-event" data-defeat-event-body>
          <EventBody v-model:result="engine.defeatFlow.result" />
        </section>
        <SceneGate />

        <section v-if="groups.extra.length" class="da-extra" data-defeat-extra>
          <b class="h">其他出路</b>
          <div class="extras">
            <div v-for="c in groups.extra" :key="c.id" class="extra" :class="{ 'is-unavailable': !c.can }" :data-defeat-option="c.id">
              <b>{{ c.name }}</b>
              <small v-if="c.desc">{{ c.desc }}</small>
              <small v-if="c.why" class="why" data-defeat-option-why>{{ c.why }}</small>
              <ReasonButton sm :reason="c.why" @go="choose(c.id)">{{ c.name }}</ReasonButton>
            </div>
          </div>
        </section>
      </div>

      <div class="da-right" data-defeat-consequences>
        <section class="cell" data-cell="now">
          <b class="h">{{ cons.now.title }}</b>
          <dl class="rows"><template v-for="r in [...cons.now.rows, ...netRows]" :key="r.k + r.v"><dt>{{ r.k }}</dt><dd :class="r.tone">{{ r.v }}</dd></template></dl>
          <small v-if="cons.now.note" class="t-fine" data-defeat-phase-note>{{ cons.now.note }}</small>
          <template v-if="cons.now.lines.length">
            <small class="t-fine" data-defeat-lines-title>{{ cons.now.linesTitle }}</small>
            <ul class="lines" data-defeat-lines><li v-for="(l, i) in cons.now.lines" :key="i">{{ l }}</li></ul>
            <dl v-if="glossary.length" class="gloss" data-defeat-glossary><template v-for="g in glossary" :key="g.term"><dt>{{ g.term }}</dt><dd>{{ g.text }}</dd></template></dl>
          </template>
        </section>
        <section class="cell" data-cell="kept">
          <b class="h">{{ cons.kept.title }}</b>
          <dl class="rows"><template v-for="r in cons.kept.rows" :key="r.k"><dt>{{ r.k }}</dt><dd :class="r.tone">{{ r.v }}</dd></template></dl>
        </section>
      </div>
    </div>

    <div class="da-final" :class="{ stick: accept && !accept.why }" data-defeat-final>
      <div class="bt-btns">
        <ReasonButton pri :reason="accept?.why" data-defeat-accept @go="acceptIt">{{ accept?.name ?? '接受結果' }}</ReasonButton>
        <HoldButton v-if="retryBtn" data-defeat-retry @fire="emit('retry')" @hint="(t) => (hint = t)">{{ retryBtn.name }}</HoldButton>
        <HoldButton v-if="stageBtn" data-defeat-stage @fire="emit('stage')" @hint="(t) => (hint = t)">{{ stageBtn.name }}</HoldButton>
      </div>
      <p v-if="accept?.why" class="t-fine why" data-accept-why>{{ accept.why }}</p>
      <div class="bt-hint" aria-live="polite" data-defeat-hint>{{ hint || note }}</div>
    </div>
  </section>
</template>

<style scoped>
.da { min-width: 0; }
.da-head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.da-main { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: var(--space-5); align-items: start; }
.da-left, .da-right { display: grid; gap: var(--space-4); min-width: 0; }
.kept { margin: 0; font-weight: 700; padding: var(--space-3) var(--space-4); border-left: 3px solid var(--ok); background: var(--bg-1); color: var(--ok); overflow-wrap: anywhere; }
.story { margin: 0; white-space: pre-wrap; padding: var(--space-3) var(--space-4); border-left: 3px solid var(--warn); background: var(--bg-1); }
.da-ask, .da-extra { display: grid; gap: var(--space-3); }
.da-event { padding: var(--space-4); background: var(--bg-1); box-shadow: inset 3px 0 0 var(--warn); min-width: 0; }
.h { font-size: var(--fs-label); color: var(--ink-3); letter-spacing: 1px; }
.why { color: var(--warn); margin: 0; overflow-wrap: anywhere; }
.extras { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: var(--space-3); }
.extra { display: grid; gap: var(--space-2); padding: var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--line-2); min-width: 0; align-content: start; justify-items: start; }
.extra small { color: var(--ink-3); overflow-wrap: anywhere; }
.extra small.why { color: var(--warn); font-weight: 700; }
.cell { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-2); min-width: 0; }
.rows { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: var(--space-2) var(--space-4); margin: 0; }
.rows dt { color: var(--ink-3); font-size: var(--fs-sm); }
.rows dd { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
.rows dd.bad { color: var(--hp); }
.rows dd.ok { color: var(--ok); }
.tier-note { margin: var(--space-2) 0 0; }
.gloss { margin: var(--space-3) 0 0; display: grid; gap: var(--space-1); font-size: var(--fs-fine); color: var(--ink-3); }
.gloss dt { font-weight: 800; color: var(--ink-2); }
.gloss dd { margin: 0 0 var(--space-2); }
.lines { margin: 0; padding-left: 1.4em; display: grid; gap: var(--space-2); font-size: var(--fs-sm); }
.da-final { display: grid; gap: var(--space-2); }
/* 手機：面板直向排；事件演完、可以接受結果時三選一固定在底部。還在選的時候不固定，不蓋住事件的選項（fix-v016 S7 續） */
@media (--bp-battle-phone) {
  .da-main { grid-template-columns: minmax(0, 1fr); gap: var(--space-4); }
  .da-final.stick { position: sticky; bottom: 0; z-index: 2; }
  .da-final { padding: var(--space-3) 0; background: var(--bg); box-shadow: 0 -2px 0 var(--line); }
  .da-final .bt-btns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .da-final .btn { min-height: 44px; padding-inline: var(--space-2); font-size: var(--fs-xs); white-space: normal; line-height: 1.25; }
}
</style>
