<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import Dialog from '../components/Dialog.vue'
import ReasonButton from '../components/ReasonButton.vue'
import LiveBar from '../components/live/LiveBar.vue'
import LiveSettle from '../components/live/LiveSettle.vue'
import SlotForm from '../components/live/SlotForm.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { DEGREE_NAME } from '../lib/liveView'

/**
 * 時段直播的對話框（主畫面工具列的「直播」，MEDIA 1.3、UI 6.3）：沒在播時是開播表單（四種、時長、描述、預覽）；
 * 開播之後變成進行中的樣子（頂列、熱度、開播那一擲、「播到一半」、收播）；收播之後是一張結算卡。
 * 進行中關不掉對話框（引擎擋住別的事）：沒有關閉鈕，Esc 說原因；有直播事件時事件視窗會疊上來（引擎開的事件，現有的事件視窗接手）。
 * 活動直播（戰鬥、成人場景、委託副本）不在這裡開，在那些畫面上；在這裡只看得到它在播。
 */
const props = defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
const view = computed(() => e.live.view())
const s = computed(() => view.value.session)
const slotOn = computed(() => s.value?.mode === 'slot')
const settled = computed(() => e.live.settled())
const endWhy = computed(() => e.live.slotEndBlock())
const REASON = '直播進行中：先收播，這個視窗才能關。'

async function end(): Promise<void> {
  const r = await e.live.slotEnd()
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在收不了播。', 'warn')
}
function onKey(ev: KeyboardEvent): void {
  if (ev.key !== 'Escape' || !slotOn.value || ui.top?.id !== props.entryId) return
  ev.preventDefault()
  ui.toast(REASON, 'warn')
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Dialog :entry-id="props.entryId" :stacked="stacked" title="直播" :sub="slotOn ? '時段直播進行中' : '時段直播：一次表演檢定，熱度決定訂閱與打賞'" size="md" :locked="slotOn">
    <div class="ld" data-live-dialog>
      <template v-if="slotOn && s">
        <LiveBar :cut="false" />
        <section class="panel cut pad run" data-slot-running>
          <div class="kv"><span>種類與時長</span><b data-slot-kind>{{ s.slot!.kind_name }}・{{ s.slot!.hours }} 小時</b></div>
          <div v-if="s.slot!.roll" class="kv"><span>開播那一擲</span><b class="mono" data-slot-roll>d20({{ s.slot!.roll.natural }}) 合計 {{ s.slot!.roll.total }} 對 {{ s.slot!.roll.dc }}：{{ DEGREE_NAME[s.slot!.roll.degree] ?? s.slot!.roll.degree }}</b></div>
          <div class="kv"><span>熱度</span><b class="mono" data-slot-heat>{{ s.heat }}／{{ s.slot!.cap }}</b></div>
          <div v-if="s.slot!.tags.length || s.slot!.direction_name" class="kv"><span>這場的標籤與方向</span><b data-slot-plan>{{ [...s.slot!.tags, s.slot!.direction_name].filter(Boolean).join('、') }}</b></div>
          <p class="t-fine" data-slot-half>{{ s.slot!.half_done ? '播到一半了：收播會花掉另一半的時間，熱度換成訂閱與打賞。' : '準備收播。' }}</p>
          <p class="t-fine">直播進行中先收播才能做別的事；直播裡出了事件，會有事件視窗疊上來，回應完才能收播。</p>
          <div class="go"><ReasonButton pri :reason="endWhy" data-slot-end @go="end">收播</ReasonButton></div>
        </section>
      </template>
      <template v-else-if="s">
        <LiveBar />
        <p class="empty-note" data-activity-on>這是掛在{{ s.host?.name ?? '活動' }}上的直播，在那個畫面上收播（或把那一場打完）。</p>
      </template>
      <template v-else>
        <LiveSettle v-if="settled" :card="settled" @close="e.live.dismissSettled()" />
        <SlotForm />
      </template>
    </div>
  </Dialog>
</template>

<style scoped>
.ld { display: grid; gap: var(--space-4); align-content: start; }
.run { display: grid; gap: var(--space-3); }
.go { display: flex; justify-content: flex-end; }
</style>
