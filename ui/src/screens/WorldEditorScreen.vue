<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StatusBar from '../components/StatusBar.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import FieldRow from '../components/editor/FieldRow.vue'
import { DESC_GROUP_NOTE, splitFields } from '../lib/descView'
import EntryList from '../components/editor/EntryList.vue'
import UnsavedConfirm from '../components/editor/UnsavedConfirm.vue'
import CheckPanel from '../components/editor/CheckPanel.vue'
import UsagePanel from '../components/editor/UsagePanel.vue'
import DiffPanel from '../components/editor/DiffPanel.vue'
import CounterTab from '../components/editor/CounterTab.vue'
import NpcLifeForm from '../components/editor/NpcLifeForm.vue'
import NpcLifeReach from '../components/editor/NpcLifeReach.vue'
import QuestDesignPanel from '../components/editor/QuestDesignPanel.vue'
import SeriesDesignPanel from '../components/editor/SeriesDesignPanel.vue'
import SearchPalette from '../components/editor/SearchPalette.vue'
import SeriesFolders from '../components/editor/SeriesFolders.vue'
import SeriesPanel from '../components/editor/SeriesPanel.vue'
import PackIoPanel from '../components/editor/PackIoPanel.vue'
import { useEditor } from '../stores/editor'
import { useUi } from '../stores/ui'
import { useGuides } from '../lib/useGuides'

/**
 * 世界編輯器（UI 第 15.2 節；M7-ui-editor）。殼和 AI 工坊相同：左清單、中編輯、右檢查。
 * 全部讀引擎 studio 的純函式（清單、表單模型、檢查、用在哪、搜尋、差異），資料與草稿在 stores/editor.ts；這個畫面只編排。
 * 玩家的包存在瀏覽器（IndexedDB）：「匯入與匯出」頁簽管新建、改名、刪除、切換、匯入、匯出（M7-ui-editor-io）。
 */
const ed = useEditor()
const ui = useUi()
useGuides().triggerUi('editor')
ed.init()
void ed.load().then(() => ed.init())

const catTabs = computed(() => ed.allTabs.map(t => ({ id: t.id as string, label: `${t.label} ${t.count}`, dot: t.errors > 0 })))
const kindTabs = computed(() => ed.catTab.kinds.map(k => ({ id: k.kind, label: `${k.label} ${k.count}`, dot: k.errors > 0 })))
const SCOPES: Array<['all' | 'pack' | 'errors', string]> = [['all', '全部'], ['pack', '只看這個世界包'], ['errors', '只看有錯的']]
const modeTabs = computed(() => [{ id: 'form', label: '表單', disabled: !ed.model }, { id: 'json', label: 'JSON' }])
const rightTabs = computed(() => [...(ed.seriesId ? [{ id: 'series', label: '系列' }] : []), { id: 'check', label: '檢查' }, { id: 'uses', label: '用在哪' }, ...(ed.kind === 'npc_life' ? [{ id: 'reach', label: '誰會擲' }] : []), { id: 'diff', label: '差異' }])
// 選到系列（或任務線推出來的故事系列）就先看「系列」頁，離開就回檢查（0cs-3D）
watch(() => ed.seriesId, id => { if (id) ed.rightTab = 'series'; else if (ed.rightTab === 'series') ed.rightTab = 'check' })
// 切到別的種類時，只有 npc_life 才有的「誰會擲」不留著
watch(() => ed.kind, k => { if (k !== 'npc_life' && (ed.rightTab as string) === 'reach') ed.rightTab = 'check' })
const title = computed(() => (ed.draft && ed.model ? String(ed.draft[ed.model.title] ?? ed.draft.id) : ed.draft ? String(ed.draft.name ?? ed.draft.id) : ''))
const statusText = computed(() => (ed.isNew ? '新增，還沒存' : ed.dirty ? '改過，還沒存' : ed.mine ? (ed.mine.status === 'override' ? '這個世界包覆寫了它' : '這個世界包新增的') : '內建'))
const split = computed(() => (ed.model ? splitFields(ed.model) : { plain: [], desc: [], label: '' }))
const showForm = computed(() => ed.mode === 'form' && !!ed.model)
const pane = ref<'list' | 'edit' | 'side'>('list')
const panes = [{ id: 'list', label: '清單' }, { id: 'edit', label: '編輯' }, { id: 'side', label: '檢查' }]
watch(() => ed.selKey, k => { if (k) pane.value = 'edit' })
watch(() => ed.designOpen || ed.seriesOpen, o => { if (o) pane.value = 'edit' })

