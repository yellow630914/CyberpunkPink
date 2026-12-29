<script setup lang="ts">
import { computed } from 'vue'
import type { ListItem } from '@engine/src'
import { titleOf } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import { useEditor } from '../../stores/editor'

/** 左欄：這一種的清單（引擎 listEntries；一次 50 筆，「載入更多」再加一批；有分組欄位才給分組）。自己包裡的在前，每一列只有名字與要注意的狀態。 */
const ed = useEditor()
/** 點了一筆、而且真的換過去了（手機切到「編輯」；再點同一筆也算） */
const emit = defineEmits<{ (e: 'pick'): void }>()
const SCOPES: Array<['all' | 'pack' | 'errors', string]> = [['all', '全部'], ['pack', '只看這個世界包'], ['errors', '只看有錯的']]
const GROUPS: Array<[string, string]> = [['', '不分組'], ['district', '依區'], ['faction', '依勢力'], ['grade', '依等級']]
const STATUS: Record<string, string> = { new: '新增', override: '覆寫' }
const groups = computed(() => GROUPS.filter(([v]) => v === '' || ed.page.groupable.includes(v as 'district')))
/** 這一段的標題：自己包裡的、內建的（分組時內建的再照組分） */
const sectionOf = (it: ListItem): string => (it.status !== 'builtin' ? '這個世界包' : ed.shownGroupBy ? it.group || '（沒寫）' : '內建')
const split = computed(() => ed.shownGroupBy !== '' || new Set(ed.page.items.map(sectionOf)).size > 1)
const headerFor = (i: number): string | null => {
  const now = sectionOf(ed.page.items[i]!)
  return split.value && (i === 0 || sectionOf(ed.page.items[i - 1]!) !== now) ? now : null
}
/** 同名的才寫代號，不然分不出哪一筆 */
const twins = computed(() => { const n = new Map<string, number>(); for (const it of ed.page.items) n.set(it.title, (n.get(it.title) ?? 0) + 1); return n })
const addReason = computed(() => (!ed.table ? '這一種還沒有欄位表（之後）。' : !ed.editable ? '這一種只能看，不能新增。' : null))
/** 還沒存的那一筆在清單上寫標題（任務是 title、其他種類是 name；沒有才用 id）：照引擎清單同一個規則（titleOf） */
const newTitle = computed(() => (ed.draft ? titleOf(ed.table, ed.draft) : (ed.sel?.id ?? '')))
function go(it: ListItem): void { if (ed.select(it.kind, it.id)) emit('pick') }
</script>

<template>
  <aside class="panel cut pad lst" aria-label="清單">
    <div class="tools">
      <div class="line">
        <input v-model="ed.listQuery" class="inp" type="search" :placeholder="`篩這 ${ed.page.total} 筆`" aria-label="篩這份清單" autocomplete="off" data-list-query>
        <ReasonButton free sm :reason="addReason" data-add @go="ed.add()">新增</ReasonButton>
      </div>
      <div class="line">
        <select class="sel" :value="ed.scope" aria-label="看哪些" data-scope @change="ed.scope = ($event.target as HTMLSelectElement).value as 'all'; ed.loaded = 1">
          <option v-for="[v, n] in SCOPES" :key="v" :value="v">{{ n }}</option>
        </select>
        <select v-if="groups.length > 1" class="sel" :value="ed.shownGroupBy" aria-label="分組" @change="ed.groupBy = ($event.target as HTMLSelectElement).value as ''">
          <option v-for="[v, n] in groups" :key="v" :value="v">{{ n }}</option>
        </select>
      </div>
      <div v-if="ed.kind === 'quest' && ed.editable" class="line">
        <ReasonButton free sm data-design-start @go="ed.seriesOpen = false; ed.designOpen = true">請 AI 起草一條</ReasonButton>
        <ReasonButton free sm data-series-start @go="ed.seriesOpen = true">請 AI 起草一個系列</ReasonButton>
      </div>
    </div>
    <button v-if="ed.isNew && ed.sel && ed.sel.kind === ed.kind" type="button" class="lrow on" data-row-new :title="ed.sel.id" @click="emit('pick')">
      <b class="ellipsis" data-row-new-title>{{ newTitle }}</b><small class="k st new">未存</small>
    </button>
    <template v-for="(it, i) in ed.page.items" :key="it.id">
      <div v-if="headerFor(i) !== null" class="gh k">{{ headerFor(i) }}</div>
      <button type="button" class="lrow" :class="{ on: ed.sel?.id === it.id && !ed.isNew }" :title="it.id" data-row @click="go(it)">
        <b class="ellipsis">{{ it.title }}<small v-if="twins.get(it.title)! > 1" class="mono"> {{ it.id }}</small></b>
        <i v-if="it.errors" class="rdot" role="img" aria-label="有錯" />
        <small v-if="STATUS[it.status]" class="k st" :class="it.status">{{ STATUS[it.status] }}</small>
      </button>
    </template>
    <div v-if="!ed.page.items.length" class="empty-note">沒有符合的內容。</div>
    <button v-if="ed.hasMore" type="button" class="btn sm" data-more @click="ed.loaded++">載入更多</button>
  </aside>
</template>

<style scoped>
.lst { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.tools { display: grid; gap: var(--space-2); margin-bottom: var(--space-2); }
.line { display: flex; gap: var(--space-2); min-width: 0; flex-wrap: wrap; }
.inp { flex: 1 1 100px; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-ui) var(--font); }
.sel { flex: 1 1 90px; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-xs) var(--font); }
.gh { padding: var(--space-3) 0 var(--space-1); }
.lrow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; cursor: pointer; width: 100%; font-family: inherit; min-width: 0; }
.lrow:hover { background: var(--bg-3); }
.lrow.on { box-shadow: inset 3px 0 0 var(--a); background: var(--bg-3); }
.lrow small { font-size: var(--fs-tiny); color: var(--ink-3); }
.st { flex: none; }
.ellipsis { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rdot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
.lrow .st.new { color: var(--ok); } .lrow .st.override { color: var(--a); }
@media (--bp-touch) { .lrow { min-height: 44px; } }
</style>
