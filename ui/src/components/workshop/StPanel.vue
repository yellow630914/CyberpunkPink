<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RegexRule } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useUi } from '../../stores/ui'
import { KIND_NAME, REPORT_PARTS, ST_ENTRY_MAX, ST_FOLD_CHARS, ST_NOTICE, countsLine, itemLine, stInfo, whatName } from '../../lib/stView'
import Hint from '../Hint.vue'

/**
 * 酒館預設與世界書的匯入（M7-ui-st；PROMPTS 2.6）。只編排：匯入在 Worker 裡跑、有逾時（stores/workshop.ts → lib/stImport.ts）；
 * 開關與單選是引擎的 setStEntry、setStImported；放進提示詞組是引擎的 applyStImport；改字與還原是引擎的 editStEntry、restoreStEntry（M7-small-al-p）。
 * 匯入的東西原樣顯示：條目文字、正則的替換字串、報告裡的名字與原因全部當文字（插值），不把它當 HTML 塞進頁面，也不加任何內容檢查。
 */
const ws = useWorkshop()
const ui = useUi()
const file = ref<HTMLInputElement | null>(null)
const pasted = ref('')

const run = computed(() => ws.stRun)
const info = computed(() => stInfo(ws.draft.imported))
const result = computed(() => (ws.stRun.phase === 'done' ? ws.stRun.result : null))
const busy = computed(() => ws.stRun.phase === 'running')
/** 正則：剛匯入的報告（還沒放進去也看得到）；沒有報告時看這一組裡來自酒館的 */
const regexes = computed<RegexRule[]>(() => (result.value ? result.value.regex : ws.draft.regex.filter((x) => x.from === 'SillyTavern')))
const showRegex = (r: RegexRule): string => (r.replace.length > ST_FOLD_CHARS && ws.stOpen !== `regex:${r.id}` ? `${r.replace.slice(0, ST_FOLD_CHARS)}…` : r.replace)
const where = (r: RegexRule): string => `${(r.places ?? ['output']).includes('input') ? '玩家的輸入' : ''}${(r.places ?? ['output']).length > 1 ? '、' : ''}${(r.places ?? ['output']).includes('output') ? 'AI 的輸出' : ''}`
const scopeName = (r: RegexRule): string => (r.scope === 'display' ? '只改顯示' : r.scope === 'prompt' ? '只改送給模型的歷史' : '改存檔的正文')
/** 改字被引擎擋下來的原因（只有格式上的）；改好了就清掉 */
const editErr = ref<{ id: string; why: string } | null>(null)
function onEdit(id: string, e: Event): void {
  const why = ws.stText(id, (e.target as HTMLTextAreaElement).value)
  editErr.value = why ? { id, why } : null
}
function onRestore(id: string): void { ws.stRestore(id); editErr.value = null }
const toggleOpen = (key: string): void => { ws.stOpen = ws.stOpen === key ? null : key }

async function importText(name: string, text: string): Promise<void> { await ws.stImportFile(name, text) }
async function onFile(e: Event): Promise<void> {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  const why = ws.stTooBig(f.size)
  if (why) ui.toast(why, 'warn')
  else await importText(f.name, await f.text())
  if (file.value) file.value.value = ''
}
function apply(): void {
  const r = ws.stApply()
  if (!r.ok) return
  ui.toast(`${r.replaced ? `換掉了原本匯入的「${r.replaced}」。` : ''}放進這一組了；按「存下來」才會存進瀏覽器、交給引擎。`)
}
const applyText = computed(() => (result.value?.kind === 'worldbook' ? '放進世界書' : '放進這一組'))
const replaceNote = computed(() => {
  const r = result.value
  const old = r?.block ? info.value : null
  return old ? `這一組已經有匯入的「${old.name}」，放進去會換掉它，包括你在條目上改過的字（一個提示詞組只有一個匯入區塊）。` : ''
})
const preview = (): void => ws.jump({ cat: 'task', key: 'narrate', side: 'preview' })
</script>

