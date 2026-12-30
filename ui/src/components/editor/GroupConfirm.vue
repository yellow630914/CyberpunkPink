<script setup lang="ts">
import { ref, watch } from 'vue'
import Overlay from '../Overlay.vue'
import { useEditor } from '../../stores/editor'

/** 已經存過的任務改分組，代號要跟著換：問一聲（v0.1.9 H9）。換什麼、能不能換都是 editor store 與引擎的事，這裡只給答案。 */
const ed = useEditor()
const why = ref<string | null>(null)
watch(() => ed.regroup, () => { why.value = null })
</script>

<template>
  <Overlay v-if="ed.regroup" close-on="click" aria-label="改分組" data-group-confirm @close="ed.keepGroup()">
    <div class="ask panel cut pad">
      <p v-if="ed.regroup.builtin" class="msg">內建的任務不能換分組。</p>
      <template v-else>
        <p class="msg">換分組，代號會變成 {{ ed.regroup.id }}。</p>
        <p class="note">{{ ed.regroup.others ? `用到它的 ${ed.regroup.others} 筆一起換。` : '' }}已經接了它的存檔要重新接。</p>
      </template>
      <p v-if="why" class="blocking" data-group-why>{{ why }}</p>
      <div class="go">
        <button v-if="ed.regroup.builtin" type="button" class="btn sm pri" data-group-copy @click="ed.copyToGroup()">複製一份再換</button>
        <button v-else type="button" class="btn sm pri" data-group-yes @click="why = ed.changeGroup()">換掉並存下來</button>
        <button type="button" class="btn sm" data-group-no @click="ed.keepGroup()">不換</button>
      </div>
    </div>
  </Overlay>
</template>

<style scoped>
.ask { width: min(360px, calc(100vw - var(--space-6))); background: var(--bg-1); }
.msg { margin: 0 0 var(--space-3); font-weight: 800; overflow-wrap: anywhere; }
.note { margin: 0 0 var(--space-4); }
.go { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
