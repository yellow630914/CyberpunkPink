<script setup lang="ts">
import { computed } from 'vue'
import { formatTime, fromMinutes } from '@engine/src'
import Hint from '../Hint.vue'
import CourseStop from './CourseStop.vue'
import { useEngine } from '../../stores/engine'

/**
 * 進行中的療程（UI.md 8.5 節）：每一格開始時的值、現在的值、目標值；已經長了幾次、共幾次；下一次與全部結束的時刻。
 * 時刻是引擎給的遊戲總分鐘，這裡只轉成「第 N 天 hh:mm」。共幾次是引擎給的 total。
 */
const props = defineProps<{ who?: string }>()
const eng = useEngine()
const view = computed(() => eng.bodywork.view(props.who)?.course ?? null)
const steps = computed(() => new Map((eng.bodywork.running(props.who)?.cells ?? []).map((c) => [c.field, c.steps])))
</script>

<template>
  <section v-if="view" class="panel cut pad stack" data-progress>
    <p class="h">療程進行中<Hint title="身體療程">一次付清，沒有分期。每隔幾天，每一格長一級，長完為止；中途可以停止，不退錢，已經長的部分會留著。停止療程不必回療養院。</Hint></p>
    <div v-for="c in view.cells" :key="c.field" class="cell" :data-progress-cell="c.field" :data-now="c.now ?? ''">
      <b>{{ c.label }}</b>
      <span class="path"><span class="tag">{{ c.from ?? '（沒存）' }}</span> → <span class="tag now">{{ c.now ?? '（沒存）' }}</span> → <span class="tag to">{{ c.to }}</span></span>
      <small class="k">{{ Math.min(view.grown, steps.get(c.field) ?? 0) }}／{{ steps.get(c.field) ?? 0 }} 級</small>
    </div>
    <div class="kv" data-grown><span>進度</span><b>已長 {{ view.grown }} 次／共 {{ view.total }} 次</b></div>
    <div class="kv" data-next><span>下一次</span><b>{{ formatTime(fromMinutes(view.nextAt)) }}</b></div>
    <div class="kv" data-end><span>全部結束</span><b>{{ formatTime(fromMinutes(view.endsAt)) }}</b></div>
    <CourseStop :who="who" />
  </section>
</template>

<style scoped>
.cell { display: grid; grid-template-columns: minmax(0, 8em) minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.path { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.tag.now { color: var(--ram); }
.tag.to { color: var(--a); }
@media (max-width: 480px) { .cell { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); } }
</style>
