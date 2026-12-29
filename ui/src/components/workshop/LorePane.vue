<script setup lang="ts">
import { computed, nextTick } from 'vue'
import type { LoreMode } from '@engine/src/features/lore'
import { LORE_STATUS_LABEL } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { MODE_NAMES, keysOfText, modeName } from '../../lib/loreEdit'
import { fmtNum } from '../../lib/workshopFormat'
import Hint from '../Hint.vue'

/**
 * 世界書（PROMPTS 第 9 節）：列出世界裡的 lore_entry（內建與世界包）和這一組提示詞的 overrides／added。改的都寫進提示詞組（草稿，按「存下來」才生效），**不改世界包**；
 * 點一條在它底下打開；找條目的比對和世界編輯器找人的是同一把。條目怎麼讀、狀態怎麼判斷（常駐、觸發、沒命中、停用、成人、題材被關、還沒揭露、超出預算）、預算怎麼算全是引擎的；預覽那一份請求排出來之後每一條的狀態與字數、預算直接讀引擎的預覽。
 */
const ws = useWorkshop()
const rows = computed(() => ws.loreShown)
const mineCount = computed(() => ws.loreList.filter((r) => r.changed || r.origin === 'added').length)
const sel = computed(() => ws.loreSel)
const pv = computed(() => ws.lorePreview)
const statuses = computed(() => new Map(pv.value.ok ? pv.value.view.lore.map((x) => [x.id, x] as const) : []))
const statusOf = (id: string) => statuses.value.get(id) ?? null
const selBase = computed(() => (sel.value ? ws.loreBaseOf(sel.value.id) : null))
const selStatus = computed(() => (sel.value ? statusOf(sel.value.id) : null))
const keysText = computed(() => sel.value?.entry.key.join('、') ?? '')
const added = computed(() => sel.value?.origin === 'added')
const TASKS = computed(() => ['narrate', 'judge'].filter((k) => ws.ctx.tasks.has(k)))
const gateText = computed(() => {
  const g = sel.value?.entry.gate
  return g && (g.flags.length > 0 || g.minSink > 0) ? `旗標 ${g.flags.join('、') || '—'}・沉溺 ${g.minSink} 以上` : ''
})
/** 列上的狀態：只寫看得出差別的（送出、超出預算、還沒揭露……），沒命中、停用、和注入方式同一個詞的不寫 */
const noteOf = (r: { id: string; entry: { mode: LoreMode } }) => { const x = statusOf(r.id); return x && x.status !== 'idle' && x.status !== 'off' && x.statusLabel !== modeName(r.entry.mode) ? x : null }
/** 點一條就在它底下打開，再點收起來 */
async function pick(id: string): Promise<void> {
  ws.loreSelId = ws.loreSelId === id ? '' : id
  await nextTick()
  document.getElementById(`lore-${id}`)?.scrollIntoView?.({ block: 'nearest' })
}
const setMode = (m: LoreMode): void => { if (sel.value) ws.editLore(sel.value.id, { mode: m }) }
function toggle(id: string, mode: LoreMode): void { ws.editLore(id, { mode: mode === 'off' ? (ws.loreBaseOf(id)?.mode !== 'off' ? ws.loreBaseOf(id)?.mode ?? 'keyword' : 'keyword') : 'off' }) }
const stateTone = (s: string): string => (s === 'constant' || s === 'triggered' ? 'ok' : s === 'over_budget' || s === 'gated' ? 'warn' : '')
</script>

