<script setup lang="ts">
import { tidyTitle } from '../lib/displayName'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { pendingCallable, pendingDue, pendingKindColor, pendingKindName, pendingTarget } from '../lib/pendingView'
import ReasonButton from '../components/ReasonButton.vue'
import type { PendingItem } from '@engine/src'

/**
 * 待處理（UI 3.3 節）：要玩家回應的事。每件一列：種類的色塊、一句標題、一兩句說明、期限（橘字）、處理或稍後。
 * 擋住行動的左邊一條紅線。清單、排序、擋不擋路都是引擎的（pendingList）；元件只管顯示、「處理」開哪個畫面與「稍後」（只記在介面這一側）。
 */
const props = defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
const router = useRouter()
/** 事件導演（引擎）排著的：延後的事件、排隊的通知。引擎只給件數，內容要等它發出來才看得到 */
const director = computed(() => e.event.director())
const list = computed(() => e.pending.list())
const jobFixer = (job: string): string | null => e.fixer.job(job)?.fixer ?? null
/** 0jg：中間人指名找你的那一列，標題後面寫中間人在哪一區（中間人資料的 district；只讀名字，不判斷） */
const areaOf = (p: PendingItem): string => {
  if (p.owner !== 'fixer' || !p.who) return ''
  const d = e.fixer.entry(p.who)?.district
  return d ? (e.contentName('district', d) ?? d) : ''
}
const targetOf = (p: PendingItem) => pendingTarget(p, jobFixer)
function act(p: PendingItem) {
  const t = targetOf(p)
  if (!t) return
  if (t.route) { ui.closeAll(); void router.push(t.route); return }
  if (t.dialog) ui.open(t.dialog, t.props ?? {})
}
/** 排隊的擋住型事件現在叫不叫得出來：原因是引擎的 callEventBlock（null 是可以） */
const callWhy = (p: PendingItem): string | null => (pendingCallable(p) ? e.event.callBlock(p.ref!) : null)
/** 叫出來：commitDrafts(() => callEvent(…))；事件視窗由全域的事件對話框接手，這個對話框關掉讓路 */
async function call(p: PendingItem): Promise<void> {
  const r = await e.event.call(p.ref!)
  if (r.status === 'refused') ui.toast(r.reason ?? '現在叫不出來。', 'warn')
  else ui.close(props.entryId)
}
function later(p: PendingItem) {
  if (!ui.pendingLater.includes(p.id)) ui.pendingLater.push(p.id)
  ui.toast(`「${tidyTitle(p.title)}」先放著；不會再自己跳出來，期限照走。`)
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="待處理" :sub="`${list.length} 件`" size="lg">
    <template #header><Hint title="待處理">指令到期、討債上門、名冊上的人出事、人情被討、頻道的事件，都會列在這裡。會擋住行動的事（帳單付不出來、戰敗事件）觸發時會直接打開，其餘的進鈴鐺。有期限的事過期時，照事件寫的後果處理。</Hint></template>
    <p v-if="director.deferred || director.notices" class="dir" data-director>事件導演排著：延後的事件 {{ director.deferred }} 件、排隊的通知 {{ director.notices }} 則。時候到了會自己跳出來。</p>
    <div v-if="!list.length" class="empty-note">沒有要處理的事。</div>
    <div class="grid2">
      <div v-for="p in list" :key="p.id" class="pend" :class="{ block: p.blocking }" :data-pending="p.id">
        <span class="kc" :style="{ '--c': pendingKindColor(p.kind) }">{{ pendingKindName(p.kind) }}</span>
        <div class="grow">
          <b>{{ tidyTitle(p.title) }}</b><small v-if="areaOf(p)" class="area" data-pending-area>（{{ areaOf(p) }}）</small>
          <p v-if="p.body">{{ p.body }}</p>
        </div>
        <span v-if="p.due !== null" class="due mono" data-due>期限 {{ pendingDue(p.due) }}</span>
        <div class="acts">
          <button v-if="targetOf(p)" type="button" class="btn sm pri" data-act @click="act(p)">{{ targetOf(p)!.label }}</button>
          <ReasonButton v-if="pendingCallable(p)" sm pri :reason="callWhy(p)" data-call-event :data-call-ref="p.ref" @go="call(p)">叫出來</ReasonButton>
          <button type="button" class="btn sm" data-later @click="later(p)">稍後</button>
        </div>
      </div>
    </div>
  </Dialog>
</template>

<style scoped>
.pend { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-3) var(--space-4); align-items: start; padding: var(--space-4) var(--space-4); background: var(--bg-2); }
.pend.block { box-shadow: inset 3px 0 0 var(--danger); }
.pend p { margin: var(--space-1) 0 0; font-size: var(--fs-sm); color: var(--ink-2); }
.dir { margin: 0 0 var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); font-size: var(--fs-sm); color: var(--ink-2); }
.due { color: var(--warn); font-size: var(--fs-sm); font-weight: 800; }
.acts { grid-column: 2 / -1; display: flex; gap: var(--space-3); justify-content: flex-end; flex-wrap: wrap; }
.grow { min-width: 0; }
.area { margin-left: var(--space-2); color: var(--ink-2); font-weight: 600; }
</style>
