<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { VIEWER_TICK_MS, houseName, jitterOf, tierColor } from '../../lib/liveView'

/**
 * 直播的頂列（MEDIA 1.2、UI 1.1 節）：畫面頂部單獨一行，戰鬥、內海戰鬥、成人場景、委託副本、主畫面（時段直播）共用這一個；不依賴戰鬥畫面的版位，別的館也放得進去。
 * 並排：● LIVE、模板、觀看數（引擎的中心值，畫面每隔幾秒在 ±5% 裡起伏、不累加）、級距（冷清、熱、爆各一個顏色）、熱度、最近的亮點、這一場的打賞。
 * 全部讀引擎的 liveView；起伏只是氣氛，不影響任何數字、不寫回引擎。提早收播（活動直播）先確認，再送引擎的 cutLive。
 */
const props = withDefaults(defineProps<{ cut?: boolean }>(), { cut: true })
const e = useEngine()
const ui = useUi()
const s = computed(() => e.live.view().session)

// ---- 觀看數的起伏：每次從中心值算，不看上一次顯示的值 ----
const shown = ref(jitterOf(s.value?.viewers.count ?? 0))
let timer: ReturnType<typeof setInterval> | null = null
const tick = (): void => { shown.value = jitterOf(s.value?.viewers.count ?? 0) }
watch(() => s.value?.viewers.count, tick)
onMounted(() => { timer = setInterval(tick, VIEWER_TICK_MS) })
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

const last = computed(() => s.value?.highlights.at(-1) ?? null)
const doneN = computed(() => s.value?.goals.filter((g) => g.met).length ?? 0)

// ---- 提早收播（活動直播）：先確認 ----
const confirming = ref(false)
const cutWhy = computed(() => e.live.cutBlock())
async function doCut(): Promise<void> {
  const r = await e.live.cut()
  confirming.value = false
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在收不了播。', 'warn')
}
</script>

<template>
  <section v-if="s" class="lb panel cut" :class="`tier-${s.viewers.tier}`" :style="{ '--tier': tierColor(s.viewers.tier) }" aria-label="直播" data-live-bar :data-mode="s.mode">
    <div class="row">
      <b class="onair mono" data-onair><i class="dot" aria-hidden="true" />LIVE</b>
      <span class="nm" data-live-name>{{ s.template.name }}</span>
      <span v-if="s.house" class="tag hot" data-house :data-house-id="s.house.id">{{ houseName(s.house) }}</span>
      <span class="n" data-viewers>觀看 <b class="mono">{{ shown.toLocaleString('en-US') }}</b></span>
      <span class="tag tier" data-tier>{{ s.viewers.tier_name }}</span>
      <span class="n" data-heat>熱度 <b class="mono">{{ s.heat }}</b><small v-if="s.slot" class="mono">／{{ s.slot.cap }}</small></span>
      <span v-if="last" class="n hl" data-highlight>{{ last.name }} <small class="mono">+{{ last.heat }}</small></span>
      <span v-if="s.house && !s.house.gives_tips" class="n" data-tips data-tips-house>打賞 <small data-tips-note>算在館方的打賞裡</small></span>
      <span v-else class="n" data-tips>打賞 <b class="mono">{{ s.tips.toLocaleString('en-US') }}</b></span>
      <span v-if="s.mode === 'activity'" class="n" data-goals>目標 <b class="mono">{{ doneN }}／{{ s.goals.length }}</b></span>
      <span v-if="s.secret" class="tag warn" data-secret>偷播</span>
      <span v-if="s.first_person" class="tag" data-first-person>第一人稱</span>
      <span v-if="s.slot" class="tag" data-half>{{ s.slot.half_done ? '播到一半' : '準備收播' }}</span>
      <span class="grow" />
      <Hint title="直播頂列">觀看數是系統算的中心值（訂閱的基本盤 × 熱度），畫面每隔幾秒在 ±5% 裡起伏，只是氣氛；熱度、目標、打賞都是系統記的。級距：冷清、熱、爆各一個顏色。直播中不能回退。</Hint>
      <template v-if="props.cut && s.mode === 'activity'">
        <ReasonButton v-if="!confirming" sm :reason="cutWhy" data-cut @go="confirming = true">提早收播</ReasonButton>
        <template v-else>
          <span class="t-fine" data-cut-ask>要提早收播嗎？「最多幾次」的目標不算達成。</span>
          <button type="button" class="btn sm" data-cut-no @click="confirming = false">再播一下</button>
          <button type="button" class="btn sm pri" data-cut-yes @click="doCut">收播</button>
        </template>
      </template>
    </div>
  </section>
</template>

<style scoped>
.lb { padding: var(--space-2) var(--space-4); box-shadow: inset 0 0 0 2px var(--tier, var(--line)); }
.row { display: flex; align-items: center; gap: var(--space-2) var(--space-4); flex-wrap: wrap; min-width: 0; }
.row .grow { flex: 1; }
.onair { color: var(--hp); font-weight: 900; font-size: var(--fs-sm); display: inline-flex; align-items: center; gap: var(--space-2); }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--hp); animation: pulse 1.4s ease-in-out infinite; }
.nm { font-weight: 800; font-size: var(--fs-xs); color: var(--ink-2); }
.n { font-size: var(--fs-xs); color: var(--ink-2); display: inline-flex; align-items: baseline; gap: var(--space-2); }
.n b { color: var(--ink); font-size: var(--fs-md); }
.n small { color: var(--ink-3); font-weight: 800; }
.tag.tier { background: var(--tier); color: var(--on-a); }
.tier-cold .tag.tier { color: var(--ink); }
.hl { color: var(--ap); }
@keyframes pulse { 50% { opacity: .35; } }
@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
@media (max-width: 720px) {
  .lb { padding: var(--space-2) var(--space-3); }
  .row { gap: var(--space-2) var(--space-3); }
  .nm { display: none; }
}
</style>
