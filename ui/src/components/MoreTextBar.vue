<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 每一則有正文的紀錄的「續寫」「重寫」（PROMPTS 5.2、AI_TASKS 3.23；M7-ai-wiring）：續寫是接著寫一段，重寫要先寫一句想怎麼改。
 * 能不能做、結果是什麼（寫回、AI 關著、沒成、現在不能做、正文已經換了）都是引擎 moreText 的 status 與 reason；這裡原樣顯示，不改寫。
 * 玩家寫的意圖原樣送出、不篩選。引擎沒有復原：重寫之前把上一版暫存在這裡，可以展開來看。
 */
const props = defineProps<{ reportId: string }>()
const e = useEngine()
const ui = useUi()
const text = computed(() => e.textOf(props.reportId))
const open = ref(false)
// 開關跟著這一則的 id；回退之後一律收起來（剩下的那一則先前展開過的，不會變成最後一則時還開著）
watch(() => [props.reportId, e.undoSeq, e.loadSeq], () => { open.value = false })
const direction = ref('')
const working = ref(false)
const prev = ref<string | null>(null)
const note = ref('')
/** 重寫一定要寫一句想怎麼改（引擎的 moreText 也會擋；這裡先讓按鈕看得出來，不是第二套規則）。續寫可以不寫 */
const needDirection = computed(() => direction.value.trim() === '')
const REWRITE_WHY = '重寫要先在上面寫一句想怎麼改。'

const STATUS: Record<string, string> = {
  applied: '寫好了。',
  skipped: 'AI 關著（或寫正文被關掉），沒有送出。',
  failed: 'AI 這次沒寫成。',
  stale: '回來的時候這一段已經換掉了，沒有寫進去。',
}
async function run(mode: 'continue' | 'rewrite') {
  if (working.value) return
  if (mode === 'rewrite' && needDirection.value) { note.value = REWRITE_WHY; return }
  const old = text.value
  working.value = true
  note.value = ''
  const r = await e.moreText(props.reportId, { mode, ...(direction.value.trim() !== '' ? { direction: direction.value } : {}) })
  working.value = false
  note.value = r.status === 'refused' ? r.reason ?? '現在做不了。' : `${STATUS[r.status] ?? r.status}${r.problems?.length ? r.problems.join('；') : ''}`
  if (r.status === 'applied') { if (mode === 'rewrite') prev.value = old; direction.value = '' }
  else ui.toast(note.value, 'warn')
}
</script>

<template>
  <div v-if="text" class="mt" :data-more-text="reportId">
    <div class="row">
      <button type="button" class="btn sm ghost" :aria-expanded="open" data-more-toggle @click="open = !open">續寫／重寫</button>
      <span v-if="working" class="t-fine" data-more-working>AI 寫作中……</span>
    </div>
    <div v-if="open" class="box">
      <label class="sr-only" :for="`more-dir-${reportId}`">想怎麼寫</label>
      <input :id="`more-dir-${reportId}`" v-model="direction" class="inp" type="text" maxlength="200" placeholder="想怎麼寫？重寫要填，續寫可以不填" autocomplete="off" data-more-direction>
      <div class="row">
        <button type="button" class="btn sm" :aria-disabled="working ? 'true' : undefined" data-more-continue @click="run('continue')">續寫</button>
        <button type="button" class="btn sm" :class="{ 'is-unavailable': !working && needDirection }" :aria-disabled="working || needDirection ? 'true' : undefined" :title="needDirection ? REWRITE_WHY : undefined" data-more-rewrite @click="run('rewrite')">重寫</button>
        <span v-if="needDirection && !working" class="t-fine" data-more-rewrite-why>{{ REWRITE_WHY }}</span>
      </div>
      <p v-if="note" class="t-fine" data-more-note>{{ note }}</p>
      <details v-if="prev" class="prev" data-more-prev>
        <summary>上一版</summary>
        <p>{{ prev }}</p>
      </details>
    </div>
  </div>
</template>

<style scoped>
.row { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.box { display: grid; gap: var(--space-3); margin-top: var(--space-3); width: min(100%, 640px); }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 500 var(--fs-sm) var(--font); min-width: 0; width: 100%; box-sizing: border-box; }
.prev p { white-space: pre-wrap; font-size: var(--fs-sm); color: var(--ink-2); margin: var(--space-2) 0 0; }
.mt { margin-top: var(--space-2); flex: 1 1 360px; }
</style>
