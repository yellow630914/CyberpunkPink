<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import PersonRow from './PersonRow.vue'
import { splitPassers } from '../../lib/peopleView'
import { useEngine } from '../../stores/engine'

/**
 * 附近的人（共用元件；UI.md 3.1 節、dev/work/M6-people-ui.md 第 2 項；裁決 2：改名、不能互動的自動折疊）。
 * 名單、順序、原因全是引擎的 nearbyPeople（不變式 1348）：`near` 是相鄰而且現在有事可做的，展開；`folded` 是其他看得到的人，預設收起，
 * 一行「還有 N 位在附近（現在不能互動）」，點開每人寫引擎給的原因，帶「走過去」。這裡不排序、不過濾。
 * 主畫面、家園、車廂、子網與渡口都放同一個。展開與否記在 localStorage（讀不到照預設收起）。
 */
const e = useEngine()
const KEY = 'cpp.nearbyPeople.open'
function read(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1' } catch { return false }
}
const open = ref(read())
function toggle() {
  open.value = !open.value
  try { localStorage.setItem(KEY, open.value ? '1' : '0') } catch { /* 寫不進去就只在這一頁有效 */ }
}
const list = computed(() => e.people.nearby())
/** 無名路人（只是背景、不能互動）收成一列，展開才一個一個看；有名字的人照引擎的順序留在上面（M7-npc-gaps） */
const split = computed(() => splitPassers(list.value.folded))
const named = computed(() => split.value.named)
const passers = computed(() => split.value.passers)
const passOpen = ref(false)
</script>

<template>
  <section class="panel cut pad np" data-nearby-people>
    <p class="h">附近的人<Hint title="附近的人">地圖上畫出附近的人；站到人旁邊（含斜角）才能說話，這裡只列現在能互動的人，其他人收在下面。</Hint></p>
    <div v-if="!list.near.length && !list.folded.length" class="empty-note" data-nearby-empty>附近沒有人。</div>
    <PersonRow v-for="p in list.near" :key="p.id" :p="p" />
    <template v-if="list.folded.length">
      <button type="button" class="fold-btn" :aria-expanded="open" data-folded-toggle @click="toggle">還有 {{ list.folded.length }} 位在附近（現在不能互動）<span aria-hidden="true">{{ open ? '▲' : '▼' }}</span></button>
      <div v-if="open" class="fold-list" data-folded-list>
        <PersonRow v-for="p in named" :key="p.id" :p="p" folded />
        <template v-if="passers.length">
          <button type="button" class="fold-btn sub" :aria-expanded="passOpen" data-passers-toggle @click="passOpen = !passOpen">路過的人 {{ passers.length }} 位<span aria-hidden="true">{{ passOpen ? '▲' : '▼' }}</span></button>
          <div v-if="passOpen" data-passers-list>
            <PersonRow v-for="p in passers" :key="p.id" :p="p" folded />
          </div>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
.fold-btn { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); width: 100%; padding: var(--space-3) var(--space-4); background: var(--bg-1); border: 0; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line-2); color: var(--ink-2); font: 700 var(--fs-fine) var(--font); text-align: left; cursor: pointer; margin-bottom: var(--space-3); }
.fold-btn.sub { background: transparent; }
.fold-btn:hover { background: var(--bg-2); }
</style>
