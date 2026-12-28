<script setup lang="ts">
import { computed, ref } from 'vue'
import { SERIES_MOMENTS, SERIES_ON, winnerOf } from '@engine/src'
import type { SeriesPlanItem } from '@engine/src'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign } from '../../stores/seriesDesign'
import { textKey } from '../../i18n/script'
import TimeChips from './TimeChips.vue'
import { ITEM_KIND_NAME, ITEM_STATUS_NAME, MOMENT_NAME, ON_NAME, intOf, itemLine, itemName, optionsOf, optionsWith } from '../../lib/designView'

/**
 * 系列設計第三步（SD-7；UI 15.2.4）：大綱一件一列，收合時一行寫清楚什麼時候遇到，打開才改。
 * 只編排：改了交給 store（引擎的 editPlan）；哪些稿要重寫、大綱有什麼問題都是引擎說的。
 */
const ed = useEditor()
const s = useSeriesDesign()
const d = computed(() => s.design!)
const items = computed(() => d.value.plan!.items)
const blocks = computed(() => d.value.catalog.blocks)
const facilities = (x: SeriesPlanItem) => optionsWith(blocks.value.find(b => b.id === x.block)?.facilities ?? [], x.facility)
const patch = (key: string, p: Partial<Omit<SeriesPlanItem, 'key' | 'kind'>>): void => s.edit({ op: 'item', key, patch: p })
const val = (e: Event): string => (e.target as HTMLInputElement).value
/** 打開的那一件；一次只開一件，手機上清單才不會太長 */
const open = ref('')
const add = (kind: SeriesPlanItem['kind']): void => { open.value = s.addItem(kind) }
const others = (x: SeriesPlanItem): SeriesPlanItem[] => items.value.filter(y => y.key !== x.key && !x.after.includes(y.key))
function setAfter(x: SeriesPlanItem, after: string[]): void { patch(x.key, { after, ...(after.length === 0 ? { on: 'any' as const } : {}) }) }
/** 照線索找過去的只有一次機會，不限時段 */
const setMoment = (x: SeriesPlanItem, moment: SeriesPlanItem['moment']): void => patch(x.key, { moment, ...(moment === 'lead' && x.time?.length ? { time: [] } : {}) })
/** 換街區時設施一起清掉（設施的代號是街區自己的） */
const setBlock = (x: SeriesPlanItem, block: string): void => patch(x.key, { block, facility: '' })
const npcName = (id: string): string => d.value.catalog.npcs.find(n => n.id === id)?.name || id
const pickInto = (e: Event, go: (v: string) => void): void => { const v = val(e); (e.target as HTMLSelectElement).value = ''; if (v) go(v) }

// 指到已經有的任務線：搜尋，只列前幾條
const LINK_SHOWN = 6
const linking = ref('')
const query = ref('')
const quests = computed(() => (linking.value === '' ? [] : (ed.view.kinds.quest ?? []).map(e => ({ id: e.id, name: String(winnerOf(e).entry.title ?? e.id) }))))
const found = computed(() => { const q = textKey(query.value.trim().toLowerCase()); return q === '' ? [] : quests.value.filter(x => textKey(x.name.toLowerCase()).includes(q) || x.id.includes(q)).slice(0, LINK_SHOWN) })
const linkName = (id: string): string => { const e = (ed.view.kinds.quest ?? []).find(x => x.id === id); return e ? String(winnerOf(e).entry.title ?? id) : id }
function link(key: string, quest: string | null): void { s.edit({ op: 'link', key, quest }); linking.value = ''; query.value = '' }

/** 沒用到的稿放回哪一件：同一種、沒有指到已經有的任務線 */
const slotsFor = (kind: string): SeriesPlanItem[] => items.value.filter(x => x.kind === kind && !(x.key in d.value.links))
</script>

