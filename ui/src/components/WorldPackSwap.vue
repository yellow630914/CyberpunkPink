<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import type { WorldPack } from '@engine/src'
import Hint from './Hint.vue'
import { useEditor } from '../stores/editor'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { moveId } from '../lib/packView'

/**
 * 這一局的世界包（0kx-C）：舊存檔、或開局時沒勾世界包的那一局，也能在進行中疊上瀏覽器裡的世界包。
 * 疊哪些、能不能疊（進行中的戰鬥對不上新的內容、修復丟錯）全是引擎的 Game.setPacks（store 的 usePacks 轉接）；這裡只選包、照順序交出去、把引擎的原因照實顯示。
 */
const e = useEngine()
const ed = useEditor()
const ui = useUi()
const bag = shallowRef<Map<string, WorldPack>>(new Map())
const chosen = ref<string[]>([])
const current = ref<string[]>([])
const busy = ref(false)
const rows = computed(() => {
  const on = chosen.value.map((id) => bag.value.get(id)).filter((p): p is WorldPack => !!p)
  return [...on, ...[...bag.value.values()].filter((p) => !chosen.value.includes(p.id))]
})
const same = computed(() => chosen.value.length === current.value.length && chosen.value.every((id, i) => id === current.value[i]))
function readCurrent(): string[] { return (e.packsInUse() as Array<{ id?: unknown }>).map((p) => String(p.id ?? '')).filter(Boolean) }
async function load(): Promise<void> {
  await ed.refreshList().catch(() => undefined)
  bag.value = new Map((await ed.storedPacks()).map((p) => [p.id, p]))
  current.value = readCurrent()
  chosen.value = current.value.filter((id) => bag.value.has(id))
}
onMounted(() => { void load() })
const toggle = (id: string): void => { chosen.value = chosen.value.includes(id) ? chosen.value.filter((x) => x !== id) : [...chosen.value, id] }
const shift = (id: string, d: -1 | 1): void => { chosen.value = moveId(chosen.value, id, d) }
function apply(): void {
  if (busy.value || same.value) return
  busy.value = true
  const list = chosen.value.map((id) => bag.value.get(id)).filter((p): p is WorldPack => !!p)
  const why = e.usePacks(list)
  busy.value = false
  if (why !== null) { ui.toast(`世界包沒有換上：${why}`, 'warn'); return }
  current.value = readCurrent()
  ui.toast(list.length ? `這一局現在疊著 ${list.length} 個世界包。` : '這一局不疊世界包了。')
}
</script>

<template>
  <div class="wps" data-pack-swap>
    <p class="sgrp">這一局的世界包<Hint>世界包存在這個瀏覽器裡，不會進存檔。內建的世界一定會開啟；勾選的包依順序疊在上面，後面的蓋掉前面的。換包之後，這一局不能回退到換包之前，進行中的任務或事件可能失效；換之前請先存一個檔。要做新的包，請到世界編輯器。</Hint></p>
    <div v-for="p in rows" :key="p.id" class="prow" :class="{ on: chosen.includes(p.id) }" :data-swap-row="p.id">
      <span class="pinfo"><b>{{ p.name }}</b><small>{{ p.id }}・v{{ p.version }}</small></span>
      <span class="rowacts">
        <template v-if="chosen.includes(p.id)">
          <button type="button" class="btn sm" :aria-label="`${p.name} 上移`" :aria-disabled="chosen.indexOf(p.id) === 0 ? 'true' : undefined" @click="chosen.indexOf(p.id) > 0 && shift(p.id, -1)">上移</button>
          <button type="button" class="btn sm" :aria-label="`${p.name} 下移`" :aria-disabled="chosen.indexOf(p.id) === chosen.length - 1 ? 'true' : undefined" @click="chosen.indexOf(p.id) < chosen.length - 1 && shift(p.id, 1)">下移</button>
        </template>
        <button type="button" class="switch" role="switch" :aria-label="p.name" :aria-checked="chosen.includes(p.id)" :class="{ on: chosen.includes(p.id) }" data-swap-toggle @click="toggle(p.id)" />
      </span>
    </div>
    <p v-if="!rows.length" class="empty-note" data-swap-none>瀏覽器裡還沒有世界包。</p>
    <div class="go left"><button type="button" class="btn sm pri" :aria-disabled="same || busy ? 'true' : undefined" data-swap-apply @click="apply">套用到這一局</button></div>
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
