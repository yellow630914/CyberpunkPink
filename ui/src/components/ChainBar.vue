<script setup lang="ts">
import { computed } from 'vue'
import type { StepActions, StepRecord, StepStatus } from '@engine/src'

/**
 * 任務鏈列：最新一條鏈的每一步一顆標籤（狀態用顏色與字，不只靠顏色），AI 的那幾步可以重試或改用規則，擲骰那一步可以重擲。
 * 只顯示與呼叫：每一步能不能按、按了怎麼算，都是引擎的事（store 的 retryStep、useRules、reroll）。
 */
/** name：每一步的白話名字（引擎的 stepName；M7-live-text，和判定卡同一份）。沒給用下面的舊表 */
const props = defineProps<{ steps: StepRecord[]; busy: boolean; actions: (stepId: string) => StepActions; name?: (stepId: string) => string }>()
const emit = defineEmits<{ (e: 'retry', id: string): void; (e: 'rules', id: string): void; (e: 'reroll', id: string): void }>()
const NAME: Record<string, string> = { roll: '擲骰', judge: '判定', hint: '提示', person: '人物', reward: '獎勵', relate: '關係', text: '正文', apply: '寫入結果', frame: '框架', design: '寫零件', deliver: '交貨' }
const STATUS: Record<StepStatus, string> = { waiting: '等待', running: '進行中', done: '完成', failed: '出錯', fallback: '改用規則', skipped: '略過' }
/** 名字：引擎查不到（回的就是 id）或沒給，退回自己的小表，再不行才寫 id（0as U28：不再為了名字丟例外） */
const nameOf = (id: string): string => {
  if (id === 'apply') return NAME.apply! // 引擎的白話名「套用」玩家看不懂：這一步是把結果寫進遊戲（只改顯示）
  const n = props.name ? props.name(id) : ''
  return n && n !== id ? n : NAME[id] ?? id
}
/**
 * 只放現在卡住的那一步（0as U31）：出錯的第一步；沒有出錯就是進行中的那一步；都沒有就是最後一步。
 * 其餘的步驟收進「前面的步驟」，要看才展開；一整條鏈十幾顆按鈕排成一排看不出哪一顆是現在要按的。
 */
const nowId = computed(() => (props.steps.find((x) => x.status === 'failed') ?? props.steps.find((x) => x.status === 'running') ?? props.steps.at(-1))?.id ?? null)
const others = computed(() => props.steps.filter((x) => x.id !== nowId.value))
const now = computed(() => props.steps.find((x) => x.id === nowId.value) ?? null)
const sum = (): string => {
  const n = others.value.length
  const done = others.value.filter((x) => x.status === 'done' || x.status === 'fallback' || x.status === 'skipped').length
  return `前面的 ${n} 步（${done} 步完成；點開看）`
}
const anyAct = (id: string): boolean => { const a = props.actions(id); return a.retry === null || a.useRules === null || a.reroll === null }
</script>

<template>
  <div class="chainbar" aria-label="任務鏈" data-chainbar>
    <div v-if="now" class="cs now" :class="now.status" :data-step="now.id" data-chain-now>
      <span class="stt">目前這一步：</span>
      <span class="nm">{{ nameOf(now.id) }}</span>
      <span class="stt">{{ STATUS[now.status] }}</span>
      <!-- 哪些按鈕能按由引擎說了算（stepActions）：null 是可以，字串是不能的原因，不能的不顯示 -->
      <span v-if="anyAct(now.id)" class="acts">
        <button v-if="actions(now.id).retry === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('retry', now.id)">重試</button>
        <button v-if="actions(now.id).useRules === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('rules', now.id)">用規則</button>
        <button v-if="actions(now.id).reroll === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('reroll', now.id)">重擲</button>
      </span>
    </div>
    <details v-if="others.length" class="olds" data-chain-olds>
      <summary>{{ sum() }}</summary>
      <div class="oldrow">
        <div v-for="s in others" :key="s.id" class="cs" :class="s.status" :data-step="s.id">
          <span class="nm">{{ nameOf(s.id) }}</span>
          <span class="stt">{{ STATUS[s.status] }}</span>
          <span v-if="anyAct(s.id)" class="acts">
            <button v-if="actions(s.id).retry === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('retry', s.id)">重試</button>
            <button v-if="actions(s.id).useRules === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('rules', s.id)">用規則</button>
            <button v-if="actions(s.id).reroll === null" type="button" class="btn sm" :aria-disabled="busy ? 'true' : undefined" @click="!busy && emit('reroll', s.id)">重擲</button>
          </span>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.chainbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); }
.cs { display: inline-flex; align-items: center; gap: var(--space-2); padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--kc, var(--line-2)); font-size: var(--fs-fine); font-weight: 800; }
.cs .stt { color: var(--kc, var(--ink-3)); }
.cs.done { --kc: var(--ok); } .cs.running { --kc: var(--a); } .cs.failed { --kc: var(--hp); } .cs.fallback { --kc: var(--ap); } .cs.skipped { opacity: .55; }
.acts { display: inline-flex; gap: var(--space-2); }
.olds { flex-basis: 100%; }
.olds summary { cursor: pointer; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.oldrow { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }
</style>
