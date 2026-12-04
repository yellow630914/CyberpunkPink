<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { sentEntries, stInfo } from '../../lib/stView'
import Hint from '../Hint.vue'

/**
 * 預覽（PROMPTS 2.2、3.x）：用草稿把一份請求照實際的順序排出來，不送出任何東西。每一塊標位置、來源、字數、快取斷點與成人區塊；
 * 世界書每一條標狀態；預算條。輸入是最近五樓裡這個任務跑過的那一步（只在記憶體，讀檔之後就沒了）。
 */
const ws = useWorkshop()
const open = ref<string | null>(null)
const p = computed(() => ws.preview)
const pct = (n: number, b: number): number => Math.min(100, (n / Math.max(1, b)) * 100)
const fmt = (n: number): string => n.toLocaleString('en-US')
/** 匯入的酒館預設（M7-st-chat）：這一次送了哪些條目；預覽一律照「不收預填」排 */
const st = computed(() => (p.value.ok ? p.value.view.preview.composed.st : undefined))
const sent = computed(() => sentEntries(st.value, new Map((stInfo(ws.draft.imported)?.rows ?? []).map((r) => [r.id, r.name]))))
const roleOf = (i: number): string => (p.value.ok ? p.value.view.preview.composed.blocks[i]?.role ?? '' : '')
function step(d: number): void {
  const r = p.value
  if (r.ok) ws.pick = (ws.pick + d + r.count) % r.count
}
</script>

<template>
  <div class="pv" data-preview>
    <p class="h">預覽<Hint>用現在畫面上的草稿把請求排出來，不送出任何東西；改一個字，這裡就重排一次。</Hint></p>
    <div class="segs"><button type="button" :class="{ on: !ws.adult }" data-route="normal" @click="ws.adult = false">一般路由</button><button type="button" :class="{ on: ws.adult }" data-route="adult" @click="ws.adult = true">成人路由</button></div>
    <p v-if="!p.ok" class="empty-note" data-preview-empty>{{ p.why }}</p>
    <template v-else>
      <div class="kv" style="max-width: none"><span>輸入</span><b data-input-label>{{ p.label }}</b></div>
      <div v-if="p.count > 1" class="go left" style="margin-top: 0"><button type="button" class="btn sm" @click="step(-1)">上一則</button><button type="button" class="btn sm" @click="step(1)">下一則</button><small class="t-fine">共 {{ p.count }} 則</small></div>
      <div class="kv" style="max-width: none"><span>字數</span><b data-chars>{{ fmt(p.view.chars.total) }}（system {{ fmt(p.view.chars.system) }}、messages {{ fmt(p.view.chars.messages) }}）</b></div>

      <div v-if="st" class="st-pv" data-st-preview>
        <p class="note" data-st-preview-note>預覽照「不收預填」排：{{ st.prefill ? '這份預設有預填，寫在本次要求的最後（「請以下面這段開頭寫」），不是最後一則 assistant。' : '這份預設沒有預填。' }}現在的 Claude 模型不收預填；收預填的服務商實際送出時會不一樣。</p>
        <p class="setgrp">這一次送了哪些條目（{{ sent.items.length }}）</p>
        <div class="st-sent" data-st-sent>
          <span v-for="it in sent.items" :key="it.id" class="tag" :data-st-sent-item="it.id">{{ it.name }}<small>・{{ it.role }}</small></span>
          <span v-if="sent.items.length === 0" class="empty-note">沒有（前段的條目都沒開或巨集算完是空的）。</span>
        </div>
        <small class="t-fine">對話紀錄 {{ sent.history }} 則。</small>
      </div>

      <p class="setgrp">字數預算</p>
      <div v-for="b in p.view.budgets" :key="b.id" class="bud" :data-budget="b.id" :class="{ over: b.over }">
        <span>{{ b.label }}</span><span :class="{ 'warn-t': b.over }">{{ fmt(b.chars) }}／{{ fmt(b.budget) }}</span>
        <span class="bbar"><i :class="{ over: b.over }" :style="{ width: `${pct(b.chars, b.budget)}%` }" /></span>
      </div>

      <p class="setgrp">請求的每一塊（{{ p.view.rows.length }}）</p>
      <template v-for="r in p.view.rows" :key="r.index">
        <button type="button" class="pblk" :class="{ cache: r.cache, adult: r.adult }" :data-block="r.id" :aria-expanded="open === r.id" @click="open = open === r.id ? null : r.id">
          <small class="mono">{{ r.index + 1 }}</small>
          <span class="nm">{{ r.id }}<small> ・{{ r.where === 'system' ? 'system' : 'messages' }}・{{ r.sourceLabel }}<template v-if="roleOf(r.index)">・{{ roleOf(r.index) }}</template><template v-if="r.adult">・成人區塊</template></small></span>
          <small>{{ fmt(r.chars) }} 字</small>
        </button>
        <pre v-if="open === r.id" class="ptext">{{ r.text }}</pre>
        <div v-if="r.cache" class="cut-mark" data-cache-mark>── 快取斷點 {{ r.cacheNo === 1 ? '①' : r.cacheNo === 2 ? '②' : r.cacheNo }} ──</div>
      </template>

      <p class="setgrp">世界書（{{ p.view.lore.length }}）</p>
      <p v-if="p.view.lore.length === 0" class="empty-note">沒有世界書的條目。</p>
      <div v-for="h in p.view.lore" :key="h.id" class="lore-row" :class="{ off: !h.sent }" :data-lore="h.id">
        <span>{{ h.name }}<small v-if="h.adult"> ・成人</small></span><small :class="{ 'warn-t': h.status === 'over_budget' }">{{ h.statusLabel }}</small><small>{{ h.chars === null ? '—' : `${h.approx ? '約 ' : ''}${fmt(h.chars)} 字` }}</small>
      </div>
      <p v-if="ws.previewProblemList.length" class="note mt">{{ ws.previewProblemList.map((x) => x.message).join(' ') }}</p>
    </template>
  </div>
</template>

<style>
/* 預覽裡匯入的酒館預設那一段（M7-ui-st） */
.aw .st-pv { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--b); }
.aw .st-sent { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.aw .st-sent .tag small { font-weight: 500; color: var(--ink-3); }
</style>