function onBlocked(): void { ui.toast('這一種還沒有表單，只能用 JSON 看。', 'warn') }
function save(): void {
  const r = ed.save()
  if (!r) return
  const n = r.self.filter(p => p.level === 'error').length
  ui.toast(n ? `存下來了。這一件有 ${n} 個錯，遊戲裡不會出現它。` : '存下來了。', n ? 'warn' : 'info')
}
const saveReason = computed(() => (!ed.canEdit ? '這一種只能看，不能存。' : ed.jsonError ? 'JSON 還有格式錯誤，先改好。' : ed.idClash ? ed.idClash : !ed.dirty ? '沒有改動。' : null))
const copyReason = computed(() => (!ed.canEdit ? '這一種不能複製。' : null))
const discardReason = computed(() => (!ed.dirty ? '沒有改動可以還原。' : null))
function copy(): void { if (ed.copy()) ui.toast('複製好了，id 換成新的；改完按「存下來」。') }

function onKey(e: KeyboardEvent): void {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ed.searchOpen ? ed.closeSearch() : ed.openSearch() }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="we">
    <StatusBar back bare title="世界編輯器" />
    <header class="topbar">
      <b data-pack-name>世界包「{{ ed.pack.name }}」</b><span class="k">疊在基本世界上・改內建的內容會存成這個包裡的覆寫</span>
      <span class="grow" />
      <label v-if="ed.stored.length > 1" class="sr-only" for="we-pack">正在編的世界包</label>
      <select v-if="ed.stored.length > 1" id="we-pack" class="btn sm" :value="ed.packId" data-switch-pack @change="ed.open(($event.target as HTMLSelectElement).value).then(() => { ($event.target as HTMLSelectElement).value = ed.packId })"><option v-for="r in ed.stored" :key="r.id" :value="r.id">{{ r.name }}</option></select>
      <span class="tag" :class="{ warn: ed.errorTotal }" data-errors>{{ ed.errorTotal }} 筆有錯</span>
      <button type="button" class="btn sm" data-open-search @click="ed.openSearch()">搜尋 <span class="mono">⌘K</span></button>
      <Tabs v-model="ed.top" :tabs="[{ id: 'content', label: '內容' }, { id: 'counters', label: '計數器' }, { id: 'io', label: '匯入與匯出' }]" />
    </header>
    <UnsavedConfirm pack reveal />

    <template v-if="ed.top === 'content'">
      <div class="lv2"><Tabs :model-value="ed.category" :tabs="catTabs" @update:model-value="ed.setCategory($event as never)" /></div>
      <div class="lv3">
        <Tabs :model-value="ed.kind" :tabs="kindTabs" @update:model-value="ed.setKind($event)" />
        <span class="grow" />
        <span class="segs"><button v-for="[v, n] in SCOPES" :key="v" type="button" :class="{ on: ed.scope === v }" :data-scope="v" @click="ed.scope = v; ed.loaded = 1">{{ n }}</button></span>
      </div>
      <div class="lockline frame"><span class="lk">LOCK</span><b>框架裡的設定不能在這裡改。</b><Hint>現實與內海兩層世界、粉牆與牆外、橋與沉溺、大潮崩、城市的基本氛圍與題材底線，是系統的骨架，改了規則就不成立，所以不開放。提示詞、世界書與用語對照在 AI 工坊調整。</Hint></div>

      <div v-if="!ed.kindTab" class="panel cut pad empty-wrap"><p class="empty-note">這一類目前沒有種類。</p></div>
      <template v-else>
        <div class="panes"><Tabs v-model="pane" :tabs="panes" /></div>
        <div class="cols" :data-pane="pane">
          <div class="c-list" :class="{ show: pane === 'list' }"><SeriesFolders v-if="ed.kind === 'series'" /><EntryList /></div>
          <section class="panel cut pad ed c-edit" :class="{ show: pane === 'edit' }" aria-label="編輯區">
            <SeriesDesignPanel v-if="ed.seriesOpen" />
            <QuestDesignPanel v-else-if="ed.designOpen" />
            <template v-else-if="ed.draft && ed.sel">
              <div class="edh">
                <div class="grow"><b data-title>{{ title }}</b><small class="mono">{{ ed.sel.id }}・{{ ed.kindTab.label }}・{{ statusText }}</small></div>
                <Tabs :model-value="ed.mode" :tabs="modeTabs" @update:model-value="ed.mode = $event as 'form' | 'json'" @blocked="onBlocked" />
              </div>
              <p v-if="!ed.canEdit" class="note" data-readonly>{{ ed.table ? '這一種只能看，不能改。' : '這一種還沒有欄位表（之後），只給 JSON 檢視。' }}</p>
              <div v-if="showForm && ed.model" class="form" data-form>
                <NpcLifeForm v-if="ed.kind === 'npc_life'" />
                <template v-else>
                <FieldRow v-for="f in split.plain" :key="f.key" :field="f" :at="[f.key]" :value="ed.draft[f.key]" :parent="ed.draft" :readonly="!ed.canEdit || (f.key === 'id' && !ed.isNew)" />
                <section v-if="split.desc.length" class="descgrp" data-desc-group>
                  <p class="setgrp" data-desc-group-label>{{ split.label }}</p>
                  <p class="note" data-desc-group-note>{{ DESC_GROUP_NOTE }}</p>
                  <FieldRow v-for="f in split.desc" :key="f.key" :field="f" :at="[f.key]" :value="ed.draft[f.key]" :parent="ed.draft" :readonly="!ed.canEdit" />
                </section>
                </template>
              </div>
              <template v-else>
                <label class="sr-only" for="wejson">JSON</label>
                <textarea id="wejson" class="inp code" rows="20" spellcheck="false" :value="ed.jsonText" :readonly="!ed.canEdit" @input="ed.setJson(($event.target as HTMLTextAreaElement).value)" />
                <div v-if="ed.jsonError" class="blocking" data-json-error>{{ ed.jsonError }}</div>
              </template>
              <div class="go">
                <ReasonButton free sm pri :reason="saveReason" data-save @go="save">存下來</ReasonButton>
                <ReasonButton free sm :reason="discardReason" data-discard @go="ed.discard()">還原</ReasonButton>
                <ReasonButton free sm :reason="copyReason" data-copy @go="copy">複製一份</ReasonButton>
                <Hint>有格式錯誤也可以存，只是這件內容不會在遊戲裡出現。「還原」回到上一次存的樣子；要回到內建的，看右邊的「差異」。</Hint>
              </div>
            </template>
            <div v-else class="empty-note">從左邊選一筆，或按「新增」。</div>
          </section>
          <aside class="panel cut pad side c-side" :class="{ show: pane === 'side' }" aria-label="檢查與用在哪">
            <Tabs v-model="ed.rightTab" :tabs="rightTabs" />
            <SeriesPanel v-if="ed.rightTab === 'series'" />
            <CheckPanel v-else-if="ed.rightTab === 'check'" />
            <UsagePanel v-else-if="ed.rightTab === 'uses'" />
            <NpcLifeReach v-else-if="(ed.rightTab as string) === 'reach'" />
            <DiffPanel v-else />
          </aside>
        </div>
      </template>
    </template>

    <CounterTab v-else-if="ed.top === 'counters'" />
    <PackIoPanel v-else />
    <SearchPalette />
  </div>
