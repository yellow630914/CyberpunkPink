<script setup lang="ts">
import { vRevealAsk } from '../lib/revealDetail'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Tabs from '../components/Tabs.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import TakePanel from '../components/commission/TakePanel.vue'
import ScoutTab from '../components/commission/ScoutTab.vue'
import CallTab from '../components/commission/CallTab.vue'
import { PAY_NAME, gradeOf } from '@engine/src/features/fixer'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { watchRun } from '../lib/watchRun'
import { COMMISSION_TABS, latestSettle, tabRedirect } from '../lib/commissionFlow'
import { FACE_LABEL, abandonText, gradeRoman, opinionRewardText, ratingPartRows, repChangeText, repGainText, scaleName, stageNamed } from '../lib/commissionView'
import type { FaceId } from '../lib/commissionView'

/**
 * 委託（全頁，UI.md 第 7 節）：一件委託的四拍放在同一頁，頂端一排箭頭分頁：接案 → 踩點 → 召集 → 結算。
 * 副本不在這一頁玩（0ew-6）：進副本就換到主畫面的副本模式；副本進行中這裡頂端有一條「回到副本」，接案、踩點、召集照引擎的白名單（按鈕的原因讀引擎）。
 * 全部接引擎（features/fixer、commission、roster、explore；stores/engine.ts 的 fixer 與 commission 只轉接）：這一頁只決定「現在在看哪一拍」，
 * 成功率、分帳、DC、原因都是引擎給的。舊連結 `?tab=run` 導回主畫面。
 */
const e = useEngine()
const ui = useUi()
const route = useRoute()
const router = useRouter()

const jobs = computed(() => e.fixer.jobs())
const view = computed(() => e.commission.view())
/** 現在看的是哪一件：網址指定的、副本開著的那件、最近接的 */
const jobId = computed<string | null>(() => {
  const asked = typeof route.query.job === 'string' ? route.query.job : null
  const run = view.value
  return (asked && jobs.value.some(j => j.id === asked) ? asked : null) ?? (run ? jobs.value.find(j => j.commission.id === run.id)?.id : null) ?? jobs.value[0]?.id ?? null
})
const job = computed(() => (jobId.value ? jobs.value.find(j => j.id === jobId.value) ?? null : null))
const fixerId = computed(() => {
  const asked = typeof route.query.fixer === 'string' ? route.query.fixer : ''
  if (e.fixer.entry(asked)) return asked
  if (job.value) return job.value.fixer
  return e.fixer.first()
})

