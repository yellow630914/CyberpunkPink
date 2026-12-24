<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PayKind } from '@engine/src/features/fixer'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine, type ActOutcome } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FACE_CLASS, FACE_ICON, gradeRoman, repGainText, scaleName } from '../../lib/commissionView'
import type { FaceId } from '../../lib/commissionView'

/**
 * 接案（UI 7.1、第 13 節）：中間人今天的委託、簡報、那一輪交涉、怎麼付、接案。中間人的店（FixerDialog）與委託頁的第一拍共用。
 * 全部是引擎的 fixer.board：簡報（沒踩到的階段是問號）、三種付法到手的數字與代價、接不了與談不了的原因；這裡只畫，呼叫 haggle 與 accept。
 */
const props = defineProps<{ fixerId: string }>()
const emit = defineEmits<{ (e: 'accepted', jobId: string): void; (e: 'leave'): void }>()
const e = useEngine()
const ui = useUi()

const board = computed(() => e.fixer.board(props.fixerId))
/** 他／她／對方：引擎的 pronoun */
const he = computed(() => board.value.pronoun)
const entry = computed(() => e.fixer.entry(props.fixerId))
const sel = ref<string | null>(null)
/** 還沒選過任何一件時預設第一列；選過（或已經對畫面上那一件做了事）就只認那一件，不在清單上了不自動換成別件（v0.1.4 L2） */
const row = computed(() => (sel.value === null ? board.value.offers[0] : board.value.offers.find(o => o.id === sel.value)) ?? null)
const gone = computed(() => board.value.open && sel.value !== null && !row.value)
/** 換一件（或回到還沒選）：上一件留下的句子一起收掉 */
function pick(id: string | null) { sel.value = id; refusal.value = ''; note.value = [] }
watch([() => props.fixerId, () => e.loadSeq], () => pick(null))
const pay = ref<PayKind | ''>('')
function choosePay(id: PayKind) { sel.value = row.value?.id ?? null; pay.value = id }
const payNow = computed(() => row.value?.pay.find(p => p.id === pay.value) ?? row.value?.pay.find(p => p.block === null) ?? null)
/** 交涉那一輪的結果：那一件不在清單上了也留著；回退到交涉之前就不顯示 */
const note = ref<string[]>([])
const noteShown = computed(() => (gone.value || row.value?.haggled ? note.value : []))
const working = ref(false)
/** 接案被擋下的原因：toast 一下就沒了，留一行在按鈕旁（0js-B） */
const refusal = ref('')
/** 開場小窗還開著：只多寫一句是它擋著（規則是引擎的，這裡只提示；0js-B） */
const introOpen = computed(() => e.quest.intro() !== null)
// 小窗關掉（接下來、現在不管）之後，先前被它擋下的紅字原因就不再成立，拿掉（0ju-B）
watch(introOpen, (o) => { if (!o) refusal.value = '' })

/**
 * AI 寫的委託內容（M7-ai-wiring-a）：簡報打開時問一次引擎的讀表 commission_gen（標題、簡報、各階段一句）。
 * 沒有 AI（或沒成）value 是 null，就照模板；接案時把拿到的值帶給引擎，引擎再驗一次。字原樣顯示，不審核。
 * 每件委託問一次、結果記在這裡；序號防止換卡之後舊的回答蓋上來。
 */
interface Gen { value: { title: string; brief: string; stages: Array<{ name: string; line: string }> } | null; source: 'ai' | 'fallback'; problems?: string[] }
const gens = ref<Record<string, Gen | 'loading'>>({})
const genOf = computed<Gen | 'loading' | null>(() => (row.value ? gens.value[row.value.id] ?? null : null))
async function loadGen(id: string, fixer: string) {
  if (gens.value[id] !== undefined) return
  gens.value = { ...gens.value, [id]: 'loading' }
  const r = await e.fixer.gen({ id, fixer })
  if (fixer !== props.fixerId) return
  gens.value = { ...gens.value, [id]: { value: r.value as Gen['value'], source: r.source, ...(r.problems ? { problems: r.problems } : {}) } }
}
watch(row, (r) => { if (r && !r.block) void loadGen(r.id, props.fixerId) }, { immediate: true })
watch(() => props.fixerId, () => { gens.value = {} })
const gen = computed(() => { const g = genOf.value; return g && g !== 'loading' ? g.value : null })

