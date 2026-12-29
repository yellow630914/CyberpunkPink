<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import RewriteWish from './RewriteWish.vue'
import DesignAiGate from './DesignAiGate.vue'
import SeriesItems from './SeriesItems.vue'
import SeriesOutline from './SeriesOutline.vue'
import SeriesPlace from './SeriesPlace.vue'
import SeriesWho from './SeriesWho.vue'
import SeriesWish from './SeriesWish.vue'
import { QUEST_DESIGNER_TASK, SERIES_DESIGNER_TASK, SERIES_PLAN_KEY } from '@engine/src'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign } from '../../stores/seriesDesign'
import { STALE_NAME } from '../../lib/designView'
import { showTop } from '../../lib/revealDetail'
import { rowName, type SeriesStep } from '../../lib/seriesDraft'

/**
 * 系列設計的面板（任務設計師第二版；SD-7；UI 15.2.4；dev/adr/0141）：五步，隨時點得回前面。
 * 1 需求 → 2 人物（用世界裡的人：不叫 AI；或請 AI 起草一個新的人；SD-8）→ 3 大綱 → 4 內容 → 5 放進世界包。
 * 稿、跑 AI、存進瀏覽器都在 stores/seriesDesign.ts：關掉面板照樣跑完，重新整理接著做。這裡只排畫面。
 */
const ed = useEditor()
const s = useSeriesDesign()
const STEPS: Array<[SeriesStep, string]> = [[1, '需求'], [2, '人物'], [3, '大綱'], [4, '內容'], [5, '放進去']]
const hasPlan = computed(() => !!s.design?.plan)
/** 主要的人改過：大綱可以重寫 */
const planStale = computed(() => (s.design?.stale[SERIES_PLAN_KEY] ?? []).map(w => STALE_NAME[w]).join('、'))
const next = computed<SeriesStep | null>(() => (s.step < 5 ? (s.step + 1) as SeriesStep : null))
/** 重寫人物、重寫大綱時「想怎麼改」；寫成了、換了一步或換一份就清掉 */
const wish = ref('')
watch(() => [s.row?.id, s.step], () => { wish.value = '' })
async function rewrite(go: (sure: boolean, wish: string) => Promise<void>): Promise<void> { await go(true, wish.value); if (s.design?.outcome === 'done') wish.value = '' }
/** 換了一步從頭看起，不停在上一步捲到的地方 */
const root = ref<HTMLElement | null>(null)
watch(() => s.step, () => showTop(root.value), { flush: 'post' })
</script>

