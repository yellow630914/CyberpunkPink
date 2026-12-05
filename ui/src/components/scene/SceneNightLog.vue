<script setup lang="ts">
import { computed, ref } from 'vue'
import type { NightBeat, NightKind } from '../../lib/scene/nightBeats'
import { NIGHT_KIND_NAME } from '../../lib/scene/nightBeats'

/**
 * 夜課技能的紀錄（成人場景右欄）：被動起了作用、反應用上、主動、道具、姿態、反應的開關、體位每回合的加減。
 * 字是引擎寫在拍子裡的，這裡只照類別分標籤、可以篩；新的在上面。沒有任何一筆時整塊不出現。
 */
const props = defineProps<{ beats: NightBeat[] }>()
const filter = ref<NightKind | ''>('')
const kinds = computed(() => [...new Set(props.beats.map((b) => b.kind))])
const shown = computed(() => [...props.beats].filter((b) => !filter.value || b.kind === filter.value).reverse())
</script>

<template>
  <section v-if="beats.length" class="panel cut pad night" data-night-log>
    <p class="h">夜課的功夫</p>
    <div class="flt" role="group" aria-label="篩選" data-night-filter>
      <button type="button" class="btn sm" :class="{ pri: !filter }" @click="filter = ''">全部</button>
      <button v-for="k in kinds" :key="k" type="button" class="btn sm" :class="{ pri: filter === k }" :data-night-kind="k" @click="filter = filter === k ? '' : k">{{ NIGHT_KIND_NAME[k] }}</button>
    </div>
    <p v-for="b in shown" :key="b.id" class="ln" :data-night-beat="b.kind"><span class="tag">{{ NIGHT_KIND_NAME[b.kind] }}</span>{{ b.text }}</p>
  </section>
</template>

<style scoped>
.night { display: grid; gap: var(--space-2); min-width: 0; }
.flt { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.ln { margin: 0; padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); font-size: var(--fs-sm); line-height: 1.7; overflow-wrap: anywhere; }
.ln .tag { margin-right: var(--space-2); font-size: var(--fs-tiny); }
</style>
