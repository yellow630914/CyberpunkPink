<script setup lang="ts">
import { computed } from 'vue'
import { titleOf } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import { useEditor } from '../../stores/editor'
import UnsavedConfirm from './UnsavedConfirm.vue'
import { SERIES_DESIGN_OPEN } from '../../lib/seriesGate'

/** 左欄：這一種的清單（引擎 listEntries；一次 50 筆，「載入更多」再加一批；有分組欄位才給分組）。 */
const ed = useEditor()
const GROUPS: Array<[string, string]> = [['', '不分組'], ['district', '依區'], ['faction', '依勢力'], ['grade', '依等級']]
const STATUS: Record<string, string> = { builtin: '內建', new: '新增', override: '覆寫' }
const groups = computed(() => GROUPS.filter(([v]) => v === '' || ed.page.groupable.includes(v as 'district')))
const headerFor = (i: number): string | null => {
  if (!ed.shownGroupBy) return null
  const it = ed.page.items[i]!
  const prev = ed.page.items[i - 1]
  return !prev || prev.group !== it.group ? (it.group === '' ? '（沒寫）' : it.group ?? '') : null
}
const addReason = computed(() => (!ed.table ? '這一種還沒有欄位表（之後）。' : !ed.editable ? '這一種只能看，不能新增。' : null))
/** 還沒存的那一筆在清單上寫標題（任務是 title、其他種類是 name；沒有才用 id）：照引擎清單同一個規則（titleOf） */
const newTitle = computed(() => (ed.draft ? titleOf(ed.table, ed.draft) : (ed.sel?.id ?? '')))
function add() { ed.guard(() => { ed.add() }) }
</script>

<template>
  <aside class="panel cut pad lst" aria-label="清單">
    <div class="head">
      <span class="k">{{ ed.page.total }} 筆</span>
      <select v-if="groups.length > 1" class="sel" :value="ed.shownGroupBy" aria-label="分組" @change="ed.groupBy = ($event.target as HTMLSelectElement).value as ''">
        <option v-for="[v, n] in groups" :key="v" :value="v">{{ n }}</option>
      </select>
    </div>
    <div class="go left">
      <ReasonButton free sm :reason="addReason" @go="add">新增</ReasonButton>
      <ReasonButton free sm reason="還沒有開放。">用 AI 生成</ReasonButton>
      <ReasonButton v-if="ed.kind === 'quest' && ed.editable" free sm data-design-start @go="ed.seriesOpen = false; ed.designOpen = true">請 AI 起草一條</ReasonButton>
      <ReasonButton v-if="SERIES_DESIGN_OPEN && ed.kind === 'quest' && ed.editable" free sm data-series-start @go="ed.seriesOpen = true">請 AI 起草一個系列</ReasonButton>
    </div>
    <UnsavedConfirm />
    <template v-for="(it, i) in ed.page.items" :key="it.id">
      <div v-if="headerFor(i) !== null" class="gh k">{{ headerFor(i) }}</div>
      <button type="button" class="lrow" :class="{ on: ed.sel?.id === it.id && !ed.isNew }" data-row @click="ed.guard(() => ed.select(it.kind, it.id))">
        <span class="grow"><b class="ellipsis">{{ it.title }}</b><small class="mono ellipsis">{{ it.id }}</small></span>
        <i v-if="it.errors" class="rdot" aria-label="有錯" />
        <small class="k st" :class="it.status">{{ STATUS[it.status] }}</small>
      </button>
    </template>
    <button v-if="ed.isNew && ed.sel && ed.sel.kind === ed.kind" type="button" class="lrow on" data-row-new>
      <span class="grow"><b class="ellipsis" data-row-new-title>{{ newTitle }}</b><small class="mono ellipsis">{{ ed.sel.id }}</small></span><small class="k st new">未存</small>
    </button>
    <div v-if="!ed.page.items.length" class="empty-note">沒有符合的內容。</div>
    <button v-if="ed.hasMore" type="button" class="btn sm" data-more @click="ed.loaded++">載入更多（再 {{ Math.min(50, ed.page.total - ed.page.items.length) }} 筆）</button>
  </aside>
</template>

<style scoped>
.lst { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.head { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; }
.sel { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-xs) var(--font); }
.gh { padding: var(--space-3) 0 var(--space-1); }
.lrow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; cursor: pointer; width: 100%; font-family: inherit; min-width: 0; }
.lrow:hover { background: var(--bg-3); }
.lrow.on { box-shadow: inset 3px 0 0 var(--a); background: var(--bg-3); }
.grow { flex: 1; min-width: 0; }
.lrow small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); }
.ellipsis { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rdot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
.st.new { color: var(--ok); } .st.override { color: var(--a); }
</style>
