<script setup lang="ts">
import { ref } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { useUi } from '../../stores/ui'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'

/** 提示詞組與匯入（PROMPTS 2.6）：存在這個瀏覽器（IndexedDB），可以新增、複製、改名、切換、刪除、匯入、匯出；切換時交給引擎，引擎清理時的提醒顯示成提醒。有沒存的改動時先問（存下來再換／丟掉／留著）。 */
const ws = useWorkshop()
const ui = useUi()
const renaming = ref<string | null>(null)
const nameText = ref('')
const pasted = ref('')
const file = ref<HTMLInputElement | null>(null)
const askDelete = ref<string | null>(null)
let okText = ''
/** 做一件事：有沒存的改動時 store 會先問（下面出現確認框），其餘照結果說一句 */
async function run(fn: () => Promise<string | null>, ok: string): Promise<void> {
  askDelete.value = null
  okText = ok
  say(await ws.attempt(fn))
}
function say(why: string | null): void { if (why !== 'asked') ui.toast(why ?? okText, why ? 'warn' : undefined) }
async function leave(how: 'save' | 'drop' | 'keep'): Promise<void> {
  const why = await ws.leaveWith(how)
  if (how !== 'keep') say(why)
}
function startRename(id: string, name: string): void { renaming.value = id; nameText.value = name }
async function commitRename(): Promise<void> {
  const id = renaming.value
  if (id === null) return
  const why = await ws.rename(id, nameText.value)
  if (!why) renaming.value = null
  okText = '改好名字了。'
  say(why)
}
async function del(id: string): Promise<void> {
  if (askDelete.value !== id) { askDelete.value = id; return }
  await run(() => ws.remove(id), '刪掉了。')
}
const importText = (text: string): Promise<void> => run(() => ws.importText(text), '匯入了。')
async function onFile(e: Event): Promise<void> {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  await importText(await f.text())
  if (file.value) file.value.value = ''
}
</script>

<template>
  <section data-sets>
    <p class="h">提示詞組<Hint>存在這個瀏覽器，所有存檔共用；存檔只記用哪一組。切換之後立刻生效。</Hint></p>
    <p v-if="ws.storageNote" class="note" data-storage-note>{{ ws.storageNote }}</p>
    <p v-else-if="ws.storageKind === 'memory'" class="note">這個瀏覽器存不了提示詞組，重新整理就沒了。</p>
    <div v-if="ws.pendingLeave" class="ask" role="alertdialog" aria-label="還沒存" data-leave-confirm>
      <p>這一組有還沒存的改動。</p>
      <div class="go left">
        <button type="button" class="btn sm pri" data-leave="save" @click="leave('save')">存下來再換</button>
        <button type="button" class="btn sm" data-leave="drop" @click="leave('drop')">丟掉</button>
        <button type="button" class="btn sm" data-leave="keep" @click="leave('keep')">留著</button>
      </div>
    </div>
    <div v-for="r in ws.setRows" :key="r.id" class="set" :class="{ chg: r.active }" :data-set="r.id">
      <input v-if="renaming === r.id" v-model="nameText" class="inp" aria-label="新的名字" @keydown.enter="commitRename">
      <span v-else class="set-nm"><b>{{ r.name }}</b><span v-if="r.active && ws.dirty" class="tag warn" data-dirty>還沒存</span><small v-if="r.changed" :title="r.basedOn">改過 {{ r.changed }} 處</small></span>
      <span class="set-go">
        <button v-if="renaming === r.id" type="button" class="btn sm pri" @click="commitRename">確定</button>
        <template v-else>
          <span v-if="r.active" class="tag hot" data-active-set>使用中</span>
          <button v-else type="button" class="btn sm pri" :data-switch="r.id" @click="run(async () => ws.switchTo(r.id), '換了，現在用的是這一組。')">切換</button>
          <button type="button" class="btn sm" :data-rename="r.id" @click="startRename(r.id, r.name)">改名</button>
          <button type="button" class="btn sm" :data-duplicate="r.id" @click="run(() => ws.duplicate(r.id), '複製了一組，現在用的是複本。')">複製</button>
          <button type="button" class="btn sm" :data-export="r.id" @click="ws.download(r.id)">匯出</button>
          <button v-if="ws.setRows.length > 1" type="button" class="btn sm" :class="{ danger: askDelete === r.id }" :data-delete="r.id" @click="del(r.id)">{{ askDelete === r.id ? '再按一次刪掉' : '刪掉' }}</button>
        </template>
      </span>
    </div>
    <div class="go left">
      <button type="button" class="btn sm pri" data-new-set @click="run(() => ws.create(), '新增了一組。')">新增一組</button>
      <input ref="file" type="file" accept=".json,application/json" class="sr-only" aria-label="選一個提示詞組檔" data-import-file @change="onFile">
      <button type="button" class="btn sm" @click="file?.click()">匯入檔案</button><Hint title="匯入">匯入的提示詞組照原樣用；只清結構，不換回預設、不擋。匯入之後先跑一次檢查，只提醒。匯出時自動拿掉 API 金鑰與服務商的私人網址。這裡匯入的是本遊戲自己的提示詞組檔；SillyTavern 的預設與世界書在「進階」的「共用的提示詞」裡的「酒館預設」匯入。</Hint>
    </div>
    <details class="fold"><summary>貼上內容匯入</summary>
      <textarea v-model="pasted" class="inp" rows="4" placeholder="把匯出檔的內容貼在這裡" aria-label="貼上提示詞組的內容" />
      <div class="go left"><ReasonButton free sm :reason="pasted.trim() ? null : '先把內容貼到上面的框裡。'" data-import-paste @go="importText(pasted)">匯入</ReasonButton></div>
    </details>

    <div v-if="ws.importReport" class="locked mt" data-import-report style="display:grid">
      <b>匯入了「{{ ws.importReport.name }}」</b>
      <span class="k">檢查：錯誤 {{ ws.importReport.counts.error }}、警告 {{ ws.importReport.counts.warning }}、提醒 {{ ws.importReport.counts.info }}{{ ws.importReport.hardOff ? `；有 ${ws.importReport.hardOff} 處是關掉的硬規則（只提醒，照原樣用）` : '' }}</span>
      <span v-for="(n, i) in ws.importReport.notes" :key="i" class="k">{{ n }}</span>
    </div>

    <p v-if="ws.notes.length" class="setgrp">這一組有幾處沒收進來</p>
    <div v-for="(n, i) in ws.notes" :key="i" class="iss info" data-engine-note><span>{{ n }}</span></div>
  </section>
</template>

<style scoped>
.set { display: flex; gap: var(--space-3) var(--space-4); align-items: center; flex-wrap: wrap; padding: var(--space-3) var(--space-4); margin-bottom: var(--space-2); background: var(--bg-2); }
.set.chg { box-shadow: inset 3px 0 0 var(--a); }
.set-nm { flex: 1 1 200px; min-width: 0; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; overflow-wrap: anywhere; }
.set-nm small { color: var(--ink-3); font-size: var(--fs-fine); }
.set > .inp { flex: 1 1 200px; width: auto; }
.set-go { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.ask { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); margin-bottom: var(--space-3); background: var(--bg-3); box-shadow: inset 3px 0 0 var(--warn); }
.ask p { margin: 0; font-size: var(--fs-sm); }
.ask .go { margin-top: 0; }
</style>