const first = (): string => {
  const asked = typeof route.query.tab === 'string' ? route.query.tab : ''
  if (COMMISSION_TABS.some(t => t.id === asked)) return asked
  if (typeof route.query.settled === 'string') return 'settle'
  return job.value ? (job.value.scouts > 0 ? 'call' : 'scout') : 'take'
}
const tab = ref<string>(first())
/** 剛結算的那件委託（做完或失敗入帳之後；網址 settled 可以直接指定）：結算頁讀它的入帳紀錄，信譽的數字是引擎記的 */
const settledId = ref<string | null>(typeof route.query.settled === 'string' ? route.query.settled : null)
const settled = computed(() => (settledId.value ? e.fixer.job(settledId.value) : null))
const settledPay = computed(() => settled.value?.payout ?? null)
/** 日誌裡最新一份做完或失敗的報告（任務線的委託沒有中間人的入帳，也用它的摘要與結果行；中間人的委託它的結果行是歷練點、路線的後果、拿到的東西） */
const lastSettle = computed(() => latestSettle(e.state.reports))
const hasSettle = computed(() => !!settledPay.value || !!lastSettle.value)
const tabs = computed(() => COMMISSION_TABS.map(t => ({
  ...t,
  disabled: t.id === 'settle' ? !hasSettle.value : t.id === 'take' ? false : !job.value,
})))
/** 結算框的評價明細：入帳紀錄帶的 rating_parts（沒有明細就不畫） */
const settledParts = computed(() => (settledPay.value && (settledPay.value.rating_parts || settledPay.value.client_upset) ? ratingPartRows(settledPay.value.rating_parts ?? {}) : []))
// 舊連結 ?tab=run：副本在主畫面玩，導回去
function redirectOld(t: unknown): boolean {
  const to = tabRedirect(t)
  if (to) void router.replace(to)
  return !!to
}
redirectOld(route.query.tab)
// 副本做完了還停在這一頁（例如開著委託頁時引擎結算）：做完或失敗有入帳就把結算擺出來
watchRun(() => ({ id: view.value?.id ?? null, load: e.loadSeq, settle: lastSettle.value?.id ?? null }), {
  settled: (was) => { settledId.value = e.fixer.settledJob(was)?.id ?? null; tab.value = 'settle' },
})
// 網址換了分頁（例如從中間人的店「進行中的委託」連過來）：跟著換
watch(() => route.query.tab, t => { if (typeof t === 'string' && !redirectOld(t) && COMMISSION_TABS.some(x => x.id === t)) tab.value = t })
// 換一拍（分頁）從頭看：這一頁整頁捲
watch(tab, () => window.scrollTo(0, 0))
watch(() => route.query.settled, t => { if (typeof t === 'string') settledId.value = t })
// 讀檔（快速讀檔也是）：上一局留在這一頁的結算、分頁、放棄確認都清掉，回到這個存檔該看到的第一頁（0lc-D：新委託的頁面還顯示上一件的失敗結算）
watch(() => e.loadSeq, () => { settledId.value = null; confirmDrop.value = false; tab.value = first() === 'settle' ? 'take' : first() })
watch(jobId, (now, was) => { if (now && !was && tab.value === 'take') tab.value = 'scout' })

function accepted(id: string) { void router.replace({ path: '/commission', query: { job: id } }); tab.value = 'scout' }
const dropReason = computed(() => e.blockOf('commit:fixer.drop'))
const confirmDrop = ref(false)
async function drop() {
  confirmDrop.value = false
  if (!job.value) return
  const r = await e.fixer.drop(job.value.id)
  if (r.status === 'refused') ui.toast(r.reason ?? '放棄不了。', 'warn')
  else { tab.value = 'take'; void router.replace({ path: '/commission' }) }
}
/** 接案那一份報告的正文（中間人的開場，AI 寫的；沒有是 null，原樣顯示） */
const pitch = computed(() => (job.value ? e.fixer.pitch(job.value.id) : null))
/** 右上角顯示的那件：結算頁有剛結算的就是它（副本結束後 job 退回第一件，名字會錯）；其餘照現在看的那件（0ke-C） */
/** 結算頁沒有中間人的入帳（任務線的委託）時不退回「現在看的那件」：同時有兩件委託時會把另一件的名字寫在別人的結算上（0ll-a，r44 錯 4） */
const shown = computed(() => (tab.value === 'settle' ? settled.value : job.value))
const mainFace = computed(() => (typeof shown.value?.commission.main === 'string' ? (shown.value.commission.main as FaceId) : null))
const typeName = computed(() => (shown.value ? e.contentName('commission_type', String(shown.value.commission.kind ?? '')) ?? '' : ''))
</script>

