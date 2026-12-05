<script setup lang="ts">
import { computed } from 'vue'
import type { PromptProblem } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { LEVEL_NAME } from '../../lib/workshopView'
import { kindText } from '../../lib/workshopFormat'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'

/** 檢查（PROMPTS 2.10）：只提醒、不擋存檔，也不換回預設。點一條跳到那一段。 */
const ws = useWorkshop()
const LEVELS = ['error', 'warning', 'info'] as const
const all = computed<PromptProblem[]>(() => [...ws.problems, ...ws.previewProblemList])
const by = (l: (typeof LEVELS)[number]): PromptProblem[] => all.value.filter((p) => p.level === l)
const rv = computed(() => ws.reviewState)
const rres = computed(() => rv.value.result)
const reviewWhy = computed(() => (rv.value.running ? '正在看。' : null))
const where = (p: PromptProblem): string => [p.task ? ws.label(p.task).name : '', p.section ?? '', p.path].filter(Boolean).join('／')
</script>

<template>
  <div class="pv" data-checks>
    <p class="h">檢查<Hint>只提醒、不擋存檔：每一條都有位置，點下去跳到那一段。「請 AI 看一下」讓 AI 讀你改過的提示詞，只提建議，不擋、不改。</Hint></p>
    <div class="chips"><span class="tag" :class="{ warn: ws.counts.error }" data-count-error>錯誤 {{ ws.counts.error }}</span><span class="tag" data-count-warning>警告 {{ ws.counts.warning }}</span><span class="tag" data-count-info>提醒 {{ ws.counts.info }}</span></div>
    <div class="rev" data-review>
      <p class="setgrp">請 AI 看一下<Hint title="請 AI 看一下">讀你改過、新增的文字塊和現在有效的硬規則，找矛盾、模糊、互相打架的地方。只建議：不擋存檔、不自動改。結果一條一條列在下面，點一條跳到那一段。</Hint></p>
      <div class="go left">
        <ReasonButton free sm :reason="reviewWhy" @go="ws.runReviewNow()"><span data-review-run>{{ rv.running ? '看的時候…' : '請 AI 看一下' }}</span></ReasonButton>
        <button v-if="rv.running" type="button" class="btn sm" data-review-cancel @click="ws.cancelReview()">取消</button>
      </div>
      <template v-if="rres">
        <p v-if="rres.status === 'empty'" class="empty-note" data-review-empty>你還沒有改過任何文字塊，沒有東西可以看。</p>
        <p v-else-if="rres.status === 'unavailable'" class="note" data-review-unavailable>AI 現在沒有回應（關著、或這個來源不能用），這一次沒有建議。{{ rres.error ? `原因：${kindText(rres.error.kind)}。` : '' }}</p>
        <p v-else-if="rres.status === 'failed'" class="note" data-review-failed>沒有看成：{{ rres.error ? `${kindText(rres.error.kind)}：${rres.error.message}` : '失敗' }}</p>
        <p v-else-if="rres.status === 'cancelled'" class="empty-note">已取消。</p>
        <template v-else>
          <p class="note" data-review-count>看了 {{ rres.plan.input.blocks.length }} 塊{{ rres.plan.omitted ? `（超過上限，${rres.plan.omitted} 塊沒送）` : '' }}，{{ rres.items.length ? `${rres.items.length} 條建議` : '沒有意見' }}。</p>
          <button v-for="(it, i) in rres.items" :key="i" type="button" class="iss review" :data-block="it.block" data-review-item @click="ws.jumpBlock(it.block)">
            <span class="where">{{ it.kindLabel }}・{{ it.label }}{{ it.withLabel ? `　和　${it.withLabel}` : '' }}</span>
            <q v-if="it.excerpt" class="exc">{{ it.excerpt }}</q>
            <span>{{ it.problem }}</span>
            <span v-if="it.fix" class="sug">建議：{{ it.fix }}</span>
          </button>
        </template>
      </template>
    </div>
    <template v-if="ws.notes.length">
      <p class="setgrp">引擎收這一組時的提醒</p>
      <div v-for="(n, i) in ws.notes" :key="i" class="iss info" data-note><span>{{ n }}</span></div>
    </template>
    <p v-if="all.length === 0" class="empty-note">沒有問題。</p>
    <template v-for="l in LEVELS" :key="l">
      <template v-if="by(l).length">
        <p class="setgrp">{{ LEVEL_NAME[l] }}（{{ by(l).length }}）</p>
        <button v-for="(p, i) in by(l)" :key="i" type="button" class="iss" :class="l" :data-code="p.code" @click="ws.jumpTo(p)">
          <span class="where">{{ p.code }}・{{ where(p) }}</span><span>{{ p.message }}</span>
        </button>
      </template>
    </template>
  </div>
</template>

<style scoped>
.rev { margin: var(--space-3) 0; }
.iss.review { margin-top: var(--space-2); }
.exc { color: var(--ink-3); font-size: var(--fs-fine); quotes: "「" "」"; overflow-wrap: anywhere; }
.sug { color: var(--ink-2); }
</style>
