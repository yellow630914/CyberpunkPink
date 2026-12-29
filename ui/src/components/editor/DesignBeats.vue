<script setup lang="ts">
import type { DesignerBeat, DesignerOutline } from '@engine/src'
import { BEAT_KIND_NAME as KIND_NAMES, timesLine } from '../../lib/designView'
import TimeChips from './TimeChips.vue'

/** 任務大綱的每一點（QD-5、SD-7）：標題、種類、說明、限哪些時段，接在好幾點後面的選全部或任一，上移下移、刪掉。改了就交回一份新的大綱；後面的稿怎麼標是引擎的（editOutline）。 */
const props = defineProps<{ outline: DesignerOutline }>()
const emit = defineEmits<{ (e: 'change', v: DesignerOutline): void }>()
const BEAT_KINDS = Object.keys(KIND_NAMES)

function change(fn: (beats: DesignerBeat[]) => void): void {
  const o = JSON.parse(JSON.stringify(props.outline)) as DesignerOutline
  fn(o.beats)
  emit('change', o)
}
const setBeat = (i: number, key: 'title' | 'kind' | 'gist', v: string): void => change(b => { (b[i] as unknown as Record<string, string>)[key] = v })
const titles = (keys: readonly string[]): string => keys.map(k => `「${props.outline.beats.find(b => b.key === k)?.title || k}」`).join('')
function drop(i: number): void {
  change((b) => {
    const gone = b[i]!.key
    b.splice(i, 1)
    for (const x of b) x.after = x.after.filter(k => k !== gone)
  })
}
function move(i: number, by: -1 | 1): void {
  change((b) => { const j = i + by; if (j < 0 || j >= b.length) return; const t = b[i]!; b[i] = b[j]!; b[j] = t })
}
</script>

<template>
  <div v-for="(b, i) in outline.beats" :key="b.key" class="beat" data-design-beat>
    <span class="mono k">{{ i + 1 }}</span>
    <input class="inp" :value="b.title" aria-label="標題" @change="setBeat(i, 'title', ($event.target as HTMLInputElement).value)" />
    <select class="inp" :value="b.kind" aria-label="種類" @change="setBeat(i, 'kind', ($event.target as HTMLSelectElement).value)">
      <option v-for="k in BEAT_KINDS" :key="k" :value="k">{{ KIND_NAMES[k] }}</option>
    </select>
    <textarea class="inp gist" rows="2" :value="b.gist" aria-label="這一點要做什麼" @change="setBeat(i, 'gist', ($event.target as HTMLTextAreaElement).value)" />
    <label v-if="b.after.length > 1" class="more"><span class="k">接在{{ titles(b.after) }}後面</span>
      <select class="inp" :value="b.need ?? 'all'" data-f="need" @change="change(list => { list[i]!.need = ($event.target as HTMLSelectElement).value as 'all' | 'any' })"><option value="all">全部做完才開</option><option value="any">做完任一個就開</option></select>
    </label>
    <span class="acts">
      <details class="when"><summary>時段：{{ timesLine(b.time) || '都可以' }}</summary><TimeChips :time="b.time ?? []" @change="change(list => { list[i]!.time = $event })" /></details>
      <button type="button" class="btn sm" aria-label="上移" :aria-disabled="i === 0 ? 'true' : undefined" @click="move(i, -1)">↑</button>
      <button type="button" class="btn sm" aria-label="下移" :aria-disabled="i === outline.beats.length - 1 ? 'true' : undefined" @click="move(i, 1)">↓</button>
      <button type="button" class="btn sm" aria-label="刪掉" @click="drop(i)">刪</button>
    </span>
  </div>
</template>

<style scoped>
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.beat { display: grid; grid-template-columns: auto minmax(0, 2fr) minmax(0, 1fr); gap: var(--space-2); align-items: start; padding: var(--space-3); background: var(--bg-2); }
.beat .gist { grid-column: 2 / -1; resize: vertical; }
.beat .acts { grid-column: 2 / -1; display: flex; gap: var(--space-2); align-items: start; }
.beat .when { flex: 1; min-width: 0; padding: var(--space-2) 0; font-size: var(--fs-sm); }
.beat .when summary { cursor: pointer; color: var(--ink-3); }
.beat .more { grid-column: 2 / -1; display: grid; gap: var(--space-1); min-width: 0; overflow-wrap: anywhere; }
@media (--bp-phone) { .beat { grid-template-columns: minmax(0, 1fr); } .beat .gist, .beat .acts, .beat .more { grid-column: auto; } }
</style>
