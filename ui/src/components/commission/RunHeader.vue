<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ReasonButton from '../ReasonButton.vue'
import StageTrack from '../StageTrack.vue'
import TrackBar from '../TrackBar.vue'
import LiveGo from '../live/LiveGo.vue'
import AlertBreakdown from './AlertBreakdown.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FACE_LABEL, conditionNames, gradeRoman, hasNetStage, linkKind, scaleName, traceText } from '../../lib/commissionView'

/**
 * 副本抬頭（UI 7.4.2 節）：第一行委託名、地點、等級、類型、主面、附帶條件、縮小的階段軌、第幾段；
 * 第二行警戒條（刻度 60、100，點了展開警戒明細）、追蹤度、拿到的連動、開播、喘口氣、撤退。
 * 資料全是引擎的 commissionView（store 的 commission.view）；喘口氣與撤退能不能按的原因也是引擎的。
 */
const e = useEngine()
const ui = useUi()
const router = useRouter()
const v = computed(() => e.commission.view())
/** 階段軌展開（主畫面「委託」那一格點了也開；這一段的名字與介紹） */
const railOpen = defineModel<boolean>('rail', { default: false })
const alertOpen = ref(false)
const confirmRetreat = ref(false)
const typeName = computed(() => (v.value ? e.contentName('commission_type', v.value.kind) ?? v.value.kind : ''))
const showTrace = computed(() => (v.value ? hasNetStage(v.value) : false))
const seenBranch: Record<string, string> = {}
const branchName = (id: string): string => { const b = v.value?.branches.find(x => x.id === id); if (b) seenBranch[id] = b.name; return b?.name ?? seenBranch[id] ?? '' }

async function breathe() {
  const r = await e.commission.breathe()
  if (r.status === 'refused') ui.toast(r.reason ?? '現在不能喘口氣。', 'warn')
}
async function retreat() {
  confirmRetreat.value = false
  const r = await e.commission.retreat()
  if (r.status === 'refused') ui.toast(r.reason ?? '現在不能撤退。', 'warn')
  else ui.toast('撤退：回到進副本之前。')
}
</script>

<template>
  <header v-if="v" class="rh panel cut" data-run-header>
    <div class="row1">
      <b class="nm" data-run-name>{{ v.name }}</b>
      <span v-if="v.place" class="tag" data-run-place>{{ v.place }}</span>
      <span class="tag">{{ gradeRoman(v.grade) }}</span><span class="tag">{{ typeName }}</span><span class="tag">{{ scaleName(v.scale) }}</span>
      <span class="tag hot">主面 {{ FACE_LABEL[v.main] }}</span>
      <span v-for="c in conditionNames(v.conditions)" :key="c" class="tag warn-t">{{ c }}</span>
      <span class="grow" />
      <div class="rail" data-run-rail><StageTrack :track="v.track" :branch-name="branchName" /></div>
      <button type="button" class="stg" data-run-stage :aria-expanded="railOpen" @click="railOpen = !railOpen">第 {{ Math.min(v.stage, v.stages) }}／{{ v.stages }} 段</button>
    </div>
    <p v-if="railOpen" class="stagebox" data-run-stage-info><b>{{ v.stageName }}</b><template v-if="v.brief !== v.stageName">：{{ v.brief }}</template></p>
    <div class="row2">
      <button type="button" class="alertbtn" data-alert :aria-expanded="alertOpen" title="點了展開警戒明細" @click="alertOpen = !alertOpen">
        <TrackBar :value="v.alert.value" :max="100" color="var(--warn)" label="警戒" :marks="[v.alert.reinforce, 100]" />
      </button>
      <div v-if="showTrace" class="trace" data-trace :data-value="v.trace.value">
        <TrackBar :value="v.trace.value" :max="100" color="var(--net)" label="追蹤度" :marks="v.trace.marks" />
        <small v-if="v.trace.peak > v.trace.value" class="t-fine">到過 {{ traceText(v.trace.peak) }}</small>
      </div>
      <span class="links" data-run-links>
        <span v-for="l in v.links" :key="l.id" class="kc" :class="[linkKind(l.type).tone, { used: l.used }]" :title="l.name">{{ l.name }}</span>
      </span>
      <span class="grow" />
      <LiveGo />
      <!-- 副本進行中，委託的入口（左欄的委託條換成副本地圖了）：委託頁會寫「回到副本」與為什麼這時不接新的案子（0ip-M） -->
      <button type="button" class="btn sm" data-run-to-commission title="看這件委託的狀況與中間人的清單" @click="router.push('/commission')">委託頁</button>
      <ReasonButton sm :reason="v.breathe.reason" data-breathe @go="breathe">喘口氣</ReasonButton>
      <ReasonButton sm :reason="v.retreat.reason" data-retreat @go="confirmRetreat = true">撤退</ReasonButton>
    </div>
    <AlertBreakdown v-if="alertOpen" :parts="e.commission.alertParts()" />
    <div v-if="confirmRetreat" class="warnbox" v-reveal-ask data-confirm>
      <p><b>要撤退嗎？</b>時間與錢會回到進副本之前，這一趟的紀錄標成被收回。</p>
      <div class="go"><button type="button" class="btn sm" @click="confirmRetreat = false">再想想</button><button type="button" class="btn pri sm" data-retreat-yes @click="retreat">撤退</button></div>
    </div>
  </header>
