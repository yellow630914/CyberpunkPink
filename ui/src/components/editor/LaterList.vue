<script setup lang="ts">
import { computed, reactive } from 'vue'
import type { FieldNode, PathKey } from '@engine/src'
import { pathText, readConds } from '@engine/src'
import Hint from '../Hint.vue'
import CondList from './CondList.vue'
import FeedList from './FeedList.vue'
import JsonBox from './JsonBox.vue'
import RefInput from './RefInput.vue'
import { useEditor } from '../../stores/editor'

/**
 * 「之後的結果」（later）專用的列表元件（M7-ui-editor-graph；UI 15.2.1、DATA 第 4 節）：一列一個延遲的世界結果。
 * 欄位：時間（幾小時後，或往後幾天的哪個時段）、對象 NPC、長出的事件與機率、旗標、近況句、狀況、到時間才檢查的條件、每幾天重排、貼文（FeedList）。
 * 值可以是一筆物件或物件的陣列；這裡一律用陣列寫回。格式對不對（二選一、至少寫一個、$ 開頭的鍵）都是引擎的檢查，problems 在每一列底下照路徑列出。
 * 沒畫的欄位（effects、tags）原樣保留，列上註明，要改用 JSON 分頁。
 */
const props = defineProps<{ at: PathKey[]; value: unknown; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => v !== null && typeof v === 'object' && !Array.isArray(v)
const rows = computed<Row[]>(() => (Array.isArray(props.value) ? props.value.filter(isRow) : isRow(props.value) ? [props.value] : []))
const KNOWN = ['after_hours', 'at', 'npc', 'life', 'feed', 'state', 'flags', 'event', 'requires', 'repeat_days']
const SLOTS_FALLBACK = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']

/** 時段的選項與中文名：讀事件的欄位表（引擎的資料），不自己寫一份 */
const slots = computed<Array<[string, string]>>(() => {
  const defs = (ed.tables.event as unknown as { $defs?: Record<string, FieldNode> } | undefined)?.$defs
  const node = defs?.laterItem?.properties?.at?.properties?.slot
  const labels = (node?.['x-cpp'] as { labels?: Record<string, string> } | undefined)?.labels ?? {}
  return (node?.enum ?? SLOTS_FALLBACK).map(v => [String(v), labels[String(v)] ?? String(v)])
})

const PAIR = [{ id: '$a', name: '$a' }, { id: '$b', name: '$b' }]
/** 少用的幾格：填過的、這一次按出來的才看得到（0：第幾筆） */
const RARE = ['flags', 'state', 'requires', 'repeat_days', 'feed']
const opened = reactive(new Set<number>())
const rare = (r: Row, i: number): boolean => ed.showAll || opened.has(i) || RARE.some(k => r[k] !== undefined)
const rowAt = (i: number): PathKey[] => (Array.isArray(props.value) ? [...props.at, i] : [...props.at])
const rowPath = (i: number): string => (Array.isArray(props.value) ? pathText([...props.at, i]) : pathText(props.at))
const problems = (i: number) => {
  const p = rowPath(i)
  // 貼文的問題在貼文那一列底下列，這裡只列 later 自己的
  return ed.selfProblems.filter(x => (x.path === p || x.path.startsWith(`${p}.`)) && !x.path.startsWith(`${p}.feed`))
}
const extras = (r: Row): string[] => Object.keys(r).filter(k => !KNOWN.includes(k))
const mode = (r: Row): 'after' | 'at' => (isRow(r.at) && r.after_hours === undefined ? 'at' : 'after')
const atOf = (r: Row): Row => (isRow(r.at) ? r.at : {})
const eventOf = (r: Row): Row => (isRow(r.event) ? r.event : {})
const stateOf = (r: Row): Row => (isRow(r.state) ? r.state : {})
const flagList = (r: Row): string[] => (Array.isArray(r.flags) ? r.flags.map(String) : [])
const flagsAsObject = (r: Row): boolean => isRow(r.flags)

function commit(next: Row[]): void { emit('commit', next.length ? next : undefined) }
function patchRow(i: number, fn: (o: Row) => void): void {
  commit(rows.value.map((r, j) => {
    if (j !== i) return r
    const o: Row = { ...r }
    fn(o)
    return o
  }))
}
const put = (o: Row, key: string, v: unknown): void => { if (v === undefined || v === '') delete o[key]; else o[key] = v }
const set = (i: number, key: string, v: unknown): void => patchRow(i, o => put(o, key, v))
const num = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw))
function setMode(i: number, m: 'after' | 'at'): void {
  patchRow(i, o => {
    if (m === 'after') { delete o.at; o.after_hours = typeof o.after_hours === 'number' ? o.after_hours : 4 } else { delete o.after_hours; o.at = { day_offset: 1, slot: slots.value[0]?.[0] ?? 'dawn' } }
  })
}
function setAt(i: number, key: 'day_offset' | 'slot', v: unknown): void { patchRow(i, o => { o.at = { ...atOf(o), [key]: v } }) }
function setEvent(i: number, key: 'id' | 'p', v: unknown): void {
  patchRow(i, o => {
    const e: Row = { ...eventOf(o) }
    put(e, key, v)
    if (e.id === undefined && e.p === undefined) delete o.event
    else o.event = e
  })
}
function setState(i: number, key: 'name' | 'hours', v: unknown): void {
  patchRow(i, o => {
    const s: Row = { ...stateOf(o) }
    put(s, key, v)
    if (Object.keys(s).length === 0) delete o.state
    else o.state = s
  })
}
function setFlags(i: number, raw: string): void { set(i, 'flags', raw.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean)) }
function add(): void { commit([...rows.value, { after_hours: 4, life: '' }]) }
defineExpose({ add })
function remove(i: number): void { opened.clear(); commit(rows.value.filter((_, j) => j !== i)) }
const slotId = (r: Row): string => (typeof atOf(r).slot === 'string' ? (atOf(r).slot as string) : '')
</script>

