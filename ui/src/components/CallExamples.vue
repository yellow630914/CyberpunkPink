<script setup lang="ts">
// 稱呼範例（0cs-6D）：輸入框下一排可以點的字，點了只是把字交給父層填進輸入框（玩家照樣自己改、自己寫）。
// 清單與排序是引擎的 callExamples；這裡不篩、不提示，也不是白名單。
defineProps<{ items: Array<{ id: string; text: string; group: string | null }> }>()
const emit = defineEmits<{ pick: [text: string] }>()
</script>

<template>
  <div v-if="items.length" class="exs" data-call-examples>
    <button v-for="x in items" :key="x.id" type="button" class="ex" :title="x.group ?? undefined" data-call-example @click="emit('pick', x.text)">{{ x.text }}</button>
  </div>
</template>

<style scoped>
.exs { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ex { background: var(--bg-term); color: var(--ink-2); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-1) var(--space-3); font: 600 var(--fs-sm) var(--font); cursor: pointer; }
.ex:hover, .ex:focus-visible { color: var(--ink); box-shadow: inset 0 0 0 2px var(--a); }
</style>
