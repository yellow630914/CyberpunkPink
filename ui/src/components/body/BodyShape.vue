<script setup lang="ts">
import { computed } from 'vue'
import { BODY_FIELD_LABELS, BODY_PARTS } from '@engine/src'
import Hint from '../Hint.vue'
import { SHAPE_UNSET } from '../../lib/bodyView'
import { useEngine } from '../../stores/engine'

/**
 * 身體分頁的「體態」（UI.md 8.2、8.5 節）：十四格現在的值（沒存的照預設）；療程進行中，有在長的格子旁標「長合中 第 N／M 次」。
 * 值與次數都是引擎的（bodyOf、療程的紀錄）；這裡只排。
 */
const eng = useEngine()
const view = computed(() => eng.bodywork.view())
const cells = computed(() => new Map((eng.bodywork.running()?.cells ?? []).map((c) => [c.field, c.steps])))
const grown = computed(() => view.value?.course?.grown ?? 0)
</script>

<template>
  <details v-if="view" class="panel cut pad shape" :open="cells.size > 0" data-body-shape>
    <summary class="h">體態<small class="k">　身體十四格</small><Hint title="體態">顯示身體十四格現在的樣子，沒改過的照預設。做身體療程會一格一格改變；要做療程，請到蜜腺療養院申請。</Hint></summary>
    <div class="grid">
      <div v-for="g in BODY_PARTS" :key="g.part" class="grp">
        <b class="k">{{ g.part }}</b>
        <div v-for="f in g.fields" :key="f" class="kv" :data-shape-field="f">
          <span>{{ BODY_FIELD_LABELS[f] }}</span>
          <b>{{ eng.bodywork.current(f) ?? SHAPE_UNSET }}<small v-if="cells.has(f)" class="grow" :data-grow="f"> 長合中 第 {{ Math.min(grown, cells.get(f)!) }}／{{ cells.get(f) }} 次</small></b>
        </div>
      </div>
    </div>
  </details>
</template>

<style scoped>
.shape > summary { cursor: pointer; margin: 0; }
.shape[open] > summary { margin-bottom: var(--space-3); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--space-3) var(--space-5); }
.grp { display: grid; gap: var(--space-1); align-content: start; }
.grow { color: var(--a); margin-left: var(--space-2); font-size: var(--fs-fine); }
</style>
