<script setup lang="ts">
import { computed } from 'vue'
import LogLiveText from '../LogLiveText.vue'
import { useEngine } from '../../stores/engine'
import { signed } from '../../lib/scene/sceneView'
import type { Debrief } from '../../lib/scene/sceneView'

/**
 * 成人場景結束之後的戰報卡（UI.md 第 10 節）：評價、每個對象各一列（契合、評價、親密度的變化；單人只有節奏）、體悟、沉溺、橋參數、傾向、性經歷的變化、餘韻，和引擎結算的那一份報告一樣（引擎的 results 與 changes 照列）。
 * AI 開著時多一段整場的正文（成人路由）；成人的報告卡預設展開，設定的「折疊成人內容」打開時才收起來。
 */
const props = defineProps<{ debrief: Debrief; fold: boolean; leaveText: string }>()
defineEmits<{ (e: 'leave'): void }>()
/**
 * 整場的文字在背景寫（M7-live-text-ui-2）：結算先出來，文字之後才到。寫作中的字、停止、重寫、思考用同一個 LogLiveText，
 * 寫到的字換掉「整場的文字」那一塊；沒有文字的那句只在真的沒有、也不是正在寫或沒寫成的時候才寫。
 */
const e = useEngine()
const live = computed(() => e.liveOf(props.debrief.report))
const missing = computed(() => !live.value && e.textMissing(props.debrief.report))
const showSaved = computed(() => props.debrief.text.length > 0 && !(live.value && live.value.text !== ''))
</script>

<template>
  <div class="gate" role="dialog" aria-modal="true" aria-label="成人場景的戰報" data-report>
    <div class="box panel cut pad">
      <h3>這一場結束了：{{ debrief.reasonName }}</h3>
      <div v-if="debrief.solo && debrief.pace !== null" class="kv"><span>節奏</span><b data-report-pace>{{ debrief.pace }}・{{ debrief.rating || '—' }}</b></div>
      <div v-else-if="debrief.fit !== null" class="kv"><span>契合</span><b data-report-fit>{{ debrief.fit }}・{{ debrief.rating }}</b></div>
      <ul v-if="debrief.rows.length > 0" class="rows" data-report-rows>
        <li v-for="r in debrief.rows" :key="r.id" :data-row="r.id"><b>{{ r.name }}</b><span class="mono">契合 {{ r.fit }}・{{ r.rating }}</span><span v-if="r.affinity !== null" class="mono" data-row-affinity>親密度 {{ signed(r.affinity) }}</span></li>
      </ul>
      <div v-if="debrief.insight !== null" class="kv"><span>體悟</span><b data-report-insight>+{{ debrief.insight }}</b></div>
      <ul class="res" data-report-results><li v-for="(r, i) in debrief.results" :key="i">{{ r }}</li></ul>
      <div v-if="debrief.changes.length" class="chg" data-report-changes>
        <span v-for="(c, i) in debrief.changes" :key="i" class="tag" :class="c.kind">{{ c.text }}</span>
      </div>
      <p v-for="(n, i) in debrief.notices" :key="'n' + i" class="t-fine">{{ n }}</p>
      <details v-if="showSaved" class="prose" :open="!fold" data-report-text data-no-convert>
        <summary>整場的文字</summary>
        <p v-for="(p, i) in debrief.text" :key="i">{{ p }}</p>
      </details>
      <LogLiveText :report-id="debrief.report" :thinking="debrief.thinking" show-text live-only data-report-live />
      <p v-if="debrief.text.length === 0 && !live && !missing" class="t-fine">沒有整場的文字：AI 關著時，只有上面的結算。</p>
      <div class="go"><button type="button" class="btn sm pri" data-leave @click="$emit('leave')">{{ leaveText }}</button></div>
    </div>
  </div>
</template>

<style scoped>
.gate { position: fixed; inset: 0; background: #000a; display: grid; place-items: center; z-index: var(--z-sheet); padding: var(--space-4); overflow-y: auto; }
.box { width: min(520px, 100%); display: grid; gap: var(--space-2); background: var(--bg-1); max-height: 100%; overflow-y: auto; }
h3 { margin: 0; }
.res { margin: 0; padding-left: 1.2em; display: grid; gap: var(--space-2); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.chg { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.rows { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--space-2); }
.rows li { display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); }
.prose p { margin: var(--space-2) 0; color: var(--ink-2); line-height: var(--lh-prose, 1.8); }
.prose summary { cursor: pointer; font-weight: 800; }
</style>
