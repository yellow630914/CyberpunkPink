<script setup lang="ts">
/**
 * 黏在畫面底的一條主要按鈕（視窗模板第 3 步）：三欄的工作台、右邊才是主體的視窗，沒有詳情欄底可以放時用。
 * 放在那一塊內容的最後；內容比畫面長時黏在視窗底，捲到底就停在原位。左邊放關鍵數字（預設插槽），按鈕放 actions。
 */
</script>

<template>
  <div class="abar" data-action-bar>
    <div v-if="$slots.default" class="info"><slot /></div>
    <div class="acts"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.abar { position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 2; display: flex; align-items: center; gap: var(--space-3) var(--space-5); flex-wrap: wrap; margin-top: var(--space-4); padding: var(--space-3) var(--space-5); background: var(--bg-1); box-shadow: inset 0 2px 0 var(--line); }
.info { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-5); min-width: 0; font-size: var(--fs-sm); color: var(--ink-3); }
.info :deep(b) { color: var(--ink); margin-left: var(--space-2); }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; justify-content: flex-end; margin-left: auto; }
</style>
