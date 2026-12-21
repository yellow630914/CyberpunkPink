<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'
import ImageVersions from './ImageVersions.vue'
import PortraitSilhouette from './PortraitSilhouette.vue'
import { portraitSrc } from '../../lib/defaultArt'

/**
 * 立繪框（主角的角色卡、人物的關係詳情與談話框；PROMPTS 10.8、UI 15.4）。
 * 沒有玩家的圖：顯示預設立繪（0kl：NPC 有隨遊戲附的預設圖就用它，沒有就是向量剪影；都不在遊戲裡生）與「生成」。玩家生過圖一律以玩家的圖為準。有圖：版本、重畫、微調（ImageVersions）。
 * **身體、性別、器官、義體、穿著變了（引擎的 Game.images.stale）：框上寫「身體變了，要重畫嗎？」，只提醒，不自動重畫。**
 * 唯一的例外（R2，引擎做的）：自動畫立繪開著、而登場的人的性別變了時，引擎自己排一張新的（舊的退成舊版）。
 * 能不能畫、走哪條路、人物資料夠不夠都是引擎的答案（工作失敗時原因就在工作上）；這裡不判斷。
 */
const props = defineProps<{ subject: { kind: string; id: string }; name?: string; small?: boolean }>()
const eng = useEngine()
const ui = useUi()

const key = computed(() => eng.images.portraitKey(props.subject))
const view = computed(() => { void eng.images.tick(); return eng.images.view(key.value) })
/** 預設立繪（NPC 有才有）：只在沒有玩家的圖時才會畫到，因為有圖時 ImageVersions 不走 empty 插槽 */
const defaultUrl = computed(() => portraitSrc(props.subject, null))
/** 沒有玩家的圖（有才走 ImageVersions 的版本與放大）：生成與路由放在圖下面，不蓋住圖 */
const noPlayerArt = computed(() => view.value.versions.length === 0)
const zoomed = ref(false)
function onZoomKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  zoomed.value = false
}
watch(zoomed, (on) => {
  if (on) window.addEventListener('keydown', onZoomKey, true)
  else window.removeEventListener('keydown', onZoomKey, true)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onZoomKey, true))
const jobs = computed(() => eng.images.jobsFor({ key: key.value }))
const busy = computed(() => jobs.value.some((j) => j.status !== 'done' && j.status !== 'failed' && j.status !== 'canceled'))
const general = computed(() => eng.images.route('general'))
const adultRoute = computed(() => eng.images.route('adult'))
const asAdult = ref(false)
const why = computed(() => (general.value.ok ? null : general.value.reason))
const settings = computed(() => eng.imageSettings)
/** 畫面上只留開／關；條件說明收在旁邊的「?」（0lk-D） */
const autoText = computed(() => (settings.value.auto.portrait ? '自動畫：開' : '自動畫：關'))
const AUTO_HINT = '第一次和對方產生關係時自動畫；開著的時候，對方的性別變了會自己重畫一張（舊的退成舊版）。到設定可以開關。'

onMounted(() => { void eng.images.load(key.value) })
watch(key, (k) => { void eng.images.load(k) })

/** 「先不管」：引擎記下現在的身體（記在圖庫），身體再變才又提醒；沒有可以記的就說一聲 */
async function snooze(): Promise<void> {
  const ok = await eng.images.snooze(key.value)
  if (!ok) ui.toast('現在沒有可以記的立繪。', 'warn')
}

function generate(opts: { current?: boolean } = {}): void {
  const id = eng.images.portrait(props.subject, { ...(asAdult.value ? { adult: true } : {}), ...opts })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else ui.toast(eng.imageSettings.review ? '預處理完會先停下來等你確認。' : '排進佇列了。')
}
</script>

