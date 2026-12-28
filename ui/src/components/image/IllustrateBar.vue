<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import ReasonButton from '../ReasonButton.vue'
import SceneStatus from './SceneStatus.vue'

/**
 * 每一則紀錄的「插圖」按鈕（PROMPTS 10.3、10.6、UI 15.4；照 ElondiaRPG）：幾張照設定（不另外問）、第一人稱鏡頭；
 * 自動分段會換掉這則全部的插圖，已經有兩張以上先確認（A9）；要自己選位置與方向用「手動分段」（SceneSplitDialog，A8）。
 * 能不能畫與原因是引擎的 illustrateBlock（AI 全關、成人的紀錄沒有成人的生圖服務都會灰掉）；分鏡、張數上限、走哪條路也是引擎的。
 * 這則紀錄的工作狀態（排隊、第幾張、失敗、確認）寫在最後（SceneStatus）。
 */
const props = defineProps<{ reportId: string; paragraphs: number }>()
const eng = useEngine()
const ui = useUi()

const open = ref(false)
const first = ref(false)
const confirmReplace = ref(false)
// 換了一則、回退、讀檔就收起來（和 MoreTextBar 同一條）
watch(() => [props.reportId, eng.undoSeq, eng.loadSeq], () => { open.value = false; confirmReplace.value = false })
const made = computed(() => eng.images.scenesOf(props.reportId).length)
const block = computed(() => eng.images.illustrateBlock(props.reportId))
const why = computed(() => block.value?.reason ?? null)
const set = computed(() => eng.imageSettings)
const SCENES: Record<string, string> = { off: '關', adult: '只有成人場景', all: '每一則' }
const countText = computed(() => (set.value.auto.count === 'length' ? '照正文長度（約每 400 字一張，最多 4 張）' : `最多 ${set.value.auto.count} 張`))
const autoText = computed(() => `自動插圖：${SCENES[set.value.auto.scenes] ?? '關'}${set.value.auto.scenes === 'off' ? '' : `，${countText.value}`}`)
// 有工作狀態或面板展開時整條變高：LogView 的 .tools 讓它獨佔一行，「續寫／重寫」才不會擠到右邊
const wide = computed(() => open.value || eng.images.jobsOf(props.reportId).length > 0)
const busy = computed(() => eng.images.sceneBusy(props.reportId))

function ask(): void {
  // 自動分段會換掉這則全部的插圖：已經有兩張以上先確認
  if (made.value >= 2 && !confirmReplace.value) { confirmReplace.value = true; return }
  go()
}
function go(): void {
  confirmReplace.value = false
  const id = eng.images.illustrate(props.reportId, { ...(first.value ? { pov: 'first' as const } : {}) })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else { ui.toast('排進佇列了。'); open.value = false }
}
</script>

<template>
<div class="ib" :data-illustrate="reportId" :data-wide="wide ? '' : undefined">
  <div class="img-row">
    <button type="button" class="btn sm ghost" :aria-expanded="open" data-illustrate-toggle @click="open = !open">插圖<template v-if="made"> · {{ made }}</template></button>
    <button type="button" class="btn sm ghost" data-split-open @click="ui.open('scenesplit', { reportId })">手動分段</button>
  </div>
  <SceneStatus :report-id="reportId" />
  <div v-if="open" class="ib-panel" data-illustrate-panel>
    <p class="img-note" data-count-note>一次畫幾張照設定：{{ countText }}。AI 在上限內挑段落；要自己選位置，用「手動分段」。</p>
    <div class="img-row">
      <label class="ib-chk"><input v-model="first" type="checkbox" data-pov>第一人稱鏡頭（主角不入鏡）</label>
    </div>
    <div class="img-row">
      <ReasonButton free sm pri :reason="why ?? (busy ? '這則的插圖正在畫。' : null)" data-illustrate-go @go="ask">{{ made ? '重新分段' : '畫' }}</ReasonButton>
      <span class="img-note" data-auto-note>{{ autoText }}</span>
      <button type="button" class="pf-link" data-open-settings @click="ui.open('settings', { tab: 'img' })">到設定改</button>
    </div>
    <div v-if="confirmReplace" class="ib-confirm" v-reveal-ask role="alertdialog" data-replace-confirm>
      <span>會換掉這則日誌的 {{ made }} 張插圖。</span>
      <button type="button" class="btn sm pri" data-replace-yes @click="go">換掉</button>
      <button type="button" class="btn sm" data-replace-no @click="confirmReplace = false">先不要</button>
    </div>
    <p v-if="why" class="img-note" data-why>{{ why }}</p>
    <p class="img-note">按下去才會花錢或算力。圖會插在分鏡挑的段落之後。</p>
  </div>
</div>
</template>

<style scoped>
.ib { display: grid; gap: var(--space-2); margin-top: var(--space-3); min-width: 0; }
.ib-panel { display: grid; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); max-width: 560px; }
.ib-chk { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
.ib-confirm { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-3); background: var(--bg-1); box-shadow: inset 3px 0 0 var(--ap); font-size: var(--fs-sm); }
.pf-link { background: none; border: 0; padding: 0; color: var(--a-hi); font: 800 var(--fs-fine) var(--font); cursor: pointer; text-decoration: underline; }
</style>
