<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import type { LoadReport, WorldPack } from '@engine/src'
import Hint from './Hint.vue'
import WorldReport from './WorldReport.vue'
import { useEditor } from '../stores/editor'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { excludedTotal, moveId, playerRows } from '../lib/packView'

/**
 * 這一局的世界包（0kx-C）：舊存檔、或開局時沒勾世界包的那一局，也能在進行中疊上瀏覽器裡的世界包。
 * 疊哪些、能不能疊（進行中的戰鬥對不上新的內容、修復丟錯）全是引擎的 Game.setPacks（store 的 usePacks 轉接）；這裡只選包、照順序交出去、把引擎的原因照實顯示。
 * 已經在用的包改了內容也算有改動（SD-3）：整份內容和現在疊著的比，不只比 id。
 * 做到一半的活動（事件、任務點、委託、場景、要地……）開著時不換：問引擎的 blockOf，沒有活動放行 packs.swap，擋下的原因是那個活動自己的。
 */
const e = useEngine()
const ed = useEditor()
const ui = useUi()
const bag = shallowRef<Map<string, WorldPack>>(new Map())
const chosen = ref<string[]>([])
/** 這一局現在疊著的包（原樣的內容；引擎 store 的 packsInUse） */
const current = shallowRef<WorldPack[]>([])
const busy = ref(false)
const picked = computed(() => chosen.value.map((id) => bag.value.get(id)).filter((p): p is WorldPack => !!p))
const rows = computed(() => [...picked.value, ...[...bag.value.values()].filter((p) => !chosen.value.includes(p.id))])
const same = computed(() => JSON.stringify(picked.value) === JSON.stringify(current.value))
/** 正在用、瀏覽器裡的內容已經改過的包 */
const edited = computed(() => new Set(picked.value.filter((p) => { const now = current.value.find((x) => x.id === p.id); return !!now && JSON.stringify(now) !== JSON.stringify(p) }).map((p) => p.id)))
const readCurrent = (): WorldPack[] => e.packsInUse() as WorldPack[]
async function load(): Promise<void> {
  await ed.flush() // 編輯器剛存的那一筆先寫完
  await ed.refreshList().catch(() => undefined)
  bag.value = new Map((await ed.storedPacks()).map((p) => [p.id, p]))
  current.value = readCurrent()
  chosen.value = current.value.map((p) => p.id).filter((id) => bag.value.has(id))
}
onMounted(() => { void load() })
const toggle = (id: string): void => { chosen.value = chosen.value.includes(id) ? chosen.value.filter((x) => x !== id) : [...chosen.value, id] }
const shift = (id: string, d: -1 | 1): void => { chosen.value = moveId(chosen.value, id, d) }
/** 試載入有筆套不上時的報告：先給玩家看，再按一次才換（套不上的任務線等於拿掉，進度會搬進失效；換了之後不能回退） */
const review = shallowRef<LoadReport | null>(null)
watch(picked, () => { review.value = null })
function apply(): void {
  if (busy.value || same.value) return
  const list = picked.value
  const block = e.blockOf('packs.swap')
  if (block !== null) { ui.toast(`世界包沒有換上：${block}`, 'warn'); return }
  if (!review.value) {
    const pre = e.previewPacks(list).report
    if (pre && playerRows(pre).some((p) => p.status !== 'ok')) { review.value = pre; return }
  }
  busy.value = true
  const why = e.usePacks(list)
  busy.value = false
  if (why !== null) { ui.toast(`世界包沒有換上：${why}`, 'warn'); return }
  current.value = readCurrent()
  review.value = null
  // 開著的別的視窗（交談、商店……）與指路的目的地可能是換掉的內容，照讀檔收掉；設定留著
  for (const d of [...ui.stack]) if (d.name !== 'settings') ui.close(d.id)
  e.world.setDestination(null)
  ui.toast(list.length ? `這一局現在疊著 ${list.length} 個世界包。` : '這一局不疊世界包了。')
}
</script>

<template>
  <div class="wps" data-pack-swap>
    <p class="sgrp">這一局的世界包<Hint>世界包存在這個瀏覽器裡，不會進存檔。內建的世界一定會開啟；勾選的包依順序疊在上面，後面的蓋掉前面的。換包之後，這一局不能回退到換包之前，進行中的任務或事件可能失效；換之前請先存一個檔。要做新的包，請到世界編輯器。</Hint></p>
    <div v-for="p in rows" :key="p.id" class="prow" :class="{ on: chosen.includes(p.id) }" :data-swap-row="p.id">
      <span class="pinfo"><b>{{ p.name }}</b><small>{{ p.id }}・v{{ p.version }}<span v-if="edited.has(p.id)" data-swap-edited>・內容改過，還沒套用</span></small></span>
      <span class="rowacts">
        <template v-if="chosen.includes(p.id)">
          <button type="button" class="btn sm" :aria-label="`${p.name} 上移`" :aria-disabled="chosen.indexOf(p.id) === 0 ? 'true' : undefined" @click="chosen.indexOf(p.id) > 0 && shift(p.id, -1)">上移</button>
          <button type="button" class="btn sm" :aria-label="`${p.name} 下移`" :aria-disabled="chosen.indexOf(p.id) === chosen.length - 1 ? 'true' : undefined" @click="chosen.indexOf(p.id) < chosen.length - 1 && shift(p.id, 1)">下移</button>
        </template>
        <button type="button" class="switch" role="switch" :aria-label="p.name" :aria-checked="chosen.includes(p.id)" :class="{ on: chosen.includes(p.id) }" data-swap-toggle @click="toggle(p.id)" />
      </span>
    </div>
    <p v-if="!rows.length" class="empty-note" data-swap-none>瀏覽器裡還沒有世界包。</p>
    <template v-if="review">
      <p class="t-fine" data-swap-review>{{ excludedTotal(review) }} 筆套不上，不會出現在這一局；進行中的任務在裡面的話，進度也接不下去。</p>
      <WorldReport :report="{ ...review, packs: playerRows(review), warnings: [] }" :packs="picked" />
    </template>
    <div class="go left"><button type="button" class="btn sm pri" :aria-disabled="same || busy ? 'true' : undefined" data-swap-apply @click="apply">{{ review ? '照樣套用' : '套用到這一局' }}</button></div>
  </div>
</template>

<style scoped>
.wps { display: grid; gap: var(--space-3); margin-top: var(--space-3); }
.prow { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; flex-wrap: wrap; background: var(--bg-2); padding: var(--space-3) var(--space-4); min-width: 0; }
.prow.on { box-shadow: inset 3px 0 0 var(--a); }
.pinfo { display: grid; gap: var(--space-1); min-width: 0; flex: 1 1 200px; }
.pinfo small { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.rowacts { display: flex; gap: var(--space-2); align-items: center; }
</style>
