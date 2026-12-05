<script setup lang="ts">
import { ref } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { useUi } from '../../stores/ui'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'

/** 提示詞組與匯入（PROMPTS 2.6）：存在這個瀏覽器（IndexedDB），可以新增、複製、改名、切換、刪除、匯入、匯出；切換時交給引擎，引擎清理時的提醒顯示成提醒。 */
const ws = useWorkshop()
const ui = useUi()
const renaming = ref<string | null>(null)
const nameText = ref('')
const pasted = ref('')
const file = ref<HTMLInputElement | null>(null)
const say = (why: string | null, ok: string): void => { ui.toast(why ?? ok, why ? 'warn' : undefined) }

async function create(): Promise<void> { say(await ws.create(), '新增了一組。') }
async function duplicate(id: string): Promise<void> { say(await ws.duplicate(id), '複製了一組，現在用的是複本。') }
function startRename(id: string, name: string): void { renaming.value = id; nameText.value = name }
async function commitRename(): Promise<void> {
  if (renaming.value === null) return
  const why = await ws.rename(renaming.value, nameText.value)
  if (!why) renaming.value = null
  say(why, '改好名字了。')
}
const switchWhy = (id: string): string | null => (id === ws.activeId ? '已經在用這一組。' : ws.leaveBlock())
function sw(id: string): void { say(ws.switchTo(id), '換了。引擎已經改用這一組。') }
async function del(id: string): Promise<void> { say(await ws.remove(id), '刪掉了。') }
async function importText(text: string): Promise<void> {
  const why = await ws.importText(text)
  say(why, '匯入了，已經跑過一次檢查。')
}
async function onFile(e: Event): Promise<void> {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  await importText(await f.text())
  if (file.value) file.value.value = ''
}
</script>

<template>
  <section data-sets>
    <p class="h">提示詞組<Hint>存在這個瀏覽器，所有存檔共用；存檔只記用哪一組。切換時引擎立刻改用那一組。</Hint></p>
    <p v-if="ws.storageNote" class="note" data-storage-note>{{ ws.storageNote }}</p>
    <p v-else-if="ws.storageKind === 'memory'" class="note">這個環境沒有 IndexedDB，提示詞組只放在記憶體（重新整理就沒了）。</p>
    <div v-for="r in ws.setRows" :key="r.id" class="setrow" :class="{ chg: r.active }" :data-set="r.id">
      <span class="nm">
        <template v-if="renaming === r.id"><input v-model="nameText" class="inp" aria-label="新的名字" @keydown.enter="commitRename"></template>
        <template v-else>{{ r.name }}<span v-if="r.active && ws.dirty" class="tag warn" data-dirty>有沒存的改動</span></template>
      </span>
      <span class="val">改過 {{ r.changed }} 處{{ r.basedOn ? `・照 ${r.basedOn}` : '' }}</span>
      <span class="stepper" style="flex-wrap: wrap; justify-content: flex-end">
        <button v-if="renaming === r.id" type="button" class="btn sm pri" @click="commitRename">確定</button>
        <button v-else type="button" class="btn sm" :data-rename="r.id" @click="startRename(r.id, r.name)">改名</button>
        <ReasonButton free sm :pri="!r.active" :reason="switchWhy(r.id)" :data-switch="r.id" @go="sw(r.id)">{{ r.active ? '使用中' : '切換' }}</ReasonButton>
        <button type="button" class="btn sm" :data-duplicate="r.id" @click="duplicate(r.id)">複製</button>
        <button type="button" class="btn sm" :data-export="r.id" @click="ws.download(r.id)">匯出</button>
        <ReasonButton free sm :reason="ws.setRows.length <= 1 ? '至少要留一組。' : r.active ? ws.leaveBlock() : null" :data-delete="r.id" @go="del(r.id)">刪掉</ReasonButton>
      </span>
    </div>
    <div class="go left"><button type="button" class="btn sm pri" data-new-set @click="create">新增一組（全部照預設）</button></div>

    <p class="setgrp">匯入<Hint title="匯入">匯入的提示詞組照原樣用；只清結構，不換回預設、不擋。匯入之後先跑一次檢查，只提醒。匯出時自動拿掉 API 金鑰與服務商的私人網址。</Hint></p>
    <div class="go left">
      <input ref="file" type="file" accept=".json,application/json" class="sr-only" aria-label="選一個提示詞組檔" data-import-file @change="onFile">
      <button type="button" class="btn sm" @click="file?.click()">選一個檔案</button>
      <ReasonButton free sm :reason="pasted.trim() ? null : '先把 JSON 貼到下面的框裡。'" data-import-paste @go="importText(pasted)">匯入貼上的內容</ReasonButton>
    </div>
    <textarea v-model="pasted" class="inp mt" rows="4" placeholder="也可以把提示詞組的 JSON 貼在這裡" aria-label="貼上提示詞組的 JSON" />

    <div v-if="ws.importReport" class="locked mt" data-import-report style="display:grid">
      <b>匯入了「{{ ws.importReport.name }}」</b>
      <span class="k">檢查：錯誤 {{ ws.importReport.counts.error }}、警告 {{ ws.importReport.counts.warning }}、提醒 {{ ws.importReport.counts.info }}{{ ws.importReport.hardOff ? `；有 ${ws.importReport.hardOff} 處是關掉的硬規則（只提醒，照原樣用）` : '' }}</span>
      <span v-for="(n, i) in ws.importReport.notes" :key="i" class="k">{{ n }}</span>
    </div>

    <p v-if="ws.notes.length" class="setgrp">引擎的提醒</p>
    <div v-for="(n, i) in ws.notes" :key="i" class="iss info" data-engine-note><span>{{ n }}</span></div>
    <p class="note mt">這裡匯入的是本遊戲自己的提示詞組檔；SillyTavern 的預設與世界書在「工坊」的「共用的提示詞」裡的「酒館預設」匯入。</p>
  </section>
</template>
