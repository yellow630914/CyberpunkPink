<script setup lang="ts">
import { computed } from 'vue'
import { NPC_DESC_FIELDS, SEGMENT_IDS, SERIES_HAUNTS_MAX, SERIES_NEW_PERSON, SERIES_PATHS_MAX, SLOT_NAME, seriesCatalog } from '@engine/src'
import type { DesignerRow, SegmentId, SeriesHaunt, SeriesPerson } from '@engine/src'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign } from '../../stores/seriesDesign'
import { intOf } from '../../lib/designView'
import { GENDER_OPTIONS } from '../../lib/engineView'

/** 新人物的卡（SD-8；UI 15.2.4）：看得到、改得了每一格；不跑 AI。只編排：改了交給 store，哪一格有問題是引擎說的。數值與階級不在這裡（引擎照同一條路數的人給）。 */
const props = defineProps<{ person: SeriesPerson }>()
const ed = useEditor()
const s = useSeriesDesign()
const p = computed(() => props.person)
const cat = computed(() => s.design!.catalog)
/** 整個世界的目錄：他住的、常去的、認識的不在選的區裡時，名字從這裡查 */
const world = computed(() => seriesCatalog(ed.view, { ...s.design!.settings, person: '', districts: (ed.view.kinds.district ?? []).map(d => d.id) }))
type Row = Pick<DesignerRow, 'id' | 'name'>
/** 下拉的選項：現在的值不在清單裡時也列出來（不替玩家改掉） */
const withNow = <T extends Row>(rows: readonly T[], all: readonly T[], now: string): Row[] => (now === '' || rows.some(r => r.id === now) ? [...rows] : [all.find(r => r.id === now) ?? { id: now, name: now }, ...rows])
const nameIn = (rows: readonly Row[], id: string): string => rows.find(r => r.id === id)?.name || id

const patch = (x: Partial<SeriesPerson>): void => s.editPerson({ ...p.value, ...x })
const val = (e: Event): string => (e.target as HTMLInputElement).value
const pickInto = (e: Event, go: (v: string) => void): void => { const v = val(e); (e.target as HTMLSelectElement).value = ''; if (v) go(v) }

const TEXTS = ['appearance', 'outfit', 'personality', 'background', 'work', 'wants', 'fears', 'leanings', 'hook'] as const
const fieldName = (id: string): string => NPC_DESC_FIELDS.find(f => f.id === id)?.name ?? id
const setLines = (text: string): void => patch({ lines: text.split('\n').map(x => x.trim()).filter(x => x !== '') })

const facilities = (h: SeriesHaunt): Row[] => withNow(world.value.blocks.find(b => b.id === h.block)?.facilities ?? [], [], h.facility)
const setHaunt = (i: number, x: Partial<SeriesHaunt>): void => patch({ haunts: p.value.haunts.map((h, n) => (n === i ? { ...h, ...x } : h)) })
const toggleTime = (i: number, t: SegmentId): void => { const now = p.value.haunts[i]!.time; setHaunt(i, { time: SEGMENT_IDS.filter(x => (x === t ? !now.includes(t) : now.includes(x))) }) }
const addHaunt = (): void => patch({ haunts: [...p.value.haunts, { block: p.value.home || cat.value.blocks[0]?.id || '', facility: '', time: ['afternoon'] }] })

const kitGroups = computed(() => {
  const rest = cat.value.kit.filter(k => !p.value.kit.includes(k.id))
  return [...new Set(rest.map(k => k.note))].map(note => ({ note, rows: rest.filter(k => k.note === note) }))
})
const people = computed(() => cat.value.npcs.filter(n => n.id !== SERIES_NEW_PERSON))
const strangers = computed(() => people.value.filter(n => !p.value.knows.some(k => k.npc === n.id)))
const setKnows = (i: number, rel: string): void => patch({ knows: p.value.knows.map((k, n) => (n === i ? { ...k, rel } : k)) })
</script>

