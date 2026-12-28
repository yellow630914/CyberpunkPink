<script setup lang="ts">
import { computed } from 'vue'
import MoneyTag from '../MoneyTag.vue'
import { useEngine } from '../../stores/engine'
import type { ActiveView } from '../../lib/opinionView'

/**
 * 收買的卡（UI 6.1）：對手開價時跳出來。價錢是引擎的 offer；接受會怎樣讀規則表（戰役算敗、公信力 −N），在委託裡另加一行「這件委託會失敗」與委託人的好感。
 */
const props = defineProps<{ v: ActiveView; busy: boolean }>()
const emit = defineEmits<{ (e: 'answer', accept: boolean): void }>()
const e = useEngine()
const rules = computed(() => e.opinion.rules().bribe)
const inCommission = computed(() => props.v.face !== null)
</script>

<template>
  <section class="card panel cut pad" data-bribe role="alertdialog" aria-label="對手開價收買">
    <h3>{{ v.foe.name }}開價收買：<MoneyTag kind="cash" :amount="v.offer ?? 0" data-bribe-price /></h3>
    <ul>
      <li data-bribe-effect>接受：拿錢，這一場算敗，公信力 −{{ rules.cred }}。</li>
      <li v-if="inCommission" class="bad" data-bribe-fail>這件委託會失敗（委託人的好感 −{{ rules.favor }}）。</li>
      <li>拒絕：這一回合照常打下去。這是一個選擇，不是攻擊。</li>
    </ul>
    <!-- 按鈕靠左：右上角的選單（Esc）打開時蓋住卡片右邊，「拒絕」會按不到（v0.1.7 F23） -->
    <div class="go left">
      <button type="button" class="btn" :aria-disabled="busy || undefined" data-bribe-accept @click="busy ? undefined : emit('answer', true)">接受</button>
      <button type="button" class="btn pri" :aria-disabled="busy || undefined" data-bribe-decline @click="busy ? undefined : emit('answer', false)">拒絕</button>
    </div>
  </section>
</template>

<style scoped>
.card { box-shadow: inset 4px 0 0 var(--warn), inset 0 0 0 2px var(--line); display: grid; gap: var(--space-3); }
h3 { margin: 0; font-size: var(--fs-card); display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
ul { margin: 0; padding-left: var(--space-5); display: grid; gap: var(--space-1); font-size: var(--fs-sm); }
.bad { color: var(--warn); font-weight: 800; }
.go { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
