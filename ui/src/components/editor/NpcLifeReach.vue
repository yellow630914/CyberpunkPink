<script setup lang="ts">
import { computed } from 'vue'
import { findEntry, winnerOf } from '@engine/src'
import { useEditor } from '../../stores/editor'

/**
 * 右欄「誰會擲」（npc_life 才有；M7-ui-editor-graph；NPC_SYSTEM 第 9 節）：這一列的 who 點名了誰。
 * 只照資料列出：沒寫是所有人；點名的 NPC（點了跳過去；世界裡沒有的標出來）；身分類（跑者、市民、工作人員）。
 * 身分類實際包括哪些人（跑者要看名冊與路徑，執行時才知道）與「這個人這一次擲不擲」（專情的門檻、冷卻、條件）是引擎的規則，
 * 引擎還沒有給介面查的函式，所以這裡不展開、不猜（見回報：需要 `lifeRowReach`）。
 */
const ed = useEditor()
const who = computed<string[]>(() => {
  const w = ed.draft?.who
  return Array.isArray(w) ? w.map(String).filter(x => x !== '') : typeof w === 'string' && w !== '' ? [w] : []
})
const CLASS_NAMES: Record<string, string> = { runner: '跑者（runner）：名冊與走路徑的人，執行時才知道是誰', citizen: '市民（citizen）：資料裡的市民', staff: '工作人員（staff）：資料裡的工作人員' }
const classes = computed(() => who.value.filter(w => w in CLASS_NAMES))
const named = computed(() => who.value.filter(w => !(w in CLASS_NAMES)).map(id => {
  const e = findEntry(ed.view, 'npc', id)
  const name = e ? (winnerOf(e).entry as Record<string, unknown>).name : undefined
  return { id, exists: !!e, name: typeof name === 'string' ? name : '' }
}))
const noWho = computed(() => ed.draft !== null && who.value.length === 0)
</script>

<template>
  <div v-if="!ed.draft" class="empty-note">選一列 NPC 的日子。</div>
  <div v-else class="rc" data-reach>
    <p class="h">這一列會擲到誰<small class="k">照 who 列出；專情的門檻、冷卻與條件是引擎擲的時候才看。</small></p>
    <div v-if="noWho" class="empty-note" data-reach-all>沒寫 who：所有會過自己日子的人。</div>
    <template v-if="named.length">
      <p class="h2">點名的 NPC（{{ named.length }}）</p>
      <button v-for="n in named" :key="n.id" type="button" class="row" :disabled="!n.exists" data-reach-npc @click="ed.select('npc', n.id)">
        <span class="tag">NPC</span><span class="grow"><b>{{ n.name || n.id }}</b><small class="mono">{{ n.id }}</small></span><small v-if="!n.exists" class="miss">世界裡沒有這個人</small>
      </button>
    </template>
    <template v-if="classes.length">
      <p class="h2">身分類（{{ classes.length }}）</p>
      <div v-for="c in classes" :key="c" class="row cls" data-reach-class><span class="tag">身分</span><span class="grow">{{ CLASS_NAMES[c] }}</span></div>
    </template>
  </div>
</template>

<style scoped>
.rc { display: grid; gap: var(--space-3); min-width: 0; }
.h, .h2 { margin: 0; font-weight: 800; font-size: var(--fs-sm); display: grid; gap: var(--space-2); }
.h2 { font-size: var(--fs-fine); color: var(--ink-2); }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; width: 100%; font-size: var(--fs-sm); font-family: inherit; overflow-wrap: anywhere; }
button.row { cursor: pointer; }
.row:disabled { opacity: .7; cursor: default; }
.grow { flex: 1; min-width: 0; display: grid; }
.row small { color: var(--ink-3); font-size: var(--fs-fine); }
.miss { color: var(--danger) !important; font-weight: 800; }
</style>
