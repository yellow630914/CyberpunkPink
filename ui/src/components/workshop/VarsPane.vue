<script setup lang="ts">
import { computed } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { taskLabel } from '../../lib/workshopView'
import Hint from '../Hint.vue'

/** 變數字典（PROMPTS 2.9）：每個變數現在的值（照預覽排出來的那一份）；提示詞組裡寫了、字典裡沒有的列在最上面，點一條跳到那一段。只提醒、不擋。 */
const ws = useWorkshop()
const NAME_FORM = '{{名字}}'
const varTag = (id: string): string => `{{${id}}}`
const view = computed(() => ws.vars)
const OWNER: Record<string, string> = { compose: '組裝時算的' }
const ownerText = (o: string): string => (o.startsWith('task:') ? `任務 ${taskLabel(o.slice(5)).name} 給的` : OWNER[o] ?? `功能 ${o}`)
const short = (v: string): string => (v.length > 120 ? `${v.slice(0, 120)}…` : v)
</script>

<template>
  <div class="pv" data-vars>
    <p class="h">變數字典<Hint>{{ NAME_FORM }} 只認小寫英文、數字與底線。字典裡沒有的變數，送出時換成空字串；每次都會變的變數放前段會讓快取失效。</Hint></p>
    <template v-if="view.outside.length">
      <p class="setgrp">字典裡沒有（{{ view.outside.length }}）</p>
      <button v-for="(o, i) in view.outside" :key="i" type="button" class="iss error" data-outside @click="ws.jumpTo(o)">
        <span class="where">{{ o.path }}</span><span>{{ o.message }}</span>
      </button>
    </template>
    <p class="setgrp">這個任務看得到的變數（{{ view.rows.length }}）</p>
    <div v-for="r in view.rows" :key="r.id" class="vrow" :data-var="r.id">
      <span><b class="mono">{{ varTag(r.id) }}</b> ・ {{ r.name }}</span>
      <span class="vv">{{ r.value ? short(r.value) : r.example ? `（例：${short(r.example)}）` : '（每一次才算得出來）' }}</span>
      <small>{{ ownerText(r.owner) }}・{{ r.volatile ? '每次都會變，不要放前段' : '可以放前段' }}</small>
    </div>
  </div>
</template>