<template>
<div class="pf" :class="{ small }" data-portrait :data-stale="view.stale ? '1' : undefined">
  <div v-if="view.stale" class="pf-stale" role="status" data-stale-note>
    <b>身體變了，要重畫嗎？</b>
    <span class="img-note">畫這張立繪之後，{{ name ?? '這個人' }}的身體、性別、義體或穿著變了。不會自己重畫。</span>
    <div class="pf-stale-act">
      <ReasonButton free sm pri :reason="why" data-stale-redraw @go="generate({ current: true })">重畫</ReasonButton>
      <ReasonButton free sm :reason="null" data-judge-free data-stale-snooze @go="snooze">先不管</ReasonButton>
    </div>
  </div>

  <ImageVersions :img-key="key" :ratio="'832 / 1216'" compact>
    <template #empty>
      <div class="pf-empty" :class="{ 'has-art': defaultUrl }">
        <img v-if="defaultUrl" class="pf-art" :src="defaultUrl" :alt="name ?? ''" loading="lazy" draggable="false" title="點一下放大" data-default-art @click="zoomed = true">
        <div v-else class="pf-sil"><PortraitSilhouette /></div>
      </div>
    </template>
  </ImageVersions>
  <Teleport to="body">
    <div v-if="zoomed && defaultUrl" class="pf-zoom" role="dialog" aria-label="放大看" data-portrait-zoom @click="zoomed = false">
      <img :src="defaultUrl" :alt="name ?? ''" data-portrait-zoom-image>
      <button type="button" class="btn sm pri" data-portrait-zoom-close @click.stop="zoomed = false">關閉（Esc）</button>
    </div>
  </Teleport>

  <!-- 立繪的設定收成一行（0lm-a）：生成、成人路由、原因的「?」、自動畫立繪的開關與設定連結；原因句都在「?」裡 -->
  <div class="pf-ctl" data-portrait-ctl>
    <ReasonButton v-if="noPlayerArt" free sm pri :reason="busy ? '已經在畫了。' : why" data-generate @go="generate({ current: true })">生成</ReasonButton>
    <label v-if="noPlayerArt" class="pf-adult"><input v-model="asAdult" type="checkbox" :disabled="!adultRoute.ok" data-portrait-adult>成人路由</label>
    <span v-if="noPlayerArt && (!adultRoute.ok || (why && !busy))" class="img-note pf-q" data-why><Hint title="現在不能用的原因" :text="[!adultRoute.ok ? `成人路由：${adultRoute.reason}` : '', why && !busy ? `生成：${why}` : ''].filter(Boolean).join('\n')" /></span>
    <span class="img-note pf-auto" data-auto-note><button type="button" class="pf-link" data-open-settings title="到設定改" @click="ui.open('settings', { tab: 'img' })">{{ autoText }}</button><Hint :text="AUTO_HINT" /></span>
  </div>
</div>
</template>

<style scoped>
.pf { display: grid; gap: var(--space-3); min-width: 0; }
.pf-stale-act { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.pf-stale { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); justify-items: start; }
.pf-empty { display: grid; gap: var(--space-3); justify-items: center; align-content: center; width: 100%; height: 100%; padding: var(--space-4); }
.pf-sil { width: 60%; max-height: 70%; }
.pf-ctl { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-1); align-items: center; justify-content: center; font-size: var(--fs-tiny); white-space: nowrap; }
.pf-ctl :deep(.btn) { padding-inline: var(--space-3); } /* 立繪設定收成一行（0lm-a） */
.pf-q, .pf-auto { font-size: var(--fs-tiny); display: inline-flex; align-items: center; gap: var(--space-1); }
.pf-empty.has-art { position: relative; justify-items: stretch; align-content: end; padding: 0; }
.pf-art { cursor: zoom-in; }
.pf-zoom { position: fixed; inset: 0; z-index: calc(var(--z-toast) + 10); display: grid; place-items: center; align-content: center; gap: var(--space-4); padding: var(--space-5); background: color-mix(in srgb, var(--scrim) 85%, transparent); cursor: zoom-out; }
.pf-zoom img { max-width: 100%; max-height: calc(100dvh - 120px); object-fit: contain; }
.pf-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; }
.pf-adult { display: flex; gap: var(--space-1); align-items: center; font-size: var(--fs-tiny); color: var(--ink-2); }
.pf-link { background: none; border: 0; padding: 0; color: var(--a-hi); font: 800 var(--fs-tiny) var(--font); cursor: pointer; text-decoration: underline; }
.pf.small :deep(.iv-frame) { max-height: 260px; }
</style>
