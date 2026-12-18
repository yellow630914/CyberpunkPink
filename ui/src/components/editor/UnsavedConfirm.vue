<script setup lang="ts">
import { useEditor } from '../../stores/editor'

/** 要丟掉還沒存的新一筆時先問一聲（QD-8）：確定才丟。只編排：問的狀態與「丟掉」都是 editor store 的。 */
const ed = useEditor()
</script>

<template>
  <div v-if="ed.pendingDrop" class="ask" role="alertdialog" aria-label="還沒存" data-unsaved-confirm>
    <p class="msg">這一筆還沒存，換掉就沒了。要丟掉嗎？</p>
    <div class="go">
      <button type="button" class="btn sm pri" data-unsaved-yes @click="ed.confirmDrop()">丟掉</button>
      <button type="button" class="btn sm" data-unsaved-no @click="ed.keepDraft()">留著</button>
    </div>
  </div>
</template>

<style scoped>
.ask { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-3); box-shadow: inset 3px 0 0 var(--warn); }
.msg { margin: 0; font-size: var(--fs-sm); }
.go { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