const placeName = (id: string | null | undefined): string => (id ? e.contentName('district', id) ?? id : '？')
const jobsHere = computed(() => e.fixer.jobs().length)
const lastResults = (r: ActOutcome): string[] => lastReport(r)?.narration?.results ?? []

async function haggle() {
  if (!row.value || working.value) return
  working.value = true
  const id = row.value.id
  sel.value = id
  const r = await e.fixer.haggle({ id, fixer: props.fixerId })
  working.value = false
  if (r.status === 'refused') { ui.toast(r.reason ?? '現在談不了。', 'warn'); return }
  note.value = lastResults(r)
}
async function accept() {
  if (!row.value || !payNow.value || working.value) return
  working.value = true
  const id = row.value.id
  sel.value = id
  const r = await e.fixer.accept({ id, fixer: props.fixerId }, payNow.value.id, gen.value ?? undefined)
  working.value = false
  if (r.status !== 'applied') { refusal.value = r.reason ?? '接不了這件委託。'; ui.toast(refusal.value, 'warn'); return }
  refusal.value = ''
  note.value = []
  emit('accepted', id)
}
const goneWhy = computed(() => `這一件不在清單上了${board.value.offers.length ? '，請重新點一件' : ''}。`)
// 0jv-8：活動閘門（人在網內、事件開著……）先問引擎，按鈕灰掉並寫原因，不是亮著按了沒反應
const acceptReason = computed(() => { void e.state; return row.value?.block ?? payNow.value?.block ?? e.blockOf('commit:fixer.accept') })
const haggleReason = computed(() => { void e.state; return row.value?.haggle_block ?? e.blockOf('commit:fixer.haggle') })
</script>

