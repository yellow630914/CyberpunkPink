<script setup lang="ts">
import type { WorldKind } from '../stores/engine'
import { WORLD_NAME, type SavedWorld } from '../lib/engineSave'

/**
 * 存到一格已經有存檔、而且存的是另一個世界時的提醒（UI-formal-2）。
 * 只負責顯示與回報按了哪個；世界對不對得上是 saves.worldClash 問引擎的存檔記錄，覆蓋照舊走 saves.saveTo。
 */
defineProps<{ slot: number; saved: SavedWorld; now: WorldKind }>()
defineEmits<{ yes: []; no: [] }>()
</script>

<template>
  <div class="warnbox" role="alertdialog" aria-label="覆蓋存檔確認" data-save-clash>
    <p><b>第 {{ slot + 1 }} 格存的是「{{ WORLD_NAME[saved] }}」的局，這一局是「{{ WORLD_NAME[now] }}」。</b>覆蓋之後那一局就沒有了，要覆蓋嗎？</p>
    <div class="go"><button type="button" class="btn" data-save-clash-no @click="$emit('no')">再想想</button><button type="button" class="btn pri" data-save-clash-yes @click="$emit('yes')">覆蓋</button></div>
  </div>
</template>

<style scoped>
.warnbox { display: grid; gap: var(--space-2); margin-top: var(--space-3); padding: var(--space-3); background: var(--bg-1); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); }
.warnbox p { margin: 0; }
</style>
