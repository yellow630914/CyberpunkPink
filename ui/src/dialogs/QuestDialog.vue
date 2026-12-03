<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import type { CheckView } from '@engine/src/features/quest'

/**
 * 任務視窗（UI 3.1；dev/adr/0021 第四節）：引擎有開著的任務點就自動打開。標題、地名、正文、選項（灰掉的帶原因）、檢定的結果；
 * 街區開頭那一幕「接下來／現在不管」；開出去的玩法（戰鬥、輿論戰、委託、場景）進行中顯示「等待中」，回來之後顯示結果；傳奇終幕只顯示引擎給的一句預告。
 * 任務點有 dress 時，視窗裡寫「這一點要你穿著……」（讀 dressView 的鎖）。
 * 這裡只編排：選項能不能選、檢定的 DC 與成功率、擋下的原因、結算的字都是引擎的。
 */
const eng = useEngine()
const ui = useUi()
const intro = computed(() => eng.quest.intro())
const win = computed(() => eng.quest.window())
const result = computed(() => eng.quest.result())
const roll = computed(() => eng.quest.roll())
const busy = computed(() => eng.busy)

// 結果卡和「等待中」的小視窗都能關：記下關掉的是哪一筆
const closedResult = ref(0)
const closedWait = ref<string | null>(null)
const waitKey = computed(() => (win.value ? `${win.value.quest}.${win.value.node}` : null))
watch(() => win.value?.step, step => { if (step === 'open') closedWait.value = null })

/** 和戰鬥畫面、事件視窗、戰敗的畫面搶不到：那些在最上面時讓出來 */
const elsewhere = computed(() => eng.inBattle || eng.eventInline > 0 || eng.event.view() !== null)
const mode = computed<'intro' | 'window' | 'wait' | 'result' | null>(() => {
  if (elsewhere.value) return null
  if (intro.value) return 'intro'
  if (win.value) return win.value.step === 'wait' ? (closedWait.value === waitKey.value ? null : 'wait') : 'window'
  if (result.value && result.value.seq > closedResult.value) return 'result'
  return null
})
/** 別的玩法佔著畫面（戰鬥、事件）時，任務不蓋住它，只在角落留一張「等待中」的小卡 */
const badge = computed(() => (elsewhere.value && win.value?.step === 'wait' ? win.value : null))
const sub = computed(() => (mode.value === 'intro' ? undefined : win.value?.quest_title ?? (result.value ? eng.quest.titleOf(result.value.quest) : undefined)))

const KIND_NAME: Record<string, string> = { check: '檢定', combat: '戰鬥', netfight: '網內戰鬥', opinion: '輿論戰', commission: '委託' }
const kindName = (k: string | null | undefined): string => (k ? KIND_NAME[k] ?? k : '')
const checkText = (c: CheckView): string => `${c.attr_name}・${c.skill_name}，難度 ${c.dc}，成功率 ${c.chance}%${c.assist ? '（有人幫忙）' : ''}${c.roller_name ? `，${c.roller_name}擲` : ''}`
const locks = computed(() => (win.value ? eng.quest.dressLocks(win.value.quest, win.value.node) : []))
const missing = computed(() => (win.value?.allies_missing ?? []).map(id => eng.contentName('npc', id) ?? id))

