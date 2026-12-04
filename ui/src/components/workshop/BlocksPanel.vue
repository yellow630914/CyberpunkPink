<script setup lang="ts">
import { computed } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { withShared, withVar } from '../../lib/promptEdit'
import Hint from '../Hint.vue'

/** 共用區塊（城市常駐、成人場景規則、戰敗規則）、變數的預設值（城市、貨幣、語言）、內容界線（只讀）。 */
const ws = useWorkshop()
const varTag = (id: string): string => `{{${id}}}`
const NAMES: Record<string, string> = { city: '城市常駐條目', adult_scene: '成人場景規則', defeat: '戰敗規則' }
const VAR_NAMES: Record<string, string> = { city: '城市', currency: '貨幣', language: '輸出語言' }
const blockKeys = computed(() => [...new Set([...Object.keys(ws.ctx.defaults.shared), ...Object.keys(ws.draft.shared)])])
const varKeys = computed(() => [...new Set([...Object.keys(ws.ctx.defaults.vars), ...Object.keys(ws.draft.vars)])])
const limits = computed(() => Object.entries(ws.ctx.defaults.limits))
function blockInput(k: string, e: Event): void {
  const v = (e.target as HTMLTextAreaElement).value
  ws.edit((s) => withShared(s, k, v === ws.ctx.defaults.shared[k] ? null : v))
}
function varInput(k: string, e: Event): void {
  const v = (e.target as HTMLInputElement).value
  ws.edit((s) => withVar(s, k, v === ws.ctx.defaults.vars[k] ? null : v))
}
</script>

<template>
  <div data-blocks>
    <p class="setgrp">共用區塊<Hint title="共用區塊">城市常駐條目每個任務都帶，字數預算 1,500，超過只警告、不截。</Hint></p>
    <div v-for="k in blockKeys" :id="`shared-${k}`" :key="k" class="sec" :class="{ chg: ws.draft.shared[k] !== undefined }" :data-shared="k">
      <div class="sech"><b>{{ NAMES[k] ?? k }}</b><small class="mono">{{ k }}</small><span v-if="ws.draft.shared[k] !== undefined" class="tag hot">已改</span><span class="grow" />
        <button type="button" class="btn sm" :class="{ 'is-unavailable': ws.draft.shared[k] === undefined }" @click="ws.draft.shared[k] !== undefined && ws.edit((s) => withShared(s, k, null))">恢復預設</button></div>
      <div class="two">
        <div><small class="lab">預設</small><pre class="defp" :class="{ empty: ws.ctx.defaults.shared[k] === undefined }">{{ ws.ctx.defaults.shared[k] ?? '預設資料沒有這一塊。' }}</pre></div>
        <label><small class="lab">我改的</small><textarea class="inp" rows="8" :value="ws.draft.shared[k] ?? ws.ctx.defaults.shared[k] ?? ''" :aria-label="`${NAMES[k] ?? k}（我改的）`" @input="blockInput(k, $event)" /></label>
      </div>
    </div>
    <p class="setgrp">變數的預設值</p>
    <div class="grid2" style="--col-min: 260px">
      <label v-for="k in varKeys" :key="k" class="fld" :class="{ chg: ws.draft.vars[k] !== undefined }"><span>{{ VAR_NAMES[k] ?? k }} <span class="mono">{{ varTag(k) }}</span></span>
        <input class="inp" :value="ws.draft.vars[k] ?? ws.ctx.defaults.vars[k] ?? ''" :data-var="k" @input="varInput(k, $event)"></label>
    </div>
    <p class="setgrp">內容界線<Hint title="內容界線">由內容篩選產生，這裡只讀：篩選關掉的題材會把對應的一句列進每一份請求。要改去設定的內容篩選。</Hint></p>
    <div class="locked"><b>只讀：由篩選產生</b><span class="k">{{ limits.length }} 句</span></div>
    <div v-for="[k, v] in limits" :key="k" class="kv"><span class="mono">{{ k }}</span><b>{{ v }}</b></div>
  </div>
</template>