</template>

<style scoped>
.rh { display: grid; gap: var(--space-3); padding: var(--space-3) var(--space-4); margin: 0 var(--space-4); }
.row1, .row2 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); min-width: 0; }
.nm { font-size: var(--fs-md); }
.grow { flex: 1; }
.rail { flex: 0 1 360px; min-width: 160px; font-size: var(--fs-fine); }
.stg { border: 0; background: var(--bg-2); color: var(--ink); font: 800 var(--fs-fine) var(--font); padding: var(--space-2) var(--space-3); cursor: pointer; white-space: nowrap; }
.stagebox { margin: 0; padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-sm); color: var(--ink-2); }
.alertbtn { border: 0; background: transparent; padding: 0; cursor: pointer; color: inherit; font: inherit; flex: 0 1 220px; min-width: 140px; }
.trace { flex: 0 1 180px; min-width: 120px; display: grid; gap: var(--space-1); }
.links { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.kc { font-size: var(--fs-fine); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 4px; color: var(--bg); background: var(--ap); }
.kc.mint { background: var(--ram); } .kc.violet { background: var(--ep); } .kc.gold { background: var(--ap); } .kc.warn { background: var(--warn); }
.kc.used { opacity: .5; }
.warnbox { padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--warn); display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.warnbox p { margin: 0; flex: 1 1 220px; font-size: var(--fs-sm); }
.go { display: flex; gap: var(--space-2); }
/* 手機：抬頭縮成三行（名字與段數、警戒與按鈕、階段軌收起來，點「第幾段」才展開） */
@media (--bp-phone) {
  .rh { margin: 0; padding: var(--space-2) var(--space-3); gap: var(--space-2); }
  .rail { display: none; }
  .row1 .tag:not(.hot) { display: none; }
  .links { display: none; }
  /* 「第幾段」和按鈕同一排，少一排讓給地圖；展開的說明、警戒明細與確認排在下面 */
  .rh { display: flex; flex-wrap: wrap; align-items: center; }
  .row1, .row2 { display: contents; }
  .grow { display: none; }
  .stg { order: 1; }
  .row2 > :not(.alertbtn, .trace) { order: 1; }
  .alertbtn, .trace { flex: 1 1 140px; }
  .rh > :not(.row1):not(.row2) { order: 2; flex: 1 1 100%; }
}
/* 手機橫放：抬頭排成一列，高度留給地圖；展開的與確認排在下面 */
@media (--bp-phone-low) {
  .alertbtn, .trace { flex: 1 1 90px; min-width: 90px; }
}
/* 窄的橫放（寬不到 780）：名字縮成「…」（地圖上面有全名）、主面收起來，才排得成一排 */
@media (--bp-phone-low) and (max-width: 780px) {
  .nm { flex: 1 1 64px; min-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row1 .tag { display: none; }
  .alertbtn, .trace { flex-basis: 76px; min-width: 76px; }
}
</style>
