<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { reducedMotion } from '../lib/motion'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import LogView from '../components/LogView.vue'
import CallExamples from '../components/CallExamples.vue'
import PortraitFrame from '../components/image/PortraitFrame.vue'
import ReasonButton from '../components/ReasonButton.vue'
import TrackBar from '../components/TrackBar.vue'
import TeachPanel from '../components/TeachPanel.vue'
import { NEUTRAL_PRONOUN } from '@engine/src/features/director'
import { DEAL_FAIL, DEAL_SUCCESS } from '@engine/src/features/npcs'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { failText } from '../lib/lifeView'
import { bagEntries, withOtherKinds } from '../lib/gearView'
import { giftEntries } from '../lib/wearers'
import ItemInfo from '../components/ItemInfo.vue'
import { CATEGORY_NAME, markTag, READ_CATEGORIES, UNOPENED, UNOPENED_ACTIONS, affinityBar, contractWithYou, descRows, factionOf, heOf, identityOf, interactRows, kindName, knownRows, memoryRows, newsRows, stageFull, stageList } from '../lib/peopleView'
import type { InteractRow, ReadCategory } from '../lib/peopleView'

/**
 * 和 NPC 說話（UI.md 3.9 節）：左邊親密度與階段、忠誠（名冊上的人）、已知的事（沒揭開的寫問號）；
 * 中間紀錄與互動選單（每一種的 DC、成功率、不能做的原因都是引擎的 interactions）；右邊共同記憶（引擎的 memoriesWith：只列這個人參與過的，新到舊）。
 * 互動送出去走主動行動（先擲骰再判定）；這裡只編排，不寫規則。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; npcId: string }>()
const e = useEngine()
const ui = useUi()

const npc = computed(() => e.people.npc(props.npcId))
/** 他／她／對方：照這個人的性別（heOf） */
const he = computed(() => heOf(npc.value))
const rel = computed(() => e.people.rel(props.npcId))
const affinity = computed(() => e.people.affinity(props.npcId))
const stage = computed(() => e.people.stage(props.npcId))
const loyalty = computed(() => e.people.loyalty(props.npcId))
const known = computed(() => (npc.value ? e.people.known().includes(props.npcId) : false))
const bar = computed(() => affinityBar(affinity.value))
const facts = computed(() => knownRows(npc.value!, rel.value?.known ?? [], e.people.look, contractWithYou(props.npcId, e.contract.held(), e.contract.bound()?.holder)))
const rows = computed<InteractRow[]>(() => interactRows(e.people.interactions(props.npcId)))
const log = computed(() => e.people.talkLog(props.npcId))
const memories = computed(() => memoryRows(e.people.memoriesOf(props.npcId), e.people.look))
/** 外觀、穿著（固定 NPC 的描述、生成的人的外貌句子；沒有就不畫）；手機版預設收起，桌機展開 */
const looks = computed(() => descRows(e.people.view(props.npcId)).filter((r) => r.key !== 'personality'))
const mark = computed(() => markTag(e.people.npc(props.npcId)))
const lookOpen = ref(!(typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 720px)').matches))
const news = computed(() => newsRows(e.people.news(props.npcId)))
// 送禮清單的名字照背包的寫法（0gm：成品武器、SKIN 的代號露在清單上）：背包放得下、背包頁會列的才列，名字用背包的名字
const giftLook = withOtherKinds(e.gear.look, e.contentName, e.deck.program)
// 身上穿著、手上帶著的（主角與夥伴）不列；同一個物品只列一行（0i8）
const stack = computed(() => giftEntries(bagEntries(giftLook, e.gear.inventory()), [e.gear.dress(), ...e.people.roster().members.map((m) => e.gear.dress(m.id))]))
const stages = stageList()

const pane = ref<'talk' | 'gift' | 'read' | 'consult' | 'big' | 'ask'>('talk')
/** 生成的人的細節與 AI 寫的近況（actor.ext 的 flavor、npc_news；沒有就不顯示） */
const flavor = computed(() => e.people.flavor(props.npcId))
const newsText = computed(() => e.people.newsText(props.npcId))

/**
 * 「請他幫一個大忙」（M7-ai-wiring-b；NPC_SYSTEM 6.1）：先問引擎的讀表 npc_act 列出幾個做法（AI 寫的，或 AI 關著時引擎的三條退路），
 * 每個做法的基本功、難度、成功與失敗各是什麼結果都寫出來；玩家挑一個，引擎用 dealInput 組輸入、擲骰、判定。目標那一句是玩家寫的，原樣送出、不篩選。
 */
interface BigOption { text: string; skill: string[]; dc: number; success: string[]; fail: string[] }
const bigGoal = ref('')
/** 這一次打開面板之後問過了嗎（沒問過不寫「列不出做法」） */
const bigAsked = ref(false)
const bigAsking = ref(false)
const big = ref<{ attitude: string; options: BigOption[]; source: 'ai' | 'fallback' } | null>(null)
/** AI 這次沒給出合格的做法時引擎帶回的原因（FormResult.problems；原樣顯示，0kx-C：之前只寫「預設做法」，玩家分不出是沒問還是問了沒過） */
const bigProblems = ref<string[]>([])
const OUTCOME_NAME: Record<string, string> = Object.fromEntries([...DEAL_SUCCESS, ...DEAL_FAIL].map((o) => [o.id, o.name]))
/** 結果的名字是全部的人共用的字（引擎寫「對方」）；顯示時換成這個人的他／她（he；性別不明仍是「對方」） */
const outcomeName = (id: string): string => (OUTCOME_NAME[id] ?? id).split(NEUTRAL_PRONOUN).join(he.value)
/**
 * 小忙、中等的忙（0i7，原 0fn C2）：按「做」之前先讓玩家寫要請對方做什麼（寫一句，不寫也行）；字原樣當這一步的行動文字交給引擎（不篩選），
 * 不寫就用引擎預設的那一句。擲骰、結果都和直接按「做」一樣，是引擎的。
 */
const askRow = ref<InteractRow | null>(null)
const askNote = ref('')
const ASK_PLAIN = new Set(['npc_ask_small', 'npc_ask_mid'])
function openAsk(r: InteractRow) { askRow.value = r; askNote.value = ''; pane.value = 'ask' }
async function sendAsk() {
  const r = askRow.value
  if (!r) return
  const t = askNote.value.trim()
  const out = await e.people.interact(r.kind as never, props.npcId, t ? { text: `${r.name}：${t}` } : {})
  const why = failText(out, '現在做不了。')
  if (why) { ui.toast(why, 'warn'); return }
  sayNotices(out)
  pane.value = 'talk'
  askRow.value = null
}
/** 打開做法面板：先不問（0ku-2：還沒寫目標就去問 AI，玩家看到「正在想」卻沒輸入過任何東西）；寫完目標、按「問做法」才問 */
function openBig() {
  pane.value = 'big'
  big.value = null
  bigAsked.value = false
}
async function askBig() {
  if (bigAsking.value) return
  bigAsking.value = true
  bigAsked.value = true
  const r = await e.people.askBigOptions(props.npcId, bigGoal.value.trim())
  bigAsking.value = false
  bigProblems.value = [...(r.problems ?? [])]
  const v = r.value as { attitude: string; options: BigOption[] } | null
  big.value = v ? { attitude: v.attitude, options: v.options, source: r.source } : null
}
async function doBig(o: BigOption | null) {
  const r = await (o ? e.people.askBig(props.npcId, o) : e.people.interact('npc_ask_big', props.npcId))
  const why = failText(r, '現在做不了。')
  if (why) { ui.toast(why, 'warn'); return }
  pane.value = 'talk'
}
/** 主角持約的人：說話面板多一個「契約」鈕（M4-ui-contract） */
const isHeld = computed(() => e.contract.held().some((h) => h.id === props.npcId))
const gift = ref<string | null>(null)
/** 送禮附的一句話：玩家寫的字原樣送出，不篩選、不提示（上限是引擎的 GIFT_NOTE_MAX） */
const giftNote = ref('')
/** 稱呼兩格：你怎麼叫他、他怎麼叫你（引擎的 callNamesDraft；字數上限是引擎的 CALL_MAX） */
const callThem = ref(e.people.callNames(props.npcId).call_them)
const callMe = ref(e.people.callNames(props.npcId).call_me)
/** 稱呼範例：只是可以點的字（引擎的 callExamples），點了填進輸入框，之後照樣能改 */
const exThem = computed(() => e.people.callExamples('them'))
const exMe = computed(() => e.people.callExamples('me'))
const callBlock = computed(() => e.people.callNamesBlock(props.npcId, { call_them: callThem.value, call_me: callMe.value }))
const callSame = computed(() => { const c = e.people.callNames(props.npcId); return c.call_them === callThem.value && c.call_me === callMe.value })
async function saveCalls() {
  const r = await e.people.setCallNames(props.npcId, { call_them: callThem.value, call_me: callMe.value })
  const why = failText(r, '現在改不了稱呼。')
  if (why) ui.toast(why, 'warn')
  else ui.toast(`稱呼存好了：你叫${he.value}「${callThem.value || '（沒寫）'}」，${he.value}叫你「${callMe.value || '（沒寫）'}」。`)
}
const category = ref<ReadCategory | null>(null)
const free = ref('')

async function send(kind: string, extra: { item?: string; category?: ReadCategory; note?: string } = {}) {
  const r = await e.people.interact(kind as never, props.npcId, extra)
  const why = failText(r, '現在做不了。')
  if (why) ui.toast(why, 'warn')
  else sayNotices(r)
}
/**
 * 引擎在這一次互動留的提醒（例如誘惑成功了卻沒有進場景：「這一次沒有進場景：旁邊有人……」，0ik ⑧）：
 * 以前只進日誌，玩家看到成功卻沒有確認框、也沒有原因；現在照原句再用提示列說一次。
 */
function sayNotices(r: { notices?: readonly string[] }): void {
  for (const n of r.notices ?? []) ui.toast(n)
}
function pick(r: InteractRow) {
  // 話題「談那件事」（任務線）：交給引擎的 quest.talk；擋下的原因是引擎的
  if (r.topic) { void talkAbout(r.topic); return }
  if (r.needs === 'item') { pane.value = 'gift'; return }
  if (r.needs === 'category') { pane.value = 'read'; return }
  if (r.handoff) { pane.value = 'consult'; return }
  if (r.kind === 'npc_ask_big') { openBig(); return }
  if (ASK_PLAIN.has(r.kind)) { openAsk(r); return }
  void send(r.kind)
}
async function talkAbout(quest: string) {
  const r = await e.quest.talk(quest)
  const why = failText(r, '現在談不了這件事。')
  if (why) ui.toast(why, 'warn')
}
async function sendGift() {
  if (!gift.value) return
  const id = gift.value
  await send('npc_gift', { item: id, ...(giftNote.value !== '' ? { note: giftNote.value } : {}) })
  gift.value = null
  giftNote.value = ''
}
async function sendRead() {
  if (!category.value) return
  await send('npc_read_bridge', { category: category.value })
}
const convEl = ref<HTMLElement | null>(null)
const freeEl = ref<HTMLElement | null>(null)
/** 輸入列黏在視窗底的版面（排成一兩欄）：打字、有新的一句時把對話帶回畫面；三欄的不動 */
function showConv() {
  if (!freeEl.value || !convEl.value || getComputedStyle(freeEl.value).position !== 'sticky') return
  convEl.value.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
}
watch(() => log.value[0]?.id, () => { void nextTick(showConv) })
async function freeSay() {
  if (e.busy) return
  const t = free.value.trim()
  if (!t) { ui.toast('先寫下想說或想做的事。', 'warn'); return }
  free.value = ''
  const r = await e.act({ kind: 'free', text: t, target: props.npcId })
  const why = failText(r, '現在做不了。')
  if (why) { ui.toast(why, 'warn'); free.value = t }
}
async function meet() {
  const r = await e.people.meet(props.npcId)
  const why = failText(r, `現在認識不了${he.value}。`)
  if (why) ui.toast(why, 'warn')
}
const alsoTutor = computed(() => rows.value.some((r) => r.handoff && r.alsoTutor))
const giftRow = computed(() => rows.value.find((r) => r.needs === 'item'))
const readRow = computed(() => rows.value.find((r) => r.needs === 'category'))
</script>

<template>
  <Dialog v-if="npc" :entry-id="entryId" :stacked="stacked" :title="`交談・${npc.name}`" :sub="e.placeName(e.state.location)" size="xl">
    <div class="talk-grid" data-talk>
      <aside class="panel cut pad who">
        <PortraitFrame :subject="{ kind: 'npc', id: npcId }" :name="npc.name" small class="por" />
        <b class="nm" data-name>{{ npc.name }}</b> <span class="tag">{{ kindName(npc) }}</span>
        <div class="k">{{ e.people.ageText(npcId) }}・{{ identityOf(npc) }}</div>
        <details v-if="looks.length" class="look" :open="lookOpen" data-look @toggle="lookOpen = ($event.target as HTMLDetailsElement).open">
          <summary>外觀</summary>
          <div v-for="r in looks" :key="r.key" :data-look-part="r.key"><b>{{ r.label }}</b><p>{{ r.text }}</p></div>
          <span v-if="mark" class="tag" :class="{ off: mark.covered }" :data-mark="mark.level" :data-mark-covered="mark.covered ? '' : undefined">{{ mark.label }}</span>
        </details>
        <div class="chips mt"><span v-if="npc.faction" class="tag">{{ factionOf(npc, e.people.look) }}</span></div>
        <div v-if="isHeld" class="mt"><button type="button" class="btn sm pri" data-open-contract @click="ui.open('contract', { npcId, side: 'held' })">契約（你是持約人）</button></div>
        <div class="rel" data-relation>和你的關係：<span>{{ rel?.relation ?? '' }}</span> <Hint>這一句由 AI 提議；沒有時留空。要自己寫的話，到「關係」。</Hint></div>
        <div v-if="known" class="calls" data-calls>
          <label class="cl"><span>你怎麼叫對方</span><input v-model="callThem" class="inp" type="text" :maxlength="e.people.callMax" autocomplete="off" data-call-them></label>
          <CallExamples :items="exThem" @pick="callThem = $event" />
          <label class="cl"><span>對方怎麼叫你</span><input v-model="callMe" class="inp" type="text" :maxlength="e.people.callMax" autocomplete="off" data-call-me></label>
          <CallExamples :items="exMe" @pick="callMe = $event" />
          <ReasonButton sm :reason="callBlock ?? (callSame ? '稱呼沒有改。' : null)" data-call-save @go="saveCalls">存稱呼</ReasonButton>
        </div>
        <div v-if="known" class="mtr">
          <div class="top"><span>親密度<Hint title="親密度">−100～100，0 是中線。階段：{{ stages.map((s) => `${s.name}＝${stageFull(s)}（${s.min} 起）`).join('、') }}。</Hint></span><b data-affinity>{{ affinity }} <small data-stage :title="`${stageFull(stage)}（${stage.min} 起）`">{{ stage.name }}（{{ stageFull(stage) }}）</small></b></div>
          <div class="cbar"><b :class="bar.side" :style="bar.side === 'pos' ? { left: '50%', width: bar.pct + '%' } : { right: '50%', width: bar.pct + '%' }" /></div>
        </div>
        <div v-else class="empty-note mt" data-stranger>還不認識{{ he }}。<button type="button" class="btn sm" @click="meet">認識{{ he }}</button></div>
        <div v-if="loyalty !== null" class="mtr" data-loyalty>
          <TrackBar label="忠誠" :value="loyalty" :max="100" color="var(--ram)" :height="8" />
        </div>
        <div v-if="flavor" class="flv" data-flavor>
          <p class="h mt">{{ he }}的模樣</p>
          <div v-for="f in flavor" :key="f.key" class="kn" :data-flavor-key="f.key"><span>{{ f.label }}</span><b>{{ f.text }}</b></div>
        </div>
        <p class="h mt">已知的事</p>
        <div v-for="k in facts" :key="k.key" class="kn" :data-fact="k.key"><span>{{ k.label }}</span><b :class="{ q: k.unknown }" :data-unknown="k.unknown">{{ k.value }}<Hint v-if="k.unknown" text="讀橋或聊天可以揭開。" /></b></div>
      </aside>

      <section class="panel cut talkp">
        <div class="hd"><b>交談・{{ npc.name }}</b></div>
        <div ref="convEl" class="conv" data-log><LogView :entries="log" /><div v-if="!log.length" class="empty-note pad">還沒有對話紀錄。</div></div>
        <div class="dock">
          <div v-if="pane === 'talk'" class="menu" data-menu>
            <div v-for="r in rows" :key="r.topic ?? r.kind" class="irow" :data-kind="r.kind" :data-topic="r.topic ?? undefined">
              <span class="in"><b>{{ r.name }}</b><small v-if="r.topic && !r.reason" data-topic-title>{{ e.quest.titleOf(r.topic) }}</small><small v-if="r.reason" class="why" data-reason>{{ r.reason }}</small><small v-else-if="r.note" data-again>{{ r.note }}</small></span>
              <span v-if="r.dcText" class="dc mono" :title="r.dcTitle" data-dc>{{ r.dcText }}</span>
              <span v-if="r.chanceText" class="ch mono" data-chance>{{ r.chanceText }}</span>
              <ReasonButton sm pri :reason="r.reason" :data-do="r.kind" @go="pick(r)">{{ r.topic ? '談' : r.needs === 'item' ? '選禮物' : r.needs === 'category' ? '選類別' : r.handoff ? '看課' : r.kind === 'npc_ask_big' ? '談做法' : ASK_PLAIN.has(r.kind) ? '請' : '做' }}</ReasonButton>
            </div>
            <div v-for="n in UNOPENED_ACTIONS" :key="n" class="irow off"><span class="in"><b>{{ n }}</b><small class="why">{{ UNOPENED }}</small></span><ReasonButton sm :reason="UNOPENED">做</ReasonButton></div>
          </div>
          <div v-else-if="pane === 'gift'" class="gifts" data-gifts>
            <div v-for="s in stack" :key="s.id" class="gift" role="button" tabindex="0" :aria-pressed="gift === s.id" :class="{ on: gift === s.id }" :data-item="s.id" @click="gift = s.id" @keydown.enter="gift = s.id">
              <b>{{ s.name }}</b><span class="mono">×{{ s.qty }}</span>
            </div>
            <div v-if="!stack.length" class="empty-note">背包裡沒有東西可以送。</div>
            <ItemInfo v-if="gift" :id="gift" data-gift-info />
            <label class="note"><span>附一句話（最多 {{ e.people.giftNoteMax }} 字，不寫也行）</span><textarea v-model="giftNote" rows="2" :maxlength="e.people.giftNoteMax" data-gift-note /></label>
            <div class="go">
              <span v-if="giftRow" class="k"><template v-if="giftRow.dcText">{{ giftRow.dcText }}・</template>{{ giftRow.chanceText }}</span>
              <button type="button" class="btn sm" @click="pane = 'talk'">返回</button>
              <ReasonButton sm pri :reason="giftRow?.reason ?? (gift ? null : '先選一件禮物。')" data-do="gift-send" @go="sendGift">送出</ReasonButton>
            </div>
          </div>
          <div v-else-if="pane === 'ask'" class="gifts" data-ask>
            <label class="note"><span>想請{{ he }}幫什麼（寫一句，不寫也行；原樣交給 AI，不篩選）</span><textarea v-model="askNote" rows="2" maxlength="200" data-ask-note /></label>
            <div class="go">
              <span v-if="askRow" class="k"><template v-if="askRow.dcText">{{ askRow.dcText }}・</template>{{ askRow.chanceText }}</span>
              <button type="button" class="btn sm" @click="pane = 'talk'">返回</button>
              <ReasonButton sm pri :reason="askRow?.reason ?? null" data-do="ask-send" @go="sendAsk">{{ askRow?.name ?? '請' }}</ReasonButton>
            </div>
          </div>
          <div v-else-if="pane === 'big'" class="gifts" data-big>
            <label class="note"><span>想請{{ he }}幫什麼（寫一句，不寫也行；原樣交給 AI，不篩選）</span><textarea v-model="bigGoal" rows="2" maxlength="200" data-big-goal /></label>
            <div class="go left"><button type="button" class="btn sm" :aria-disabled="bigAsking ? 'true' : undefined" data-big-ask @click="askBig">{{ big ? '重新問做法' : '問做法' }}</button></div>
            <p v-if="bigAsking" class="k" data-big-loading>正在想有哪些做法……</p>
            <template v-else-if="big">
              <p class="says" data-big-attitude>{{ big.attitude }}<small class="tag">{{ big.source === 'ai' ? 'AI 寫的' : '預設做法' }}</small></p>
              <p v-if="big.source === 'fallback' && bigProblems.length" class="k" data-big-problems>這次沒用到 AI 寫的做法，改用預設做法：{{ bigProblems[0] }}</p>
              <div v-for="(o, i) in big.options" :key="i" class="irow" :data-big-option="i">
                <span class="in"><b>{{ o.text }}</b><small>{{ e.contentName('skill', o.skill[0] ?? '') ?? o.skill[0] }}・難度 {{ o.dc }}・成功：{{ outcomeName(o.success[0] ?? '') }}・失敗：{{ outcomeName(o.fail[0] ?? '') }}</small></span>
                <ReasonButton sm pri :reason="null" :data-do-big="i" @go="doBig(o)">照這個做</ReasonButton>
              </div>
            </template>
            <p v-else-if="bigAsked" class="empty-note" data-big-none>現在列不出做法，可以直接開口。</p>
            <div class="go"><button type="button" class="btn sm" @click="pane = 'talk'">返回</button><button type="button" class="btn sm" data-big-plain @click="doBig(null)">直接開口（不挑做法）</button></div>
          </div>
          <div v-else-if="pane === 'consult'" class="gifts" data-consult>
            <TeachPanel :npc="npcId" :tutor="alsoTutor" />
            <div class="go"><button type="button" class="btn sm" @click="pane = 'talk'">返回</button></div>
          </div>
          <div v-else class="gifts" data-read>
            <div v-for="c in READ_CATEGORIES" :key="c" class="gift" role="button" tabindex="0" :aria-pressed="category === c" :class="{ on: category === c }" :data-category="c" @click="category = c" @keydown.enter="category = c"><b>{{ CATEGORY_NAME[c] }}</b></div>
            <div class="go">
              <span v-if="readRow" class="k"><template v-if="readRow.dcText">{{ readRow.dcText }}・</template>{{ readRow.chanceText }}</span>
              <button type="button" class="btn sm" @click="pane = 'talk'">返回</button>
              <ReasonButton sm pri :reason="readRow?.reason ?? (category ? null : '先選一個類別。')" data-do="read-send" @go="sendRead">讀</ReasonButton>
            </div>
          </div>
          <form ref="freeEl" class="free" @submit.prevent="freeSay">
            <span class="die" aria-hidden="true" />
            <label class="sr-only" :for="`free-${entryId}`">我要做別的</label>
            <input :id="`free-${entryId}`" v-model="free" placeholder="我要做別的……" autocomplete="off" :disabled="e.busy" @focus="showConv">
            <button type="submit" class="btn sm pri" :aria-disabled="e.busy ? 'true' : undefined">說</button>
          </form>
        </div>
      </section>

      <aside class="panel cut pad mem" data-memories>
        <p class="h">共同記憶</p>
        <div v-for="m in memories" :key="m.id" class="memo"><small>{{ m.when }}<template v-if="m.place">・{{ m.place }}</template>・{{ m.weightName }}<template v-if="m.pinned">・釘選</template><span class="imp"><i v-for="n in 3" :key="n" :class="{ on: n <= m.weight }" /></span></small>{{ m.text }}</div>
        <div v-if="!memories.length" class="empty-note">還沒有共同記憶。</div>
        <template v-if="newsText">
          <p class="h mt">{{ he }}最近</p>
          <div class="memo" data-news-text>{{ newsText }}</div>
        </template>
        <template v-if="news.length">
          <p class="h mt">近況</p>
          <div v-for="(n, i) in news" :key="i" class="memo"><small>{{ n.when }}</small>{{ n.text }}</div>
        </template>
      </aside>
    </div>
  </Dialog>
  <Dialog v-else :entry-id="entryId" :stacked="stacked" title="交談" size="md"><div class="empty-note pad">查不到這個人。</div></Dialog>
</template>

<style scoped>
.talk-grid { display: grid; grid-template-columns: 270px minmax(0, 1fr) 250px; gap: var(--space-4); align-items: stretch; min-height: min(640px, calc(100vh - 140px)); }
.por { width: min(100%, 200px); margin: 0 auto var(--space-4); }
.nm { font-size: var(--fs-section); }
.mt { margin-top: var(--space-3); }
.look { margin-top: var(--space-3); font-size: var(--fs-sm); }
.look summary { cursor: pointer; font-size: var(--fs-fine); color: var(--ink-3); font-weight: 800; }
.look b { font-size: var(--fs-fine); color: var(--ink-3); }
.look p { margin: var(--space-1) 0 var(--space-2); color: var(--ink-2); }
.calls { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.cl { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: var(--space-3); align-items: center; font-size: var(--fs-sm); color: var(--ink-3); }
.inp, .note textarea { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-3); font: 500 var(--fs-md) var(--font); min-width: 0; width: 100%; box-sizing: border-box; }
.note { display: grid; gap: var(--space-2); font-size: var(--fs-sm); color: var(--ink-3); }
.note textarea { resize: vertical; }
.rel { font-size: var(--fs-sm); color: var(--ink-2); margin-top: var(--space-3); }
.mtr { margin-top: var(--space-4); }
.mtr .top { display: flex; justify-content: space-between; align-items: baseline; font-size: var(--fs-sm); color: var(--ink-3); font-weight: 800; }
.mtr .top span { display: inline-flex; gap: var(--space-2); align-items: center; }
.mtr .top b { font: 900 var(--fs-xl) var(--mono); color: var(--ink); }
.mtr .top b small { font-size: var(--fs-sm); color: var(--a); margin-left: var(--space-3); font-family: var(--font); }
.cbar { height: 10px; background: #2E2339; position: relative; margin-top: var(--space-2); border-radius: 5px; overflow: hidden; }
.cbar::after { content: ""; position: absolute; left: 50%; top: -2px; bottom: -2px; width: 2px; background: var(--ink-3); }
.cbar b { position: absolute; top: 0; bottom: 0; background: var(--a); }
.cbar b.neg { background: var(--danger); }
.kn { display: grid; grid-template-columns: 54px 1fr; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); font-size: var(--fs-sm); }
.kn span { color: var(--ink-3); }
.kn b { font-weight: 600; display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; min-width: 0; }
.kn .q { color: var(--ink-3); font-family: var(--mono); }
.talkp { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.talkp .hd { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4) var(--space-5); border-bottom: 2px solid var(--line); }
.conv { flex: 1; overflow: auto; padding: 0 var(--space-5) var(--space-4); min-height: 160px; max-height: 40vh; }
.dock { flex: none; border-top: 2px solid var(--line); padding: var(--space-4) var(--space-6) var(--space-6) var(--space-4); display: grid; gap: var(--space-3); }
.menu { display: grid; gap: var(--space-2); }
.irow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: var(--space-4); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-ui); }
.irow.off { opacity: .6; }
.in { display: grid; gap: var(--space-1); min-width: 0; }
.in small { color: var(--ink-3); font-size: var(--fs-fine); }
.in small.why { color: var(--warn); }
.dc, .ch { font-size: var(--fs-sm); color: var(--ink-2); font-weight: 800; }
.ch { color: var(--ram); min-width: 3ch; text-align: right; }
.gifts { display: grid; gap: var(--space-2); }
.gift { display: flex; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); border: 0; cursor: pointer; color: inherit; font-size: var(--fs-ui); }
.gift.on { box-shadow: inset 0 0 0 2px var(--a); }
.go { display: flex; gap: var(--space-3); align-items: center; justify-content: flex-end; }
.go.left { justify-content: flex-start; }
.says { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-sm); color: var(--ink-2); display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.go .k { flex: 1; color: var(--ink-3); font-size: var(--fs-sm); }
.free { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); }
.free input { flex: 1; min-width: 0; background: transparent; border: 0; color: var(--ink); font: 500 var(--fs-md) var(--font); outline: none; }
.die { width: 22px; height: 22px; flex: none; background: var(--a); clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
.memo { padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); line-height: 1.65; }
.memo small { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; font: 700 var(--fs-tiny) var(--mono); color: var(--ink-3); }
.imp { display: inline-flex; gap: var(--space-1); } .imp i { width: 6px; height: 6px; border-radius: 50%; background: #45375A; } .imp i.on { background: var(--a); }
@media (max-width: 1100px) { .talk-grid { grid-template-columns: 250px minmax(0, 1fr); } .mem { grid-column: 1 / -1; } .free { position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 2; } }
@media (max-width: 720px) { .talk-grid { grid-template-columns: 1fr; min-height: 0; } .talkp { order: -1; } .conv { max-height: 34vh; } .por { width: min(100%, 160px); } .irow { grid-template-columns: minmax(0, 1fr) auto auto; } .irow .dc { display: none; } }
</style>
