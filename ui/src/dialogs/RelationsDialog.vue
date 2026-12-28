<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import ActionBar from '../components/ActionBar.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import TrackBar from '../components/TrackBar.vue'
import MessagePanel from '../components/people/MessagePanel.vue'
import DressPanel from './character/DressPanel.vue'
import PartnerDress from './character/PartnerDress.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { failText } from '../lib/lifeView'
import { FILTERS, markTag, UNOPENED, affinityBar, contractWithYou, descRows, factionOf, favorRows, heOf, filterPersons, identityOf, kindName, knownRows, memoryRows, newsRows, personRows, waitingSummary } from '../lib/peopleView'
import type { PersonFilter } from '../lib/peopleView'
import PortraitFrame from '../components/image/PortraitFrame.vue'
import PortraitAvatar from '../components/image/PortraitAvatar.vue'
import { avatarSubject } from '../lib/avatarView'
import { spanText } from '../lib/bodyView'
import { revealDetail } from '../lib/revealDetail'
import { usePick } from '../lib/usePick'

/**
 * 關係（UI 3.9 節，規則 NPC_SYSTEM 第 7、8 節、FAVORS）。左邊名單：親密度條以 0 為中線、階段的名字、人情；
 * 右邊詳情：親密度與階段、忠誠、已知的事、共同記憶（改寫、釘選、刪除）、近況、關注的開關；下面是人情（欠你的、你欠的）。
 * 階段、忠誠、人情的大小都是引擎的；關係線先灰掉。「傳訊」開遠端傳訊的選單（引擎的 messageOptions：傳訊聊天、問近況、約見面、任務話題）。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; npcId?: string }>()
const e = useEngine()
const ui = useUi()
const filter = ref<PersonFilter>('全部')

const members = computed(() => new Set(e.people.roster().members.map((m) => m.id)))
const favors = computed(() => e.people.favors())
/** 認識、但現在的內容裡查不到的人（換掉或拿掉了世界包，SD-3）不列：先濾掉再組列 */
const all = computed(() => personRows(e.people.known().filter((id) => e.people.npc(id)), (id) => ({
  npc: e.people.npc(id)!, affinity: e.people.affinity(id), stageName: e.people.stage(id).name, rel: e.people.rel(id), loyalty: e.people.loyalty(id), member: members.value.has(id),
}), favors.value, e.people.look))
const list = computed(() => filterPersons(all.value, filter.value))
/** 看著的那一位：取消關注、名單重排都不換人（lib/usePick.ts）；沒點過人的，換篩選時帶新名單的第一位 */
const { id: selId, reset: resetSel } = usePick(() => list.value, (r) => r.id, props.npcId, (_l, id) => all.value.find((r) => r.id === id))
const sel = computed(() => all.value.find((r) => r.id === selId.value) ?? null)
let touched = selId.value === props.npcId
function setFilter(f: PersonFilter) { filter.value = f; if (!touched || !sel.value) resetSel() }
/** 他／她／對方：照選中的這個人的性別（heOf） */
const he = computed(() => heOf(sel.value ? e.people.npc(sel.value.id) : null))
const npc = computed(() => (sel.value ? e.people.npc(sel.value.id) : null))
/** 現在在哪（引擎的 whereNowView；0i8）：在這一塊寫「就在這一塊」；查不到就不畫 */
const whereLine = computed(() => {
  // 在隊上的人跟著你走（0lf-C：名冊那邊 0kx-C 已改，關係頁照樣）：不寫出沒表上的地點，免得名冊寫「在隊上」關係頁寫「現在在蜂巢・西棟」
  if (sel.value && e.people.roster().members.some((m) => m.id === sel.value!.id && m.in_party)) return '和你同行（在隊上）'
  const w = sel.value ? e.people.whereNow(sel.value.id) : null
  return w ? (w.here ? `現在在這一塊（${w.text}）` : `現在在${w.text}`) : null
})
const rel = computed(() => (sel.value ? e.people.rel(sel.value.id) : null))
const facts = computed(() => (npc.value ? knownRows(npc.value, rel.value?.known ?? [], e.people.look, !!sel.value && contractWithYou(sel.value.id, e.contract.held(), e.contract.bound()?.holder)) : []))
const memories = computed(() => (sel.value ? memoryRows(e.people.memoriesOf(sel.value.id), e.people.look) : []))
const news = computed(() => (sel.value ? newsRows(e.people.news(sel.value.id)) : []))
/** 生成的人的細節（填表 flavor_roster）與 AI 寫的近況（npc_news）；沒有就不顯示 */
const flavor = computed(() => (sel.value ? e.people.flavor(sel.value.id) : null))
const newsText = computed(() => (sel.value ? e.people.newsText(sel.value.id) : null))
const owedToYou = computed(() => favorRows(favors.value, 'owed_to_pc', e.people.favorName))
const youOwe = computed(() => favorRows(favors.value, 'owed_by_pc', e.people.favorName))
/** 最近在傳（引擎的閒話：傳到這裡的，最多一則） */
const buzzOfNpc = computed(() => (sel.value ? e.buzz.view({ npc: sel.value.id, here: true, limit: 1 })[0]?.text ?? null : null))
/** 這個人的人物卡（M6-ui-people）：三段描述、關係標籤、等確認的提議、下一道好感度門檻都是引擎的 npcView */
const view = computed(() => (sel.value ? e.people.view(sel.value.id) : null))
const tagOptions = computed(() => e.people.relTags())
/** 待確認的提議在引擎名單裡的位置（確認、不要都用它） */
const pendingIndex = computed(() => (sel.value ? e.people.relPending().findIndex((p) => p.npc === sel.value!.id) : -1))
const pendingName = (tag: string | null) => (tag === null ? null : tagOptions.value.find((t) => t.id === tag)?.name ?? tag)
const descList = computed(() => descRows(view.value))
const mark = computed(() => (sel.value ? markTag(e.people.npc(sel.value.id)) : null))
/** 這個人在你的隊伍或名冊上（有自己的穿著可看） */
const dressable = computed(() => (sel.value ? e.gear.dress(sel.value.id) !== null && (members.value.has(sel.value.id) || e.partyRows().some((m) => m.id === sel.value!.id)) : false))
/** 傳訊的選單開著嗎（換一個人就收起來） */
const msgOpen = ref(false)
const editing = ref<string | null>(null)
const draft = ref('')
/** 標籤下拉的重繪鍵：引擎拒絕時加一，下拉整個重畫成引擎的值（DOM 的 select 自己停在玩家選的那一項，只改 :value 不會把它拉回來） */
const selectKey = ref(0)