<template>
  <div class="take cols3" data-take>
    <section class="panel cut pad">
      <p class="h">{{ board.name }}手上的案子<Hint>信譽不夠的卡片變淡，並寫出門檻。點卡片可看簡報。中間人每天提供的案子不一樣。</Hint></p>
      <div v-if="!board.open" class="empty-note" data-closed>{{ board.reason }}</div>
      <div v-else-if="!board.offers.length" class="empty-note">今天沒有可以接的案子。</div>
      <div class="row-list">
        <button v-for="o in board.offers" :key="o.id" type="button" class="lrow offer" :class="{ on: row?.id === o.id, 'is-unavailable': !!o.block }" :aria-disabled="!!o.block || undefined" :data-offer="o.id" @click="o.block ? ui.toast(o.block, 'warn') : pick(o.id)">
          <span class="fc" :class="o.brief.main ? FACE_CLASS[o.brief.main as FaceId] : 'x'">{{ o.brief.main ? FACE_ICON[o.brief.main as FaceId] : '？' }}</span>
          <span class="grow"><b>{{ o.offer.title }}</b><small>{{ gradeRoman(o.brief.grade) }}・{{ scaleName(o.brief.scale) }}・{{ o.brief.stages }} 階段<template v-if="o.brief.conditions.length">・{{ o.brief.conditions.join('、') }}</template></small><small v-if="o.brief.extra_label" data-extra-card>另外：{{ o.brief.extra_label }}</small><small v-if="o.block" class="warn-t">{{ o.block }}</small></span>
          <MoneyTag kind="cash" :amount="o.offer.reward" :size="13" />
        </button>
      </div>
    </section>

    <section class="panel cut pad stack">
      <template v-if="row">
        <p class="h">簡報</p>
        <div class="grid2" style="--col-min: 180px">
          <div class="kv"><span>目標</span><b>{{ row.brief.target_name ?? '沒有特定的勢力' }}</b></div>
          <div class="kv"><span>地點</span><b>{{ placeName(row.brief.district) }}</b></div>
          <div class="kv"><span>主面</span><b>{{ row.brief.main_name ?? '？' }}</b></div>
          <div class="kv"><span>條件</span><b :class="{ 'warn-t': row.brief.conditions.length > 0 }" data-brief-conditions>{{ row.brief.conditions.length ? row.brief.conditions.join('、') : '沒有附帶條件' }}</b></div>
        </div>
        <p v-if="genOf === 'loading'" class="t-fine" data-gen-loading>AI 正在替這件案子寫簡報……</p>
        <p v-else-if="gen" class="gen-title" data-gen-title>{{ gen.title }}<small class="tag">AI 寫的</small></p>
        <blockquote class="says" data-brief>「{{ gen ? gen.brief : row.brief.brief }}」<small v-if="row.brief.main_text"> {{ row.brief.main_text }}</small></blockquote>
        <div v-if="row.net" class="netnote" data-net-note>
          <b>這是一件要潛進去的委託</b>
          <span>{{ row.net.text }}</span>
          <span v-if="row.net.deck_warn" class="warn-t" data-deck-warn>{{ row.net.deck_warn }}</span>
        </div>
        <p class="h">後面的階段（要踩點才知道）</p>
        <div class="track">
          <span v-for="s in row.brief.rows" :key="s.n" class="node" :class="{ key: s.last }" :data-stage-row="s.n">
            <template v-if="s.last">★ </template>第 {{ s.n }} 階段
            <template v-if="s.known && s.faces">：{{ s.faces.map(f => FACE_ICON[f as FaceId] ?? f).join(' ') }}</template><template v-else>：？</template>
          </span>
        </div>
        <ol v-if="gen" class="stage-lines" data-gen-stages>
          <li v-for="(st, i) in gen.stages" :key="i"><b>{{ st.name }}</b>：{{ st.line }}</li>
        </ol>
        <p class="h">談判<Hint title="談判">接案前可以再談一輪（交涉）：談成了，報酬會多一點；大失敗的話，{{ he }}今天不會再給你這一件。每件委託只能談一次。</Hint></p>
        <div class="kv"><span>報酬（{{ he }}抽成 {{ Math.round((entry?.cut ?? 0) * 100) }}%）</span><b><MoneyTag kind="cash" :amount="row.offer.reward" :size="14" /></b></div>
        <div v-if="row.brief.extra_label" class="kv" data-extra><span>另外多一樣<Hint title="報酬的另一樣東西">這件委託除了現金，還會給一樣東西。現金欄寫的已經是談出來的最終數字，交涉與三種付法都已算在這個數字上。東西會在做完、結算的時候給你。</Hint></span><b>{{ row.brief.extra_label }}</b></div>
        <p v-if="row.haggled" class="t-fine" data-haggled>這件委託已經談過一輪了。</p>
        <p v-if="noteShown.length" class="roll" data-note>{{ noteShown.join(' ') }}</p>
        <p class="h">付款<Hint>會顯示三種付法各自能到手多少、要付出什麼代價。</Hint></p>
        <div class="grid2" style="--col-min: 190px">
          <button v-for="p in row.pay" :key="p.id" type="button" class="lrow pay" :class="{ on: payNow?.id === p.id, 'is-unavailable': !!p.block }" :aria-disabled="!!p.block || undefined" :data-pay="p.id" @click="p.block ? ui.toast(p.block, 'warn') : choosePay(p.id)">
            <span class="grow"><b>{{ p.name }}</b><small>{{ p.cost }}</small><small v-if="p.block" class="warn-t">{{ p.block }}</small></span>
            <b class="mono" data-pay-amount><MoneyTag :kind="p.wallet === 'cred' ? 'acc' : 'cash'" :amount="p.amount" :size="13" /><template v-if="p.favor"> ＋<MoneyTag kind="fav" icon-only :size="13" /></template></b>
          </button>
        </div>
        <p class="t-fine" data-rep-gain>完成這件：{{ repGainText(e.fixer.repGain(row.offer.commission)) }}</p>
        <div class="go">
          <button type="button" class="btn" @click="emit('leave')">不接</button>
          <ReasonButton :reason="haggleReason" data-haggle @go="haggle">再談一輪（交涉）</ReasonButton>
          <ReasonButton data-sfx="confirm" pri :reason="acceptReason" data-accept @go="accept">接案</ReasonButton>
        </div>
        <p v-if="refusal" class="t-fine warn-t" data-accept-why>{{ refusal }}</p>
        <p v-else-if="introOpen" class="t-fine" data-intro-note>右下的開場小窗還開著；接案沒有反應的話，先按它的「接下來」或「現在不管」。</p>
      </template>
      <!-- 選的那一件不在清單上了（交涉大失敗、換了一天）：不替玩家改選，請他自己點；送出中那一下不畫 -->
      <template v-else-if="gone">
        <template v-if="!working">
          <p v-if="noteShown.length" class="roll" data-note>{{ noteShown.join(' ') }}</p>
          <p class="t-fine" data-gone>{{ goneWhy }}</p>
          <div class="go">
            <button type="button" class="btn" @click="emit('leave')">不接</button>
            <ReasonButton :reason="goneWhy" data-accept>接案</ReasonButton>
          </div>
          <p v-if="refusal" class="t-fine warn-t" data-accept-why>{{ refusal }}</p>
        </template>
      </template>
      <div v-else class="empty-note">{{ board.open ? '左邊沒有可以看的簡報。' : `現在見不到${board.name}，原因寫在左邊。` }}</div>
    </section>

    <aside class="stack">
      <section class="panel cut pad">
        <p class="h">中間人</p>
        <b>{{ board.name }}</b><div class="t-fine">{{ e.contentName('npc', entry?.npc ?? '') ?? '' }}・{{ placeName(entry?.district) }}</div>
        <div class="kv"><span>街頭信譽</span><b data-rep>{{ board.rep }}</b></div>
        <div class="kv"><span>你手上進行中的</span><b>{{ jobsHere }} 件</b></div>
      </section>
      <section class="panel cut pad" v-if="row">
        <p class="h">帳目</p>
        <div class="kv"><span>會惹到的勢力</span><b>{{ row.brief.target_name ?? '沒有' }}</b></div>
        <div class="kv"><span>選的付法到手</span><b v-if="payNow"><MoneyTag :kind="payNow.wallet === 'cred' ? 'acc' : 'cash'" :amount="payNow.amount" :size="13" /></b><b v-else>—</b></div>
        <p v-if="payNow?.hostility" class="t-fine warn-t">{{ payNow.cost }}</p>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.offer .grow, .pay .grow { display: grid; }
.pay small { white-space: normal; }
.fc { width: 28px; height: 28px; display: grid; place-items: center; font-weight: 900; font-size: var(--fs-sm); border-radius: 6px; flex: none; background: var(--bg-3); color: var(--ink); box-shadow: inset 0 0 0 2px var(--ap); }
.fc.m { background: var(--ink-2); color: var(--bg); } .fc.n { background: var(--net); color: var(--bg); } .fc.o { background: var(--ep); color: var(--bg); }
.gen-title { margin: 0; font-weight: 800; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.stage-lines { margin: 0; padding-left: var(--space-5); font-size: var(--fs-xs); color: var(--ink-2); display: grid; gap: var(--space-1); }
.says { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-sm); color: var(--ink-2); }
.says small { color: var(--ink-3); }
.track { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.node { padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-xs); font-weight: 800; color: var(--ink-2); }
.node.key { box-shadow: inset 0 0 0 2px var(--ap); color: var(--ap); }
.netnote { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--net); font-size: var(--fs-xs); color: var(--ink-2); }
.roll { padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-xs); color: var(--ink-2); }
</style>