<template>
  <div class="ll" data-later-list>
    <div v-for="(r, i) in rows" :key="i" class="item" data-later-row>
      <div class="top">
        <b class="n">第 {{ i + 1 }} 個延遲結果</b><Hint>一定會發生，沒有機率（長出事件的機率除外）；不經過 NPC 自己的日子的池子，專情的門檻、幾天擲一次與補擲上限管不到它。</Hint><span class="grow" />
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 個`" data-later-remove @click="remove(i)">拿掉</button>
      </div>

      <div class="grid">
        <label class="c"><span>時間怎麼算</span>
          <select class="inp" :disabled="readonly" :value="mode(r)" data-later-mode @change="setMode(i, ($event.target as HTMLSelectElement).value as 'after' | 'at')">
            <option value="after">事件結算後幾小時</option>
            <option value="at">往後幾天的哪個時段</option>
          </select>
        </label>
        <label v-if="mode(r) === 'after'" class="c"><span>幾小時後</span>
          <input class="inp" type="number" min="0" max="8760" step="any" :readonly="readonly" :value="typeof r.after_hours === 'number' ? r.after_hours : ''" data-later-hours @change="set(i, 'after_hours', num(($event.target as HTMLInputElement).value))">
        </label>
        <template v-else>
          <label class="c"><span>往後幾天</span>
            <input class="inp" type="number" min="0" max="365" step="1" :readonly="readonly" :value="typeof atOf(r).day_offset === 'number' ? atOf(r).day_offset : ''" data-later-day @change="setAt(i, 'day_offset', num(($event.target as HTMLInputElement).value))">
          </label>
          <label class="c"><span>時段</span>
            <select class="inp" :disabled="readonly" :value="slotId(r)" data-later-slot @change="setAt(i, 'slot', ($event.target as HTMLSelectElement).value)">
              <option v-if="slotId(r) === ''" value="">（沒寫）</option>
              <option v-for="[v, n] in slots" :key="v" :value="v">{{ n }}</option>
            </select>
          </label>
        </template>
        <label v-if="rare(r, i)" class="c"><span>每幾天重排</span>
          <input class="inp" type="number" min="1" max="365" step="1" :readonly="readonly" :value="typeof r.repeat_days === 'number' ? r.repeat_days : ''" placeholder="不重排" data-later-repeat @change="set(i, 'repeat_days', num(($event.target as HTMLInputElement).value))">
        </label>
      </div>

      <div class="grid">
        <label class="c"><span>對象 NPC</span>
          <RefInput :value="r.npc" :kinds="['npc']" :extra="PAIR" label="對象 NPC" :readonly="readonly" data-later-npc @commit="set(i, 'npc', $event)" />
        </label>
        <label class="c"><span>長出的事件</span>
          <RefInput :value="eventOf(r).id" :kinds="['event']" label="長出的事件" :readonly="readonly" data-later-event @commit="setEvent(i, 'id', $event)" />
        </label>
        <label class="c"><span>事件的機率 p</span>
          <input class="inp" type="number" min="0" max="1" step="any" :readonly="readonly" :value="typeof eventOf(r).p === 'number' ? eventOf(r).p : ''" placeholder="沒寫：1" data-later-p @change="setEvent(i, 'p', num(($event.target as HTMLInputElement).value))">
        </label>
      </div>

      <label class="c"><span>近況句<small class="k">{{ typeof r.life === 'string' ? r.life.length : 0 }} / 200</small></span>
        <input class="inp" type="text" :readonly="readonly" :value="typeof r.life === 'string' ? r.life : ''" data-later-life @change="set(i, 'life', ($event.target as HTMLInputElement).value)">
      </label>

      <template v-if="rare(r, i)">
      <div class="grid">
        <label class="c wide"><span>設的旗標<small class="k">用逗號或頓號分開；不能是 story: 開頭</small></span>
          <input v-if="!flagsAsObject(r)" class="inp mono" type="text" :readonly="readonly" :value="flagList(r).join('、')" data-later-flags @change="setFlags(i, ($event.target as HTMLInputElement).value)">
          <small v-else class="k mono">{{ JSON.stringify(r.flags) }}（寫成 { 鍵: 值 }；要改請用 JSON 分頁）</small>
        </label>
        <label class="c"><span>狀況名</span>
          <input class="inp" type="text" :readonly="readonly" :value="typeof stateOf(r).name === 'string' ? stateOf(r).name : ''" data-later-state-name @change="setState(i, 'name', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="c"><span>狀況幾小時</span>
          <input class="inp" type="number" min="0" step="any" :readonly="readonly" :value="typeof stateOf(r).hours === 'number' ? stateOf(r).hours : ''" @change="setState(i, 'hours', num(($event.target as HTMLInputElement).value))">
        </label>
      </div>

      <div class="c"><span>到時間才檢查的條件<small class="k">不成立就整個作廢</small></span>
        <CondList v-if="readConds('flags', r.requires)" form="flags" :at="[...rowAt(i), 'requires']" :value="r.requires" :readonly="readonly" @commit="set(i, 'requires', $event)" />
        <JsonBox v-else :path="`${rowPath(i)}.requires`" :value="r.requires" :readonly="readonly" :rows="3" @commit="set(i, 'requires', $event)" />
      </div>

      <div class="c"><span>貼文</span>
        <FeedList :at="[...at, i, 'feed']" :value="r.feed" :readonly="readonly" @commit="set(i, 'feed', $event)" />
      </div>

      </template>
      <button v-else-if="!readonly" type="button" class="btn sm ghost more" data-later-more @click="opened.add(i)">更多 5 ▸</button>

      <small v-if="extras(r).length && ed.showAll" class="k">另有 {{ extras(r).join('、') }}（原樣保留；要改請用 JSON 分頁）。</small>
      <small v-for="p in problems(i)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <div v-if="!readonly" class="go left"><button type="button" class="btn sm" data-later-add @click="add">加一個延遲結果</button></div>
  </div>
</template>

<style scoped>
.ll { display: grid; gap: var(--space-3); min-width: 0; }
.more { justify-self: start; }
.item { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-1); min-width: 0; box-shadow: inset 3px 0 0 var(--a); }
.top { display: flex; gap: var(--space-3); align-items: center; }
.n { font-size: var(--fs-sm); }
.grow { flex: 1; }
.grid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); align-items: end; }
.wide { grid-column: span 2; }
.c { display: grid; gap: var(--space-2); min-width: 0; font-size: var(--fs-fine); font-weight: 800; }
.c > span { display: flex; gap: var(--space-3); justify-content: space-between; flex-wrap: wrap; }
.c small { font-weight: 500; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp.mono { font-family: var(--mono); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
@media (max-width: 520px) { .wide { grid-column: auto; } }
</style>
