<script setup lang="ts">
import { computed } from 'vue'
import type { PromptProblem } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { LEVEL_NAME, taskLabel } from '../../lib/workshopView'
import Hint from '../Hint.vue'

/** 檢查（PROMPTS 2.10）：只提醒、不擋存檔，也不換回預設。點一條跳到那一段。 */
const ws = useWorkshop()
const LEVELS = ['error', 'warning', 'info'] as const
const all = computed<PromptProblem[]>(() => [...ws.problems, ...ws.previewProblemList])
const by = (l: (typeof LEVELS)[number]): PromptProblem[] => all.value.filter((p) => p.level === l)
const where = (p: PromptProblem): string => [p.task ? taskLabel(p.task).name : '', p.section ?? '', p.path].filter(Boolean).join('／')
</script>

<template>
  <div class="pv" data-checks>
    <p class="h">檢查<Hint>只提醒、不擋存檔：每一條都有位置，點下去跳到那一段。「請 AI 看一下」在試跑那張（第 24 張）。</Hint></p>
    <div class="chips"><span class="tag" :class="{ warn: ws.counts.error }" data-count-error>錯誤 {{ ws.counts.error }}</span><span class="tag" data-count-warning>警告 {{ ws.counts.warning }}</span><span class="tag" data-count-info>提醒 {{ ws.counts.info }}</span></div>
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
