<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import ReasonText from '../ReasonText.vue'
import { useEditor } from '../../stores/editor'
import { useUi } from '../../stores/ui'

/**
 * 世界編輯器的「匯入與匯出」分頁（UI 15.2.1；M7-ui-editor-io）：我的世界包（存在瀏覽器：新建、改名、刪除、切換）、匯入 JSON、匯出整包。
 * 包讀得進來嗎（parsePackJson）、有錯的筆是哪些（exportPack）都是引擎的；這裡照 stage 列出、照原句顯示，不改寫。
 */
const ed = useEditor()
const ui = useUi()

const STAGE: Record<string, string> = { parse: '不是 JSON', manifest: '包的標頭（整包不能用）', shape: '內容的形狀（那一筆略過）' }
const newName = ref('')
const renaming = ref<string | null>(null)
const renameText = ref('')
const askDelete = ref<string | null>(null)
const pasted = ref('')
const busy = ref(false)

async function create(): Promise<void> {
  const id = await ed.create(newName.value)
  if (!id) return // 有沒存的草稿：上面在問
  newName.value = ''
  ui.toast(`建好了「${ed.pack.name}」（${id}），現在編的是它。`)
}
function startRename(id: string, name: string): void { renaming.value = id; renameText.value = name }
async function doRename(): Promise<void> {
  if (!renaming.value) return
  const ok = await ed.rename(renaming.value, renameText.value)
  if (!ok) { ui.toast('名字不能是空的。', 'warn'); return }
  renaming.value = null
}
async function open(id: string): Promise<void> { if (await ed.open(id)) ui.toast(`現在編的是「${ed.pack.name}」。`) }
async function del(id: string): Promise<void> {
  if (askDelete.value !== id) { askDelete.value = id; return }
  askDelete.value = null
  if (await ed.remove(id)) ui.toast('刪掉了。')
  else if (ed.storageNote) ui.toast(ed.storageNote, 'warn')
}
async function onFile(e: Event): Promise<void> {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  ed.importText(f.name, await f.text())
  ;(e.target as HTMLInputElement).value = ''
}
function readPasted(): void { ed.importText('貼上的文字', pasted.value) }
async function commit(mode: 'replace' | 'copy'): Promise<void> {
  busy.value = true
  const id = await ed.commitImport(mode)
  busy.value = false
  if (id) { pasted.value = ''; ui.toast(ed.packId === id ? `存進瀏覽器了（${id}），現在編的是它。` : `存進瀏覽器了（${id}）。`) }
  else if (ed.storageNote) ui.toast(ed.storageNote, 'warn')
}
function download(): void {
  const ex = ed.exported
  if (!ex) return
  const blob = new Blob([ex.json], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${ed.pack.id}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  ui.toast(ex.bad.length ? `匯出了。有 ${ex.bad.length} 筆有錯，載入時那幾筆會被剔除。` : '匯出了。', ex.bad.length ? 'warn' : 'info')
}
const fmtTime = (iso: string): string => (iso ? new Date(iso).toLocaleString('zh-TW', { hour12: false }) : '')
const imp = computed(() => ed.imported)
const importReason = computed(() => (!imp.value?.result.pack ? '這份讀不進來，沒有可以存的包。' : null))
</script>

<template>
  <div class="pio" data-io>
    <p v-if="ed.storageNote" class="blocking" data-storage-note>{{ ed.storageNote }}</p>

    <section class="panel cut pad" data-mypacks>
      <p class="h">我的世界包<Hint>世界包存在這個瀏覽器裡（IndexedDB），不會進存檔。換機器或清掉網站資料之前，請先用下面的「匯出」留一份。編輯器一次只能編一個包；開新局時可以選要疊上哪些包。</Hint></p>
      <ul class="plist">
        <li v-for="r in ed.stored" :key="r.id" class="prow" :class="{ on: r.id === ed.packId }" :data-pack-row="r.id">
          <div class="pinfo">
            <template v-if="renaming === r.id">
              <label class="sr-only" for="pk-rename">新的名字</label>
              <input id="pk-rename" v-model="renameText" class="inp" data-rename-input @keydown.enter="doRename()">
            </template>
            <b v-else class="pn">{{ r.name }}</b>
            <small class="mono">{{ r.id }}・v{{ r.version }}・{{ r.entries }} 筆<template v-if="r.savedAt">・{{ fmtTime(r.savedAt) }}</template></small>
          </div>
          <span class="acts">
            <span v-if="r.id === ed.packId" class="tag" data-active>正在編</span>
            <button v-else type="button" class="btn sm" data-open @click="open(r.id)">編這個</button>
            <template v-if="renaming === r.id">
              <button type="button" class="btn sm" data-rename-ok @click="doRename()">好</button>
              <button type="button" class="btn sm" @click="renaming = null">取消</button>
            </template>
            <button v-else type="button" class="btn sm" data-rename @click="startRename(r.id, r.name)">改名</button>
            <button type="button" class="btn sm" :class="{ danger: askDelete === r.id }" data-delete @click="del(r.id)">{{ askDelete === r.id ? '再按一次刪掉' : '刪除' }}</button>
          </span>
          <details v-if="r.id === ed.packId && ed.packEntries.length" class="inside" data-pack-entries>
            <summary>裡面的 {{ ed.packEntries.length }} 筆</summary>
            <button v-for="e in ed.packEntries" :key="`${e.kind}/${e.id}`" type="button" class="erow" :title="e.id" data-pack-entry @click="ed.select(e.kind, e.id)"><span class="tag">{{ e.kindLabel }}</span><b>{{ e.title }}</b><span v-if="e.errors" class="tag bad">有錯</span></button>
          </details>
        </li>
        <li v-if="!ed.stored.length" class="empty-note" data-empty>瀏覽器裡還沒有存起來的世界包。{{ ed.storageKind === 'memory' ? '（這個環境存不了，只放在記憶體。）' : '' }}</li>
      </ul>
      <div class="newrow">
        <label class="sr-only" for="pk-new">新世界包的名字</label>
        <input id="pk-new" v-model="newName" class="inp" placeholder="新世界包的名字（可以空著）" data-new-name @keydown.enter="create()">
        <button type="button" class="btn sm pri" data-new @click="create()">新增世界包</button>
      </div>
    </section>

    <section class="panel cut pad" data-import>
      <p class="h">匯入<Hint>讀入一份世界包的 JSON。這一步只檢查包的外形：標頭（id、名字、版本、角色），以及每一筆有沒有字串 id。每一筆的欄位對不對，由編輯器另外檢查；有錯誤也可以存，只是那一筆在遊戲裡不會出現。</Hint></p>
      <div class="newrow">
        <label class="btn sm file"><input type="file" accept=".json,application/json" data-import-file @change="onFile">選一個 JSON 檔</label>
        <span class="k">或貼上文字</span>
      </div>
      <label class="sr-only" for="pk-paste">貼上世界包的 JSON</label>
      <textarea id="pk-paste" v-model="pasted" class="inp code" rows="4" spellcheck="false" placeholder="{ &quot;format&quot;: &quot;cpp-worldpack&quot;, … }" data-import-text />
      <div class="go"><button type="button" class="btn sm" :aria-disabled="!pasted.trim() ? 'true' : undefined" data-import-read @click="pasted.trim() && readPasted()">讀這段文字</button></div>

      <div v-if="imp" class="result" data-import-result>
        <p class="h2">讀「{{ imp.name }}」的結果<span v-if="imp.result.ok" class="tag" data-import-ok>形狀沒問題</span><Hint v-if="imp.result.pack" data-import-scope>這一步只查包的形狀（標頭、每一筆有沒有 id）。每一筆的欄位對不對、會不會在遊戲裡出現，要存進瀏覽器之後到編輯器或世界頁的「檢查」才算數；有錯的筆不會擋住存檔。</Hint></p>
        <p v-if="imp.result.pack" class="k" data-import-summary>{{ imp.result.pack.name }}（{{ imp.result.pack.id }}・v{{ imp.result.pack.version }}）・{{ Object.values(imp.result.pack.content).reduce((n, l) => n + l.length, 0) }} 筆<template v-if="imp.result.dropped">・因為形狀錯略過 {{ imp.result.dropped }} 筆</template></p>
        <ul v-if="imp.result.problems.length" class="issues">
          <li v-for="(p, i) in imp.result.problems" :key="i" :data-stage="p.stage" data-import-problem><span class="tag bad">{{ STAGE[p.stage] }}</span> <ReasonText :msg="p.msg" keep-head /></li>
        </ul>
        <p v-if="ed.importClash === 'builtin'" class="k" data-clash>這個 id 和內建的包一樣，存的時候會換一個新 id。</p>
        <p v-else-if="ed.importClash === 'stored'" class="k" data-clash>瀏覽器裡已經有一個同 id 的包：可以覆蓋它，或另存成新的。</p>
        <div class="go">
          <ReasonButton free v-if="ed.importClash !== 'builtin'" sm pri :reason="importReason" data-import-commit @go="commit('replace')">{{ ed.importClash === 'stored' ? '覆蓋同 id 的包' : '存進瀏覽器' }}</ReasonButton>
          <ReasonButton free v-if="ed.importClash" sm :pri="ed.importClash === 'builtin'" :reason="importReason" data-import-copy @go="commit('copy')">另存成新的（換 id）</ReasonButton>
          <button type="button" class="btn sm" @click="ed.clearImport()">放棄</button>
        </div>
      </div>
    </section>

    <section class="panel cut pad" data-export>
      <p class="h">匯出「{{ ed.pack.name }}」<Hint>匯出整個包（欄位順序固定、種類照字母排）。有錯的筆照樣匯出，只是載入時那幾筆會被逐筆剔除；下面列出是哪幾筆。</Hint></p>
      <template v-if="ed.exported">
        <p class="k" data-export-summary>{{ ed.exported.count }} 筆<template v-if="ed.exported.bad.length">・{{ ed.exported.bad.length }} 筆有錯</template><template v-if="ed.exported.rejected">・{{ ed.exported.bad.length >= ed.exported.count ? '每一筆都有錯，整包沒有東西套上（包裡只要有一筆沒錯，就只剔除有錯的那幾筆）' : '整包沒有套上' }}</template></p>
        <p v-for="m in ed.exported.packProblems" :key="m" class="why" data-export-pack-problem>{{ m }}</p>
        <ul v-if="ed.exported.bad.length" class="issues">
          <li v-for="b in ed.exported.bad" :key="b.kind + b.id" data-export-bad>
            <span class="mono">{{ b.kind }}/{{ b.id }}</span> <span class="k">{{ b.errors }} 個錯</span>
            <ReasonText v-for="(p, i) in b.problems" :key="i" :msg="p.msg" keep-head class="why" />
          </li>
        </ul>
      </template>
      <div class="go"><button type="button" class="btn sm pri" data-export-download @click="download()">下載 {{ ed.pack.id }}.json</button></div>
    </section>
  </div>
</template>

<style scoped>
.pio { padding: var(--space-4); display: grid; gap: var(--space-4); grid-template-columns: minmax(0, 1fr); max-width: 960px; margin: 0 auto; width: 100%; box-sizing: border-box; }
.plist { list-style: none; margin: 0 0 var(--space-3); padding: 0; display: grid; gap: var(--space-3); }
.prow { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; flex-wrap: wrap; background: var(--bg-2); padding: var(--space-3) var(--space-4); min-width: 0; }
.prow.on { box-shadow: inset 3px 0 0 var(--a); }
.pinfo { display: grid; gap: var(--space-1); min-width: 0; flex: 1 1 200px; }
.pinfo small { color: var(--ink-3); overflow-wrap: anywhere; }
.pn { overflow-wrap: anywhere; }
.acts { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
.inside { flex: 1 1 100%; min-width: 0; }
.inside summary { cursor: pointer; font-size: var(--fs-sm); }
.erow { display: flex; gap: var(--space-3); align-items: center; width: 100%; padding: var(--space-2) 0; border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; }
.erow b { min-width: 0; overflow-wrap: anywhere; }
.newrow { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-bottom: var(--space-3); }
.inp { min-width: 0; flex: 1 1 200px; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); box-sizing: border-box; }
.inp.code { width: 100%; font: 500 var(--fs-sm)/1.5 var(--mono); resize: vertical; }
.file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.file { position: relative; cursor: pointer; }
.k { font-size: var(--fs-fine); color: var(--ink-3); }
.h2 { margin: var(--space-4) 0 var(--space-2); font-weight: 800; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.issues { list-style: none; margin: var(--space-2) 0; padding: 0; display: grid; gap: var(--space-2); font-size: var(--fs-fine); line-height: 1.6; }
.issues li { overflow-wrap: anywhere; }
.why { display: block; color: var(--ink-2); font-size: var(--fs-fine); line-height: 1.6; overflow-wrap: anywhere; }
.tag.bad { color: var(--danger); }
.btn.danger { background: var(--danger); color: #fff; }
.go { display: flex; justify-content: flex-start; gap: var(--space-3); flex-wrap: wrap; align-items: center; margin-top: var(--space-3); }
</style>
