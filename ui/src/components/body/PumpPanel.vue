<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 藥泵（戰鬥外替藥泵裝藥；ITEMS 4.1 節、引擎 features/cyberware 的 pump）：身上每一座藥泵的容量與預裝的藥，
 * 從背包選一種藥裝進去（不寫劑數就裝到滿）、或把裡面的藥取出來。放不放得下、裝幾劑夠不夠、戰鬥中不能裝，都是引擎的原因；元件只編排。
 */
const eng = useEngine()
const ui = useUi()
const pumps = computed(() => eng.body.pumps())
const items = computed(() => eng.body.pumpItems())
/** 每一座藥泵各自選的藥 */
const pick = ref<Record<string, string>>({})
const chosen = (uid: string): string => pick.value[uid] ?? items.value.find((i) => i.block === null)?.item ?? items.value[0]?.item ?? ''
function reasonLoad(uid: string): string | null {
  const item = chosen(uid)
  return item ? eng.body.pumpBlock({ uid, item }) : '背包裡沒有可以放進藥泵的藥。'
}
function load(uid: string, name: string): void {
  pick.value[uid] = chosen(uid) // 裝完這一種就用完的話，不換成別種藥
  const why = eng.body.pumpLoad({ uid, item: chosen(uid) })
  ui.toast(why ?? `${name}裝好藥了。`, why ? 'warn' : 'info')
}
function takeOut(uid: string, name: string): void {
  const why = eng.body.pumpLoad({ uid, item: null })
  ui.toast(why ?? `${name}的藥取出來了。`, why ? 'warn' : 'info')
}
</script>

<template>
  <section v-if="pumps.length" class="panel cut pad pumps" data-pump-panel>
    <p class="h">藥泵<Hint title="藥泵">預先裝在藥泵裡的藥，戰鬥中使用不花行動點。裝藥只能在戰鬥外做：藥從背包拿，換一種藥時，原本的藥退回背包。一座藥泵放得下幾劑，由藥泵的型號決定。</Hint></p>
    <div v-for="p in pumps" :key="p.uid" class="pump" :data-pump="p.uid">
      <div class="lrow">
        <span class="grow"><b>{{ p.name }}</b><small v-if="p.loaded" data-loaded>{{ p.loaded.name }}　{{ p.loaded.qty }}／{{ p.capacity }} 劑</small><small v-else data-loaded>空的（最多 {{ p.capacity }} 劑）</small></span>
        <ReasonButton v-if="p.loaded" sm data-act="take" :reason="eng.body.pumpBlock({ uid: p.uid, item: null })" @go="takeOut(p.uid, p.name)">取出</ReasonButton>
      </div>
      <div class="load">
        <select :value="chosen(p.uid)" :aria-label="`${p.name}要裝的藥`" data-pump-item @change="pick[p.uid] = ($event.target as HTMLSelectElement).value">
          <option v-for="i in items" :key="i.item" :value="i.item">{{ i.name }}　×{{ i.qty }}</option>
          <option v-if="!items.length" value="">（背包裡沒有藥）</option>
        </select>
        <ReasonButton sm pri data-act="load" :reason="reasonLoad(p.uid)" @go="load(p.uid, p.name)">裝滿</ReasonButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pumps { display: grid; gap: var(--space-4); align-content: start; }
.pump { display: grid; gap: var(--space-2); }
.load { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: center; }
.load select, .fgsel { max-width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 700 var(--fs-sm) var(--font); }
.load select { flex: 1 1 160px; }
</style>
