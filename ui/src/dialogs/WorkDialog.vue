<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import ShiftBox from '../components/home/ShiftBox.vue'
import { lastReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fmt } from '../lib/price'
import { DEGREE_NAME, failText, moneyKind, needLack, needRows, pctText, timeText } from '../lib/lifeView'
import type { Degree } from '@engine/src'

/**
 * 打工（UI.md 3.12 節、DOWNTIME 第 4 節）：這個設施的工作、階段（時薪、升上去的條件與進度；被內容篩選關掉的階段引擎不給）、
 * 做多久、預計的錢與成功率、上一班的結果。全部是引擎的 jobsHere；「上班」送引擎的 work.shift。升階的詢問是事件視窗，做完班自己打開。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()

const jobs = computed(() => e.work.here())
const lock = computed(() => e.work.lock())
/** 站在自己的店門口或店面裡：多一項「在自己的店工作」（引擎的 ownShopHere、shopView；做是 home 的 workShift） */
const own = computed(() => { const id = e.shop.hereBase(); const v = id ? e.shop.view(id) : null; return id && v ? { id, name: v.name, place: v.place } : null })
/** 內容裡的名字（屬性、基本功；顯示用） */
const nm = (kind: string, id: string): string => e.contentName(kind, id) ?? id
const DEGREES: Degree[] = ['critical', 'success', 'fail', 'fumble']
/**
 * 這裡正在等的任務步驟（0jn）：任務點寫了「等別處做完」（引擎 OpenNodeView.awaits；例：歡場的代班，等打工那一班遇到編輯）、而且就在這一塊街區時，
 * 打工視窗寫明「這一班就是那一步」。字是引擎給的（任務點的 wait_for.text），畫面不判斷是哪一個任務。
 */
const questWaits = computed(() => {
  const block = e.world.view().block?.id
  if (!block) return []
  return e.quest.log().flatMap((g) => g.quests).filter((q) => q.status === 'active')
    .flatMap((q) => q.open.filter((n) => n.awaits === true && n.where?.kind === 'block' && n.where.id === block).map((n) => ({ key: `${q.id}/${n.node}`, quest: q.title, node: n.title, text: n.waiting ?? '' })))
})

/** 每份工作這一班帶誰（引擎的 jobView.partners 的 id；沒有就是一個人） */
const withOf = ref<Record<string, string | null>>({})
const partnerOf = (jobId: string) => withOf.value[jobId] ?? null
/** 這一班的結果：主角與夥伴的每一拍（引擎的報告，兩個人的都在） */
const done = ref<{ job: string; lines: string[] } | null>(null)
/**
 * 做法（0gi）：有 modes 的工作（半夢・人偶館的「人偶晶片／清醒模式」）上班一定要指定一種做法，引擎不指定會擋；
 * 預設選第一個不失憶的做法（沒有就第一個），玩家自己點選。沒有 modes 的工作回 undefined（引擎自己用預設）。
 */