<template>
  <div data-st-page class="st-page">
    <h3>酒館預設<Hint title="酒館預設">匯入 SillyTavern 的 chat completion 預設與世界書。預設只影響寫正文；腳本一律不執行。匯入的內容照原樣用、原樣顯示。</Hint></h3>

    <div class="st-notice" data-st-ack>
      <p class="st-notice-text">{{ ST_NOTICE }}</p>
      <button v-if="!ws.stAck" type="button" class="btn sm pri" data-st-ack-btn @click="ws.stAck = true">我知道了</button>
    </div>

    <template v-if="ws.stAck">
      <div class="go left">
        <input ref="file" type="file" accept=".json,application/json" class="sr-only" aria-label="選一個酒館預設或世界書的檔案" data-st-pick @change="onFile">
        <button type="button" class="btn sm" :aria-disabled="busy || undefined" @click="!busy && file?.click()">選一個檔案</button>
        <button type="button" class="btn sm" :aria-disabled="busy || !pasted.trim() || undefined" data-st-paste-go @click="!busy && pasted.trim() && importText('貼上的內容', pasted)">匯入貼上的內容</button>
      </div>
      <textarea v-model="pasted" class="inp mt" rows="3" placeholder="也可以把酒館預設或世界書的 JSON 貼在這裡" aria-label="貼上酒館預設或世界書的 JSON" data-st-paste />
    </template>

    <p v-if="run.phase === 'running'" class="st-running" data-st-running role="status">
      正在背景匯入「{{ run.file }}」…<button type="button" class="btn sm" data-st-cancel @click="ws.stCancel()">取消</button>
    </p>
    <div v-else-if="run.phase === 'failed'" class="st-failed" data-st-failed role="alert">
      <b>「{{ run.file }}」沒有匯入。</b>
      <span>{{ run.why }}</span>
    </div>

    <div v-if="result" class="st-report" data-st-report>
      <div class="st-rhead">
        <b>匯入報告：{{ run.phase === 'done' ? run.file : '' }}</b>
        <span v-if="result.kind" class="tag">{{ KIND_NAME[result.kind] ?? result.kind }}</span>
        <span class="grow" />
        <button type="button" class="btn sm" data-st-dismiss @click="ws.stDismiss()">收起報告</button>
      </div>
      <p class="note" data-st-counts>{{ countsLine(result) }}</p>
      <p v-if="!result.ok" class="note">這份檔案沒有東西可以放進提示詞組。</p>
      <template v-for="[key, label] in REPORT_PARTS" :key="key">
        <template v-if="result.report[key].length">
          <p class="setgrp">{{ label }}（{{ result.report[key].length }}）</p>
          <div v-for="(it, i) in result.report[key]" :key="i" class="st-item" :class="key" data-st-item :data-st-what="it.what">
            <span class="tag">{{ whatName(it.what) }}</span>
            <span v-if="itemLine(it).name" class="st-name">{{ itemLine(it).name }}</span>
            <span class="st-why">{{ itemLine(it).why }}</span>
            <small v-if="itemLine(it).size">{{ itemLine(it).size }}</small>
          </div>
        </template>
      </template>
      <template v-if="result.ok">
        <p v-if="replaceNote" class="note mt" data-st-replace-note>{{ replaceNote }}</p>
        <div class="go left"><button type="button" class="btn pri" data-st-apply @click="apply">{{ applyText }}</button></div>
      </template>
    </div>

    <template v-if="regexes.length">
      <p class="setgrp">這份預設的正則（{{ regexes.length }}）<Hint title="正則">放進之後在「正則與輸出清理」改。替換字串原樣顯示成文字；前端美化與可能很慢的，匯入時已經是停用。</Hint></p>
      <div v-for="r in regexes" :key="r.id" class="st-regex" :class="{ off: !r.on }" data-st-regex :data-st-regex-id="r.id">
        <div class="st-rline"><b>{{ r.name ?? r.id }}</b><span class="tag" :class="{ warn: !r.on }">{{ r.on ? '開著' : '停用' }}</span><small>{{ where(r) }}・{{ scopeName(r) }}</small></div>
        <small v-if="r.note" class="st-note">{{ r.note }}</small>
        <pre class="st-text">{{ showRegex(r) }}</pre>
        <button v-if="r.replace.length > ST_FOLD_CHARS" type="button" class="btn sm" :aria-expanded="ws.stOpen === `regex:${r.id}`" @click="toggleOpen(`regex:${r.id}`)">{{ ws.stOpen === `regex:${r.id}` ? '收起' : '展開' }}</button>
      </div>
    </template>

    <section v-if="info" class="st-imported" data-st-imported>
      <div class="st-head">
        <b data-st-name>{{ info.name }}</b>
        <small>條目 {{ info.total }}、開著 {{ info.enabled }}</small>
        <span class="grow" />
        <span class="st-onl">整份<button type="button" class="switch" role="switch" :class="{ on: info.on }" :aria-checked="info.on" aria-label="匯入的酒館預設整份開關" data-st-on @click="ws.stOn(!info.on)" /></span>
      </div>
      <p v-if="!info.on" class="note" data-st-off-note>整份關著：寫正文的請求和沒有匯入一樣。</p>
      <p v-if="info.sampling.length" class="note" data-st-sampling>取樣（只套在寫正文）：{{ info.sampling.join('、') }}</p>
      <p v-if="info.prefill" class="note">這份預設有預填。</p>
      <div class="go left"><button type="button" class="btn sm" data-st-preview @click="preview">看寫正文的預覽</button></div>

      <template v-for="(sec, si) in info.sections" :key="si">
        <div v-if="sec.group" class="st-group" :data-st-group="sec.group.name" :data-st-kind="sec.group.exclusive ? 'radio' : 'menu'" :role="sec.group.exclusive ? 'radiogroup' : 'group'" :aria-label="sec.group.name">
          <p class="st-gh">{{ sec.group.exclusive ? '單選' : '可複選' }}・{{ sec.group.name }}</p>
          <div v-for="r in sec.rows" :key="r.id" class="st-row" :class="{ off: !r.on }" :data-st-entry="r.id">
            <button type="button" :role="sec.group.exclusive ? 'radio' : 'switch'" :class="sec.group.exclusive ? 'st-radio' : 'switch'" :aria-checked="r.on" :aria-label="`${r.name}開關`" :data-st-toggle="r.id" @click="ws.stEntry(r.id, sec.group.exclusive ? true : !r.on)" />
            <span class="st-rname">{{ r.name }}<span v-if="r.edited" class="tag st-edited" data-st-edited>改過</span></span>
            <small class="st-meta">{{ r.role }}・{{ r.where }}・{{ r.chars.toLocaleString('en-US') }} 字</small>
            <small v-if="r.volatile" class="st-vol" data-st-volatile>每次請求不同，會讓快取失效</small>
            <button type="button" class="btn sm" :aria-expanded="ws.stOpen === r.id" @click="toggleOpen(r.id)">{{ ws.stOpen === r.id ? '收起' : '看文字、改文字' }}</button>
            <div v-if="ws.stOpen === r.id" class="st-edit">
              <textarea class="inp st-area" rows="8" :maxlength="ST_ENTRY_MAX" :value="r.text" :aria-label="`${r.name}的文字`" data-st-edit @input="onEdit(r.id, $event)" />
              <p v-if="editErr?.id === r.id" class="note st-err" role="alert" data-st-edit-err>{{ editErr.why }}</p>
              <div v-if="r.edited" class="go left"><button type="button" class="btn sm" data-st-restore @click="onRestore(r.id)">還原成匯入的原文</button></div>
            </div>
          </div>
        </div>
        <template v-else>
          <div v-for="r in sec.rows" :key="r.id" class="st-row" :class="{ off: !r.on, marker: r.marker }" :data-st-entry="r.id">
            <button type="button" class="switch" role="switch" :class="{ on: r.on }" :aria-checked="r.on" :aria-label="`${r.name}開關`" :data-st-toggle="r.id" @click="ws.stEntry(r.id, !r.on)" />
            <span class="st-rname">{{ r.name }}<span v-if="r.edited" class="tag st-edited" data-st-edited>改過</span></span>
            <span v-if="r.marker" class="tag" data-st-marker>由遊戲提供</span>
            <small class="st-meta">{{ r.marker ? r.where : `${r.role}・${r.where}・${r.chars.toLocaleString('en-US')} 字` }}</small>
            <small v-if="r.volatile" class="st-vol" data-st-volatile>每次請求不同，會讓快取失效</small>
            <button v-if="!r.marker" type="button" class="btn sm" :aria-expanded="ws.stOpen === r.id" @click="toggleOpen(r.id)">{{ ws.stOpen === r.id ? '收起' : '看文字、改文字' }}</button>
            <div v-if="ws.stOpen === r.id && !r.marker" class="st-edit">
              <textarea class="inp st-area" rows="8" :maxlength="ST_ENTRY_MAX" :value="r.text" :aria-label="`${r.name}的文字`" data-st-edit @input="onEdit(r.id, $event)" />
              <p v-if="editErr?.id === r.id" class="note st-err" role="alert" data-st-edit-err>{{ editErr.why }}</p>
              <div v-if="r.edited" class="go left"><button type="button" class="btn sm" data-st-restore @click="onRestore(r.id)">還原成匯入的原文</button></div>
            </div>
          </div>
        </template>
      </template>
    </section>
    <p v-else-if="ws.stAck" class="empty-note mt">這一組還沒有匯入的酒館預設。</p>
  </div>
