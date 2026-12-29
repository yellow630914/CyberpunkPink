<script setup lang="ts">
import { computed } from 'vue'
import { CONTENT_TAGS, CONTENT_TAG_INFO, DESIGNER_DISTRICTS_MAX, SERIES_EVENTS_MAX, SERIES_QUESTS_MAX, winnerOf } from '@engine/src'
import DesignFold from './DesignFold.vue'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign } from '../../stores/seriesDesign'

/** 系列設計第一步（SD-7；UI 15.2.4）：先寫需求；區、幾條任務幾件事件、成人收在「更多設定」。只編排：每改一格就交給 store；需求原樣存、原樣送（最高準則）。 */
const ed = useEditor()
const s = useSeriesDesign()
const f = computed(() => s.form)
const nameOf = (e: Parameters<typeof winnerOf>[0]): string => String(winnerOf(e).entry.name ?? e.id)
const districts = computed(() => (ed.view.kinds.district ?? []).map(e => ({ id: e.id, name: nameOf(e) })))
const toggled = (list: readonly string[], id: string): string[] => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
const setDistrict = (id: string): void => { const next = toggled(f.value.districts, id); if (next.length <= DESIGNER_DISTRICTS_MAX) s.setForm({ districts: next }) }
const note = computed(() => [...s.districts.map(id => districts.value.find(d => d.id === id)?.name ?? id), `任務 ${f.value.quests}`, `事件 ${f.value.events}`, ...(f.value.adult ? ['成人'] : [])].join('・'))
const upTo = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i)
</script>

<template>
  <div class="wish" data-series-wish>
    <label class="fld"><span class="k">需求</span>
      <textarea class="inp" rows="5" :value="f.request" data-series-request placeholder="想要什麼樣的系列？" @input="s.setForm({ request: ($event.target as HTMLTextAreaElement).value })" />
    </label>
    <DesignFold title="更多設定" :note="note" data-series-more>
    <div class="fld"><span class="k">區（最多 {{ DESIGNER_DISTRICTS_MAX }} 個）</span>
      <span class="chips" data-series-district>
        <button v-for="d in districts" :key="d.id" type="button" class="chip" :class="{ on: s.districts.includes(d.id) }" :aria-pressed="s.districts.includes(d.id)" :data-id="d.id" @click="setDistrict(d.id)">{{ d.name }}</button>
      </span>
    </div>
    <div class="two">
      <div class="fld"><span class="k">任務最多幾條</span><span class="chips num" data-series-quests><button v-for="n in upTo(SERIES_QUESTS_MAX)" :key="n" type="button" class="chip" :class="{ on: f.quests === n }" :aria-pressed="f.quests === n" @click="s.setForm({ quests: n })">{{ n }}</button></span></div>
      <div class="fld"><span class="k">事件最多幾件</span><span class="chips num" data-series-events><button v-for="n in upTo(SERIES_EVENTS_MAX)" :key="n" type="button" class="chip" :class="{ on: f.events === n }" :aria-pressed="f.events === n" @click="s.setForm({ events: n })">{{ n }}</button></span></div>
    </div>
    <div class="fld">
      <label class="chk"><input type="checkbox" :checked="f.adult" data-series-adult @change="s.setForm({ adult: ($event.target as HTMLInputElement).checked })" /> 成人</label>
      <span v-if="f.adult" class="chips" data-series-tags><button v-for="t in CONTENT_TAGS" :key="t" type="button" class="chip" :class="{ on: f.tags.includes(t) }" :aria-pressed="f.tags.includes(t)" :data-tag="t" @click="s.setForm({ tags: toggled(f.tags, t) })">{{ CONTENT_TAG_INFO[t].name }}</button></span>
    </div>
    </DesignFold>
  </div>
</template>

<style scoped>
.wish, .fld { display: grid; gap: var(--space-2); min-width: 0; }
.wish { gap: var(--space-4); }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
textarea.inp { resize: vertical; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.chip { background: var(--bg-2); color: var(--ink); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on { box-shadow: inset 0 0 0 2px var(--a); background: var(--bg-3); }
.num .chip { min-width: 2.25rem; text-align: center; }
.two { display: grid; grid-template-columns: auto 1fr; gap: var(--space-3) var(--space-6); }
.chk { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
@media (--bp-phone) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>
