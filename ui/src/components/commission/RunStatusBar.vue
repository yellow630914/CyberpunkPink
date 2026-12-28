<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { COVER_TEXT } from '../../lib/runMode'
import { withKey } from '../../lib/breakpoints'

/**
 * 地圖下面的狀態列（UI 7.4.2 節）：目標（點了讓地圖上的 ★ 閃一下）、走法、守衛還剩幾個、光線（暫寫「看 N 格」）、帶著的東西（憑證、帶走的人；0h8）；「等一格」（空白鍵）。
 * 全是引擎的：goal 的字與 ★、cover、guardView、gridView.sight；等一格能不能做是引擎的 waitTurn（被擋就顯示它的原因）。
 */
const emit = defineEmits<{ (e: 'star'): void }>()
const e = useEngine()
const ui = useUi()
const v = computed(() => e.commission.view())
const goal = computed(() => e.commission.goal())
/** 守衛還剩幾個：每一組沒倒下的成員人數合計（打倒的成員引擎標 gone） */
const guardsLeft = computed(() => e.commission.guards().reduce((n, g) => n + g.members.filter(m => !m.gone).reduce((t, m) => t + Math.max(1, m.count), 0), 0))
const sight = computed(() => e.world.grid()?.sight ?? null)
/** 帶著的東西（引擎的 carryView：拿到的憑證與帶走的人；0h8）：一個一個寫名字，沒有就不顯示 */
const carry = computed(() => e.commission.carry())
const carried = computed(() => [...carry.value.keys.map(k => `憑證：${k.name}`), ...carry.value.people.map(p => `帶著：${p.name}`)])
async function wait() {
  const r = await e.commission.wait()
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在不能等。', 'warn')
}
</script>

<template>
  <div v-if="v" class="sb" data-run-status>
    <button type="button" class="goal" data-run-goal :aria-disabled="!goal ? 'true' : undefined" :title="goal?.at ? '點了讓地圖上的 ★ 閃一下' : undefined" @click="emit('star')">
      <span class="gt"><b>目標</b>：{{ goal?.text ?? v.brief }}</span><span v-if="goal?.done" class="tag hot">達成了</span>
    </button>
    <span v-if="v.cover" class="chip" data-run-cover>{{ COVER_TEXT[v.cover] ?? v.cover }}</span>
    <span class="chip" data-run-guards>守衛 {{ guardsLeft }}</span>
    <span v-if="sight !== null" class="chip" data-run-light title="目前看得到幾格遠（系統的視野）">光線：看 {{ sight }} 格</span>
    <span v-for="(c, i) in carried" :key="i" class="chip carry" data-run-carry>{{ c }}</span>
    <span class="grow" />
    <ReasonButton sm :reason="null" data-run-wait :title="withKey('原地等一格', '空白鍵')" @go="wait">等一格<kbd>空白</kbd></ReasonButton>
  </div>
</template>

<style scoped>
.sb { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin-top: var(--space-3); font-size: var(--fs-sm); }
.goal { border: 0; padding: var(--space-2) var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); color: var(--ink); font: inherit; text-align: left; cursor: pointer; flex: 1 1 100%; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.goal[aria-disabled='true'] { cursor: default; }
.chip { padding: var(--space-1) var(--space-3); background: var(--bg-2); color: var(--ink-2); font-size: var(--fs-fine); font-weight: 800; }
.chip.carry { background: var(--ram); color: var(--on-chip); }
.grow { flex: 1; }
kbd { margin-left: var(--space-2); }
</style>