function say(why: string | null) { if (why) ui.toast(why, 'warn') }
async function run(p: Promise<{ status: string; reason?: string }>) { say(failText(await p, '現在做不了。')) }
async function chooseTag(ev: Event) {
  if (!sel.value) return
  const v = (ev.target as HTMLSelectElement).value
  const why = failText(await e.people.setRel(sel.value.id, v === '' ? null : v), '現在改不了。')
  if (why) selectKey.value++
  say(why)
}
const confirmTag = async () => say(failText(await e.people.confirmRel(pendingIndex.value), '現在確認不了。'))
const dismissTag = async () => say(failText(await e.people.dismissRel(pendingIndex.value), '現在做不了。'))
const toggleWatch = () => sel.value && run(e.people.watch(sel.value.id, !sel.value.watch))
const listEl = ref<HTMLElement | null>(null)
const detEl = ref<HTMLElement | null>(null)
function pickPerson(id: string) { touched = true; selId.value = id; editing.value = null; msgOpen.value = false; void revealDetail(listEl.value, () => detEl.value) }
function edit(id: string, text: string) { editing.value = id; draft.value = text }
async function saveMemory(id: string) {
  const t = draft.value.trim()
  if (!t) { ui.toast('改寫的內容不能是空的。', 'warn'); return }
  await run(e.people.editMemory(id, { text: t }))
  editing.value = null
}
const pin = (id: string, on: boolean) => run(e.people.editMemory(id, { pinned: on }))
const forget = (id: string) => run(e.people.forgetMemory(id))
const useFavor = (id: string) => run(e.people.favorUse(id))
const answer = (id: string, a: 'do' | 'refuse') => run(e.people.favorAnswer(id, a))
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="關係" :sub="`${all.length} 人・關注 ${all.filter((n) => n.watch).length}`" size="xl">
    <template #header><div class="filters fl"><button v-for="f in FILTERS" :key="f" type="button" :class="{ on: filter === f }" :data-filter="f" @click="setFilter(f)">{{ f }}</button></div></template>
    <div class="rel">
      <aside ref="listEl" class="panel cut list" data-list>
        <button v-for="n in list" :key="n.id" type="button" class="person" :class="{ on: sel?.id === n.id }" :data-person="n.id" @click="pickPerson(n.id)">
          <PortraitAvatar :subject="avatarSubject(n.id)" :name="n.name" size="md" />
          <span class="grow">
            <b>{{ n.name }}<i v-if="n.watch" class="star" aria-label="關注">★</i></b>
            <small class="ellipsis">{{ n.identity }}</small>
            <span class="aff" :aria-label="`親密度 ${n.affinity}`"><i :class="affinityBar(n.affinity).side" :style="{ width: affinityBar(n.affinity).pct + '%' }" /></span>
          </span>
          <span class="meta">
            <b class="stage" data-stage>{{ n.stageName }} <span class="num mono">{{ n.affinity }}</span></b>
            <small v-if="n.member" class="mono">忠 {{ n.loyalty }}</small>
            <small v-if="n.owedToYou || n.youOwe"><span v-if="n.owedToYou" class="ok-t">欠你 {{ n.owedToYou }}</span><span v-if="n.owedToYou && n.youOwe">・</span><span v-if="n.youOwe" class="warn-t">你欠 {{ n.youOwe }}</span></small>
          </span>
        </button>
        <div v-if="!list.length" class="empty-note pad">{{ all.length ? '沒有符合的人。' : '還沒有認識的人。到街上和人說話就會認識。' }}</div>
      </aside>

      <section v-if="sel && npc" ref="detEl" class="panel cut pad det" data-detail>
        <div class="dh">
          <PortraitAvatar :subject="avatarSubject(sel.id)" :name="sel.name" size="lg" />
          <div class="grow">
            <h3>{{ sel.name }} <small>{{ e.people.ageText(sel.id) }}・{{ kindName(npc) }}</small></h3>
            <div class="k">{{ identityOf(npc) }}</div>
            <div v-if="whereLine" class="where" data-where-now><span class="pin" data-where-icon aria-hidden="true">⌖</span>{{ whereLine }}</div>
            <div class="chips"><span v-if="npc.faction" class="tag">{{ factionOf(npc, e.people.look) }}</span></div>
          </div>
          <div class="affbig"><span class="big-num" :style="{ color: sel.affinity >= 0 ? 'var(--a)' : 'var(--danger)' }">{{ sel.affinity }}</span><small>{{ sel.stageName }}</small></div>
        </div>
        <div class="dgrid">
        <div class="dleft">
          <PortraitFrame :key="sel.id" :subject="{ kind: 'npc', id: sel.id }" :name="sel.name" small class="rel-por" />
        </div>
        <div class="dright">
        <div v-if="view?.pending && pendingIndex >= 0" class="pend" data-rel-pending>
          <span class="grow">{{ view.pending.tag === null ? '有人提議清掉你們的關係標籤。' : `有人提議你們的關係是「${pendingName(view.pending.tag)}」。` }}</span>
          <button type="button" class="btn sm pri" data-rel-confirm @click="confirmTag">確認</button>
          <button type="button" class="btn sm ghost" data-rel-dismiss @click="dismissTag">不要</button>
        </div>
        <div class="relline" data-rel-tag-row>
          <span v-if="view?.rel" class="tag hot" data-rel-tag>{{ view.rel.name }}</span>
          <label class="tagpick">關係標籤
            <select :key="`${sel.id}:${view?.rel?.id ?? ''}:${selectKey}`" class="inp" :value="view?.rel?.id ?? ''" aria-label="關係標籤" data-rel-select @change="chooseTag">
              <option value="">（沒有）</option>
              <option v-for="t in tagOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
          </label>
          <Hint>只有你自己修改或確認過的才算數；AI 與事件提議的內容，會先放在上面等你點頭。</Hint>
        </div>
        <p v-if="buzzOfNpc" class="t-fine" data-buzz>最近在傳：{{ buzzOfNpc }}</p>
        <div v-if="view?.gate" class="gate" data-gate>{{ view.gate.note }}</div>
        <div v-if="descList.length || mark" class="desc" data-desc>
          <div v-for="r in descList" :key="r.key" :data-desc-part="r.key"><b>{{ r.label }}</b><p>{{ r.text }}</p></div>
          <div v-if="mark"><span class="tag" :class="{ off: mark.covered }" :data-mark="mark.level" :data-mark-covered="mark.covered ? '' : undefined">{{ mark.label }}</span></div>
        </div>
        <div class="relline"><span data-relation>{{ rel?.relation || '（還沒有寫）' }}</span><Hint>用一句話描述這個人和你的關係，由 AI 提議；沒有時留空。</Hint></div>
        <div class="cols2 mt">
          <div>
            <TrackBar v-if="sel.loyalty !== null" label="忠誠" :value="sel.loyalty" :max="100" color="var(--ram)" />
            <p class="h mt">已知的事</p>
            <div v-for="k in facts" :key="k.key" class="kv"><span>{{ k.label }}</span><b :class="{ unk: k.unknown }">{{ k.value }}</b></div>
            <template v-if="flavor">
              <p class="h mt">{{ he }}的模樣</p>
              <div v-for="f in flavor" :key="f.key" class="mem" :data-flavor-key="f.key"><small>{{ f.label }}</small><p>{{ f.text }}</p></div>
            </template>
            <template v-if="newsText">
              <p class="h mt">{{ he }}最近</p>
              <div class="mem" data-news-text><p>{{ newsText }}</p></div>
            </template>
            <template v-if="news.length">
              <p class="h mt">近況</p>
              <div v-for="(n, i) in news" :key="i" class="mem"><small>{{ n.when }}</small><p>{{ n.text }}</p></div>
            </template>
          </div>
          <div>
            <p class="h">共同記憶<Hint>遊戲依規則記錄這些內容；你可以改寫、釘選（釘選的會先被想起來）或刪除。</Hint></p>
            <div v-if="!memories.length" class="empty-note">還沒有共同的記憶。</div>
            <div v-for="m in memories" :key="m.id" class="mem" :data-memory="m.id">
              <small>{{ m.when }}<template v-if="m.place">・{{ m.place }}</template>・{{ m.weightName }}<template v-if="m.pinned">・已釘選</template><template v-if="m.merged">・合併 {{ m.merged }} 筆</template><template v-if="waitingSummary(m)"><span data-memory-waiting>・等摘要</span></template></small>
              <template v-if="editing !== m.id"><p>{{ m.text }}</p>
                <div class="macts"><button type="button" class="btn sm ghost" @click="edit(m.id, m.text)">改寫</button><button type="button" class="btn sm ghost" :data-pin="m.id" @click="pin(m.id, !m.pinned)">{{ m.pinned ? '取消釘選' : '釘選' }}</button><button type="button" class="btn sm ghost" :data-forget="m.id" @click="forget(m.id)">刪除</button></div></template>
              <div v-else class="macts"><input v-model="draft" class="inp" aria-label="改寫這筆記憶" @keydown.enter="saveMemory(m.id)"><button type="button" class="btn sm pri" @click="saveMemory(m.id)">存</button><button type="button" class="btn sm ghost" @click="editing = null">取消</button></div>
            </div>
          </div>
        </div>
        </div>
        </div>
        <DressPanel v-if="dressable" :actor="sel.id" readonly class="mt" />
        <PartnerDress v-if="dressable" :actor="sel.id" class="mt" />
        <MessagePanel v-if="msgOpen" :key="sel.id" :npc-id="sel.id" />
        <ActionBar class="ract"><template #actions>
          <button type="button" class="btn sm" :aria-pressed="sel.watch" data-watch @click="toggleWatch">{{ sel.watch ? '取消關注' : '關注' }}</button>
          <ReasonButton sm :reason="UNOPENED">關係線</ReasonButton>
          <button type="button" class="btn sm" :aria-pressed="msgOpen" data-message @click="msgOpen = !msgOpen">傳訊</button>
          <button type="button" class="btn sm pri" @click="ui.open('talk', { npcId: sel.id })">說話</button>
        </template></ActionBar>
      </section>
      <section v-else class="panel cut pad det"><div class="empty-note">選一個人看詳情。</div></section>

      <section class="panel cut pad fav" data-favors>
        <p class="h">人情<Hint title="人情">別人欠你的可以用掉。你欠別人的可以答應（花時間還清）或回絕（那一筆留著，信譽會受影響）。</Hint></p>
        <div class="fcols">
          <div>
            <p class="h2">欠你的</p>
            <div v-if="!owedToYou.length" class="empty-note">沒有人欠你。</div>
            <div v-for="f in owedToYou" :key="f.id" class="frow" :data-favor="f.id"><span class="grow"><b>{{ f.whoName }}</b><small>{{ f.size }}<template v-if="f.note">・{{ f.note }}</template></small></span><ReasonButton sm :reason="e.people.favorUseBlock(f.id)" @go="useFavor(f.id)">用掉</ReasonButton></div>
          </div>
          <div>
            <p class="h2">你欠的</p>
            <div v-if="!youOwe.length" class="empty-note">你沒有欠人。</div>
            <div v-for="f in youOwe" :key="f.id" class="frow owe" :data-owe="f.id"><span class="grow"><b class="warn-t">{{ f.whoName }}</b><small class="warn-t">{{ f.size }}<template v-if="f.note">・{{ f.note }}</template></small></span><ReasonButton sm :reason="e.people.favorAnswerBlock(f.id)" data-answer-do @go="answer(f.id, 'do')">答應（{{ spanText(e.people.favorAnswerMinutes(f.favor)) }}）</ReasonButton><button type="button" class="btn sm ghost" @click="answer(f.id, 'refuse')">回絕</button></div>
          </div>
        </div>
      </section>

    </div>
  </Dialog>
