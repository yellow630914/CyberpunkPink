<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEditor } from '../../stores/editor'
import { useUi } from '../../stores/ui'

/**
 * 編輯區底端那一列：存、還原、複製、有幾個錯。
 * 自己一個元件：ed.typing 一變就要重畫的只有這一列。放在畫面裡的話整張表單會跟著重畫，正在打、還沒送出的字會被蓋回去。
 */
const ed = useEditor()
const ui = useUi()
defineEmits<{ (e: 'save'): void; (e: 'error'): void }>()
const saveReason = computed(() => (ed.typing && !ed.dirty ? null : ed.saveBlock))
const copyReason = computed(() => (!ed.canEdit ? '這一種不能複製。' : null))
function copy(): void { if (ed.copy()) ui.toast('複製好了，id 換成新的；改完按「存下來」。') }
</script>

<template>
  <div class="go">
    <ReasonButton free sm pri :reason="saveReason" title="Ctrl+S" data-save @go="$emit('save')">存下來</ReasonButton>
    <button v-if="ed.dirty" type="button" class="btn sm" data-discard @click="ed.discard()">還原</button>
    <ReasonButton free sm :reason="copyReason" data-copy @go="copy">複製一份</ReasonButton>
    <button v-if="ed.selfCounts.errors" type="button" class="tag errs" data-to-error @click="$emit('error')">{{ ed.selfCounts.errors }} 個錯</button>
  </div>
</template>

<style scoped>
/* 靠左：打完字直接按「存下來」時，後面冒出「還原」也不會把它推開 */
.go { padding-top: var(--space-3); margin: 0; justify-content: flex-start; }
.errs { border: 0; cursor: pointer; font-family: inherit; color: var(--danger); }
</style>