<template>
  <div class="card" data-series-card-person>
    <div v-if="s.personProblems.length" class="probs" data-series-person-problems><p v-for="(x, i) in s.personProblems" :key="i">{{ x }}</p></div>
    <p v-for="x in s.personNotes" :key="x" class="note" data-series-person-note>{{ x }}</p>

    <div class="grid">
      <label class="f name"><span class="k">名字</span><input class="inp" :value="p.name" data-f="name" @change="patch({ name: val($event) })" /></label>
      <label class="f"><span class="k">年齡</span><input class="inp" type="number" min="18" :value="p.age" data-f="age" @change="patch({ age: intOf(val($event), p.age) })" /></label>
      <label class="f"><span class="k">性別</span><select class="inp" :value="p.gender" data-f="gender" @change="patch({ gender: val($event) as SeriesPerson['gender'] })"><option v-for="g in GENDER_OPTIONS" :key="g.id" :value="g.id">{{ g.name }}</option></select></label>
      <label class="f name"><span class="k">職業</span><input class="inp" :value="p.occupation" data-f="occupation" @change="patch({ occupation: val($event) })" /></label>
      <label class="f two"><span class="k">一句話的身分</span><input class="inp" :value="p.note" data-f="note" @change="patch({ note: val($event) })" /></label>
    </div>

    <div class="f"><span class="k">路數（第一個是主職）</span>
      <span class="chips" data-series-paths>
        <button v-for="id in p.paths" :key="id" type="button" class="chip on" :aria-label="`拿掉${nameIn(cat.paths, id)}`" @click="patch({ paths: p.paths.filter(x => x !== id) })">{{ nameIn(cat.paths, id) }} ×</button>
        <select v-if="p.paths.length < SERIES_PATHS_MAX" class="inp pick" aria-label="加一條路數" data-f="path" @change="pickInto($event, v => patch({ paths: [...p.paths, v] }))"><option value="">{{ p.paths.length ? '再加一條' : '沒有，不能招募' }}</option><option v-for="o in cat.paths.filter(x => !p.paths.includes(x.id))" :key="o.id" :value="o.id">{{ o.name }}</option></select>
      </span>
    </div>
    <div class="f"><span class="k">起始裝備</span>
      <span class="chips" data-series-kit>
        <button v-for="id in p.kit" :key="id" type="button" class="chip on" :aria-label="`拿掉${nameIn(cat.kit, id)}`" @click="patch({ kit: p.kit.filter(x => x !== id) })">{{ nameIn(cat.kit, id) }} ×</button>
        <select v-if="kitGroups.length" class="inp pick" aria-label="加一件裝備" data-f="kit" @change="pickInto($event, v => patch({ kit: [...p.kit, v] }))"><option value="">加一件</option><optgroup v-for="g in kitGroups" :key="g.note" :label="g.note"><option v-for="o in g.rows" :key="o.id" :value="o.id">{{ o.name }}</option></optgroup></select>
      </span>
    </div>

    <div class="grid">
      <label class="f name"><span class="k">住處</span><select class="inp" :value="p.home" data-f="home" @change="patch({ home: val($event) })"><option v-if="p.home === ''" value="">還沒選</option><option v-for="o in withNow(cat.blocks, world.blocks, p.home)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    </div>
    <div class="f"><span class="k">出沒地點</span>
      <div v-for="(h, i) in p.haunts" :key="i" class="haunt" data-series-haunt>
        <select class="inp" :value="h.block" aria-label="街區" data-f="haunt-block" @change="setHaunt(i, { block: val($event), facility: '' })"><option v-for="o in withNow(cat.blocks, world.blocks, h.block)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
        <select class="inp" :value="h.facility" aria-label="設施" data-f="haunt-facility" @change="setHaunt(i, { facility: val($event) })"><option value="">街上</option><option v-for="o in facilities(h)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
        <span class="chips times"><button v-for="t in SEGMENT_IDS" :key="t" type="button" class="chip" :class="{ on: h.time.includes(t) }" :aria-pressed="h.time.includes(t)" :data-time="SLOT_NAME[t]" @click="toggleTime(i, t)">{{ SLOT_NAME[t] }}</button></span>
        <button type="button" class="btn sm" aria-label="拿掉這一處" data-series-haunt-drop @click="patch({ haunts: p.haunts.filter((_, n) => n !== i) })">拿掉</button>
      </div>
      <div v-if="p.haunts.length < SERIES_HAUNTS_MAX"><button type="button" class="btn sm" data-series-haunt-add @click="addHaunt()">加一處</button></div>
    </div>

    <div class="texts">
      <label v-for="k in TEXTS" :key="k" class="f"><span class="k">{{ fieldName(k) }}</span><textarea class="inp" rows="3" :value="p[k]" :data-f="k" @change="patch({ [k]: val($event) })" /></label>
      <label class="f"><span class="k">台詞（一行一句）</span><textarea class="inp" rows="3" :value="p.lines.join('\n')" data-f="lines" @change="setLines(val($event))" /></label>
      <label v-if="s.form.adult || p.adult_notes" class="f"><span class="k">{{ fieldName('adult_notes') }}</span><textarea class="inp" rows="3" :value="p.adult_notes ?? ''" data-f="adult" @change="patch({ adult_notes: val($event) })" /></label>
    </div>

    <div class="f"><span class="k">認識的人</span>
      <div v-for="(k, i) in p.knows" :key="i" class="know" data-series-knows>
        <b>{{ nameIn(world.npcs, k.npc) }}</b><input class="inp" :value="k.rel" :aria-label="`和${nameIn(world.npcs, k.npc)}的關係`" @change="setKnows(i, val($event))" />
        <button type="button" class="btn sm" @click="patch({ knows: p.knows.filter((_, n) => n !== i) })">拿掉</button>
      </div>
      <div v-if="strangers.length"><select class="inp pick" aria-label="加一位認識的人" data-f="knows" @change="pickInto($event, v => patch({ knows: [...p.knows, { npc: v, rel: '' }] }))"><option value="">加一位</option><option v-for="o in strangers" :key="o.id" :value="o.id">{{ o.name || o.id }}</option></select></div>
    </div>
  </div>
</template>

<style scoped>
.card { display: grid; gap: var(--space-4); min-width: 0; }
.f { display: grid; gap: var(--space-2); min-width: 0; align-content: start; }
.grid { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: var(--space-3); }
.two { grid-column: span 2; }
.texts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
textarea.inp { resize: vertical; }
.inp.pick { width: auto; max-width: 100%; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; min-width: 0; }
.chip { background: var(--bg-2); color: var(--ink); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on { box-shadow: inset 0 0 0 2px var(--a); background: var(--bg-3); }
.haunt { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: var(--space-2); align-items: center; padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.haunt .times { grid-column: 1 / -1; order: 1; }
.haunt .chip { background: var(--bg-3); }
.haunt .chip:not(.on) { color: var(--ink-3); }
.know { display: grid; grid-template-columns: 8rem minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.know b { overflow-wrap: anywhere; }
.probs { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.probs p, .note { margin: 0; }
.note { font-size: var(--fs-sm); color: var(--warn); }
@media (--bp-phone) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid .name, .grid .two, .haunt select { grid-column: 1 / -1; }
  .haunt .btn { grid-column: 1 / -1; order: 2; justify-self: start; }
  .texts { grid-template-columns: minmax(0, 1fr); }
  .know { grid-template-columns: 5rem minmax(0, 1fr) auto; }
}
</style>
