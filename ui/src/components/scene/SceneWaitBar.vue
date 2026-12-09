<script setup lang="ts">
import { waitText } from '../../lib/scene/sceneFlow'

/**
 * 成人場景等 AI 時的等待列（0bj）：正在等哪一步、等了多久；「停下」永遠可按（按下去丟掉還在等的那一步，照規則收尾）；
 * 等太久（slow）才多出「重試」與「改用規則繼續」；對方的回合沒走完時寫原因並給「重試對方的回合」。
 * 只轉出按鈕的事件，不判斷規則；時間與步驟名由 sceneFlow 給。
 */
defineProps<{
  running: boolean
  step: string
  secs: number
  slow: boolean
  /** 引擎說鏈停在半路（某個 AI 步驟失敗）：那一步的名字 */
  pausedStep?: string | null
  /** 沒走完的原因（對方的回合、玩家的一步） */
  problem?: { text: string; kind: 'partner' | 'act' | 'finish' } | null
  canRules: boolean
}>()
const emit = defineEmits<{ (e: 'stop'): void; (e: 'retry'): void; (e: 'rules'): void }>()
</script>

<template>
  <div class="wait" role="status" data-wait>
    <p v-if="running" class="t" data-wait-text>{{ waitText(step, secs) }}<template v-if="slow">等太久了，可以重試，或改用規則繼續。</template></p>
    <p v-else-if="pausedStep" class="t" data-wait-paused>「{{ pausedStep }}」沒有走完（AI 沒有回應，或回應不合格）。</p>
    <p v-if="problem" class="t warn" data-wait-problem>{{ problem.text }}</p>
    <div class="bt">
      <button type="button" class="btn sm" data-wait-stop @click="emit('stop')">停下</button>
      <button v-if="slow || pausedStep || problem" type="button" class="btn sm" data-wait-retry @click="emit('retry')">{{ problem?.kind === 'partner' ? '重試對方的回合' : '重試' }}</button>
      <button v-if="(slow || pausedStep || problem) && canRules" type="button" class="btn sm" data-wait-rules @click="emit('rules')">改用規則繼續</button>
    </div>
  </div>
</template>

<style scoped>
.wait { display: grid; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: color-mix(in srgb, var(--ap) 14%, var(--bg-2)); box-shadow: inset 3px 0 0 var(--ap); }
.t { margin: 0; font-size: var(--fs-sm); font-weight: 800; overflow-wrap: anywhere; }
.t.warn { color: var(--ink); }
.bt { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
