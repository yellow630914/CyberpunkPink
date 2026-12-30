<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import FieldGroup from '../components/editor/FieldGroup.vue'
import FormHints from '../components/editor/FormHints.vue'
import KindPicker from '../components/editor/KindPicker.vue'
import EntryActions from '../components/editor/EntryActions.vue'
import EntryList from '../components/editor/EntryList.vue'
import GroupConfirm from '../components/editor/GroupConfirm.vue'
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
import { outward } from '../lib/fieldPath'
import { readShownAll, writeShownAll } from '../lib/shownAll'
import { useToWorkshop } from '../lib/crossLinks'
import { useKeepPlace } from '../lib/keepPlace'

/**
 * 世界編輯器（UI 第 15.2 節；M7-ui-editor）。殼和 AI 工坊相同：左清單、中編輯、右檢查。
 * 全部讀引擎 studio 的純函式（清單、表單模型、檢查、用在哪、搜尋、差異），資料與草稿在 stores/editor.ts；這個畫面只編排。
 * 整頁剛好一個畫面高，清單、編輯、檢查各自捲；手機一次看一欄（v0.1.9 E1）。
 * 玩家的包存在瀏覽器（IndexedDB）：「匯入與匯出」頁簽管新建、改名、刪除、切換、匯入、匯出（M7-ui-editor-io）。
 */
const ed = useEditor()
const ui = useUi()
const router = useRouter()
useGuides().triggerUi('editor')
ed.init()
const loading = ed.load().then(() => ed.init())
const toWorkshop = useToWorkshop()

/** 清單那一欄正在挑種類 */
const picking = ref(false)
const TOPS = [{ id: 'content', label: '內容' }, { id: 'counters', label: '計數器' }, { id: 'io', label: '匯入與匯出' }]
const modeTabs = computed(() => [{ id: 'form', label: '表單', disabled: !ed.model }, { id: 'json', label: 'JSON' }])
const rightTabs = computed(() => [...(ed.seriesId ? [{ id: 'series', label: '系列' }] : []), { id: 'check', label: '檢查' }, { id: 'uses', label: '用在哪' }, ...(ed.kind === 'npc_life' ? [{ id: 'reach', label: '誰會擲' }] : []), { id: 'diff', label: '差異' }])
// 換到系列（或任務線推出來的故事系列）裡的一筆就先看「系列」頁，離開就回檢查（0cs-3D）。只看換筆：存下來才進系列的不搶走檢查的結果
watch(() => (ed.sel ? `${ed.sel.kind}/${ed.sel.id}` : ''), () => { if (ed.seriesId) ed.rightTab = 'series' }, { immediate: true })
watch(() => ed.seriesId, id => { if (!id && ed.rightTab === 'series') ed.rightTab = 'check' })
// 切到別的種類時，只有 npc_life 才有的「誰會擲」不留著
watch(() => ed.kind, k => { if (k !== 'npc_life' && (ed.rightTab as string) === 'reach') ed.rightTab = 'check' })
const statusText = computed(() => (ed.isNew ? '新增，還沒存' : ed.dirty ? '改過，還沒存' : ed.mine ? (ed.mine.status === 'override' ? '這個世界包覆寫了它' : '這個世界包新增的') : '內建'))
const showForm = computed(() => ed.mode === 'form' && !!ed.model)
const pane = ref<'list' | 'edit' | 'side'>('list')
useKeepPlace('editor', pane, ['.c-list', '.c-edit', '.c-edit > .body', '.c-side'], { ready: loading })
const panes = [{ id: 'list', label: '清單' }, { id: 'edit', label: '編輯' }, { id: 'side', label: '檢查' }]
watch(() => ed.selKey, k => { if (k) pane.value = 'edit' })
watch(() => ed.designOpen || ed.seriesOpen, o => { if (o) pane.value = 'edit' })

/** 桌機的右欄平常收著，中間變寬（v0.1.9 E2b）：自己打開的就記住；選到有錯的、存完有錯的、AI 起草留了話的、系列，自己打開。打字中途不動它，免得版面跳 */
const side = ref(readShownAll('editorSide'))
const drafting = computed(() => ed.designOpen || ed.seriesOpen)
const sideOn = computed(() => side.value && !drafting.value)
/** 收著時按「檢查」：打開、停在檢查那一頁；開著時按「收起右欄」（v0.1.9 H12：兩種都寫「檢查」時，右欄本來就開著的按下去反而把檢查收掉） */
function flipSide(): void {
  side.value = !side.value
  if (side.value) ed.rightTab = 'check'
  writeShownAll('editorSide', side.value)
}
watch(() => ed.opened, () => { side.value = readShownAll('editorSide') || ed.selfCounts.errors > 0 || ed.sel?.kind === 'series' }, { immediate: true })

