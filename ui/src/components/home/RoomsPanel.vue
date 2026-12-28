<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { roomTint } from '../../lib/homeView'

/**
 * 房間（UI 第 12 節）：每間一列：名字、格數、家具幾件／家具位、用途（滿足好幾種時是下拉選單，選項就是引擎 roomsView 的「滿足的用途」）、擺著的家具（點了選取）。
 */
const props = defineProps<{ base: string; order: string[]; selected: string | null }>()
const emit = defineEmits<{ (e: 'select', uid: string): void }>()
const e = useEngine()
const ui = useUi()
const rooms = computed(() => e.home.rooms(props.base))
async function choose(zone: string, ev: Event) {
  const r = await e.home.setRoomUse(zone, (ev.target as HTMLSelectElement).value)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在改不了。', 'warn')
}
</script>

<template>
  <div class="rooms" data-rooms>
    <div v-if="!rooms.length" class="empty-note">這一級還沒有畫房間。</div>
    <div v-for="r in rooms" :key="r.zone" class="room" :style="{ '--rc': roomTint(order, r.zone) }" :data-room="r.zone">
      <div class="rh"><b>{{ r.name }}</b><span class="k" data-room-count>{{ r.cells }} 格・家具 {{ r.used }}／{{ r.slots }}</span></div>
      <div class="ru">
        <template v-if="r.fixed_use"><span class="tag" data-room-use>{{ r.fixed_use }}</span></template>
        <template v-else-if="r.qualified.length > 1">
          <label class="sr-only" :for="`use-${r.zone}`">{{ r.name }}的用途</label>
          <select :id="`use-${r.zone}`" class="sel" :value="r.use?.id ?? ''" :data-use-select="r.zone" @change="choose(r.zone, $event)">
            <option v-for="u in r.qualified" :key="u.id" :value="u.id">{{ u.name }}</option>
          </select>
        </template>
        <span v-else-if="r.use" class="tag hot" data-room-use>{{ r.use.name }}</span>
        <span v-else class="tag" data-room-use>沒有用途</span>
        <Hint v-if="r.use && !r.fixed_use" :title="r.use.name" :text="`條件：${r.qualified.find((u) => u.id === r.use!.id)?.need ?? ''}。效果：${r.qualified.find((u) => u.id === r.use!.id)?.effect ?? ''}。`" />
        <Hint v-else-if="!r.fixed_use" title="用途從家具來">房間的用途由裡面的家具推出來；條件同時滿足好幾種時，自己選一種。</Hint>
      </div>
      <p v-if="r.garage_tip" class="t-fine" data-garage-tip>擺上{{ r.garage_tip.item }}就是{{ r.garage_tip.use }}<template v-if="r.garage_tip.shops.length">（{{ r.garage_tip.shops.join('、') }}有賣）</template></p>
      <div class="chips"><button v-for="f in r.furniture" :key="f.uid" type="button" class="fchip" :class="{ on: selected === f.uid }" @click="emit('select', f.uid)">{{ f.name }}</button></div>
    </div>
  </div>
</template>

<style scoped>
.rooms { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.room { background: var(--bg-2); padding: var(--space-3) var(--space-4); box-shadow: inset 3px 0 0 var(--rc, var(--line-2)); }
.rh { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-3); }
.ru { display: flex; align-items: center; gap: var(--space-3); margin: var(--space-3) 0; flex-wrap: wrap; }
.sel { font: 800 var(--fs-sm) var(--font); padding: var(--space-2) var(--space-3); background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--a); color: var(--ink); max-width: 100%; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.fchip { font-size: var(--fs-fine); font-weight: 800; padding: var(--space-2) var(--space-3); border-radius: 999px; background: var(--bg-1); color: var(--ink-2); border: 0; cursor: pointer; }
.fchip.on { background: var(--a); color: var(--on-a); }
</style>
