<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChannelRole, ChannelView } from '@engine/src/features/channel'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { GEAR_CLASS_ORDER, GEAR_GRADE_TEXT, GEAR_TEXT, GRADE_COLOR, GRADE_TEXT, ROLE_HOW, ROLE_TEXT, TIER_TEXT, episodeDay, money, signed } from '../../lib/channelView'
import type { ChannelGrade, ChannelTier } from '@engine/src/features/channel'

/**
 * 右欄：待處理的事件（只有有才顯示）、編制三格（是誰、名冊或雇來的、薪水；空的寫怎麼補；換人、請走）、最近的集數、設備五類（裝上、拆下）。
 * 全部讀引擎的 channelView 與背包；能不能請、能不能裝、為什麼不能是引擎的原因。
 */
const props = defineProps<{ view: Extract<ChannelView, { open: true }>; events: Array<{ id: string; kind: string; title: string; body: string; due?: string }> }>()
const e = useEngine()
const ui = useUi()
const picking = ref<ChannelRole | null>(null)
const candidates = computed(() => e.channel.candidates())
const bag = computed(() => e.channel.gearItems())
const toast = (r: { status: string; reason?: string }): void => { if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn') }
async function seat(role: ChannelRole, who: string): Promise<void> {
  const r = await e.channel.seat({ role, who })
  toast(r)
  if (r.status === 'applied') picking.value = null
}
async function dismiss(role: ChannelRole): Promise<void> { toast(await e.channel.dismiss(role)) }
async function swap(role: ChannelRole): Promise<void> {
  const r = await e.channel.dismiss(role)
  toast(r)
  if (r.status === 'applied') picking.value = role
}
async function mount(item: string): Promise<void> { toast(await e.channel.mount(item)) }
async function unmount(uid: string): Promise<void> { toast(await e.channel.unmount(uid)) }
const gradeOf = (g: string | number | undefined): ChannelGrade | null => (g === 'flop' || g === 'ok' || g === 'good' || g === 'hit' ? g : null)
const adultEp = (t: string | number | undefined): boolean => t === 'edgy' || t === 'adult'
const epTitle = (ep: { kind: 'live' | 'show'; show?: string; tier?: string | number }): string => {
  if (ep.kind === 'live') return '直播'
  const tier = typeof ep.tier === 'string' && ep.tier !== 'all' ? `・${TIER_TEXT[ep.tier as ChannelTier] ?? ep.tier}檔` : ''
  return `${e.channel.showName(ep.show ?? '')}${tier}`
}
const slotsWord = (n: number, used: number): string => `${used}／${n} 格`
const gearByCls = computed(() => GEAR_CLASS_ORDER.map((cls) => ({ cls, rows: props.view.gear.filter((g) => g.cls === cls) })))
</script>

<template>
  <section v-if="events.length" class="panel cut pad" data-events>
    <p class="h">事件</p>
    <div v-for="ev in events" :key="ev.id" class="ev" data-event><span class="kc" :style="{ '--c': 'var(--warn)' }">{{ ev.kind }}</span><span class="grow"><b>{{ ev.title }}</b><small>{{ ev.body }}</small></span><small v-if="ev.due" class="warn-t">{{ ev.due }}</small></div>
    <div class="go"><button type="button" class="btn sm" data-events-open @click="ui.open('pending')">去待處理</button></div>
  </section>

  <section class="panel cut pad" data-staff-panel>
    <p class="h">編制・{{ slotsWord(view.staff.seats, view.staff.used) }}<Hint>三種位子各一人，位子數 = 頻道等級 + 1。薪水每週從預算扣：雇來的每週固定一筆，名冊上的人是他出場費的一半。連續領不到薪水的線人那一週不帶素材。</Hint></p>
    <div v-for="r in view.staff.rows" :key="r.role" class="srow" :data-role="r.role">
      <div class="kv"><span>{{ ROLE_TEXT[r.role] }}</span><b v-if="r.who" :data-who="r.who">{{ r.name }}・{{ r.hired ? '雇來的' : '名冊上' }}・週薪 {{ money(r.wage) }}<template v-if="r.unpaid_weeks > 0"><span class="warn-t">・已欠 {{ r.unpaid_weeks }} 週</span></template><template v-if="r.busy"><span class="warn-t">・{{ r.busy }}</span></template></b><b v-else class="k">空</b></div>
      <div v-if="r.who" class="go left"><ReasonButton sm :reason="e.channel.dismissBlock(r.role)" :data-swap="r.role" @go="swap(r.role)">換人</ReasonButton><ReasonButton sm :reason="e.channel.dismissBlock(r.role)" :data-dismiss="r.role" @go="dismiss(r.role)">請走</ReasonButton></div>
      <template v-else>
        <p class="empty-note" :data-how="r.role">{{ ROLE_HOW[r.role] }}</p>
        <div class="go left"><button type="button" class="btn sm" :data-pick="r.role" @click="picking = picking === r.role ? null : r.role">{{ picking === r.role ? '先不請' : '請一個人' }}</button></div>
        <div v-if="picking === r.role" class="cands" :data-cands="r.role">
          <p v-if="!candidates.length" class="empty-note">還沒有認識的人可以請。</p>
          <button v-for="c in candidates" :key="c.id" type="button" class="cand" :class="{ 'is-unavailable': !!e.channel.hireBlock({ role: r.role, who: c.id }) }" :data-cand="c.id" :aria-disabled="e.channel.hireBlock({ role: r.role, who: c.id }) ? 'true' : undefined" @click="e.channel.hireBlock({ role: r.role, who: c.id }) ? ui.toast(e.channel.hireBlock({ role: r.role, who: c.id })!, 'warn') : seat(r.role, c.id)">
            <b>{{ c.name }}</b><small>{{ c.roster ? '名冊上' : '認識的人' }}</small><small v-if="e.channel.hireBlock({ role: r.role, who: c.id })" class="warn-t">{{ e.channel.hireBlock({ role: r.role, who: c.id }) }}</small>
          </button>
        </div>
      </template>
    </div>
  </section>

  <section class="panel cut pad" data-recent>
    <p class="h">最近的集數</p>
    <p v-if="!view.recent.length" class="empty-note" data-no-recent>還沒有開過集數。</p>
    <div v-for="(ep, i) in view.recent" :key="`${ep.at}-${i}`" class="ep" data-ep :data-grade="gradeOf(ep.grade) ?? ''" :data-kind="ep.kind">
      <i class="gd" :style="{ background: gradeOf(ep.grade) ? GRADE_COLOR[gradeOf(ep.grade)!] : 'var(--ink-3)' }" :title="gradeOf(ep.grade) ? GRADE_TEXT[gradeOf(ep.grade)!] : '直播'" />
      <span class="grow"><b data-ep-title>{{ epTitle(ep) }}</b><small>第 {{ episodeDay(ep) }} 天・訂閱 {{ signed(ep.subs) }}・打賞 {{ money(ep.tips) }}</small></span>
      <i v-if="adultEp(ep.tier)" class="pdot" aria-label="成人檔" data-adult-dot />
    </div>
  </section>

  <section class="panel cut pad" data-gear-panel>
    <p class="h">設備<Hint>五類各一列。從背包裡挑帶設備欄位的物品裝上來，可以拆回背包。便攜的出門也算；棚內的只在自己的住處算，每類放得下幾件看住處。</Hint></p>
    <div v-for="g in gearByCls" :key="g.cls" class="grow-row" :data-gear-row="g.cls">
      <div class="kv"><span>{{ GEAR_TEXT[g.cls] }}</span><b v-if="!g.rows.length" class="k">沒有</b><b v-else class="stk"><span v-for="r in g.rows" :key="r.uid" class="gline" :data-gear-uid="r.uid">{{ r.name }}・{{ GEAR_GRADE_TEXT[r.grade] }}・{{ r.portable ? '便攜' : '棚內' }}・現在 {{ signed(r.value) }}<ReasonButton sm :reason="e.channel.unmountBlock(r.uid)" :data-unmount="r.uid" @go="unmount(r.uid)">拆下</ReasonButton></span></b></div>
    </div>
    <p class="h mt">背包裡的設備</p>
    <p v-if="!bag.length" class="empty-note" data-no-bag>背包裡沒有可以裝的設備。</p>
    <div v-for="b in bag" :key="b.item" class="gline" :data-bag="b.item"><span class="grow"><b>{{ b.name }}</b><small>{{ GEAR_TEXT[b.studio.cls] }}・{{ GEAR_GRADE_TEXT[b.studio.grade] }}・{{ b.studio.portable ? '便攜' : '棚內' }}・×{{ b.qty }}</small></span><ReasonButton sm :reason="b.block" :data-mount="b.item" @go="mount(b.item)">裝上</ReasonButton></div>
  </section>
</template>

<style scoped>
.ev { display: flex; gap: 8px; align-items: start; padding: 6px 8px; background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); margin-bottom: 4px; font-size: var(--fs-sm); }
.ev small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.srow { padding: 4px 0 8px; border-bottom: 1px dashed var(--line); }
.cands { display: grid; gap: 4px; margin-top: 4px; }
.cand { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; text-align: left; background: var(--bg-term); border: 0; color: var(--ink); padding: 6px 8px; cursor: pointer; }
.cand.is-unavailable { opacity: .6; }
.cand small { color: var(--ink-3); font-size: var(--fs-fine); }
.ep { display: flex; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px dashed var(--line); font-size: var(--fs-sm); }
.ep small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.gd { width: 10px; height: 26px; border-radius: 2px; flex: none; }
.pdot { width: 7px; height: 7px; border-radius: 50%; background: var(--a); flex: none; }
.grow { flex: 1; min-width: 0; display: grid; }
.stk { display: grid; gap: 4px; }
.gline { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); padding: 3px 0; }
.gline small { color: var(--ink-3); font-size: var(--fs-fine); display: block; }
.mt { margin-top: var(--space-5); }
</style>