<template>
  <div class="ol" data-series-outline>
    <label class="f"><span class="k">系列的名字</span><input class="inp" :value="d.plan!.title" data-f="series-title" @change="s.edit({ op: 'meta', title: val($event) })" /></label>
    <label class="f"><span class="k">簡介</span><textarea class="inp" rows="2" :value="d.plan!.summary" data-f="series-summary" @change="s.edit({ op: 'meta', summary: val($event) })" /></label>

    <div v-if="s.problems.length" class="probs" data-series-problems><p v-for="(p, i) in s.problems" :key="i">{{ p }}</p></div>

    <div v-for="(x, i) in items" :key="x.key" class="item" :class="{ open: open === x.key }" :data-key="x.key" data-series-item>
      <button type="button" class="head" :aria-expanded="open === x.key" @click="open = open === x.key ? '' : x.key">
        <span class="tag" :class="{ hot: x.kind === 'quest' }">{{ ITEM_KIND_NAME[x.kind] }}</span>
        <span class="grow"><b>{{ itemName(items, x.key) }}</b><small>{{ itemLine(x, items, blocks) }}</small></span>
        <small v-if="s.statusOf(x.key) !== 'todo'" class="k st">{{ ITEM_STATUS_NAME[s.statusOf(x.key)] }}</small>
        <i class="ar" aria-hidden="true">{{ open === x.key ? '▾' : '▸' }}</i>
      </button>
      <div v-if="open === x.key" class="body">
        <label class="f wide"><span class="k">標題</span><input class="inp" :value="x.title" data-f="title" @change="patch(x.key, { title: val($event) })" /></label>
        <p v-if="d.links[x.key]" class="wide acts" data-series-linked><span>用已經有的任務「{{ linkName(d.links[x.key]!) }}」</span><button type="button" class="btn sm" @click="link(x.key, null)">取消</button></p>
        <template v-else>
          <label class="f wide"><span class="k">發生什麼</span><textarea class="inp" rows="3" :value="x.gist" data-f="gist" @change="patch(x.key, { gist: val($event) })" /></label>
          <label v-if="x.kind === 'event'" class="f"><span class="k">什麼時候遇到</span><select class="inp" :value="x.moment" data-f="moment" @change="setMoment(x, val($event) as SeriesPlanItem['moment'])"><option v-for="o in optionsOf(SERIES_MOMENTS.filter(m => m !== ''), MOMENT_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
          <template v-if="x.moment !== 'home'">
            <label class="f"><span class="k">街區</span><select class="inp" :value="x.block" data-f="block" @change="setBlock(x, val($event))"><option value="">不指定</option><option v-for="o in optionsWith(blocks, x.block)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
            <label v-if="x.block" class="f"><span class="k">設施</span><select class="inp" :value="x.facility" data-f="facility" @change="patch(x.key, { facility: val($event) })"><option value="">不指定</option><option v-for="o in facilities(x)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
          </template>
          <div v-if="x.kind === 'event' && x.moment !== 'lead'" class="f wide"><span class="k">只在哪些時段（不選就都可以）</span><TimeChips :time="x.time ?? []" data-f="time" @change="patch(x.key, { time: $event })" /></div>
        </template>
        <div class="f wide"><span class="k">接在誰後面</span>
          <span class="chips">
            <button v-for="k in x.after" :key="k" type="button" class="chip on" :aria-label="`不接在「${itemName(items, k)}」後面`" data-f="after-drop" @click="setAfter(x, x.after.filter(a => a !== k))">{{ itemName(items, k) }} ×</button>
            <select v-if="others(x).length" class="inp pick" aria-label="加一件在它前面" data-f="after" @change="pickInto($event, v => setAfter(x, [...x.after, v]))"><option value="">{{ x.after.length ? '再加一件' : '一開始就有' }}</option><option v-for="o in others(x)" :key="o.key" :value="o.key">{{ itemName(items, o.key) }}</option></select>
          </span>
        </div>
        <label v-if="x.after.length" class="f"><span class="k">哪一種結果</span><select class="inp" :value="x.on" data-f="on" @change="patch(x.key, { on: val($event) as SeriesPlanItem['on'] })"><option v-for="o in optionsOf(SERIES_ON, { ...ON_NAME, any: '都可以' })" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">好感到多少（0 不看）</span><input class="inp" type="number" min="0" max="100" :value="x.affinity" data-f="affinity" @change="patch(x.key, { affinity: intOf(val($event), x.affinity) })" /></label>
        <div v-if="!d.links[x.key]" class="f wide"><span class="k">登場的人</span>
          <span class="chips">
            <button v-for="n in x.who" :key="n" type="button" class="chip on" :aria-label="`拿掉${npcName(n)}`" @click="patch(x.key, { who: x.who.filter(w => w !== n) })">{{ npcName(n) }} ×</button>
            <select class="inp pick" aria-label="加一位" data-f="who" @change="pickInto($event, v => patch(x.key, { who: [...x.who, v] }))"><option value="">加一位</option><option v-for="o in d.catalog.npcs.filter(n => !x.who.includes(n.id))" :key="o.id" :value="o.id">{{ o.name || o.id }}</option></select>
          </span>
        </div>
        <div v-if="linking === x.key" class="f wide" data-series-linking>
          <input v-model="query" type="search" class="inp" aria-label="搜尋任務" placeholder="搜尋任務的名字" />
          <span class="chips"><button v-for="q in found" :key="q.id" type="button" class="chip" :data-id="q.id" @click="link(x.key, q.id)">{{ q.name }}</button><span v-if="query && !found.length" class="k">沒有符合的任務。</span></span>
        </div>
        <div class="wide acts">
          <button type="button" class="btn sm" aria-label="上移" :aria-disabled="i === 0 ? 'true' : undefined" @click="s.move(x.key, -1)">↑</button>
          <button type="button" class="btn sm" aria-label="下移" :aria-disabled="i === items.length - 1 ? 'true' : undefined" @click="s.move(x.key, 1)">↓</button>
          <button v-if="x.kind === 'quest' && !d.links[x.key]" type="button" class="btn sm" data-series-link @click="linking = linking === x.key ? '' : x.key">用已經有的任務</button>
          <span class="grow" />
          <button type="button" class="btn sm" data-series-drop @click="s.edit({ op: 'remove', key: x.key })">刪掉這一件</button>
        </div>
      </div>
    </div>

    <div class="acts">
      <button type="button" class="btn sm" data-series-add-quest @click="add('quest')">加一條任務</button>
      <button type="button" class="btn sm" data-series-add-event @click="add('event')">加一件事件</button>
    </div>

    <details v-if="d.unused.length" class="unused" data-series-unused>
      <summary>沒用到的稿（{{ d.unused.length }}）</summary>
      <div v-for="(u, i) in d.unused" :key="i" class="acts">
        <span class="tag">{{ ITEM_KIND_NAME[u.kind] }}</span><b class="grow">{{ u.item.title || '沒有標題' }}</b>
        <select class="inp pick" :aria-label="`把「${u.item.title}」放回`" @change="pickInto($event, v => s.restore(i, v))"><option value="">放回…</option><option v-for="o in slotsFor(u.kind)" :key="o.key" :value="o.key">{{ itemName(items, o.key) }}</option></select>
      </div>
    </details>
  </div>
</template>

<style scoped>
.ol { display: grid; gap: var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-1); min-width: 0; align-content: start; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
textarea.inp { resize: vertical; }
.inp.pick { width: auto; max-width: 100%; }
.probs { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.probs p { margin: 0; }
.item { background: var(--bg-2); min-width: 0; }
.item.open { box-shadow: inset 3px 0 0 var(--a); }
.head { display: flex; gap: var(--space-3); align-items: center; width: 100%; min-width: 0; padding: var(--space-3); background: none; border: 0; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; }
.head small { display: block; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.head b { overflow-wrap: anywhere; }
.head .st, .head .ar, .head .tag { flex: none; }
.ar { font-style: normal; color: var(--ink-3); }
.grow { flex: 1; min-width: 0; }
.body { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); padding: 0 var(--space-3) var(--space-3); }
.wide { grid-column: 1 / -1; }
.acts { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; margin: 0; font-size: var(--fs-sm); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.chip { background: var(--bg-3); color: var(--ink); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on { box-shadow: inset 0 0 0 2px var(--a); }
.unused summary { cursor: pointer; font-size: var(--fs-sm); }
.unused .acts { padding: var(--space-3); margin-top: var(--space-2); background: var(--bg-2); }
@media (--bp-phone) { .body { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