<template>
<div data-lore-pane>
  <h3>世界書<Hint title="世界書">只寫散文：氣氛、歷史、用語、人物與勢力的公開面貌、地方的樣子。規則與數字不放世界書。這裡改的、新增的只存在這一組提示詞，不動世界包。秘密拆成「公開」與「揭露後」兩條，後者要達到條件才存在。</Hint></h3>

  <div class="lore-find">
    <input v-model="ws.loreQuery" class="inp" type="search" placeholder="找條目：名字、關鍵字、內容" aria-label="找世界書的條目" data-lore-query>
    <button v-if="mineCount || ws.loreMine" type="button" class="btn sm" :class="{ pri: ws.loreMine }" :aria-pressed="ws.loreMine" data-lore-mine @click="ws.loreMine = !ws.loreMine">改過 {{ mineCount }}</button>
    <button type="button" class="btn sm" data-addlore @click="ws.addLore()">新增條目</button>
  </div>
  <details class="fold" data-lore-pv><summary>這一次會送哪些、用多少字</summary>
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
  </details>
  <p v-if="ws.loreList.length === 0" class="empty-note" data-lore-empty>這個世界沒有世界書的條目。</p>
  <p v-else-if="rows.length === 0" class="empty-note" data-lore-none>沒有符合的條目。</p>
  <div class="row-list" data-lore-list>
    <div v-for="r in rows" :id="`lore-${r.id}`" :key="r.id" class="lore-item" :class="{ on: sel?.id === r.id }" :data-lore="r.id">
      <div class="lore-line" :class="{ 'is-off': r.entry.mode === 'off' }">
        <button type="button" class="lrow sub pick" :aria-expanded="sel?.id === r.id" @click="pick(r.id)">
          <span class="grow">{{ r.entry.name }}</span>
          <span v-if="r.origin === 'added' || r.changed" class="tag hot">{{ r.origin === 'added' ? '新增' : '已改' }}</span>
          <small>{{ modeName(r.entry.mode) }}</small>
          <small v-if="noteOf(r)" :class="stateTone(noteOf(r)!.status)" data-lore-status>{{ noteOf(r)!.statusLabel }}</small>
        </button>
        <button type="button" class="switch" :class="{ on: r.entry.mode !== 'off' }" :aria-pressed="r.entry.mode !== 'off'" :aria-label="`${r.entry.name}：${r.entry.mode === 'off' ? '啟用' : '停用'}`" data-lore-toggle @click="toggle(r.id, r.entry.mode)" />
      </div>
      <div v-if="sel && sel.id === r.id" class="lore-edit">
        <p v-if="selStatus" class="note" data-lore-sel-status>預覽時：{{ LORE_STATUS_LABEL[selStatus.status] }}{{ selStatus.chars != null ? `・${selStatus.approx ? '約 ' : ''}${fmtNum(selStatus.chars)} 字` : '' }}</p>
        <label v-if="added" class="fld"><span>名稱</span><input class="inp" :value="sel.entry.name" data-lore-name @input="ws.renameLore(sel!.id, ($event.target as HTMLInputElement).value)"></label>
        <div class="setrow" :class="{ chg: sel.fields.includes('mode') || sel.fields.includes('disable') }"><span class="nm">注入方式<Hint><p v-for="m in MODE_NAMES" :key="m.id"><b>{{ m.name }}</b>：{{ m.when }}。</p></Hint></span>
          <span class="segs"><button v-for="m in MODE_NAMES" :key="m.id" type="button" :class="{ on: sel.entry.mode === m.id }" :data-mode="m.id" @click="setMode(m.id)">{{ m.name }}</button></span>
          <span v-if="selBase" class="df">原本：{{ modeName(selBase.mode) }}</span></div>
        <label class="fld" :class="{ chg: sel.fields.includes('key') }"><span>關鍵字<Hint>比對前繁簡兩種寫法都比。用頓號、逗號或換行分開。</Hint></span>
          <input class="inp" :value="keysText" data-lore-keys @change="ws.editLore(sel!.id, { key: keysOfText(($event.target as HTMLInputElement).value) })"></label>
        <div class="grid2 ro" style="--col-min: 200px">
          <div v-if="sel.entry.adult" class="setrow off"><span class="nm">成人向</span><span class="val">只在成人路由送</span><span class="df">只讀</span></div>
          <div v-if="gateText" class="setrow off"><span class="nm">揭露條件</span><span class="val">{{ gateText }}</span><span class="df">只讀</span></div>
          <div v-if="sel.entry.districts.length" class="setrow off"><span class="nm">哪些區</span><span class="val">{{ sel.entry.districts.join('、') }}</span><span class="df">只讀</span></div>
          <div v-if="sel.entry.layer" class="setrow off"><span class="nm">哪一層</span><span class="val">{{ sel.entry.layer === 'net' ? '內海' : '現實' }}</span><span class="df">只讀</span></div>
        </div>
        <label class="fld" :class="{ chg: sel.fields.includes('content') }"><span>內容・{{ fmtNum(sel.entry.content.length) }} 字</span>
          <textarea class="inp" rows="8" :value="sel.entry.content" data-lore-content @input="ws.editLore(sel!.id, { content: ($event.target as HTMLTextAreaElement).value })" /></label>
        <div class="go"><button v-if="added || sel.changed" type="button" class="btn sm" data-lore-reset @click="ws.resetLore(sel.id)">{{ added ? '刪掉這一條' : '恢復成世界包的樣子' }}</button></div>
      </div>
    </div>
  </div>
</div>
</template>

<style scoped>
.lore-ctl { display: grid; gap: var(--space-3); max-width: 480px; }
.lore-find { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin: var(--space-3) 0; }
.lore-find .inp { flex: 1 1 200px; width: auto; }
.fold { margin-bottom: var(--space-3); }
.lore-item { min-width: 0; }
.lore-edit { padding: var(--space-4); background: var(--bg-1); box-shadow: inset 2px 0 0 var(--a); }
.lore-line { display: flex; gap: var(--space-3); align-items: center; min-width: 0; }
.lore-line .pick { flex: 1; min-width: 0; }
.lore-item.on .pick { box-shadow: inset 0 0 0 2px var(--a); }
.lore-line.is-off { opacity: .6; }
.lore-line .pick small { display: inline; margin-left: var(--space-3); white-space: nowrap; }
.lore-line .ok { color: var(--ok); }
.lore-line .warn { color: var(--warn); }
.pick { flex-wrap: wrap; }
.over { color: var(--warn); }
.fld.chg > span, .setrow.chg { box-shadow: none; }
.fld.chg > span::after { content: "已改"; margin-left: var(--space-3); color: var(--a); font-size: var(--fs-tiny); }
.ro { margin-bottom: var(--space-3); }
</style>
