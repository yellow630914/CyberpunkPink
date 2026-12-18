<script setup lang="ts">
import type { MountRow } from '../../lib/scene/mountView'
import { lockText, mountPartText } from '../../lib/scene/mountView'

/**
 * 角色卡的「掛在身上的東西」（0kn-S4 掛載；LEWD_SYSTEM「掛載」）：場景結束時帶出場的東西，每一件一列——名字、掛在哪、鎖與鑰匙、解開的按鈕。
 * 資料全是引擎的（mountView.ts 轉的 mountInfos）；按「解開」只送出去（emit），做不做得到、檢定、花多久都是引擎的。
 * 場景進行中不能在這裡解開（要在場景裡用行動「解開」），按鈕用 aria-disabled 灰掉、原因寫在 title（畫面的灰按鈕慣例：UISND-1）。
 */
defineProps<{ rows: MountRow[]; hide: boolean; sceneOn: boolean; busy?: boolean }>()
const emit = defineEmits<{ (e: 'unmount', actor: string, item: string): void }>()
</script>

<template>
  <div v-if="rows.length" class="panel cut pad" data-mounts>
    <p class="h">掛在身上的東西</p>
    <div v-for="r in rows" :key="r.actor" class="row" :data-mount-actor="r.actor">
      <b class="who">{{ r.name }}</b>
      <div v-for="m in r.mounts" :key="m.item" class="it" :data-mount-item="m.item">
        <span class="nm">「{{ m.name }}」掛在{{ mountPartText(m, hide) }}</span>
        <span v-if="m.locked" class="tag" :class="{ warn: !m.has_key }" data-mount-lock>{{ lockText(m) }}</span>
        <span v-for="t in m.grants" :key="t" class="tag" data-mount-grant>{{ t }}</span>
        <button type="button" class="btn sm" :class="{ 'is-unavailable': sceneOn || busy }" :aria-disabled="sceneOn || busy ? 'true' : undefined" data-mount-unmount :title="sceneOn ? '場景進行中：要在場景裡用「解開」這個行動。' : undefined" @click="emit('unmount', r.actor, m.item)">解開</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.row { padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); display: grid; gap: var(--space-2); }
.it { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.nm { font-weight: 700; }
</style>