async function go(f: () => Promise<{ status: string; reason?: string }>) {
  const r = await f()
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
const choose = (label?: string) => go(() => eng.quest.act(label))
const leave = () => go(() => eng.quest.leave())
</script>

<template>
  <aside v-if="badge" class="qbadge" data-quest-wait-badge aria-live="polite"><i class="spin" aria-hidden="true" /><span>任務等待中：{{ badge.title }}</span></aside>
  <Dialog v-if="mode" :entry-id="0" :locked="mode === 'intro' || mode === 'window'" :title="mode === 'intro' ? intro!.title : mode === 'result' ? '結果' : win!.title" :sub="sub" size="md"
    @close="mode === 'result' ? (closedResult = result!.seq) : (closedWait = waitKey)">
    <template v-if="mode === 'window'" #header><Hint title="任務視窗">這一步要做完才能做別的事；不想現在做，按「先放著」，任務點會一直開著。灰掉的選項會寫為什麼選不了。</Hint></template>

    <!-- 街區開頭那一幕 -->
    <div v-if="mode === 'intro'" class="q" data-quest-intro>
      <p class="text">{{ intro!.text }}</p>
      <p v-if="intro!.remaining > 0" class="note">之後還有 {{ intro!.remaining }} 件。</p>
      <div class="acts">
        <ReasonButton v-for="o in intro!.options" :key="o.id" :pri="o.id === 'accept'" :reason="o.locked" :data-intro="o.id" @go="go(o.id === 'accept' ? eng.quest.acceptIntro : eng.quest.skipIntro)">{{ o.label }}</ReasonButton>
      </div>
    </div>

    <!-- 開出去的玩法進行中 -->
    <div v-else-if="mode === 'wait'" class="q" data-quest-wait>
      <p class="wait"><i class="spin" aria-hidden="true" />等待中</p>
      <p class="text">「{{ win!.title }}」這一步已經開出去了，先把它做完；回來之後這裡會顯示結果。</p>
    </div>

    <!-- 結果 -->
    <div v-else-if="mode === 'result'" class="q" data-quest-result>
      <p v-for="(t, i) in result!.texts" :key="i" class="text">{{ t }}</p>
      <p v-if="!result!.texts.length" class="text">這一步做完了。</p>
      <p v-if="result!.ended" class="end">這條任務線走完了。</p>
      <div class="acts"><button type="button" class="btn pri" data-quest-ok @click="closedResult = result!.seq">好</button></div>
    </div>

    <!-- 任務點 -->
    <div v-else class="q" data-quest-window>
      <p v-if="win!.where" class="where">{{ win!.where.name }}</p>
      <p class="text" data-quest-text>{{ win!.text }}</p>
      <p v-if="win!.hint" class="hint" data-quest-hint>{{ win!.hint }}</p>
      <p v-if="missing.length" class="note">還要帶：{{ missing.join('、') }}</p>
      <div v-for="(l, i) in locks" :key="i" class="lock" data-quest-dress><b>鎖</b><span>這一點要你穿著：{{ l.reason }}<small>{{ l.by }}・{{ l.until }}</small></span></div>
      <p v-if="roll" class="roll" data-quest-roll>{{ roll.text }}</p>

      <div v-if="win!.options.length" class="opts">
        <button v-for="o in win!.options" :key="o.label" type="button" class="opt" :class="{ 'is-unavailable': !!o.locked }" :aria-disabled="o.locked ? 'true' : undefined" :title="o.locked || undefined" :disabled="busy && !o.locked" data-quest-option :data-label="o.label"
          @click="o.locked ? ui.toast(o.locked, 'warn') : choose(o.label)">
          <b>{{ o.label }}</b><span v-if="o.action" class="k">{{ kindName(o.action) }}</span>
          <small v-if="o.text">{{ o.text }}</small>
          <small v-if="o.check" class="chk">{{ checkText(o.check) }}</small>
          <small v-if="o.locked" class="why" data-quest-why>{{ o.locked }}</small>
        </button>
      </div>
      <div v-else-if="win!.action" class="opts">
        <button type="button" class="opt" :class="{ 'is-unavailable': !!win!.action.locked }" :aria-disabled="win!.action.locked ? 'true' : undefined" :title="win!.action.locked || undefined" data-quest-action
          @click="win!.action.locked ? ui.toast(win!.action.locked, 'warn') : choose()">
          <b>{{ kindName(win!.action.kind) }}</b>
          <small v-if="win!.action.check" class="chk">{{ checkText(win!.action.check) }}</small>
          <small v-if="win!.action.retry">{{ win!.action.retry }}</small>
          <small v-if="win!.action.locked" class="why" data-quest-why>{{ win!.action.locked }}</small>
        </button>
      </div>
      <div v-else class="acts"><button type="button" class="btn pri" data-quest-continue :disabled="busy" @click="choose()">繼續</button></div>
    </div>

    <template v-if="mode === 'window'" #footer>
      <ReasonButton :reason="win!.can_leave ? null : '這一步已經開出去了，先把它做完。'" data-quest-leave @go="leave">先放著</ReasonButton>
    </template>
  </Dialog>
</template>

<style scoped>
.q { display: grid; gap: var(--space-4); }
.where { margin: 0; color: var(--ink-3); font-weight: 800; font-size: var(--fs-fine); letter-spacing: 1px; }
.text { margin: 0; font-size: var(--fs-md); line-height: 1.7; white-space: pre-wrap; }
.note { margin: 0; color: var(--ink-3); font-size: var(--fs-sm); }
.hint { margin: 0; padding: var(--space-4); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--ep); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.end { margin: 0; color: var(--ok); font-weight: 800; }
.roll { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-term); font: 700 var(--fs-sm) var(--mono); color: var(--ink-2); }
.lock { display: flex; gap: var(--space-3); align-items: flex-start; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-ui); }
.lock b { flex: none; font-size: var(--fs-tiny); padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--warn); color: var(--on-a); }
.lock small { display: block; color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
.opts { display: grid; gap: var(--space-3); }
.opt { display: grid; gap: var(--space-2); text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; border-radius: 10px; color: var(--ink); font: 700 var(--fs-ui) var(--font); cursor: pointer; }
.opt:hover:not(.is-unavailable) { background: var(--bg-3); }
.opt b { font-size: var(--fs-md); }
.opt .k { justify-self: start; font-size: var(--fs-tiny); font-weight: 900; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); }
.opt small { color: var(--ink-2); font-size: var(--fs-sm); font-weight: 600; line-height: 1.5; }
.opt .chk { color: var(--ink-3); font-family: var(--mono); }
.opt .why { color: var(--warn); font-weight: 800; }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.wait { margin: 0; display: flex; align-items: center; gap: var(--space-3); font-size: var(--fs-section); font-weight: 900; color: var(--ap); }
.qbadge { position: fixed; left: var(--space-5); bottom: var(--space-5); z-index: var(--z-toast); display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-5); background: var(--bg-term); color: var(--ink); font: 800 var(--fs-ui) var(--font); box-shadow: inset 3px 0 0 var(--ap), 4px 4px 0 var(--scrim); }
.spin { width: 14px; height: 14px; border: 3px solid var(--line-2); border-top-color: var(--ap); border-radius: 50%; animation: qspin 1s linear infinite; }
@keyframes qspin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
