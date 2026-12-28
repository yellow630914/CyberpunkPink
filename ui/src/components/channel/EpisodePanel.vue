<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelView } from '@engine/src/features/channel'
import type { MediaType } from '@engine/src/features/media'
import { MEDIA_TYPE_NAME } from '@engine/src/features/media'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import type { useEpisodeDraft } from '../../lib/useEpisodeDraft'
import { GEAR_CLASS_ORDER, GEAR_TEXT, ROLE_TEXT, TIER_ORDER, TIER_TEXT, money, producerBonusText, signed } from '../../lib/channelView'
import { TYPE_COLOR } from '../../lib/mediaView'

/**
 * 中欄上半：開一集（UI 6.2、MEDIA 4.3～4.6）。節目卡（引擎給幾張就幾張；開不出來的灰掉寫還差什麼；公演與獨家要對的路數才看得到）、成人檔三段、放料（從素材庫挑）、
 * 誰上鏡、帶哪些編制、用到的設備、業配、加開的選項。能不能選、為什麼不能全是引擎的答案；沒有直播的選項（直播從戰鬥、副本、場景開，收播直接記成一集）。
 */
const props = defineProps<{ view: Extract<ChannelView, { open: true }>; draft: ReturnType<typeof useEpisodeDraft> }>()
const e = useEngine()
const d = props.draft
const ui = useUi()
const rules = computed(() => e.channel.rules())
const slots = computed(() => Math.max(d.current.value?.materials[1] ?? 0, 0))
const typeName = (t: string): string => MEDIA_TYPE_NAME[t as MediaType] ?? t
function onSlot(i: number): void {
  if (d.placed.value[i]) { d.toggle(d.placed.value[i]!); d.picking.value = -1; return }
  d.picking.value = d.picking.value === i ? -1 : i
}
function onPlug(faction: string, block: string | null): void {
  // 掛著的那一個一定取消得掉（換了檔次之後金主可能不接了）
  if (block && d.plug.value !== faction) ui.toast(block, 'warn')
  else d.setPlug(faction)
}
function onPick(m: Parameters<typeof d.toggle>[0]): void {
  if (d.toggle(m) === null) d.picking.value = -1
}
/** 每個人的檢定預覽：主要基本功與加值（引擎的 episodePreview；換上鏡的人數字跟著變） */
const hostRows = computed(() => d.hosts.value.map((h) => {
  const p = e.channel.preview({ ...d.input.value, host: h.id })
  return { ...h, skill: p.roll?.skill ?? null, bonus: p.roll?.bonus ?? null }
}))
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const bringable = computed(() => props.view.staff.rows.filter((r) => r.who !== null))
const brought = computed(() => new Set(d.preview.value.brought.map((b) => b.role)))
const gearRows = computed(() => GEAR_CLASS_ORDER.map((cls) => {
  const have = props.view.gear.filter((g) => g.cls === cls).sort((a, b) => b.value - a.value)[0] ?? null
  const used = d.preview.value.gear.parts.find((p) => p.cls === cls) ?? null
  return { cls, have, used }
}))
/** 業配：每一家金主現在掛不掛得了與原因都是引擎的 sponsorOptions（跟著選的檔次變） */
const plugRows = computed(() => {
  const opts = e.channel.sponsorOptions(d.tier.value)
  return props.view.sponsors.filter((s) => s.plug).map((s) => {
    const o = opts.find((x) => x.faction === s.faction)
    return { s, block: o ? o.why : null, due: o?.due === true }
  })
})
const whereText = computed(() => {
  const w = d.preview.value.where
  if (w.stage) return `在舞台上（${w.stage.name}）`
  return w.home ? '在自己的住處（棚內的設備算數）' : '在外面（只算便攜的設備）'
})
</script>