<template>
  <div class="screen">
    <StatusBar back title="委託" />
    <div class="wrap">
      <div class="head">
        <Tabs v-model="tab" class="arrows" :tabs="tabs" @blocked="ui.toast('還沒走到這一拍。', 'warn')" />
        <span class="grow" />
        <template v-if="shown">
          <span class="t-fine">委託：</span><b data-head-name>{{ shown.title }}</b>
          <span v-if="typeName" class="tag">{{ typeName }}</span><span v-if="mainFace" class="tag hot">主面 {{ FACE_LABEL[mainFace] }}</span><span class="tag">{{ gradeRoman(gradeOf(shown.commission)) }}</span>
        </template>
      </div>

      <div v-if="!e.hasCharacter" class="panel cut pad"><p class="empty-note">還沒有主角：先去建角。</p><div class="go left"><button type="button" class="btn pri" @click="router.push('/newgame')">去建角</button></div></div>

      <template v-else>
        <!-- 副本進行中：回到主畫面的副本模式（這一頁不玩副本） -->
        <button v-if="view" type="button" class="panel cut pad torun" data-back-to-run @click="router.push('/')">
          <b>回到副本</b><span>「{{ view.name }}」第 {{ Math.min(view.stage, view.stages) }}／{{ view.stages }} 段<template v-if="stageNamed(view.stage, view.stageName)">・{{ view.stageName }}</template></span><span class="go-arrow" aria-hidden="true">▸</span>
        </button>
        <!-- 結算：副本做完或失敗之後（撤退沒有）；實際的信譽變化是引擎入帳時記的（PayoutRecord.rep），不在這裡算 -->
        <div v-if="tab === 'settle'" class="stack" data-settle-page>
        <section v-if="settled && settledPay" class="panel cut pad stack" data-settle>
          <p class="h">「{{ settled.title }}」{{ settledPay.outcome === 'done' ? '結算' : '失敗了' }}</p>
          <div v-if="settledPay.rating" class="kv"><span>評價</span><b data-settle-rating>{{ settledPay.rating }}</b></div>
          <ul v-if="settledParts.length" class="t-fine parts" data-settle-parts><li v-for="r in settledParts" :key="r.key" :data-part="r.key" :class="r.value < 0 ? 'minus' : 'plus'">{{ r.label }} {{ r.text }}</li></ul>
          <div v-if="settledPay.outcome === 'done'" class="kv"><span>你實拿</span><b data-settle-net><MoneyTag :kind="settledPay.wallet === 'cred' ? 'acc' : 'cash'" :amount="settledPay.pc_net" :size="14" /></b></div>
          <div class="kv"><span>街頭信譽</span><b data-settle-rep>{{ repChangeText(settledPay.rep) }}</b></div>
          <div v-if="settledPay.opinion_reward" class="kv"><span>輿論面收穫</span><b data-settle-opinion>{{ opinionRewardText(settledPay.opinion_reward) }}</b></div>
          <p v-for="(l, i) in settledPay.extra ?? []" :key="i" class="t-fine" data-settle-extra>{{ l }}</p>
        </section>
        <section v-if="lastSettle" class="panel cut pad stack" data-settle-report>
          <p class="h">{{ lastSettle.action === 'commission.failed' ? '這件委託失敗了' : '這件委託做完了' }}</p>
          <p data-settle-summary>{{ lastSettle.summary }}</p>
          <p v-for="(l, i) in lastSettle.results" :key="i" class="t-fine" data-settle-line>{{ l }}</p>
        </section>
        <p v-if="!settled && !lastSettle" class="empty-note" data-settle-empty>還沒有做完的委託。</p>
        <div class="go left"><button type="button" class="btn pri" data-settle-close @click="settledId = null; router.push('/')">回到街上</button></div>
        </div>
        <!-- 1 接案：手上有這一件就看條件，沒有就是中間人的清單 -->
        <div v-else-if="tab === 'take'">
          <div v-if="job" class="cols2" data-taken>
            <section class="panel cut pad stack">
              <p class="h">這件委託接下來了</p>
              <b>{{ job.title }}</b>
              <p v-if="pitch" class="pitch" data-pitch>{{ pitch }}</p>
              <blockquote class="says">「{{ job.brief }}」</blockquote>
              <ol v-if="job.stage_lines?.length" class="stage-lines" data-stage-lines>
                <li v-for="(l, i) in job.stage_lines" :key="i"><b>{{ job.commission.stages[i]?.name ?? `第 ${i + 1} 段` }}</b>：{{ l }}</li>
              </ol>
              <div class="kv"><span>談好的報酬</span><b><MoneyTag kind="cash" :amount="job.terms.reward" :size="14" /></b></div>
              <div v-if="job.terms.extra" class="kv" data-terms-extra><span>另外多一樣</span><b>{{ job.terms.extra.label }}</b></div>
              <div class="kv"><span>怎麼付</span><b>{{ PAY_NAME[job.terms.pay] }}</b></div>
              <div class="kv"><span>中間人抽成</span><b>{{ Math.round(job.terms.cut * 100) }}%</b></div>
              <div class="kv"><span>規模</span><b>{{ scaleName(String(job.commission.scale ?? '')) }}・{{ job.commission.stages.length }} 階段</b></div>
              <div class="kv"><span>完成的信譽</span><b data-rep-gain>{{ repGainText(e.fixer.repGain(job.commission)) }}</b></div>
              <div v-if="confirmDrop" class="warnbox panel pad" v-reveal-ask data-drop-confirm>
                <p><b>要放棄嗎？</b><span data-abandon-text>{{ abandonText(e.fixer.abandonRep(job.id), !!job.departed) }}</span></p>
                <div class="go"><button type="button" class="btn" @click="confirmDrop = false">再想想</button><button type="button" class="btn pri" data-drop-yes @click="drop">放棄</button></div>
              </div>
              <div class="go"><ReasonButton :reason="dropReason ?? (view ? '副本進行中，要先做完或撤退。' : null)" data-drop @go="confirmDrop = true">放棄這件委託</ReasonButton><button type="button" class="btn" @click="ui.openRoot('fixer', { fixerId: job.fixer })">中間人的店</button><button type="button" class="btn pri" @click="tab = 'scout'">去踩點</button></div>
            </section>
          </div>
          <!-- 副本進行中、手上又沒有中間人的案子（任務線內嵌的委託）：不顯示接案清單，不然會替別的案子寫簡報、又寫「進行中 0 件」（0in） -->
          <div v-else-if="view" class="panel cut pad" data-take-in-run><p class="empty-note">「{{ view.name }}」正在副本裡，這時不接新的案子。做完或撤退之後再來看中間人的清單。</p></div>
          <TakePanel v-else-if="fixerId" :fixer-id="fixerId" @accepted="accepted" @leave="router.push('/')" />
        </div>
        <ScoutTab v-else-if="tab === 'scout' && job" :job-id="job.id" @next="tab = 'call'" />
        <CallTab v-else-if="tab === 'call' && job" :job-id="job.id" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.parts { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--space-3); flex-wrap: wrap; font-weight: 800; }
