<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import { useEngine } from '../../stores/engine'
import { awayMoneyKind, lastText } from '../../lib/awayView'
import { heOf } from '../../lib/peopleView'

/**
 * 上一週的結果（名冊對話框最上面一條可以收起的列）：每個人去做了什麼、擲了多少對多少、結果、帶回什麼、出了什麼事。
 * 全部讀引擎的 awayView().last；沒有就不顯示。
 */
const e = useEngine()
const last = computed(() => e.away.view().last)
const open = ref(true)
const kind = computed(() => awayMoneyKind(e.away.pool()))
/** 他／她／對方：照那個人的性別（heOf） */
const heId = (id: string): string => heOf(e.people.npc(id))
</script>

<template>
  <section v-if="last.length" class="panel cut pad strip" data-away-last>
    <button type="button" class="head" :aria-expanded="open" data-away-last-toggle @click="open = !open">
      <b>上一週的派工（{{ last.length }} 人）</b><span class="k">{{ open ? '收起' : '展開' }}</span>
    </button>
    <Hint title="上一週的派工">每週一 06:00 結算：擲一次 d20，加上對方的基本功，對上那一件事的 DC。結果的金額已計入每週帳單的收入。</Hint>
    <div v-if="open" class="rows">
      <div v-for="r in last" :key="r.who" class="r" :data-last-row="r.who">
        <span class="grow"><b>{{ lastText(r).head }}</b></span>
        <span class="mono" data-last-roll>{{ lastText(r).roll }}</span>
        <b class="res" :class="r.outcome" data-last-outcome>{{ lastText(r).outcome }}</b>
        <span class="mono"><MoneyTag :kind="kind" :amount="r.money" :size="12" /><template v-if="r.fee > 0">（{{ heId(r.who) }}拿 {{ r.fee }}）</template></span>
        <span v-if="lastText(r).brought" class="tag" data-last-brought>帶回：{{ lastText(r).brought }}</span>
        <span v-if="lastText(r).trouble" class="tag warn" data-last-trouble>出事：{{ lastText(r).trouble }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.strip { margin-bottom: var(--space-4); display: grid; gap: var(--space-3); }
.head { display: flex; justify-content: space-between; gap: var(--space-3); border: 0; background: transparent; color: var(--ink-1); cursor: pointer; padding: 0; text-align: left; }
.rows { display: grid; gap: var(--space-2); }
.r { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); }
.grow { flex: 1; min-width: 160px; }
.res.great { color: var(--ok); }
.res.success { color: var(--ram); }
.res.fail { color: var(--ink-3); }
.res.mishap { color: var(--warn); }
</style>
