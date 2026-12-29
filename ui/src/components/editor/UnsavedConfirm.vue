<script setup lang="ts">
import { ref, watch } from 'vue'
import Overlay from '../Overlay.vue'
import { useEditor } from '../../stores/editor'

/**
 * 換掉還沒存的一筆之前問一聲（QD-8；v0.1.9 E1 收成一個浮層）。要不要問、問完做什麼都是 editor store 的 guard；這裡只給三個答案。
 * 只有畫面層那一個（host）會畫；面板裡掛的不畫（QuestDesignPanel 還留著一個）。
 */
defineProps<{ host?: boolean; reveal?: boolean }>()
const ed = useEditor()
const why = ref<string | null>(null)
watch(() => ed.asking, () => { why.value = null })
function save(): void { why.value = ed.saveThenGo() }
</script>

<template>
  <Overlay v-if="host && ed.asking" close-on="click" aria-label="還沒存" data-unsaved-confirm @close="ed.keepDraft()">
    <div class="ask panel cut pad">
      <p class="msg">這一筆還沒存。</p>
      <p v-if="why" class="blocking" data-unsaved-why>{{ why }}</p>
      <div class="go">
        <button type="button" class="btn sm pri" data-unsaved-save @click="save">存下來再換</button>
        <button type="button" class="btn sm" data-unsaved-yes @click="ed.confirmDrop()">丟掉</button>
        <button type="button" class="btn sm" data-unsaved-no @click="ed.keepDraft()">留著</button>
      </div>
    </div>
  </Overlay>
</template>

<style scoped>
.ask { width: min(360px, calc(100vw - var(--space-6))); background: var(--bg-1); }
.msg { margin: 0 0 var(--space-4); font-weight: 800; }
.go { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
