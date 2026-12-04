<script setup lang="ts">
import { computed } from 'vue'
import type { PathKey } from '@engine/src'
import { pathText } from '@engine/src'
import { useEditor } from '../../stores/editor'

/**
 * 「動態」（feed）專用的列表元件（M7-ui-editor-graph；UI 15.2.1、DATA 第 4 節）：一列一則貼文。
 * 欄位：發文的人（who）、身分（as）、底稿（text）、幾小時後（delay_hours）、成人貼文（adult）。
 * 值可以是一筆物件或物件的陣列（任務點的欄位是兩種都收）；這裡一律用陣列寫回，空了就拿掉整個欄位。
 * 格式對不對、字數夠不夠都是引擎的檢查（problems 在每一列底下照路徑列出）；這裡不判斷。
 * 沒畫的欄位（audience、tags）原樣保留，列上註明，要改用 JSON 分頁。
 */
const props = defineProps<{ at: PathKey[]; value: unknown; readonly?: boolean; self?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()

type Row = Record<string, unknown>
const isRow = (v: unknown): v is Row => v !== null && typeof v === 'object' && !Array.isArray(v)
const rows = computed<Row[]>(() => (Array.isArray(props.value) ? props.value.filter(isRow) : isRow(props.value) ? [props.value] : []))
const KNOWN = ['who', 'as', 'text', 'delay_hours', 'adult']
const AS: Array<[string, string]> = [['party', '當事人（自己發）'], ['witness', '路人目擊']]
const MAX_TEXT = 300
const whoOptions = computed(() => ['passerby', '$a', '$b', ...(props.self ? ['$self'] : []), ...ed.idsOf(['npc'])])
const listId = computed(() => `dl-feed-${pathText(props.at)}`)

const rowPath = (i: number): string => (Array.isArray(props.value) ? pathText([...props.at, i]) : pathText(props.at))
const problems = (i: number) => {
  const p = rowPath(i)
  return ed.selfProblems.filter(x => x.path === p || x.path.startsWith(`${p}.`))
}
const extras = (r: Row): string[] => Object.keys(r).filter(k => !KNOWN.includes(k))

function commit(next: Row[]): void { emit('commit', next.length ? next : undefined) }
function patch(i: number, key: string, v: unknown): void {
  const next = rows.value.map((r, j) => {
    if (j !== i) return r
    const o: Row = { ...r }
    if (v === undefined || v === '' || v === false) delete o[key]
    else o[key] = v
    return o
  })
  commit(next)
}
const num = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw))
function add(): void { commit([...rows.value, { who: props.self ? '$self' : '$a', as: 'party', text: '' }]) }
function remove(i: number): void { commit(rows.value.filter((_, j) => j !== i)) }
function move(i: number, d: -1 | 1): void {
  const a = [...rows.value]; const j = i + d
  if (j < 0 || j >= a.length) return
  ;[a[i], a[j]] = [a[j]!, a[i]!]
  commit(a)
}
</script>

<template>
  <div class="feedlist" data-feed-list>
    <datalist :id="listId"><option v-for="o in whoOptions" :key="o" :value="o" /></datalist>
    <div v-for="(r, i) in rows" :key="i" class="post" data-feed-row>
      <div class="top">
        <b class="n">第 {{ i + 1 }} 則</b>
        <span class="grow" />
        <button v-if="!readonly && i > 0" type="button" class="btn sm ghost" :aria-label="`第 ${i + 1} 則上移`" @click="move(i, -1)">上移</button>
        <button v-if="!readonly && i < rows.length - 1" type="button" class="btn sm ghost" :aria-label="`第 ${i + 1} 則下移`" @click="move(i, 1)">下移</button>
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 則`" data-feed-remove @click="remove(i)">拿掉</button>
      </div>
      <div class="grid">
        <label class="c"><span>發文的人</span>
          <input class="inp mono" type="text" :list="listId" :readonly="readonly" :value="typeof r.who === 'string' ? r.who : ''" data-feed-who @change="patch(i, 'who', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="c"><span>身分</span>
          <select class="inp" :disabled="readonly" :value="typeof r.as === 'string' ? r.as : ''" data-feed-as @change="patch(i, 'as', ($event.target as HTMLSelectElement).value)">
            <option v-if="typeof r.as !== 'string'" value="">（沒寫）</option>
            <option v-for="[v, n] in AS" :key="v" :value="v">{{ n }}</option>
          </select>
        </label>
        <label class="c"><span>幾小時後出現</span>
          <input class="inp" type="number" min="0" max="8760" step="any" :readonly="readonly" :value="typeof r.delay_hours === 'number' ? r.delay_hours : ''" placeholder="沒寫：結束時出現" data-feed-delay @change="patch(i, 'delay_hours', num(($event.target as HTMLInputElement).value))">
        </label>
        <label class="c chk"><input type="checkbox" :disabled="readonly" :checked="r.adult === true" data-feed-adult @change="patch(i, 'adult', ($event.target as HTMLInputElement).checked)"><span>成人貼文</span></label>
      </div>
      <label class="c"><span>底稿<small class="k">{{ typeof r.text === 'string' ? r.text.length : 0 }} / {{ MAX_TEXT }}</small></span>
        <textarea class="inp" rows="2" :readonly="readonly" :value="typeof r.text === 'string' ? r.text : ''" data-feed-text @change="patch(i, 'text', ($event.target as HTMLTextAreaElement).value)" />
      </label>
      <small v-if="extras(r).length" class="k">另有 {{ extras(r).join('、') }}（原樣保留；要改請用 JSON 分頁）。</small>
      <small v-for="p in problems(i)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <div v-if="!rows.length" class="empty-note">（沒有貼文）</div>
    <div v-if="!readonly" class="go left"><button type="button" class="btn sm" data-feed-add @click="add">加一則貼文</button></div>
  </div>
</template>

<style scoped>
.feedlist { display: grid; gap: var(--space-3); min-width: 0; }
.post { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-1); min-width: 0; box-shadow: inset 3px 0 0 var(--b); }
.top { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.n { font-size: var(--fs-sm); }
.grow { flex: 1; }
.grid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); align-items: end; }
.c { display: grid; gap: var(--space-2); min-width: 0; font-size: var(--fs-fine); font-weight: 800; }
.c > span { display: flex; gap: var(--space-3); justify-content: space-between; }
.c small { font-weight: 500; }
.chk { display: flex; align-items: center; gap: var(--space-3); padding-bottom: var(--space-3); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp.mono { font-family: var(--mono); }
textarea.inp { resize: vertical; }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
</style>