const formBox = ref<HTMLElement | null>(null)
/** 捲到那一格、游標停在上面（ed.goField）；那一格沒畫出來就停在包著它的那一格 */
watch(() => ed.focusAt, async (f) => {
  if (!f) return
  pane.value = 'edit'
  await nextTick()
  for (const p of outward(f.path)) {
    const row = formBox.value?.querySelector<HTMLElement>(`[data-path="${CSS.escape(p)}"]`)
    if (!row) continue
    row.scrollIntoView({ block: 'center' })
    row.querySelector<HTMLElement>('input, select, textarea, button')?.focus({ preventScroll: true })
    return
  }
})

function onBlocked(): void { ui.toast('這一種還沒有表單，只能用 JSON 看。', 'warn') }
/** 帶到第一個錯：說得出是哪一格的就過去，說不出來的看檢查欄 */
function toError(): void {
  ed.rightTab = 'check'
  side.value = true
  const errors = ed.selfProblems.filter(p => p.level === 'error')
  const at = errors.map(p => p.path || p.at).find(Boolean)
  if (at && ed.model) ed.goField(at)
  else pane.value = 'side'
}
/** 游標還在格子裡、字還沒收進草稿的，先收進去（格子離開時才送） */
function settle(): void { if (ed.typing) (document.activeElement as HTMLElement | null)?.dispatchEvent(new Event('change', { bubbles: true })) }
async function save(): Promise<void> {
  settle()
  if (ed.saveBlock) { ui.toast(ed.saveBlock, 'warn'); return }
  const wait = ed.saveSoon(settle)
  if (!wait) return
  ui.toast('存下來了。')
  const n = (await wait)?.self.filter(p => p.level === 'error').length
  if (!n) return
  ui.toast(`這一件有 ${n} 個錯，遊戲裡不會出現它。`, 'warn')
  if (!ed.dirty) toError()
}
/** 頂端的世界包選單：換包、新增、改名、用這個包開新局（手機的計數器、匯入與匯出也在裡面） */
const menu = ref(false)
const naming = ref<'new' | 'rename' | null>(null)
const packText = ref('')
const menuWrap = ref<HTMLElement | null>(null)
const nameBox = ref<HTMLInputElement | null>(null)
function closeMenu(): void { menu.value = false; naming.value = null }
function askName(what: 'new' | 'rename'): void { naming.value = what; packText.value = what === 'rename' ? ed.pack.name : ''; void nextTick(() => nameBox.value?.focus()) }
async function nameIt(): Promise<void> {
  if (naming.value === 'rename') { if (!(await ed.rename(ed.packId, packText.value))) { ui.toast('名字不能是空的。', 'warn'); return } } else await ed.create(packText.value)
  closeMenu()
}
function play(): void { closeMenu(); ed.guard(() => { void router.push({ path: '/newgame', query: { pack: ed.packId } }) }) }
function outside(e: Event): void { if (menu.value && !menuWrap.value?.contains(e.target as Node)) closeMenu() }