<template>
  <div ref="root" class="sd" data-series-panel-design>
    <div class="edh">
      <b class="ttl">請 AI 起草一個系列</b><span class="grow" />
      <select v-if="s.rows.length > 1" class="btn sm which" :value="s.row?.id" aria-label="哪一個系列" data-series-which @change="s.pick(($event.target as HTMLSelectElement).value)"><option v-for="r in s.rows" :key="r.id" :value="r.id">{{ rowName(r) }}</option></select>
      <button type="button" class="btn sm" data-series-new @click="s.add()">另起一個</button>
      <button type="button" class="btn sm" data-series-remove @click="s.asking = 'remove'">刪掉</button>
      <button type="button" class="btn sm" data-series-close @click="ed.seriesOpen = false">關起來</button>
    </div>
    <div v-if="s.asking === 'remove'" class="ask" role="alertdialog" aria-label="刪掉這個系列的稿" data-series-ask>
      <span>這個系列的稿會不見；已經放進世界包的不動。</span>
      <button type="button" class="btn sm pri" data-series-ask-yes @click="s.remove(s.row!.id)">刪掉</button>
      <button type="button" class="btn sm" @click="s.asking = null">留著</button>
    </div>
    <p v-if="s.note" class="blocking msg" data-series-note>{{ s.note }}</p>
    <div v-if="s.unread.length" class="blocking acts" data-series-unread>
      <span>有 {{ s.unread.length }} 份舊的系列草稿讀不懂了。</span>
      <button type="button" class="btn sm" @click="s.dropUnread()">刪掉舊的</button>
    </div>

    <ol class="steps" aria-label="步驟">
      <li v-for="[n, name] in STEPS" :key="n">
        <ReasonButton free sm class="step" :class="{ on: s.step === n }" :reason="s.stepReason(n)" :aria-current="s.step === n ? 'step' : undefined" :data-step="n" @go="s.go(n)"><small>{{ n }}</small>{{ name }}</ReasonButton>
      </li>
    </ol>

    <div v-if="s.runningHere" class="run" data-series-progress role="status"><span class="grow">{{ s.progress || '送出中…' }}</span><button type="button" class="btn sm" data-series-cancel @click="s.cancel()">取消</button></div>
    <div v-else-if="s.outcome" class="blocking" data-series-outcome>
      <p class="msg">{{ s.outcome.head }}</p>
      <details v-if="s.outcome.more.length"><summary>細節</summary><p v-for="(m, i) in s.outcome.more" :key="i" class="more">{{ m }}</p></details>
    </div>

    <fieldset class="box" :disabled="s.runningHere">
      <SeriesWish v-if="s.step === 1" />
      <template v-else-if="s.step === 2">
        <div v-if="s.asking === 'person' && s.isNew" class="ask" role="alertdialog" aria-label="重寫這個人" data-series-ask>
          <span>這個人會整個換掉，你改過的也會不見。</span>
          <RewriteWish v-model="wish" />
          <button type="button" class="btn sm pri" data-series-ask-yes @click="rewrite(s.writePerson)">重寫</button>
          <button type="button" class="btn sm" @click="s.asking = null">留著</button>
        </div>
        <SeriesWho :key="s.row!.id" />
      </template>
      <button v-else-if="hasPlan && s.personReason" type="button" class="warnline" data-series-person-warn @click="s.go(2)">{{ s.personProblems.length ? `人物有 ${s.personProblems.length} 個問題，回去看` : `${s.personReason}回去看` }}</button>
      <template v-if="s.step === 3">
        <div v-if="s.asking === 'plan'" class="ask" role="alertdialog" aria-label="重寫整份大綱" data-series-ask>
          <span>大綱會整份換掉。對得上的稿留著，對不上的收進「沒用到的稿」。</span>
          <RewriteWish v-model="wish" />
          <button type="button" class="btn sm pri" data-series-ask-yes @click="rewrite(s.writePlan)">重寫</button>
          <button type="button" class="btn sm" @click="s.asking = null">留著</button>
        </div>
        <p v-if="planStale" class="msg stale" data-series-plan-stale>建議重寫大綱：{{ planStale }}</p>
        <SeriesOutline v-if="hasPlan" :key="s.row!.id" />
      </template>
      <template v-else-if="s.step > 3 && hasPlan">
        <button v-if="s.problems.length" type="button" class="warnline" data-series-warn @click="s.go(3)">大綱有 {{ s.problems.length }} 個問題，回去看</button>
        <SeriesItems v-if="s.step === 4" :key="s.row!.id" />
        <SeriesPlace v-else :key="s.row!.id" />
      </template>
    </fieldset>

    <DesignAiGate v-if="s.step < 5" :tasks="[SERIES_DESIGNER_TASK, QUEST_DESIGNER_TASK]" :adult="s.form.adult && s.form.tags.length > 0" />
    <div class="acts foot">
      <ReasonButton v-if="s.step === 2 && s.isNew" free sm :pri="!s.person" :reason="s.busyReason ?? s.wishReason" data-series-write-person @go="s.writePerson()">{{ s.person ? '重寫人物' : '寫人物' }}</ReasonButton>
      <ReasonButton v-if="s.step === 3" free sm :pri="!hasPlan" :reason="s.busyReason ?? s.formReason" data-series-plan @go="s.writePlan()">{{ hasPlan ? '重寫大綱' : '寫大綱' }}</ReasonButton>
      <ReasonButton v-if="s.step === 4 && s.pending.length" free sm pri :reason="s.writeReason" data-series-rest @go="s.writeItems()">寫剩下的 {{ s.pending.length }} 件</ReasonButton>
      <ReasonButton v-if="s.step === 4 && s.staleKeys.length" free sm :reason="s.writeReason" data-series-stale-run @go="s.writeItems(s.staleKeys)">重寫建議的 {{ s.staleKeys.length }} 件</ReasonButton>
      <span class="grow" />
      <ReasonButton v-if="next" free sm :pri="s.step === 1 || (s.step === 2 ? !s.isNew || !!s.person : s.step === 3 ? hasPlan : !s.pending.length)" :reason="s.stepReason(next)" data-series-next @go="s.go(next)">下一步</ReasonButton>
    </div>
  </div>
</template>

<style scoped>
.sd { display: grid; gap: var(--space-4); min-width: 0; }
.edh, .acts { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.grow { flex: 1; min-width: 0; }
.which { max-width: 14rem; min-width: 0; }
.steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.step { width: 100%; height: 100%; }
.step small { margin-right: var(--space-2); opacity: .7; }
.step.on { background: var(--a); color: var(--on-a); }
.box { display: grid; gap: var(--space-3); min-width: 0; margin: 0; padding: 0; border: 0; }
.ask, .run { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3); background: var(--bg-3); font-size: var(--fs-sm); }
.ask { box-shadow: inset 3px 0 0 var(--warn); }
.run { box-shadow: inset 3px 0 0 var(--a); }
.msg { margin: 0; }
.more { margin: var(--space-1) 0 0; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.stale { color: var(--warn); font-size: var(--fs-sm); }
.warnline { justify-self: start; background: none; border: 0; padding: 0; color: var(--warn); font: 600 var(--fs-sm) var(--font); text-decoration: underline; cursor: pointer; text-align: left; }
@media (--bp-phone) { .step { padding-inline: var(--space-1); } .step small { margin-right: var(--space-1); } .ttl { flex-basis: 100%; } .edh .grow { display: none; } .which { flex: 1 1 0; } }
</style>