<template>
  <div class="panel cut pad" data-episode>
    <p class="h">節目<Hint>有幾種可選的節目形式，這裡就列幾張。開不出來的卡片變灰，並寫出還差什麼；也可以點開看原因。公演需要偶像的路數、獨家需要主播的路數，沒有該路數的人看不到那一張。直播要從戰鬥、副本或場景中開啟，收播時會直接記成一集，不能從這裡開。</Hint></p>
    <div class="shows">
      <button v-for="s in d.shows.value" :key="s.id" type="button" class="showc cut-sm" :class="{ on: d.showId.value === s.id, 'is-unavailable': !s.can }" :aria-disabled="!s.can ? 'true' : undefined" :data-show="s.id" :data-can="s.can" @click="d.pickShow(s.id)">
        <b>{{ s.name }}</b>
        <small>{{ s.accepts }}</small>
        <small>{{ s.minutes / rules.slot_minutes }} 個時段・放 {{ s.materials[0] === s.materials[1] ? s.materials[0] : `${s.materials[0]}～${s.materials[1]}` }} 件料</small>
        <MoneyTag v-if="s.cost !== null" kind="acc" :amount="s.cost" :size="12" />
        <span v-else class="why">製作費要站上舞台才知道</span>
        <span v-if="s.why" class="why" data-why>{{ s.why }}</span>
      </button>
      <p v-if="!d.shows.value.length" class="empty-note" data-no-shows>系統沒有給任何節目。</p>
    </div>

    <div class="opts">
      <div class="setrow"><span class="nm">成人檔<Hint>擦邊與成人檔有收益倍率，也有豔名與公信力的代價；上鏡的人必須同意。選不了的選項變灰，並寫出原因。</Hint></span>
        <span class="segs"><button v-for="t in TIER_ORDER" :key="t" type="button" :class="{ on: d.tier.value === t, 'is-unavailable': t !== 'all' && d.current.value?.tiers.find((x) => x.id === t)?.can === false }" :data-tier="t" :aria-disabled="t !== 'all' && d.current.value?.tiers.find((x) => x.id === t)?.can === false ? 'true' : undefined" :title="d.current.value?.tiers.find((x) => x.id === t)?.can === false ? d.current.value?.tiers.find((x) => x.id === t)?.why ?? undefined : undefined" @click="d.setTier(t)">{{ TIER_TEXT[t] }} ×{{ rules.tiers[t].subs }}</button></span>
      </div>
      <p v-for="t in TIER_ORDER.filter((x) => x !== 'all' && d.current.value?.tiers.find((y) => y.id === x)?.can === false && d.current.value?.tiers.find((y) => y.id === x)?.why)" :key="t" class="why" :data-tier-why="t">{{ TIER_TEXT[t] }}檔：{{ d.current.value?.tiers.find((y) => y.id === t)?.why }}</p>

      <div class="setrow col" data-materials>
        <span class="nm">放料<Hint>從素材庫挑選。每一件放進去的料，開拍時會扣 1 次使用次數。放不進去的料變灰，並寫出差在類型還是品質。</Hint><small class="k">{{ d.current.value ? `${d.current.value.materials[0]}～${d.current.value.materials[1]} 件` : '' }}</small></span>
        <div v-if="d.library.value === null" class="empty-note" data-no-library>沒有素材庫。</div>
        <div v-else-if="slots === 0" class="empty-note">這個節目不放料。</div>
        <div v-else class="slotrow">
          <button v-for="i in slots" :key="i" type="button" class="mslot" :class="{ filled: !!d.placed.value[i - 1], on: d.picking.value === i - 1 }" :data-slot="i - 1" @click="onSlot(i - 1)">
            <template v-if="d.placed.value[i - 1]">
              <b data-slot-title>{{ d.placed.value[i - 1]!.title }}</b>
              <small data-slot-draw>看點 {{ d.placed.value[i - 1]!.draw }}・品質 {{ d.placed.value[i - 1]!.quality }}</small>
              <small class="spend" data-slot-spend>會扣 1 次</small>
            </template>
            <span v-else class="empty">放料</span>
          </button>
        </div>
        <div v-if="d.picking.value >= 0 && d.library.value" class="lib" data-library>
          <p v-if="!d.library.value.length" class="empty-note">素材庫是空的。</p>
          <button v-for="m in d.library.value" :key="m.ref" type="button" class="mrow" :class="{ 'is-unavailable': !!d.fit(m) || d.materials.value.includes(m.ref), picked: d.materials.value.includes(m.ref) }" :data-lib="m.ref" :aria-disabled="d.fit(m) ? 'true' : undefined" @click="onPick(m)">
            <span class="tcs"><i v-for="t in m.types" :key="t" class="tc" :style="{ '--c': TYPE_COLOR[t as MediaType] ?? 'var(--ink-3)' }">{{ typeName(t) }}</i></span>
            <span class="grow"><b>{{ m.title }}</b><small>品質 {{ m.quality }}・看點 {{ m.draw }}・可信 {{ m.trust }}・還能用 {{ m.uses }} 次<template v-if="m.forged">・偽造</template></small></span>
            <small v-if="d.fit(m)" class="why" data-lib-why>{{ d.fit(m) }}</small>
          </button>
        </div>
      </div>

      <div class="setrow col" data-hosts>
        <span class="nm">誰上鏡<Hint>寫著對方在這個節目中使用的主要基本功與檢定加值。打賞會進上鏡那個人的口袋；夥伴上鏡時，打賞對半分。</Hint></span>
        <span class="segs"><button v-for="h in hostRows" :key="h.id" type="button" :class="{ on: d.hostId.value === h.id }" :data-host="h.id" @click="d.setHost(h.id)">{{ h.name }}<template v-if="h.skill">・{{ skillName(h.skill) }} {{ signed(h.bonus ?? 0) }}</template></button></span>
      </div>

      <div class="setrow col" data-staff>
        <span class="nm">帶哪些編制<Hint>帶製作一起開拍一集，{{ producerBonusText(rules.producer) }}。如果沒有明確指定，有製作而且有空的人，預設會一起帶上。</Hint></span>
        <span class="segs" v-if="bringable.length"><button v-for="r in bringable" :key="r.role" type="button" :class="{ on: brought.has(r.role) }" :aria-pressed="brought.has(r.role)" :data-bring="r.role" :title="r.busy ?? undefined" @click="d.toggleStaff(r.role)">{{ ROLE_TEXT[r.role] }}・{{ r.name }}</button></span>
        <span v-else class="empty-note">編制裡還沒有人。</span>
      </div>

      <div class="setrow col" data-gear>
        <span class="nm">設備・這一集用到的<Hint>每類一格，沒有的變淡；每一類取裝著的最高一件，加總最多 +{{ rules.gear.cap }}。便攜的專業級以上少 {{ rules.gear.portable_cut }}；棚內的只在自己的住處算。{{ whereText }}。</Hint></span>
        <span class="gears"><span v-for="g in gearRows" :key="g.cls" class="tag" :class="{ dim: !g.used }" :data-gear-cls="g.cls" :data-used="!!g.used">{{ GEAR_TEXT[g.cls] }} {{ g.have ? (g.used ? signed(g.used.value) : '用不到') : '沒有' }}</span><b class="mono" data-gear-sum>合計 {{ signed(d.preview.value.gear.total) }}（上限 +{{ rules.gear.cap }}）<template v-if="d.preview.value.gear.capped">・超過的不算</template></b></span>
      </div>

      <div v-if="plugRows.length" class="setrow col" data-plugs>
        <span class="nm">業配<Hint>掛一則金主的業配：那個金主的公帳多一筆酬勞，公信力 {{ signed(rules.plug_cred) }}。</Hint></span>
        <span class="segs"><button v-for="r in plugRows" :key="r.s.faction" type="button" :class="{ on: d.plug.value === r.s.faction, 'is-unavailable': !!r.block }" :aria-disabled="r.block ? 'true' : undefined" :data-plug="r.s.faction" :title="r.block ?? undefined" @click="onPlug(r.s.faction, r.block)">{{ r.s.name }}・預算 +{{ money(r.s.plug?.pay ?? 0) }}・公信力 {{ signed(rules.plug_cred) }}<template v-if="r.s.plug?.due">（該掛了）</template></button></span>
        <small v-for="r in plugRows.filter((x) => x.block)" :key="r.s.faction" class="why" data-plug-why>{{ r.block }}</small>
      </div>

      <div v-if="d.preview.value.options.length" class="setrow col" data-options>
        <span class="nm">加開的選項<Hint>由其他功能提供的節目形式（例：握手會）。變灰的會寫出原因。</Hint></span>
        <span class="segs"><button v-for="o in d.preview.value.options" :key="o.id" type="button" :class="{ on: o.chosen, 'is-unavailable': !!o.block }" :aria-disabled="o.block ? 'true' : undefined" :data-option="o.id" :title="o.block ?? undefined" @click="d.toggleOption(o.id)">{{ o.name }}</button></span>
        <small v-for="o in d.preview.value.options.filter((x) => x.block)" :key="o.id" class="why">{{ o.name }}：{{ o.block }}</small>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shows { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--space-3); margin-bottom: var(--space-4); }