</template>

<style scoped>
.we { min-height: 100vh; display: flex; flex-direction: column; }
.topbar { display: flex; gap: var(--space-4); align-items: center; padding: var(--space-3) var(--space-4); border-bottom: 2px solid var(--line); flex-wrap: wrap; }
.topbar .k { font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
.lv2, .lv3 { padding: var(--space-3) var(--space-4) 0; display: flex; gap: var(--space-4); align-items: center; min-width: 0; flex-wrap: wrap; }
.lv2 > :first-child, .lv3 > :first-child { min-width: 0; max-width: 100%; }
.frame { margin: var(--space-3) var(--space-4) 0; }
.cols { display: grid; grid-template-columns: 280px minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
.c-list, .c-edit, .c-side { min-width: 0; }
.c-list > * + * { margin-top: var(--space-3); }
.panes { display: none; padding: var(--space-3) var(--space-3) 0; }
.empty-wrap { margin: var(--space-4); }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.inp.code { font: 500 var(--fs-sm)/1.5 var(--mono); resize: vertical; }
.edh { display: flex; gap: var(--space-4); align-items: center; margin-bottom: var(--space-3); flex-wrap: wrap; }
.edh small { display: block; color: var(--ink-3); overflow-wrap: anywhere; }
.form { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.form > :is(.w-group, .w-list, .w-longtext, .w-effects, .w-requires, .w-json) { grid-column: 1 / -1; }
.descgrp { grid-column: 1 / -1; display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); padding: var(--space-3); background: var(--bg-1); }
.descgrp > :is(.setgrp, .note, .w-longtext, .w-list, .w-group) { grid-column: 1 / -1; }
.side { display: grid; gap: var(--space-3); align-content: start; }
.note { font-size: var(--fs-fine); color: var(--ink-3); line-height: 1.6; margin: 0 0 var(--space-3); }
@media (max-width: 1200px) { .cols { grid-template-columns: 240px minmax(0, 1fr); } .c-side { grid-column: 1 / -1; } }
@media (max-width: 720px) {
  .topbar .k { display: none; }
  .panes { display: block; }
  .cols { grid-template-columns: minmax(0, 1fr); padding: var(--space-3); }
  .c-list, .c-edit, .c-side { display: none; }
  .c-list.show, .c-edit.show, .c-side.show { display: block; grid-column: auto; }
  .lv2, .lv3 { padding-left: var(--space-3); padding-right: var(--space-3); }
  .frame { margin-left: var(--space-3); margin-right: var(--space-3); }
}
</style>
