<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../components/Hint.vue'
import PartWindow from '../components/PartWindow.vue'
import { useEngine } from '../stores/engine'

/**
 * 勢力（0lk-A，人脈視窗的第三個頁簽）：勢力窗口（PartWindow）與各勢力對你的敵對值、下限與最近在傳的閒話。
 * 數字與等級都是引擎的（hostilityRows、buzz.view）；這裡只列出來。
 */
const e = useEngine()
const hostility = computed(() => e.hostilityRows())
const hasWindow = computed(() => e.unreg.windowOptions().length > 0)
const buzzOfFaction = (f: string): string | null => e.buzz.view({ faction: f, here: true, limit: 1 })[0]?.text ?? null
</script>

<template>
  <div data-factions>
  <section v-if="hostility.length || !hasWindow" class="panel cut pad fav" data-hostility-panel>
    <p class="h">敵對值<Hint title="敵對值">下限取永久的與有期限的當中較高的那個；有期限的下限到期就會掉，並寫出還剩幾天。數字由遊戲計算。</Hint></p>
    <div v-if="!hostility.length && !hasWindow" class="empty-note" data-factions-empty>還沒有和任何勢力結怨或結交。</div>
    <div v-for="h in hostility" :key="h.faction" class="frow" :data-hostility-row="h.faction">
      <span class="grow"><b>{{ h.name }}</b><small>{{ h.tier.name }}<template v-if="h.floor > 0">・下限 {{ h.floor }}</template></small>
        <small v-if="h.floor_days !== null" class="warn-t" data-timed-floor>有期限的下限 {{ h.floor }}，剩 {{ h.floor_days }} 天</small>
        <small v-if="buzzOfFaction(h.faction)" data-buzz>最近在傳：{{ buzzOfFaction(h.faction) }}</small></span>
      <b class="mono">{{ h.value }}</b>
    </div>
  </section>
  <PartWindow />
  </div>
</template>

<style scoped>
.grow { flex: 1; min-width: 0; }
.warn-t { color: var(--warn); }
.frow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-3); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); }
.frow small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.frow small.warn-t { color: var(--warn); }
</style>