type JobV = (typeof jobs.value)[number]
type ModeV = JobV['modes'][number]
const modeOf = ref<Record<string, string>>({})
const modeSel = (j: JobV): ModeV | undefined => {
  if (!j.modes.length) return undefined
  const id = modeOf.value[j.id]
  return j.modes.find((m) => m.id === id) ?? j.modes.find((m) => !m.amnesia) ?? j.modes[0]
}
/** 這份工作現在顯示的檢定與每班預計：選了做法就是那一種的，否則是工作本身的 */
const checkOf = (j: JobV) => modeSel(j)?.check ?? (j.modes.length ? null : j.check)
const optionsOf = (j: JobV) => modeSel(j)?.options ?? j.options
/** 選了夥伴或做法時，這個時數現在不能上的原因（引擎的 shiftBlock；沒選或可以是 null） */
const shiftReason = (j: JobV, hours: number): string | null => {
  if (j.block ?? lock.value) return j.block ?? lock.value
  return e.work.shiftBlock(j.id, hours, partnerOf(j.id) ?? undefined, modeSel(j)?.id)
}
/** 制服一句話（店裡發、或要自己穿來的條件）：讀內容資料，穿得對不對是引擎的 block */
async function shift(j: JobV, hours: number) {
  const job = j.id
  const w = partnerOf(job)
  const r = await e.work.shift(job, hours, w ?? undefined, modeSel(j)?.id)
  const why = failText(r, '現在做不了這份工。')
  if (why) { ui.toast(why, 'warn'); return }
  // 這一班自己的報告（work.shift）：做完後事件的開場、背景填字也是這一步提交的報告，最後一份不一定是打工的（0id）
  const rep = r.reports.find((x) => x.action === 'work.shift') ?? lastReport(r)
  const lines = (rep?.timeline ?? []).map((b) => b.text).filter(Boolean)
  done.value = { job, lines: lines.length || !rep?.outcome.summary ? lines : [rep.outcome.summary] }
  // 做完馬上跳出事件（打工後的事件、升階的詢問）：事件視窗會蓋住這裡與日誌，結果先寫在事件視窗最上面（0ht W13）
  if (e.event.view() !== null) ui.recap = { title: '剛才的打工', lines: done.value.lines }
  ui.toast(rep?.outcome.summary ?? '這一班做完了。')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="打工" :sub="jobs[0]?.facility ?? own?.place ?? ''" size="lg">
    <template #header><Hint title="打工">一班 2、4、6 或 8 小時，花的是遊戲裡的時間。有檢定的工作，依成功程度領錢：大成功多一半、失敗只有一半、大失敗領不到錢，還會讓雇主不高興。做滿班數、雇主親密度也夠了，就會問你要不要升階。</Hint></template>
    <div v-if="lock" class="blocking" data-lock>{{ lock }}</div>
    <div v-for="w in questWaits" :key="w.key" class="questwait" data-quest-wait>任務「{{ w.quest }}」：{{ w.node }}。這裡的班就是那一步：{{ w.text }}。</div>
    <div v-if="!jobs.length && !own" class="empty-note">這裡沒有可以打的工。</div>
    <section v-if="own" class="panel cut pad job" data-own-shop><header class="jh"><b class="jn">在自己的店工作：{{ own.name }}</b><span class="tag">{{ own.place }}</span></header><ShiftBox :base="own.id" /></section>
    <section v-for="j in jobs" :key="j.id" class="panel cut pad job" :data-job="j.id">
      <header class="jh">
        <b class="jn">{{ j.name }}</b>
        <span v-if="j.employer" class="tag" data-employer>雇主：<template v-if="j.employer_role">{{ j.employer_role }} </template>{{ j.employer.name }}・親密度 {{ j.employer.affinity }}</span>
        <span v-else-if="j.employer_role" class="tag" data-employer>雇主：{{ j.employer_role }}（還沒見過；上完第一班才認識，名字會寫在結果裡）</span>
        <span class="tag">付<MoneyTag :kind="moneyKind(j.pay)" icon-only :size="12" /></span>
        <span class="tag">累計 {{ j.hours }} 小時（{{ j.shifts }} 班）</span>
        <span v-if="checkOf(j)" class="tag" data-check>檢定：{{ nm('attribute', checkOf(j)!.attr) }}<template v-if="checkOf(j)!.skill">・{{ nm('skill', checkOf(j)!.skill!) }}</template> DC {{ checkOf(j)!.dc }}（加值 {{ checkOf(j)!.bonus >= 0 ? '+' : '' }}{{ checkOf(j)!.bonus }}）</span>
        <span v-else class="tag">不用檢定</span>
      </header>
      <div v-if="j.block" class="blocking" data-block>{{ j.block }}</div>

      <div v-if="j.uniform" class="uni" data-uniform :data-mode="j.uniform.mode">
        <template v-if="j.uniform.mode === 'issue'">店裡發：上班時換上、下班換回<template v-if="j.uniform.items.length">（{{ j.uniform.items.join('、') }}）</template>。<span v-if="j.uniform.text"> {{ j.uniform.text }}</span></template>
        <template v-else>要自己穿來：{{ j.uniform.text || '要穿著工作的服裝' }}</template>
      </div>

      <p class="h">階段</p>
      <div class="stages">
        <div v-for="s in j.stages" :key="s.number" class="stage" :class="{ now: s.current, off: !s.reached }" :data-stage="s.number">
          <b>{{ s.number }}・{{ s.name }}</b><span v-if="s.current" class="tag hot">現在</span><span v-if="s.adult" class="tag warn">成人</span>
          <div class="kvl"><span>時薪</span><b class="mono">{{ fmt(s.wage) }}</b></div>
          <div v-for="pk in s.perks" :key="pk" class="pk">{{ pk }}</div>
          <template v-if="s.need && !s.reached">
            <div v-for="n in needRows(s.need)" :key="n.label" class="need" :class="{ ok: n.ok }">{{ n.ok ? '✓' : '○' }} {{ n.label }} {{ n.have }}／{{ n.need }}</div>
            <div v-if="s.need.extra !== null" class="need" :class="{ ok: s.need.extra }">{{ s.need.extra ? '✓' : '○' }} 另外的條件</div>
            <small v-if="j.next?.number === s.number && needLack(s.need)" class="lack" data-lack>{{ needLack(s.need) }}</small>
          </template>
        </div>
      </div>

      <template v-if="j.partners.length">
        <p class="h mt">帶誰一起<Hint title="帶夥伴打工">夥伴自己擲一次，錢另外算一份給對方，那一班對方都在忙；能不能帶、不能帶的原因，都會顯示出來。今天還沒陪過你的夥伴，這一班會增加親密度，增加多少標在名字後面。</Hint></p>
        <div class="partners" data-partners>
          <button type="button" class="btn sm" :class="{ pri: partnerOf(j.id) === null }" :aria-pressed="partnerOf(j.id) === null" data-partner="none" @click="withOf[j.id] = null">自己一個人</button>
          <ReasonButton v-for="p in j.partners" :key="p.id" sm :pri="partnerOf(j.id) === p.id" :reason="p.ok ? null : p.reason ?? '現在帶不了。'" :data-partner="p.id" :class="{ on: partnerOf(j.id) === p.id }" @go="withOf[j.id] = p.id">{{ p.name }}<small v-if="p.gain > 0" class="gain" :data-partner-gain="p.gain">　親密度 +{{ p.gain }}</small></ReasonButton>
        </div>
      </template>

      <template v-if="j.modes.length">
        <p class="h mt">做法<Hint title="做法">同一份工作有不同的做法，薪水、要不要檢定、記不記得過程都不一樣；選好再上班。</Hint></p>
        <div class="modes" data-modes>
          <button v-for="m in j.modes" :key="m.id" type="button" class="btn sm" :class="{ pri: modeSel(j)?.id === m.id }" :aria-pressed="modeSel(j)?.id === m.id" :data-mode-pick="m.id" @click="modeOf[j.id] = m.id">{{ m.name }}<small class="gain">　時薪 {{ fmt(m.wage) }}<template v-if="m.check">・要檢定</template><template v-else>・不用檢定</template><template v-if="m.amnesia">・不記得過程</template></small></button>
        </div>
      </template>

      <p class="h mt">做多久</p>
      <div class="opts">
        <div v-for="o in optionsOf(j)" :key="o.hours" class="opt" :data-hours="o.hours">
          <b>{{ o.hours }} 小時</b>
          <small>{{ timeText(o.from) }} → {{ timeText(o.to) }}</small>
          <div class="kvl"><span>預計</span><MoneyTag :kind="moneyKind(j.pay)" :amount="o.expected" :size="13" /></div>
          <div v-if="checkOf(j)" class="degs">
            <span v-for="d in DEGREES" :key="d">{{ DEGREE_NAME[d] }} {{ pctText(checkOf(j)!.chances[d]) }}・{{ fmt(o.by_degree[d]) }}</span>
          </div>
          <ReasonButton data-sfx="confirm" sm pri :reason="shiftReason(j, o.hours)" :data-shift="o.hours" @go="shift(j, o.hours)">上班</ReasonButton>
        </div>
      </div>

      <div v-if="done && done.job === j.id" class="done" data-shift-result><p v-for="(l, i) in done.lines" :key="i">{{ l }}</p></div>
      <p v-if="j.last" class="last" data-last>上一班：{{ j.last.hours }} 小時・{{ j.last.degree ? DEGREE_NAME[j.last.degree] : '照常' }}・第 {{ j.last.stage }} 階段・領了 <MoneyTag :kind="moneyKind(j.last.pay)" :amount="j.last.amount" :size="13" /></p>
    </section>
  </Dialog>
</template>

<style scoped>
.job { margin-bottom: var(--space-4); }
.questwait { margin-bottom: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); box-shadow: inset 3px 0 0 var(--a); }
.jh { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-bottom: var(--space-3); }
.jn { font-size: var(--fs-card); }
.stages { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--space-3); }
.stage { padding: var(--space-3) var(--space-4); background: var(--bg-2); display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.stage.now { box-shadow: inset 0 0 0 2px var(--a); }
.stage.off { opacity: .85; }
.kvl { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); font-size: var(--fs-sm); }
.kvl span { color: var(--ink-3); }
.pk { font-size: var(--fs-fine); color: var(--ink-2); }
.need { font-size: var(--fs-fine); color: var(--ink-3); }
.need.ok { color: var(--ram); }
.lack { color: var(--warn); font-size: var(--fs-fine); }
.mt { margin-top: var(--space-4); }
.uni { margin-bottom: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); color: var(--ink-2); }
.partners { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.modes { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.partners .on { box-shadow: inset 0 0 0 2px var(--a); }
.done { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); display: grid; gap: var(--space-2); }
.done p { margin: 0; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--space-3); }
.opt { padding: var(--space-3) var(--space-4); background: var(--bg-2); display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.opt small { color: var(--ink-3); font-size: var(--fs-fine); }
.degs { display: grid; gap: var(--space-1); font-size: var(--fs-fine); color: var(--ink-2); }
.last { margin-top: var(--space-4); font-size: var(--fs-sm); color: var(--ink-2); display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
</style>
