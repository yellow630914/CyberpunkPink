<script setup lang="ts">
import { computed } from 'vue'
import ItemInfo from './ItemInfo.vue'
import { useEngine } from '../stores/engine'
import { slotName } from '../lib/gearView'
import { infoIdOf } from '../lib/itemInfo'

/**
 * 一個人身上穿著的東西和各自的詳細性能與功用（名冊的成員卡、關係的夥伴穿著共用）。
 * 穿了什麼、每一格的名字是引擎的 gear.dress（dressView）；詳情是共用的 ItemInfo（gear.info）；這裡只編排。
 * 義體不列：引擎的義體清單只讀主角（body.cyber），夥伴的義體要引擎先開讀法。
 */
const props = defineProps<{ actor: string }>()
const eng = useEngine()
const rows = computed(() => (eng.gear.dress(props.actor)?.slots ?? []).filter((s) => s.item !== null).map((s) => ({ slot: s.slot, name: s.name ?? s.item!, id: infoIdOf(eng.gear.inventory(), s.item!) })))
</script>

<template>
  <div class="worn" data-worn-info :data-actor="actor">
    <p v-if="!rows.length" class="empty-note" data-worn-empty>身上沒有穿著什麼。</p>
    <div v-for="r in rows" :key="r.slot" class="wr" :data-worn-slot="r.slot">
      <span class="sn">{{ slotName(r.slot) }}</span><b>{{ r.name }}</b>
      <ItemInfo :id="r.id" fold data-worn-item-info />
    </div>
  </div>
</template>

<style scoped>
.worn { display: grid; gap: var(--space-2); }
.wr { display: grid; grid-template-columns: 3.5em minmax(0, 1fr); gap: var(--space-1) var(--space-3); font-size: var(--fs-sm); align-items: baseline; }
.wr > :last-child { grid-column: 1 / -1; }
.sn { color: var(--ink-3); }
</style>
