<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { FORGE_TYPES, MEDIA_TYPE_NAME } from '@engine/src/features/media'
import { pct } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 偽造一段素材：類型（醜聞或罪證）與栽在哪一個勢力頭上；寫清楚會擲什麼（引擎的 forgeQuote：DC、加值、成功率與三種結果的品質）。
 * 地點同剪片（gate 是剪片分頁上方的那一句原因）；能不能偽造、為什麼不能，都是引擎的 forgeBlock。
 */
const props = defineProps<{ gate: string | null }>()
const e = useEngine()
const ui = useUi()
const type = ref<(typeof FORGE_TYPES)[number]>(FORGE_TYPES[FORGE_TYPES.length - 1]!)
const faction = ref('')
const factions = computed(() => e.media.factions())
const quote = computed(() => e.media.forgeQuote())
const reason = computed(() => props.gate ?? e.media.forgeBlock({ type: type.value, faction: faction.value }))
async function go(): Promise<void> {
  const r = await e.media.forge({ type: type.value, faction: faction.value })
  if (r.status === 'applied') ui.toast('偽造好了，素材庫多了一段偽造的素材。')
  else ui.toast(r.reason ?? '現在偽造不了。', 'warn')
}
</script>

<template>
  <section class="panel cut pad stack" data-forge>
    <p class="h">偽造<Hint title="偽造">偽造的素材品質低、可信度少 3、風險多 5；只有你自己看得到它是假的。做得好的偽造品質會高一點，但不會變成真的。</Hint></p>
    <div class="fg">
      <label>類型 <select v-model="type" class="inp" data-forge-type><option v-for="t in FORGE_TYPES" :key="t" :value="t">{{ MEDIA_TYPE_NAME[t] }}</option></select></label>
      <label>栽在 <select v-model="faction" class="inp" data-forge-faction><option value="">選一個勢力</option><option v-for="f in factions" :key="f.id" :value="f.id">{{ f.name }}</option></select></label>
    </div>
    <p v-if="quote" class="q" data-forge-quote>
      擲 1d20 ＋ {{ quote.bonus }}（{{ quote.attr_name }}・{{ quote.skill_name }}）對 DC {{ quote.dc }}，成功率 {{ pct(quote.chance) }}・花 {{ quote.minutes }} 分鐘。
      品質：大成功 {{ quote.quality.crit }}、成功 {{ quote.quality.ok }}、失敗 {{ quote.quality.fail }}。
    </p>
    <div class="go"><ReasonButton :reason="reason" data-forge-go @go="go">偽造一段</ReasonButton></div>
  </section>
</template>

<style scoped>
.h { margin: 0; font-weight: 800; }
.fg { display: flex; gap: var(--space-5); flex-wrap: wrap; font-size: var(--fs-sm); align-items: center; }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; }
.q { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); }
</style>
