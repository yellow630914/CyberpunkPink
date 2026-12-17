<script setup lang="ts">
import { computed } from 'vue'
import { formatTime, fromMinutes } from '@engine/src'
import CourseStop from './CourseStop.vue'
import { useEngine } from '../../stores/engine'

/**
 * 角色卡的身體療程狀況（UI.md 8.1、8.5 節）：「長合中」（第 N／M 次，可以停）與「術後休養」（到什麼時候）。
 * 兩者只用在描寫，沒有數值；沒有就整塊不出現。停療程不必在療養院。
 */
/** 看的是誰（名冊上的夥伴 id）；沒寫是主角。狀態與停療程都是那個人的（引擎的 bodyworkView／stopDraft 帶 who）。 */
const props = defineProps<{ who?: string }>()
const eng = useEngine()
const view = computed(() => eng.bodywork.view(props.who))
</script>

<template>
  <div v-if="view && (view.course || view.recoveryUntil !== null)" class="bw" data-card-bodywork>
    <div v-if="view.course" class="line" data-card-growing>
      <span class="tag hot">長合中</span><small class="k">第 {{ view.course.grown }}／{{ view.course.total }} 次・下一次 {{ formatTime(fromMinutes(view.course.nextAt)) }}</small>
      <CourseStop :who="props.who" />
    </div>
    <div v-if="view.recoveryUntil !== null" class="line" data-card-recovery>
      <span class="tag warn">術後休養</span><small class="k">到 {{ formatTime(fromMinutes(view.recoveryUntil)) }}</small>
    </div>
  </div>
</template>

<style scoped>
.bw { display: grid; gap: var(--space-2); margin-top: var(--space-3); }
.line { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
</style>
