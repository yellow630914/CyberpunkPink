<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useImageMode } from '../../lib/useImageMode'
import ReasonButton from '../ReasonButton.vue'
import ImageVersions from './ImageVersions.vue'
import PortraitSilhouette from './PortraitSilhouette.vue'

/**
 * 立繪框（主角的角色卡、人物的關係詳情與談話框；PROMPTS 10.8、UI 15.4）。
 * 沒有圖：顯示預設立繪（隨遊戲附的剪影，不在遊戲裡生）與「生成」。有圖：版本、重畫、微調（ImageVersions）。
 * **身體、性別、器官、義體、穿著變了（引擎的 Game.images.stale）：框上寫「身體變了，要重畫嗎？」，只提醒，不自動重畫。**
 * 能不能畫、走哪條路、人物資料夠不夠都是引擎的答案（工作失敗時原因就在工作上）；這裡不判斷。
 */
const props = defineProps<{ subject: { kind: string; id: string }; name?: string; small?: boolean }>()
const eng = useEngine()
const ui = useUi()
const { advanced } = useImageMode()

const key = computed(() => eng.images.portraitKey(props.subject))
const view = computed(() => { void eng.images.tick(); return eng.images.view(key.value) })
const jobs = computed(() => eng.images.jobsFor({ key: key.value }))
const busy = computed(() => jobs.value.some((j) => j.status !== 'done' && j.status !== 'failed' && j.status !== 'canceled'))
const general = computed(() => eng.images.route('general'))
const adultRoute = computed(() => eng.images.route('adult'))
const asAdult = ref(false)
const why = computed(() => (general.value.ok ? null : general.value.reason))
const settings = computed(() => eng.imageSettings)
const autoText = computed(() => (settings.value.auto.portrait ? '自動畫立繪：開（第一次出現、還沒有立繪的人）' : '自動畫立繪：關'))

onMounted(() => { void eng.images.load(key.value) })
watch(key, (k) => { void eng.images.load(k) })

/** 「先不管」：引擎記下現在的身體（記在圖庫），身體再變才又提醒；沒有可以記的就說一聲 */
async function snooze(): Promise<void> {
  const ok = await eng.images.snooze(key.value)
  if (!ok) ui.toast('現在沒有可以記的立繪。', 'warn')
}

function generate(opts: { current?: boolean } = {}): void {
  const adult = advanced.value && asAdult.value
  const id = eng.images.portrait(props.subject, { ...(adult ? { adult: true } : {}), ...(advanced.value ? { review: true } : {}), ...opts })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else ui.toast(advanced.value ? '預處理完會先停下來等你確認。' : '排進佇列了。')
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
      <div class="pf-empty">
        <div class="pf-sil"><PortraitSilhouette /></div>
        <ReasonButton free sm pri :reason="busy ? '已經在畫了。' : why" data-generate @go="generate({ current: true })">生成</ReasonButton>
        <label v-if="advanced" class="pf-adult"><input v-model="asAdult" type="checkbox" :disabled="!adultRoute.ok" data-portrait-adult>用成人路由畫</label>
        <small v-if="advanced && !adultRoute.ok" class="img-note">{{ adultRoute.reason }}</small>
        <small v-if="why && !busy" class="img-note" data-why>{{ why }}</small>
      </div>
    </template>
  </ImageVersions>

  <p class="img-note pf-auto" data-auto-note>{{ autoText }}<button type="button" class="pf-link" data-open-settings @click="ui.open('settings', { tab: 'img' })">到設定改</button></p>
</div>
</template>

<style scoped>
.pf { display: grid; gap: var(--space-3); min-width: 0; }
.pf-stale-act { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.pf-stale { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); justify-items: start; }
.pf-empty { display: grid; gap: var(--space-3); justify-items: center; align-content: center; width: 100%; height: 100%; padding: var(--space-4); }
.pf-sil { width: 60%; max-height: 70%; }
.pf-adult { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-fine); color: var(--ink-2); }
.pf-auto { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.pf-link { background: none; border: 0; padding: 0; color: var(--a-hi); font: 800 var(--fs-fine) var(--font); cursor: pointer; text-decoration: underline; }
.pf.small :deep(.iv-frame) { max-height: 260px; }
</style>
