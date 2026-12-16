<script setup lang="ts">
import { computed } from 'vue'
import type { OpinionEndCard } from '../../stores/engine'
import { ENDER_TEXT, outcomeTitle, outcomeTone } from '../../lib/opinionView'

/**
 * 結束的結算卡（UI 6.1）：結果的四級、雙方的分數、後果的每一行（聲望、敵對值、訂閱、公信力、人氣……是引擎結束那一份報告的變更）、帶進來的料各扣了一次的提醒。
 * 句子與數字都是報告的；分數取結束前最後一眼的棋盤（認輸、收買、被帶走時結果還沒結算，不寫分數）。
 */
const props = defineProps<{ end: OpinionEndCard; back: string }>()
const emit = defineEmits<{ (e: 'leave'): void }>()
const w = computed(() => props.end.war)
const scored = computed(() => props.end.action === 'opinion.end' && w.value?.result)
const outsourced = computed(() => w.value?.result?.outsourced ?? null)
const brought = computed(() => w.value?.brought ?? [])
/** 結算的句子：報告的摘要就是每一拍接起來，兩個都寫會同一句出現兩遍；「後果：…」那一拍是下面「後果」清單的同一件事，不重複寫（0iu-C） */
const beatLines = computed(() => props.end.beats.filter((b) => !b.startsWith('後果：')))
const showSummary = computed(() => !!props.end.summary && props.end.beats.join('') !== props.end.summary)
</script>

<template>
  <section class="end panel cut pad" :class="outcomeTone(end.outcome)" data-op-end :data-outcome="end.outcome">
    <h3 data-end-title>{{ outcomeTitle(end.outcome) }}<small>{{ ENDER_TEXT[end.action] ?? '' }}</small></h3>
    <p v-if="scored" class="score" data-end-score>你 {{ w!.result!.you }} 分　對　對手 {{ w!.result!.foe }} 分</p>
    <p v-else-if="w" class="score" data-end-score-live>結束時：你 {{ w.score.you }} 分　對　對手 {{ w.score.foe }} 分</p>
    <p v-if="showSummary" class="sum" data-end-summary>{{ end.summary }}</p>
    <p v-for="(b, i) in beatLines" :key="i" class="ln" data-end-beat>{{ b }}</p>
    <div class="changes" data-end-changes>
      <p class="h">後果</p>
      <p v-for="(c, i) in end.changes" :key="i" class="chg" data-end-change>{{ c }}</p>
      <p v-if="!end.changes.length" class="empty-note">沒有數字上的變化。</p>
    </div>
    <p v-if="brought.length" class="warn" data-end-brought>帶進牌庫的料各扣了 1 次使用次數：{{ brought.map((b) => b.name).join('、') }}。</p>
    <p v-if="outsourced" class="ln" data-end-outsourced>外包：骰 {{ outsourced.roll }}，合計 {{ outsourced.total }}，對 DC {{ outsourced.dc }}。</p>
    <div class="go"><button type="button" class="btn pri" data-end-leave @click="emit('leave')">回到{{ back }}</button></div>
  </section>
</template>

<style scoped>
.end { box-shadow: inset 4px 0 0 var(--a), inset 0 0 0 2px var(--line); display: grid; gap: var(--space-2); }
.end.lose { box-shadow: inset 4px 0 0 var(--hp), inset 0 0 0 2px var(--line); }
.end.draw { box-shadow: inset 4px 0 0 var(--ap), inset 0 0 0 2px var(--line); }
h3 { margin: 0; font-size: var(--fs-section); display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; }
h3 small { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
p { margin: 0; }
.score { font: 900 var(--fs-num) var(--mono); }
.sum { font-weight: 800; line-height: 1.6; }
.ln { color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.chg { font-size: var(--fs-sm); line-height: 1.6; padding-left: var(--space-3); box-shadow: inset 2px 0 0 var(--line-2); }
.warn { color: var(--warn); font-size: var(--fs-sm); }
.go { margin-top: var(--space-2); }
</style>
