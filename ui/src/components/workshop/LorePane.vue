<script setup lang="ts">
import { computed } from 'vue'
import type { LoreMode } from '@engine/src/features/lore'
import { LORE_STATUS_LABEL } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { MODE_NAMES, keysOfText, modeName } from '../../lib/loreEdit'
import { fmtNum } from '../../lib/workshopFormat'
import Hint from '../Hint.vue'

/**
 * 世界書（PROMPTS 第 9 節）：列出世界裡的 lore_entry（內建與世界包）和這一組提示詞的 overrides／added。改的都寫進提示詞組（草稿，按「存下來」才生效），**不改世界包**；
 * 條目怎麼讀、狀態怎麼判斷（常駐、觸發、沒命中、停用、成人、題材被關、還沒揭露、超出預算）、預算怎麼算全是引擎的；預覽那一份請求排出來之後每一條的狀態與字數、預算直接讀引擎的預覽。
 */
const ws = useWorkshop()
const rows = computed(() => ws.loreList)
const sel = computed(() => ws.loreSel)
const pv = computed(() => ws.lorePreview)
const statusOf = (id: string) => (pv.value.ok ? pv.value.view.lore.find((x) => x.id === id) ?? null : null)
const selBase = computed(() => (sel.value ? ws.loreBaseOf(sel.value.id) : null))
const selStatus = computed(() => (sel.value ? statusOf(sel.value.id) : null))
const keysText = computed(() => sel.value?.entry.key.join('、') ?? '')
const added = computed(() => sel.value?.origin === 'added')
const TASKS = computed(() => ['narrate', 'judge'].filter((k) => ws.ctx.tasks.has(k)))
const gateText = computed(() => {
  const g = sel.value?.entry.gate
  return g && (g.flags.length > 0 || g.minSink > 0) ? `旗標 ${g.flags.join('、') || '—'}・沉溺 ${g.minSink} 以上` : '沒有（一直存在）'
})
const setMode = (m: LoreMode): void => { if (sel.value) ws.editLore(sel.value.id, { mode: m }) }
function toggle(id: string, mode: LoreMode): void { ws.editLore(id, { mode: mode === 'off' ? (ws.loreBaseOf(id)?.mode !== 'off' ? ws.loreBaseOf(id)?.mode ?? 'keyword' : 'keyword') : 'off' }) }
const stateTone = (s: string): string => (s === 'constant' || s === 'triggered' ? 'ok' : s === 'over_budget' || s === 'gated' ? 'warn' : '')
</script>