</template>

<style>
/* 酒館預設的匯入（M7-ui-st）：掛在 .aw 底下，顏色與間距只用設計代幣 */
.aw .st-page { display: grid; gap: var(--space-3); align-content: start; }
.aw .st-notice { padding: var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--b); display: grid; gap: var(--space-3); justify-items: start; }
.aw .st-notice-text { margin: 0; font-size: var(--fs-sm); line-height: 1.7; color: var(--ink-2); }
.aw .st-running { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin: 0; font-size: var(--fs-sm); }
.aw .st-failed { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.aw .st-report { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-1); }
.aw .st-rhead { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; overflow-wrap: anywhere; }
.aw .st-item { display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-fine); }
.aw .st-item.warnings { box-shadow: inset 3px 0 0 var(--warn); }
.aw .st-item.skipped { box-shadow: inset 3px 0 0 var(--ink-3); }
.aw .st-item .st-name { font-weight: 800; overflow-wrap: anywhere; }
.aw .st-item .st-why { color: var(--ink-2); overflow-wrap: anywhere; min-width: 0; flex: 1 1 200px; }
.aw .st-item small { color: var(--ink-3); }
.aw .st-regex { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); justify-items: start; }
.aw .st-regex.off { opacity: .75; }
.aw .st-rline { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.aw .st-rline small, .aw .st-note { color: var(--ink-3); font-size: var(--fs-fine); }
.aw .st-text { margin: 0; width: 100%; box-sizing: border-box; padding: var(--space-3); background: var(--bg-term); color: var(--ink-2); font: 500 var(--fs-sm)/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.aw .st-imported { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-1); box-shadow: inset 3px 0 0 var(--a); }
.aw .st-head { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.aw .st-head b { overflow-wrap: anywhere; min-width: 0; }
.aw .st-head small { color: var(--ink-3); font-size: var(--fs-fine); }
.aw .st-onl { display: inline-flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); font-weight: 800; }
.aw .st-group { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); }
.aw .st-gh { margin: 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); overflow-wrap: anywhere; }
.aw .st-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-2) var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); }
.aw .st-group .st-row { background: var(--bg-1); }
.aw .st-row.off .st-rname { color: var(--ink-3); }
.aw .st-row.marker { box-shadow: inset 3px 0 0 var(--ram); }
.aw .st-rname { font-weight: 800; overflow-wrap: anywhere; min-width: 0; }
.aw .st-meta { grid-column: 2 / -1; color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.aw .st-vol { grid-column: 2 / -1; color: var(--warn); font-size: var(--fs-fine); font-weight: 800; }
.aw .st-row .st-text, .aw .st-row .st-edit { grid-column: 1 / -1; }
.aw .st-edit { display: grid; gap: var(--space-2); }
.aw .st-area { width: 100%; box-sizing: border-box; font: 500 var(--fs-sm)/1.5 var(--mono); min-height: 120px; resize: vertical; }
.aw .st-edited { margin-left: var(--space-2); }
.aw .st-err { color: var(--warn); margin: 0; }
.aw .st-row > .btn { grid-column: 3; grid-row: 1; }
.aw .st-radio { width: 22px; height: 22px; border-radius: 50%; border: 0; box-shadow: inset 0 0 0 2px var(--line-2); background: var(--bg-term); cursor: pointer; padding: 0; position: relative; }
.aw .st-radio[aria-checked="true"] { box-shadow: inset 0 0 0 2px var(--a); }
.aw .st-radio[aria-checked="true"]::after { content: ""; position: absolute; inset: 5px; border-radius: 50%; background: var(--a); }
@media (max-width: 720px) {
  .aw .st-row { grid-template-columns: auto minmax(0, 1fr); }
  .aw .st-row > .btn { grid-column: 2; grid-row: auto; justify-self: start; }
  .aw .st-meta, .aw .st-vol { grid-column: 2; }
}
</style>
