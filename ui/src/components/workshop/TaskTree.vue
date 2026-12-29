<script setup lang="ts">
import { computed } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { COMMON_TASKS, TREE_MORE, TREE_NAMES, TREE_TOP, treeKeys, type TreeCat } from '../../lib/workshopView'
import { textHas } from '../../i18n/script'

/**
 * 左欄（PROMPTS 2.2；減量方案 5）：先看到文風、常用任務、模型、世界書，其餘收在「進階」，打開過就記住。
 * 收著的時候，進階裡改過的、有錯的、正在看的照樣列在下面。改過的前面一個點，有錯的紅點，有沒處理的衝突的黃點。
 * pick：點了一列（手機的外殼收到就換到「編輯」）。
 */
const emit = defineEmits<{ (e: 'pick'): void }>()
const ws = useWorkshop()
const now = computed<TreeCat | null>(() => (ws.cat === 'task' ? null : ws.cat === 'shared' && ws.sub === 'style' ? 'style' : ws.cat))
function goCat(c: TreeCat): void {
  if (c === 'style') ws.jump({ cat: 'shared', sub: 'style' })
  else ws.jump({ cat: c, ...(c === 'shared' && ws.sub === 'style' ? { sub: 'hard' as const } : {}) })
  emit('pick')
}
function goTask(k: string): void { ws.selectTask(k); emit('pick') }
const all = computed(() => treeKeys(ws.ctx))
const common = computed(() => COMMON_TASKS.filter((k) => all.value.includes(k)))
const marked = (k: string): boolean => ws.errorKeys.has(k) || ws.conflictKeys.has(k) || ws.changedKeys.has(k)
const onTask = (k: string): boolean => ws.cat === 'task' && ws.selected === k
/** 收著時照樣列出來的 */
const outCats = computed(() => TREE_MORE.filter((c) => ws.changedCat.has(c) || now.value === c))
const outTasks = computed(() => all.value.filter((k) => !COMMON_TASKS.includes(k) && (marked(k) || onTask(k))))
const query = computed(() => ws.taskQuery.trim().toLowerCase())
const found = computed(() => all.value.filter((k) => [ws.label(k).name, k].some((x) => textHas(x.toLowerCase(), query.value))))
/** 進階的任務清單：常用的已經在上面，不再列一次 */
const groups = computed(() => ws.groups.map((g) => ({ name: g.name, keys: g.keys.filter((k) => !COMMON_TASKS.includes(k)) })).filter((g) => g.keys.length > 0))
/** 畫面分成幾段：每一段是一個標題與幾個鍵 */
const top = computed(() => (ws.advanced && query.value ? [] : [{ name: '常用任務', keys: common.value }]))
const more = computed(() => (!ws.advanced ? (outTasks.value.length ? [{ name: '', keys: outTasks.value }] : []) : query.value ? [{ name: '', keys: found.value }] : groups.value))
</script>

<template>
  <nav class="tree" aria-label="AI 工坊的分類">
    <button type="button" class="lrow" :class="{ on: now === 'style' }" data-cat="style" @click="goCat('style')"><i v-if="ws.changedCat.has('style')" class="dot" aria-label="改過" data-changed-dot />{{ TREE_NAMES.style }}</button>
    <template v-for="(part, pi) in [top, more]" :key="pi">
      <template v-if="pi === 1">
        <button v-for="c in TREE_TOP" :key="c" type="button" class="lrow" :class="{ on: now === c }" :data-cat="c" @click="goCat(c)"><i v-if="ws.changedCat.has(c)" class="dot" aria-label="改過" data-changed-dot />{{ TREE_NAMES[c] }}</button>
        <button type="button" class="lrow more" :aria-expanded="ws.advanced" data-tree-more @click="ws.setAdvanced(!ws.advanced)"><span class="grow">進階</span><span aria-hidden="true">{{ ws.advanced ? '▾' : '▸' }}</span></button>
        <button v-for="c in ws.advanced ? TREE_MORE : outCats" :key="c" type="button" class="lrow sub" :class="{ on: now === c }" :data-cat="c" @click="goCat(c)"><i v-if="ws.changedCat.has(c)" class="dot" aria-label="改過" data-changed-dot />{{ TREE_NAMES[c] }}</button>
        <input v-if="ws.advanced" v-model="ws.taskQuery" class="inp mt" type="search" placeholder="找任務" aria-label="找任務" data-task-query>
        <p v-if="ws.advanced && query && found.length === 0" class="empty-note">沒有符合的任務。</p>
      </template>
      <template v-for="g in part" :key="g.name">
        <p v-if="g.name" class="h grp">{{ g.name }}</p>
        <button v-for="k in g.keys" :key="k" type="button" class="lrow sub" :class="{ on: onTask(k) }" :title="k" :data-key="k" @click="goTask(k)">
          <i v-if="ws.errorKeys.has(k)" class="dot err" aria-label="有錯" /><i v-else-if="ws.conflictKeys.has(k)" class="dot conf" aria-label="有衝突" data-conflict-dot /><i v-else-if="ws.changedKeys.has(k)" class="dot" aria-label="改過" data-changed-dot />
          <span class="grow">{{ ws.label(k).name }}</span>
        </button>
      </template>
    </template>
  </nav>
</template>