</template>

<style scoped>
.where { font-size: var(--fs-fine); color: var(--accent); font-weight: 400; margin-top: var(--space-1); }
.where .pin { margin-right: var(--space-2); font-weight: 800; }
.fl { margin: 0; }
.rel { display: grid; grid-template-columns: var(--pane-side) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.fav { grid-column: 1 / -1; }
.fcols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
.h2 { margin: 0 0 var(--space-2); font-size: var(--fs-sm); color: var(--ink-3); font-weight: 800; }
.frow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-3); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); }
.frow small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
.warn-t { color: var(--warn); } .ok-t { color: var(--ok); }
.list { padding: var(--space-3); display: grid; gap: var(--space-2); max-height: calc(100vh - 260px); overflow: auto; }
.person { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; cursor: pointer; }
.person.on { box-shadow: inset 0 0 0 2px var(--a); }
.person small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.star { color: var(--ap); font-style: normal; margin-left: var(--space-2); font-size: var(--fs-fine); }
.aff { position: relative; display: block; height: 5px; margin-top: var(--space-2); background: var(--bg-term); border-radius: 3px; }
.aff::after { content: ""; position: absolute; left: 50%; top: -2px; bottom: -2px; width: 2px; background: var(--ink-3); }
.aff i { position: absolute; top: 0; bottom: 0; border-radius: 3px; }
.aff i.pos { left: 50%; background: var(--a); }
.aff i.neg { right: 50%; background: var(--danger); }
.meta { display: grid; justify-items: end; gap: var(--space-1); }
.stage { font-size: var(--fs-sm); color: var(--a); }
.stage .num { margin-left: var(--space-2); color: var(--ink-3); font-size: var(--fs-fine); }
.rel-por { width: 100%; margin: 0; }
.dgrid { display: grid; grid-template-columns: minmax(0, 240px) minmax(0, 1fr); gap: var(--space-5); align-items: start; margin-top: var(--space-4); }
.dleft { display: grid; gap: var(--space-3); align-content: start; }
.dright { min-width: 0; }
.dright > :first-child { margin-top: 0; }
.dh { display: flex; gap: var(--space-4); align-items: center; }
.dh h3 { margin: 0 0 var(--space-1); font-size: var(--fs-section); }
.dh h3 small { font-size: var(--fs-sm); color: var(--ink-3); font-weight: 600; }
.affbig { display: grid; justify-items: center; }
.affbig small { color: var(--ink-3); font-weight: 800; }
.relline { display: flex; gap: var(--space-3); align-items: center; margin-top: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); flex-wrap: wrap; }
.relline span { flex: 1; min-width: 0; }
.relline .tag { flex: none; }
.tagpick { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); color: var(--ink-3); }
.pend { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--ap); font-size: var(--fs-sm); }
.gate { margin-top: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); color: var(--ink-2); font-size: var(--fs-sm); }
.desc { margin-top: var(--space-3); display: grid; gap: var(--space-2); }
.desc b { font-size: var(--fs-fine); color: var(--ink-3); }
.desc p { margin: var(--space-1) 0 0; font-size: var(--fs-sm); }
.inp { flex: 1; min-width: 0; background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--line); color: var(--ink); padding: var(--space-3) var(--space-3); font: inherit; }
.mt { margin-top: var(--space-4); }
.unk { color: var(--ink-3); }
.mem { padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); }
.mem small { color: var(--ink-3); font-size: var(--fs-fine); }
.mem p { margin: var(--space-1) 0 0; font-size: var(--fs-sm); }
.macts { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
@media (max-width: 900px) { .dgrid { grid-template-columns: 1fr; } .dleft { max-width: 240px; } .rel { grid-template-columns: 1fr; } .list { max-height: max(300px, 60dvh); } .fcols { grid-template-columns: 1fr; } }
</style>