<template>
<div data-lore-pane>
  <h3>世界書<Hint title="世界書">只寫散文：氣氛、歷史、用語、人物與勢力的公開面貌、地方的樣子。規則與數字不放世界書。條目在世界裡（內建與世界包）；這裡改的只寫進這一組提示詞（overrides），不動世界包；新增的條目也只在這一組。秘密靠 gate 保護：拆成「公開」與「揭露後」兩條，後者要旗標或沉溺才存在。</Hint></h3>

  <p class="setgrp">預覽時的狀態與預算</p>
  <div class="lore-ctl">
    <label class="fld"><span>用哪個任務的請求排</span>
      <select v-model="ws.loreTask" class="inp sel" data-lore-task aria-label="用哪個任務的請求排">
        <option v-for="k in TASKS" :key="k" :value="k">{{ ws.label(k).name }}</option>
      </select>
    </label>
    <div class="setrow"><span class="nm">成人路由<Hint>成人條目只在成人路由送；開著看成人條目的狀態。</Hint></span><button type="button" class="switch" :class="{ on: ws.loreAdult }" :aria-pressed="ws.loreAdult" aria-label="成人路由" data-lore-adult @click="ws.loreAdult = !ws.loreAdult" /></div>
  </div>
  <p v-if="!pv.ok" class="note" data-lore-nopreview>{{ pv.why }}</p>
  <template v-else>
    <p class="note" data-lore-from>用「{{ pv.label }}」排出的請求。</p>
    <div v-for="b in pv.view.budgets" :key="b.id" class="bud" :data-budget="b.id">
      <span>{{ b.label }}</span><span :class="{ over: b.over }">{{ fmtNum(b.chars) }}／{{ fmtNum(b.budget) }}{{ b.over ? '・超出' : '' }}</span>
      <span class="bbar"><i :class="{ over: b.over }" :style="{ width: `${Math.min(100, (b.chars / Math.max(1, b.budget)) * 100)}%` }" /></span>
    </div>
  </template>

  <p class="setgrp">條目 {{ rows.length }}</p>
  <p v-if="rows.length === 0" class="empty-note" data-lore-empty>這個世界沒有世界書的條目。按「新增條目」寫一條（只存在這一組提示詞）。</p>
  <div class="row-list" data-lore-list>
    <div v-for="r in rows" :key="r.id" class="lore-line" :class="{ on: sel?.id === r.id, 'is-off': r.entry.mode === 'off' }" :data-lore="r.id">
      <button type="button" class="lrow sub pick" :aria-pressed="sel?.id === r.id" @click="ws.loreSelId = r.id">
        <span class="grow">{{ r.entry.name }}<small class="mono">{{ r.origin === 'added' ? '這組新增' : r.changed ? '改過' : '世界' }}</small></span>
        <small>{{ modeName(r.entry.mode) }}</small>
        <small v-if="statusOf(r.id)" :class="stateTone(statusOf(r.id)!.status)" data-lore-status>{{ statusOf(r.id)!.statusLabel }}</small>
        <small v-if="statusOf(r.id)?.chars != null">{{ statusOf(r.id)!.approx ? '約 ' : '' }}{{ fmtNum(statusOf(r.id)!.chars!) }} 字</small>
      </button>
      <button type="button" class="switch" :class="{ on: r.entry.mode !== 'off' }" :aria-pressed="r.entry.mode !== 'off'" :aria-label="`${r.entry.name}：${r.entry.mode === 'off' ? '啟用' : '停用'}`" data-lore-toggle @click="toggle(r.id, r.entry.mode)" />
    </div>
  </div>
  <div class="go left"><button type="button" class="btn sm" data-addlore @click="ws.addLore()">新增條目</button></div>

  <template v-if="sel">
    <p class="setgrp">{{ sel.entry.name }}<small class="mono lid">{{ sel.id }}</small></p>
    <p v-if="selStatus" class="note" data-lore-sel-status>預覽時：{{ LORE_STATUS_LABEL[selStatus.status] }}。</p>
    <label v-if="added" class="fld"><span>名稱</span><input class="inp" :value="sel.entry.name" data-lore-name @input="ws.renameLore(sel!.id, ($event.target as HTMLInputElement).value)"></label>
    <div class="setrow" :class="{ chg: sel.fields.includes('mode') || sel.fields.includes('disable') }"><span class="nm">注入方式<Hint><p v-for="m in MODE_NAMES" :key="m.id"><b>{{ m.name }}</b>：{{ m.when }}。</p></Hint></span>
      <span class="segs"><button v-for="m in MODE_NAMES" :key="m.id" type="button" :class="{ on: sel.entry.mode === m.id }" :data-mode="m.id" @click="setMode(m.id)">{{ m.name }}</button></span>
      <span v-if="selBase" class="df">原本：{{ modeName(selBase.mode) }}</span></div>
    <label class="fld" :class="{ chg: sel.fields.includes('key') }"><span>關鍵字（key）<Hint>比對前繁簡兩種寫法都比。用頓號、逗號或換行分開。</Hint></span>
      <input class="inp" :value="keysText" data-lore-keys @change="ws.editLore(sel!.id, { key: keysOfText(($event.target as HTMLInputElement).value) })"></label>
    <div class="grid2 ro" style="--col-min: 200px">
      <div class="setrow off"><span class="nm">成人向</span><span class="val">{{ sel.entry.adult ? '是（只在成人路由送）' : '否' }}</span><span class="df">只讀</span></div>
      <div class="setrow off"><span class="nm">揭露條件（gate）</span><span class="val">{{ gateText }}</span><span class="df">只讀</span></div>
      <div v-if="sel.entry.districts.length" class="setrow off"><span class="nm">哪些區</span><span class="val">{{ sel.entry.districts.join('、') }}</span><span class="df">只讀</span></div>
      <div v-if="sel.entry.layer" class="setrow off"><span class="nm">哪一層</span><span class="val">{{ sel.entry.layer === 'net' ? '內海' : '現實' }}</span><span class="df">只讀</span></div>
    </div>
    <label class="fld" :class="{ chg: sel.fields.includes('content') }"><span>內容（content）・{{ fmtNum(sel.entry.content.length) }} 字</span>
      <textarea class="inp" rows="8" :value="sel.entry.content" data-lore-content @input="ws.editLore(sel!.id, { content: ($event.target as HTMLTextAreaElement).value })" /></label>
    <div class="go"><button type="button" class="btn sm" :class="{ 'is-unavailable': !added && !sel.changed }" :aria-disabled="(!added && !sel.changed) || undefined" data-lore-reset @click="(added || sel.changed) && ws.resetLore(sel.id)">{{ added ? '刪掉這一條' : '恢復成世界包的樣子' }}</button></div>
  </template>
</div>
</template>

<style scoped>
.lore-ctl { display: grid; gap: var(--space-3); max-width: 480px; }
.lore-line { display: flex; gap: var(--space-3); align-items: center; min-width: 0; }
.lore-line .pick { flex: 1; min-width: 0; }
.lore-line.on .pick { box-shadow: inset 0 0 0 2px var(--a); }
.lore-line.is-off { opacity: .6; }
.lore-line .pick small { display: inline; margin-left: var(--space-3); white-space: nowrap; }
.lore-line .pick .grow small { display: block; margin-left: 0; }
.lore-line .ok { color: var(--ok); }
.lore-line .warn { color: var(--warn); }
.pick { flex-wrap: wrap; }
.lid { margin-left: var(--space-3); color: var(--ink-3); font-size: var(--fs-fine); }
.mono { font-family: var(--mono); }
.over { color: var(--warn); }
.fld.chg > span, .setrow.chg { box-shadow: none; }
.fld.chg > span::after { content: "已改"; margin-left: var(--space-3); color: var(--a); font-size: var(--fs-tiny); }
.ro { margin-bottom: var(--space-3); }
</style>
