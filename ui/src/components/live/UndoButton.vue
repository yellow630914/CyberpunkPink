<script setup lang="ts">
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 回退一步的按鈕（工具列用；選單裡的在 StatusBar）：能不能按是 canUndo 而且引擎的 Game.undoBlock() 是 null；
 * 被擋住（直播中、別的活動進行中）時，說明用 undoBlock() 的句子（store 的 undoWhy）。畫面不判斷是哪一種活動。
 */
const e = useEngine()
const ui = useUi()
function go(): void {
  if (!e.undo()) ui.toast(e.undoWhy ?? '現在回退不了。', 'warn')
}
</script>

<template>
  <ReasonButton sm :reason="e.undoWhy" data-undo @go="go">回退</ReasonButton>
</template>
