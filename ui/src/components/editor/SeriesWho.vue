<script setup lang="ts">
import { computed, ref } from 'vue'
import { SERIES_NEW_PERSON, designerPeopleGroups, findEntry, winnerOf } from '@engine/src'
import SeriesPerson from './SeriesPerson.vue'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign } from '../../stores/seriesDesign'
import { textKey } from '../../i18n/script'

/** 系列設計第二步（SD-8；UI 15.2.4）：主要的人是世界裡的人，還是請 AI 起草一個新的人。只編排：換了人怎麼辦是引擎的（recutSeries）。 */
const ed = useEditor()
const s = useSeriesDesign()
const f = computed(() => s.form)
/** 世界裡的人的名字；還沒選是 null，查不到的照寫 id */
const name = computed(() => { const e = f.value.person === '' ? undefined : findEntry(ed.view, 'npc', f.value.person); return f.value.person === '' ? null : e ? String(winnerOf(e).entry.name ?? e.id) : f.value.person })
const query = ref('')
const groups = computed(() => (s.isNew || name.value !== null ? [] : designerPeopleGroups(ed.view, f.value.districts, query.value, textKey)))
/** 切去新的人之前選的那一位，切回來還是他 */
const was = ref('')
function toNew(): void { if (!s.isNew) { was.value = f.value.person; s.setForm({ person: SERIES_NEW_PERSON }) } }
function toWorld(): void { if (s.isNew) s.setForm({ person: was.value }) }
</script>

<template>
  <div class="who" data-series-who>
    <div class="modes" role="group" aria-label="主要的人">
      <button type="button" class="chip" :class="{ on: !s.isNew }" :aria-pressed="!s.isNew" data-series-who-world @click="toWorld()">世界裡的人</button>
      <button type="button" class="chip" :class="{ on: s.isNew }" :aria-pressed="s.isNew" data-series-who-new @click="toNew()">請 AI 起草一個新的人</button>
    </div>
    <template v-if="!s.isNew">
      <template v-if="name !== null">
        <span class="acts" data-series-person><b class="nm">{{ name }}</b><button type="button" class="btn sm" data-series-person-clear @click="s.setForm({ person: '' })">換人</button></span>
        <div v-if="s.personText" class="intro" data-series-intro><span class="k">AI 會讀到的介紹</span><p>{{ s.personText }}</p></div>
      </template>
      <template v-else>
        <input v-model="query" type="search" class="inp" aria-label="搜尋人" placeholder="搜尋名字或本業" data-series-people-search />
        <div class="pbox" data-series-people>
          <template v-for="g in groups" :key="g.district">
            <div class="gh k">{{ g.name }}</div>
            <span class="chips"><button v-for="n in g.rows" :key="n.id" type="button" class="chip" :data-id="n.id" @click="s.setForm({ person: n.id })">{{ n.name }}<small v-if="n.note" class="sub">・{{ n.note }}</small></button></span>
          </template>
          <span v-if="!groups.length" class="k">沒有符合的人。</span>
        </div>
      </template>
    </template>
    <SeriesPerson v-else-if="s.person" :person="s.person" />
  </div>
</template>

<style scoped>
.who { display: grid; gap: var(--space-4); min-width: 0; }
.modes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
.modes .chip { padding: var(--space-3); }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.chips, .acts { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.acts { gap: var(--space-3); }
.chip { background: var(--bg-2); color: var(--ink); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on { box-shadow: inset 0 0 0 2px var(--a); background: var(--bg-3); }
.chip .sub { color: var(--ink-3); font-weight: 400; }
.nm { font-size: var(--fs-card); }
.pbox { display: grid; gap: var(--space-2); max-height: 22rem; overflow-y: auto; padding: var(--space-2); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); min-width: 0; }
.gh { position: sticky; top: calc(-1 * var(--space-2)); background: var(--bg-term); }
.intro { display: grid; gap: var(--space-2); }
.intro p { margin: 0; max-height: 28rem; overflow-y: auto; padding: var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); line-height: 1.7; white-space: pre-line; overflow-wrap: anywhere; }
</style>