.parts .plus { color: var(--ok); } .parts .minus { color: var(--warn); }
.pitch { margin: 0; line-height: var(--lh-prose); white-space: pre-wrap; }
.stage-lines { margin: 0; padding-left: var(--space-5); font-size: var(--fs-xs); color: var(--ink-2); display: grid; gap: var(--space-1); }
.screen { min-height: 100vh; display: flex; flex-direction: column; }
.wrap { flex: 1; padding: var(--space-4); display: grid; gap: var(--space-4); align-content: start; min-width: 0; }
.head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; min-width: 0; }
.head .grow { flex: 1; }
.arrows :deep(.tab) { clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 10px 50%); padding: var(--space-3) var(--space-6); }
.says { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-sm); color: var(--ink-2); }
.go.left { justify-content: flex-start; }
/* 不叫 back：狀態列的外框也叫 back，這一頁的樣式會套到它身上（折成兩行、左邊多一條） */
.torun { display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap; border: 0; width: 100%; text-align: left; color: var(--ink); font: inherit; cursor: pointer; box-shadow: inset 3px 0 0 var(--a); }
.torun span:nth-of-type(1) { flex: 1; color: var(--ink-2); font-size: var(--fs-sm); }
.go-arrow { color: var(--a); font-weight: 900; }
@media (max-width: 720px) { .wrap { padding: var(--space-3); } }
/* 手機與平板：頁面固定一個畫面高、內容自己捲，底下那一列「任務進行中」（--qbadge-h）一直看得到 */
@media (--bp-battle-phone) { .screen { min-height: 0; height: calc(100vh - var(--qbadge-h, 0px)); height: calc(100dvh - var(--qbadge-h, 0px)); } .wrap { min-height: 0; overflow: auto; } }
</style>