.showc { display: grid; gap: var(--space-1); text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); cursor: pointer; align-content: start; }
.showc small { color: var(--ink-3); font-size: var(--fs-fine); }
.showc.on { box-shadow: inset 0 0 0 2px var(--a); }
.showc.is-unavailable { opacity: .7; }
.why { font-size: var(--fs-tiny); color: var(--warn); font-weight: 700; margin: 0; }
.setrow.col { grid-template-columns: minmax(0, 1fr); }
.opts { margin-bottom: var(--space-3); }
.slotrow { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.mslot { display: grid; gap: var(--space-1); align-content: center; min-height: 64px; padding: var(--space-3); background: var(--bg-term); border: 0; color: var(--ink); text-align: left; cursor: pointer; box-shadow: inset 0 0 0 2px var(--line); }
.mslot.filled { box-shadow: inset 0 0 0 2px var(--a); }
.mslot.on { box-shadow: inset 0 0 0 2px var(--ep); }
.mslot .empty { color: var(--ink-3); text-align: center; font-weight: 800; }
.mslot small { color: var(--ink-3); font-size: var(--fs-fine); }
.mslot .spend { color: var(--warn); font-weight: 800; }
.lib { display: grid; gap: var(--space-2); max-height: 260px; overflow: auto; }
.mrow { display: flex; gap: var(--space-3); align-items: center; text-align: left; background: var(--bg-term); border: 0; color: var(--ink); padding: var(--space-3) var(--space-3); cursor: pointer; flex-wrap: wrap; }
.mrow.is-unavailable { opacity: .55; }
.mrow.picked { box-shadow: inset 3px 0 0 var(--a); }
.mrow .grow { flex: 1; min-width: 0; display: grid; }
.mrow small { color: var(--ink-3); font-size: var(--fs-fine); }
.mrow .why { flex-basis: 100%; }
.tcs { display: flex; gap: var(--space-1); flex: none; }
.tc { font-style: normal; font-size: var(--fs-xs); font-weight: 800; padding: var(--space-1) var(--space-3); background: var(--c); color: var(--on-chip); white-space: nowrap; }
.gears { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
.gears .dim { opacity: .4; }
</style>
