<script setup lang="ts">
import { withoutGradeMark } from '../lib/gearView'
import { computed, inject, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import TrackBar from '../components/TrackBar.vue'
import AwayMenu from '../components/away/AwayMenu.vue'
import AwayLast from '../components/away/AwayLast.vue'
import AbilityTreeView from '../components/AbilityTreeView.vue'
import BasicSkills from '../components/abilities/BasicSkills.vue'
import PartnerDress from './character/PartnerDress.vue'
import PortraitFrame from '../components/image/PortraitFrame.vue'
import PortraitAvatar from '../components/image/PortraitAvatar.vue'
import { avatarSubject } from '../lib/avatarView'
import { ownReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { failText } from '../lib/lifeView'
import { awayStatusText } from '../lib/awayView'
import { SOURCE_NAME, chancePct, factionOf, heOf, identityOf, crewAfter, memberRows, recruitFarWhy, recruitIds } from '../lib/peopleView'

/**
 * 名冊（UI 第 13 節，規則 FIXER 第 6 節、NPC_SYSTEM 第 10 節）：成員（路數與階數、出場費或分紅、忠誠、現在的狀況）、容量、候選人、招募、把人拿掉。
 * 容量、出場費、有空沒有、招募的 DC 與成功率與原因都是引擎的（features/roster）；召集在委託的召集頁；派工的選單、成功率、錢、叫回來與上一週的結果都是引擎的（features/away，M5-ui-away-shop）；外包還沒有開放。
 * 主角持約的人多一個「契約」鈕，打開契約面板的持約人那一面（M4-ui-contract）。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
/** 在人脈視窗裡：「關係」切到關係分頁（PeopleDialog 提供；單獨開名冊時沒有，才另開視窗） */
const showRelations = inject<((npcId: string) => void) | null>('peopleShowRelations', null)
const FILTERS = ['全部', '有空', '出場費', '分紅', '在派工'] as const
const filter = ref<(typeof FILTERS)[number]>('全部')

const view = computed(() => e.people.roster())
const members = computed(() => memberRows(view.value.members, e.people.npc, e.people.look, e.skills.pathsOf))
/** 現在在哪（引擎的 whereNowView；0i8）：在這一塊寫「就在這一塊」，不在寫地點；查不到就不畫 */
function whereLine(id: string): string | null {
  // 在隊上的人跟著你走（引擎的隊友永遠在身邊）：不再寫出沒表上的地點，免得同一張卡寫「在隊上」又寫「現在在別的地方」（0kx-C）
  if (members.value.find((m) => m.id === id)?.inParty) return null
  const w = e.people.whereNow(id)
  if (!w) return null
  return w.here ? `現在在這一塊（${w.text}）` : `現在在${w.text}`
}
/** 派工（引擎的 awayView）：每個人的派出去狀況、這一週派出去幾人 */
const awayRows = computed(() => new Map(e.away.view().rows.map((r) => [r.who, r])))
const outCount = computed(() => e.away.view().rows.filter((r) => r.out).length)
const shown = computed(() => members.value.filter((m) => filter.value === '全部' || (filter.value === '有空' ? m.busy.length === 0 : filter.value === '在派工' ? !!awayRows.value.get(m.id)?.out : filter.value === '出場費' ? m.payAmount !== null : m.payAmount === null)))
const menuFor = ref<string | null>(null)
/** 展開「身上的穿著」的成員（詳情才去問引擎） */
const wornFor = ref<string | null>(null)
/** 展開基本功的成員（和角色視窗同一個元件；花他自己的歷練點） */
const basicsFor = ref<string | null>(null)
/** 展開技能樹的成員（和主角的技能樹同一個元件；只有他的職能） */
const treeFor = ref<string | null>(null)
/** 展開立繪框的成員（隊員的角色卡也有立繪；只有展開才畫立繪框） */
const portraitFor = ref<string | null>(null)
const recalling = ref<string | null>(null)
async function recall(id: string) {
  const r = await e.away.recall(id)
  const why = failText(r, '現在叫不回來。')
  recalling.value = null
  if (why) ui.toast(why, 'warn')
  else ui.toast(ownReport(r)?.outcome.summary ?? '叫回來了。')
}
const recruits = computed(() => recruitIds(e.people.candidates(), e.people.known(), members.value.map((m) => m.id), e.people.isRunner)
  .map((id) => ({ id, npc: e.people.npc(id), info: e.people.recruitInfo(id), source: e.people.candidates().find((c) => c.who === id)?.source }))
  .filter((r) => r.npc)
  .map((r) => ({ ...r, why: r.info.block ?? recruitFarWhy(r.id, r.npc!.name, e.people.nearby(), e.people.whereNow(r.id)) ?? r.info.far })))
const free = computed(() => Math.max(0, view.value.cap - view.value.size))
/** 離隊／歸隊（0kv-B）：用引擎的召集（和委託召集頁同一個 muster）：隊伍與同行整份交給引擎，只改這一個人；能不能由引擎的 musterBlocks 說了算，灰鈕寫它的原因 */
const crewBusy = ref(false)
const crewPlan = (id: string, join: boolean): { party: string[]; tag: string[] } => crewAfter(e.fixer.party(), e.state.pc, view.value.tagalong, id, join)
function crewWhy(id: string, join: boolean): string | null {
  const p = crewPlan(id, join)
  const blocks = e.fixer.musterBlocks(p.party, p.tag)
  return blocks.length ? blocks.join('') : e.blockOf('commit:roster.muster')
}
async function setCrew(id: string, join: boolean) {
  if (crewBusy.value) return
  crewBusy.value = true
  const p = crewPlan(id, join)
  const r = await e.fixer.muster(p.party, p.tag)
  crewBusy.value = false
  if (r.status === 'refused') ui.toast(r.reason ?? '召集不成立。', 'warn')
}
/** 主角持約的人（引擎的 heldPeople）：名冊卡上多一個「契約」打開持約人的面板 */
const heldIds = computed(() => new Set(e.contract.held().map((h) => h.id)))

async function recruit(id: string) {
  const r = await e.people.recruit(id)
  const why = failText(r, '現在招募不了。')
  if (why) ui.toast(why, 'warn')
}
/** 拿出名冊（0i7）：會失去這個夥伴，先問一次（原本一點就移走，只能回退救） */
const removing = ref<string | null>(null)
async function remove(id: string) {
  removing.value = null
  const r = await e.people.removeMember(id)
  const why = failText(r, '現在拿不掉。')
  if (why) ui.toast(why, 'warn')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="名冊" :sub="`${view.size}／${view.cap}・召集在委託的召集頁・這一週派出去 ${outCount} 人`" size="xl">
    <template #header>
      <div class="filters fl"><button v-for="f in FILTERS" :key="f" type="button" :class="{ on: filter === f }" :data-filter="f" @click="filter = f">{{ f }}</button></div>
      <Hint title="名冊">容量與出場費由遊戲計算：夥伴拿一份分紅；行者拿出場費。忠誠太低的人會在結帳時離開。名冊上的人要在這裡拿掉，才會空出位子。</Hint>
    </template>
    <AwayLast />
    <p class="cap" data-cap>名冊 <b class="mono">{{ view.size }}／{{ view.cap }}</b>・空位 {{ free }}<span data-out-count>・這一週派出去 {{ outCount }} 人</span></p>
    <div class="grid" data-members>
      <article v-for="m in shown" :key="m.id" class="card panel cut" :class="{ wide: menuFor === m.id || wornFor === m.id || portraitFor === m.id || basicsFor === m.id || treeFor === m.id }" :data-member="m.id">
        <header class="ch">
          <PortraitAvatar :subject="avatarSubject(m.id)" :name="m.name" size="md" />
          <div class="who">
            <b>{{ m.name }}</b>
            <small>{{ e.people.npc(m.id) ? identityOf(e.people.npc(m.id)!) : '' }}<template v-if="e.people.npc(m.id)?.faction">・{{ factionOf(e.people.npc(m.id)!, e.people.look) }}</template></small>
          </div>
          <span class="status" :class="{ busy: m.busy.length || awayRows.get(m.id)?.out }" data-status>{{ awayStatusText(awayRows.get(m.id)!) ?? m.status }}</span>
        </header>
        <div class="paths"><span v-for="p in m.paths" :key="p" class="tag">{{ p }}</span><span v-if="m.inParty" class="tag hot">在隊上</span></div>
        <div v-if="whereLine(m.id)" class="note" data-where-now><span data-where-icon aria-hidden="true">⌖ </span>{{ whereLine(m.id) }}</div>
        <div v-if="awayRows.get(m.id)?.out" class="note" data-away-out>在派工：{{ withoutGradeMark(awayRows.get(m.id)!.out!.name, awayRows.get(m.id)!.out!.grade) }}（{{ awayRows.get(m.id)!.out!.grade }} 級），週一回來。</div>
        <template v-else><div v-for="b in m.busy" :key="b" class="note" data-busy>{{ b }}</div></template>
        <div class="kv"><span>{{ m.payText }}</span><b data-pay><MoneyTag v-if="m.payAmount !== null" kind="cash" :amount="m.payAmount" :size="13" /><template v-else>一份</template><template v-if="m.weekly"> ＋ 週薪 <MoneyTag kind="cash" :amount="m.weekly" :size="13" /></template></b></div>
        <div class="kv"><span>歷練點</span><b class="xp" data-member-xp>{{ e.skills.mine(m.id).xp }}</b></div>
        <TrackBar label="可靠" :value="m.reliability" :max="100" color="var(--b)" :height="6" />
        <TrackBar label="忠誠" :value="m.loyalty" :max="100" color="var(--ram)" :height="6" class="mt" />
        <footer class="acts">
          <ReasonButton sm reason="召集在委託的召集頁：接了委託、踩完點之後才開。">召集</ReasonButton>
          <ReasonButton v-if="m.inParty" sm :reason="crewWhy(m.id, false)" :data-leave-party="m.id" @go="setCrew(m.id, false)">離隊</ReasonButton>
          <ReasonButton v-else sm :reason="crewWhy(m.id, true)" :data-join-party="m.id" @go="setCrew(m.id, true)">歸隊</ReasonButton>
          <button v-if="awayRows.get(m.id)?.out" type="button" class="btn sm" :data-recall="m.id" @click="recalling = recalling === m.id ? null : m.id">叫回來</button>
          <ReasonButton v-else sm :reason="awayRows.get(m.id)?.can === false ? awayRows.get(m.id)!.blocks[0] : null" :data-away="m.id" @go="menuFor = menuFor === m.id ? null : m.id">派工</ReasonButton>
          <button type="button" class="btn sm" @click="ui.open('talk', { npcId: m.id })">說話</button>
          <button v-if="heldIds.has(m.id)" type="button" class="btn sm pri" :data-contract="m.id" @click="ui.open('contract', { npcId: m.id, side: 'held' })">契約</button>
          <button type="button" class="btn sm ghost" :aria-expanded="portraitFor === m.id" :data-portrait="m.id" @click="portraitFor = portraitFor === m.id ? null : m.id">立繪</button>
          <button type="button" class="btn sm ghost" :aria-expanded="wornFor === m.id" :data-worn="m.id" @click="wornFor = wornFor === m.id ? null : m.id">裝備</button>
          <button type="button" class="btn sm ghost" :aria-expanded="basicsFor === m.id" :data-basics-of="m.id" @click="basicsFor = basicsFor === m.id ? null : m.id">基本功</button>
          <button type="button" class="btn sm ghost" :aria-expanded="treeFor === m.id" :data-tree-of="m.id" @click="treeFor = treeFor === m.id ? null : m.id">技能</button>
          <button type="button" class="btn sm ghost" data-roster-relations @click="showRelations ? showRelations(m.id) : ui.open('relations', { npcId: m.id })">關係</button>
          <button type="button" class="btn sm ghost warn-t" :aria-expanded="removing === m.id" :data-remove="m.id" @click="removing = removing === m.id ? null : m.id">拿出名冊</button>
        </footer>
        <div v-if="recalling === m.id" class="warnbox" :data-recall-confirm="m.id">
          <p>叫回{{ m.name }}：這一週不能再派{{ heOf(e.people.npc(m.id)) }}，也沒有這一件的收入。</p>
          <div class="acts"><button type="button" class="btn sm" @click="recalling = null">再想想</button><button type="button" class="btn sm pri" :data-recall-yes="m.id" @click="recall(m.id)">叫回來</button></div>
        </div>
        <div v-if="removing === m.id" class="warnbox" :data-remove-confirm="m.id">
          <p>把{{ m.name }}拿出名冊：對方會離開你的隊伍，之後要重新招募才回得來。</p>
          <div class="acts"><button type="button" class="btn sm" @click="removing = null">再想想</button><button type="button" class="btn sm pri" :data-remove-yes="m.id" @click="remove(m.id)">拿出名冊</button></div>
        </div>
        <PortraitFrame v-if="portraitFor === m.id" :subject="avatarSubject(m.id)" :name="m.name" small class="ro-por" :data-member-portrait="m.id" />
        <PartnerDress v-if="wornFor === m.id" :actor="m.id" />
        <BasicSkills v-if="basicsFor === m.id" :actor="m.id" />
        <AbilityTreeView v-if="treeFor === m.id" :source="e.skills.sourceOf(m.id)" />
        <AwayMenu v-if="menuFor === m.id" :who="m.id" @close="menuFor = null" />
      </article>
      <article v-if="!shown.length" class="card empty cut"><b>{{ members.length ? '沒有符合的人' : '名冊是空的' }}</b><small>下面的候選人與認識的行者可以招募。</small></article>
    </div>

    <h3 class="sec">候選人與可以招募的行者<Hint>候選人是你救過的人或別人介紹的人（忠誠起始值較高）；認識的行者也可以招募。DC、成功率，以及被擋下的原因（名冊滿了、說要再想想），都會顯示在畫面上。</Hint></h3>
    <div class="grid" data-recruits>
      <article v-for="r in recruits" :key="r.id" class="card panel cut" :data-recruit="r.id">
        <header class="ch">
          <PortraitAvatar :subject="avatarSubject(r.id)" :name="r.npc!.name" size="md" />
          <div class="who"><b>{{ r.npc!.name }}</b><small>{{ identityOf(r.npc!) }}<template v-if="r.source">・{{ SOURCE_NAME[r.source] }}</template></small></div>
          <span class="mono dcn" :title="r.info.mods.map((m) => `${m.label} ${m.value > 0 ? '+' : ''}${m.value}`).join('；')" data-dc>DC {{ r.info.dc }}<template v-if="r.info.chance !== null">・{{ chancePct(r.info.chance) }}</template></span>
        </header>
        <div v-if="r.why" class="note" data-block>{{ r.why }}</div>
        <footer class="acts">
          <ReasonButton data-sfx="confirm" sm pri :reason="r.why" :data-recruit-go="r.id" @go="recruit(r.id)">招募</ReasonButton>
          <button type="button" class="btn sm ghost" @click="ui.open('talk', { npcId: r.id })">說話</button>
        </footer>
      </article>
      <article v-if="!recruits.length" class="card empty cut"><b>沒有可以招募的人</b><small>牆報徵人、中間人介紹、一起出過任務的人，會出現在這裡。</small></article>
    </div>
  </Dialog>
</template>

<style scoped>
.fl { margin: 0; }
.cap { margin: 0 0 var(--space-4); color: var(--ink-2); font-size: var(--fs-ui); }
.sec { margin: var(--space-5) 0 var(--space-3); font-size: var(--fs-card); display: flex; gap: var(--space-3); align-items: center; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: var(--space-4); }
.card { padding: var(--space-4); display: grid; gap: var(--space-3); align-content: start; }
.card.wide { grid-column: 1 / -1; }
.warnbox { display: grid; gap: var(--space-3); padding: var(--space-3); box-shadow: inset 0 0 0 2px var(--warn); font-size: var(--fs-sm); }
.warnbox p { margin: 0; }
.card.empty { background: transparent; box-shadow: inset 0 0 0 2px var(--line); border: 0; color: var(--ink-3); place-content: center; text-align: center; min-height: 120px; }
.card.empty small { display: block; margin-top: var(--space-2); font-size: var(--fs-xs); }
.ch { display: flex; align-items: center; gap: var(--space-4); }
.who { flex: 1; min-width: 0; }
.who small { display: block; color: var(--ink-3); font-size: var(--fs-xs); }
.status { font-size: var(--fs-fine); font-weight: 900; padding: var(--space-1) var(--space-3); border-radius: 6px; background: color-mix(in srgb, var(--ok) 22%, transparent); color: var(--ok); white-space: nowrap; }
.status.busy { background: color-mix(in srgb, var(--warn) 22%, transparent); color: var(--warn); }
.dcn { font-size: var(--fs-sm); color: var(--ink-2); font-weight: 800; white-space: nowrap; }
.paths { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.note { font-size: var(--fs-xs); color: var(--warn); font-weight: 700; }
.mt { margin-top: var(--space-1); }
.acts { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
.xp { color: var(--ap); }
.ro-por { width: min(100%, 220px); }
</style>