/** 掛在捕獲階段：App 的快速存檔也聽 Ctrl+S，編輯器裡的這一下是存這一筆 */
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && menu.value) { e.preventDefault(); e.stopPropagation(); closeMenu(); return }
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === 'k') { e.preventDefault(); if (ed.searchOpen) ed.closeSearch(); else ed.openSearch() }
  if (k !== 's') return
  e.preventDefault(); e.stopPropagation()
  if (ed.top !== 'content' || ed.asking || ed.searchOpen || ed.designOpen || ed.seriesOpen) return
  // 格子離開時才把字收進草稿：先離開，存完再回來
  const at = document.activeElement as HTMLElement | null
  at?.blur?.()
  if (ed.draft) void save()
  at?.focus?.({ preventScroll: true })
}
onMounted(() => { window.addEventListener('keydown', onKey, true); window.addEventListener('pointerdown', outside) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', outside) })
</script>

<template>
  <div class="we">
    <StatusBar back bare title="世界編輯器" />
    <header class="topbar">
      <div ref="menuWrap" class="pk">
        <button type="button" class="btn sm pkb" :aria-expanded="menu" aria-haspopup="true" data-pack-menu @click="menu ? closeMenu() : (menu = true)"><span class="ellipsis" data-pack-name>{{ ed.pack.name }}</span><span aria-hidden="true">▾</span></button>
        <div v-if="menu" class="pkm panel">
          <form v-if="naming" class="nm" @submit.prevent="nameIt">
            <input ref="nameBox" v-model="packText" class="inp" :aria-label="naming === 'new' ? '新世界包的名字' : '新的名字'" :placeholder="naming === 'new' ? '名字（可以空著）' : ''" data-pack-text>
            <button type="submit" class="btn sm pri" data-pack-text-ok>好</button>
          </form>
          <template v-else>
            <template v-if="ed.stored.length > 1"><button v-for="r in ed.stored" :key="r.id" type="button" class="mi" :class="{ on: r.id === ed.packId }" :data-switch-pack="r.id" @click="closeMenu(); ed.open(r.id)">{{ r.name }}</button><hr></template>
            <button type="button" class="mi" data-pack-new @click="askName('new')">新增世界包</button>
            <button type="button" class="mi" data-pack-rename @click="askName('rename')">改名</button>
            <button type="button" class="mi" data-pack-play @click="play">用這個包開新局</button>
            <button type="button" class="mi" data-to-workshop @click="closeMenu(); toWorkshop()">AI 工坊</button>
            <button v-for="t in TOPS" :key="t.id" type="button" class="mi only-m" :class="{ on: ed.top === t.id }" :data-menu-top="t.id" @click="closeMenu(); ed.top = t.id as 'io'">{{ t.label }}</button>
          </template>
        </div>
      </div>
      <Hint class="hide-m" data-pack-hint>改內建的內容會存成這個世界包裡的覆寫，內建的不會被動到。現實與內海兩層世界、粉牆與牆外、橋與沉溺、大潮崩、城市的基本氛圍是系統的骨架，不能在這裡改。提示詞、世界書與用語對照在 AI 工坊調整。</Hint>
      <button v-if="ed.errorTotal" type="button" class="tag warn errs" data-errors @click="ed.openSearch(true)">{{ ed.errorTotal }} 筆有錯</button>
      <span class="grow" />
      <button type="button" class="btn sm" title="⌘K" data-open-search @click="ed.openSearch()">搜尋</button>
      <Tabs class="hide-m" :model-value="ed.top" :tabs="TOPS" @update:model-value="ed.top = $event as 'io'" />
      <Tabs v-if="ed.top === 'content'" v-model="pane" class="only-m" :tabs="panes" data-panes />
    </header>
    <UnsavedConfirm host />
    <GroupConfirm />

    <template v-if="ed.top === 'content'">
        <div class="cols" :class="{ noside: !sideOn }" :data-pane="pane">
          <div class="c-list" :class="{ show: pane === 'list' }">
            <KindPicker v-model="picking" />
            <template v-if="!picking"><SeriesFolders v-if="ed.kind === 'series'" /><EntryList @pick="pane = 'edit'" /></template>
          </div>
          <section class="panel cut pad ed c-edit" :class="{ show: pane === 'edit' }" aria-label="編輯區">
            <SeriesDesignPanel v-if="ed.seriesOpen" />
            <QuestDesignPanel v-else-if="ed.designOpen" />
            <template v-else-if="ed.draft && ed.sel">
              <div class="edh">
                <div class="grow"><b data-title>{{ ed.draftTitle }}</b><small :title="ed.sel.id">{{ statusText }}</small></div>
                <button v-if="ed.sel.kind === 'quest' && ed.sel.id === ed.designPlaced?.id" type="button" class="btn sm" data-to-design @click="ed.designOpen = true">起草的稿</button>
                <Tabs :model-value="ed.mode" :tabs="modeTabs" @update:model-value="ed.mode = $event as 'form' | 'json'" @blocked="onBlocked" />
                <button v-if="ed.showAll && showForm" type="button" class="btn sm" title="收起少用的欄位、代號與小標籤" data-show-common @click="ed.setShowAll(false)">只看常用</button>
                <button type="button" class="btn sm hide-m" :aria-expanded="sideOn" title="檢查、用在哪、差異" data-side-toggle @click="flipSide">{{ sideOn ? '收起右欄' : '檢查' }}<i v-if="!sideOn && ed.selfCounts.errors" class="rdot" role="img" aria-label="有錯" /></button>
              </div>
              <p v-if="!ed.canEdit" class="note" data-readonly>{{ ed.table ? '這一種只能看，不能改。' : '這一種還沒有欄位表（之後），只給 JSON 檢視。' }}</p>
              <div ref="formBox" class="body" @input="ed.typing = true" @change="ed.typing = false">
              <FormHints v-if="showForm && ed.model" :key="ed.opened" data-form>
                <NpcLifeForm v-if="ed.kind === 'npc_life'" />
                <FieldGroup v-else :fields="ed.model.fields" :layout="ed.model.layout" :at="[]" :value="ed.draft" :readonly="!ed.canEdit" />
              </FormHints>
              <template v-else>
                <label class="sr-only" for="wejson">JSON</label>
                <textarea id="wejson" class="inp code" rows="20" spellcheck="false" :value="ed.jsonText" :readonly="!ed.canEdit" @input="ed.setJson(($event.target as HTMLTextAreaElement).value)" />
                <div v-if="ed.jsonError" class="blocking" data-json-error>{{ ed.jsonError }}</div>
              </template>
              </div>
              <EntryActions @save="save" @error="toError" />
            </template>
            <div v-else class="empty-note">從左邊選一筆，或按「新增」。</div>
          </section>
          <aside class="panel cut pad side c-side" :class="{ show: pane === 'side' }" aria-label="檢查與用在哪">
            <template v-if="sideOn || pane === 'side'">
            <Tabs v-model="ed.rightTab" :tabs="rightTabs" />
            <SeriesPanel v-if="ed.rightTab === 'series'" />
            <CheckPanel v-else-if="ed.rightTab === 'check'" />
            <UsagePanel v-else-if="ed.rightTab === 'uses'" />
            <NpcLifeReach v-else-if="(ed.rightTab as string) === 'reach'" />
            <DiffPanel v-else />
            </template>
          </aside>
        </div>
    </template>

    <CounterTab v-else-if="ed.top === 'counters'" />
    <PackIoPanel v-else />
    <SearchPalette />
  </div>
</template>

<style scoped>
.we { height: 100dvh; display: flex; flex-direction: column; }
.we > * { flex: none; }
.topbar { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-4); border-bottom: 2px solid var(--line); min-width: 0; }
.grow { flex: 1; min-width: 0; }
.we .only-m { display: none; }
.pk { position: relative; min-width: 0; }
.pkb { display: flex; gap: var(--space-2); max-width: 240px; }
.ellipsis { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pkm { position: absolute; top: calc(100% + var(--space-2)); left: 0; z-index: var(--z-sheet); width: min(280px, calc(100vw - var(--space-6))); max-height: 70vh; overflow-y: auto; padding: var(--space-3); background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); }
.mi { display: block; width: 100%; padding: var(--space-3); border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; font: 700 var(--fs-sm) var(--font); overflow-wrap: anywhere; }
.mi:hover, .mi.on { background: var(--bg-3); }
.pkm hr { border: 0; border-top: 2px solid var(--line); margin: var(--space-2) 0; }
.nm { display: flex; gap: var(--space-2); }
.errs { border: 0; cursor: pointer; font-family: inherit; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.inp.code { font: 500 var(--fs-sm)/1.5 var(--mono); resize: vertical; }
.cols { display: grid; grid-template-columns: 260px minmax(0, 1fr) 320px; grid-template-rows: minmax(0, 1fr); gap: var(--space-3); padding: var(--space-3) var(--space-4); }
.cols.noside { grid-template-columns: 260px minmax(0, 1fr); }
.cols.noside > .c-side { display: none; }
.we > .cols { flex: 1; min-height: 0; }
.we > .pio, .we > .ct { flex: 1; min-height: 0; overflow-y: auto; }
.c-list, .c-edit, .c-side { min-width: 0; min-height: 0; overflow-y: auto; }
.c-list > * + * { margin-top: var(--space-3); }
/* 標題在頂、按鈕在底，中間的表單自己捲 */
.c-edit:has(> .body) { display: flex; flex-direction: column; overflow: hidden; }
/* 四邊留選取框的位置，才不會被捲動的邊界切掉 */
.body { flex: 1; min-height: 0; overflow-y: auto; margin-inline: calc(-1 * var(--space-2)); padding: var(--space-2); }
.edh { display: flex; gap: var(--space-3); align-items: center; margin-bottom: var(--space-3); }
.edh b { overflow-wrap: anywhere; }
.edh small { display: block; color: var(--ink-3); }
.rdot { display: inline-block; width: 8px; height: 8px; margin-left: var(--space-2); border-radius: 50%; background: var(--danger); }
.side { display: flex; flex-direction: column; gap: var(--space-3); }
.side > * { flex: none; }
.note { font-size: var(--fs-fine); color: var(--ink-3); line-height: 1.6; margin: 0 0 var(--space-3); }
@media (--bp-map-narrow) {
  .cols, .cols.noside { grid-template-columns: 220px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
  .c-list { grid-row: 1 / 3; }
  .c-side { max-height: 30dvh; }
}
@media (--bp-phone) {
  .we .hide-m { display: none; }
  .we .only-m { display: block; }
  .topbar { flex-wrap: wrap; padding: var(--space-2) var(--space-3); }
  .topbar > .grow { display: none; }
  .pk { flex: 1 1 70px; }
  .pkb { max-width: 100%; }
  .cols, .cols.noside { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); padding: var(--space-2) var(--space-3); }
  .cols > :not(.show) { display: none; }
  .cols > .show { grid-row: auto; max-height: none; }
  .cols.noside > .c-side.show { display: flex; }
  .cols > .c-edit.show:has(> .body) { display: flex; }
}
</style>
