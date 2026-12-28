<script setup lang="ts">
/** 重寫之前「想怎麼改」那一格（v0.1.8 S5）：選填，空著就是單純換一個寫法；寫的字原樣送出。 */
const text = defineModel<string>({ required: true })
</script>

<template>
  <label class="rw"><span class="k">想怎麼改（可以不寫）</span><textarea v-model="text" class="inp" rows="2" data-rewrite-wish /></label>
</template>

<style scoped>
.rw { display: grid; gap: var(--space-1); flex: 1 1 100%; min-width: 0; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); resize: vertical; }
</style>
