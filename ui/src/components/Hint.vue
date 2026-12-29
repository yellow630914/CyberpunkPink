<script setup lang="ts">
import { inject, ref, nextTick, onBeforeUnmount } from 'vue'
import { FORM_HINTS } from '../lib/formHints'

/**
 * 「?」提示（UI 規則 5）：畫面上只放名字、數字與狀態，說明都收在這裡。
 * 桌面滑過就出現，手機點一下打開、再點或點外面關掉。內容用 slot 或 text。
 * 欄位很多的表單（世界編輯器，lib/formHints）裡，Tab 不停在這裡、移過來也不自己彈；在那一格按 F1 打開。
 * 擋住操作的警告（格式錯誤、「這一步會失去夥伴」）不放這裡，直接顯示。
 */
const props = defineProps<{ text?: string; title?: string }>()
const form = inject(FORM_HINTS, false)
const open = ref(false)
const pinned = ref(false)
const btn = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLDivElement | null>(null)
const pos = ref({ left: 0, top: 0, width: 280 })
const id = `hint-${Math.random().toString(36).slice(2, 8)}`

async function place() {
  const b = btn.value?.getBoundingClientRect()
  if (!b) return
  const vw = window.innerWidth, vh = window.innerHeight
  const width = Math.min(300, vw - 24)
  let left = b.left + b.width / 2 - width / 2
  left = Math.max(12, Math.min(left, vw - width - 12))
  pos.value = { left, top: b.bottom + 8, width }
  await nextTick()
  const h = pop.value?.offsetHeight ?? 0
  if (b.bottom + 8 + h > vh - 8 && b.top - 8 - h > 8) pos.value = { left, top: b.top - 8 - h, width }
}
function show() { open.value = true; place() }
function hide() { if (!pinned.value) open.value = false }
const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
function enter() { if (fine) show() }
function leave() { if (fine) hide() }
function toggle(e: Event) {
  e.stopPropagation()
  if (pinned.value) { close(); return }
  pinned.value = true
  show()
  setTimeout(() => document.addEventListener('pointerdown', outside, { once: true }), 0)
  if (form) { document.addEventListener('focusin', leaveForm); document.addEventListener('keydown', key, true) }
}
/** 表單裡用 F1 開的：焦點還在格子上，換到別格或按 Esc 就收 */
function leaveForm(e: Event) { if (e.target !== btn.value) close() }
function close() { pinned.value = false; open.value = false; unlisten() }
function unlisten() {
  document.removeEventListener('pointerdown', outside)
  if (form) { document.removeEventListener('focusin', leaveForm); document.removeEventListener('keydown', key, true) }
}
function outside(e: Event) {
  if (pop.value?.contains(e.target as Node) || btn.value?.contains(e.target as Node)) {
    document.addEventListener('pointerdown', outside, { once: true }); return
  }
  close()
}
function key(e: KeyboardEvent) { if (e.key === 'Escape' && open.value) { e.stopPropagation(); close() } }
onBeforeUnmount(unlisten)
void props
</script>

<template>
  <span class="hint-wrap" @mouseenter="enter" @mouseleave="leave">
    <button ref="btn" type="button" class="hint" :aria-expanded="open" :aria-describedby="open ? id : undefined" :aria-label="form ? '說明（F1）' : '說明'" :tabindex="form ? -1 : undefined" @click="toggle" @focus="!form && show()" @blur="hide" @keydown="key">?</button>
    <Teleport to="body">
      <div v-if="open" :id="id" ref="pop" role="tooltip" class="hint-pop" :style="{ left: pos.left + 'px', top: pos.top + 'px', width: pos.width + 'px' }">
        <b v-if="title">{{ title }}</b>
        <slot>{{ text }}</slot>
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.hint-wrap { display: inline-flex; vertical-align: middle; }
.hint { width: 18px; height: 18px; border-radius: 50%; border: 0; background: var(--bg-3, #3A2B47); color: var(--ink-2); font: 900 var(--fs-fine)/18px var(--font); padding: 0; cursor: help; flex: none; }
.hint:hover, .hint[aria-expanded="true"] { background: var(--a); color: var(--on-a); }
[data-skin="net"] .hint { box-shadow: inset 0 0 0 2px var(--o); }
</style>
<style>
.hint-pop { position: fixed; z-index: var(--z-hint); background: #120D19; color: #F3E9FF; box-shadow: inset 0 0 0 2px #45375A, 4px 4px 0 #0E0A14; padding: var(--space-4) var(--space-4); font-size: var(--fs-sm); line-height: 1.7; font-weight: 500; letter-spacing: 0; text-align: left; white-space: normal; border-radius: 6px; pointer-events: auto; }
.hint-pop b { display: block; color: #F58DBA; margin-bottom: var(--space-1); }
.hint-pop p { margin: 0 0 var(--space-3); } .hint-pop p:last-child { margin: 0; }
</style>
