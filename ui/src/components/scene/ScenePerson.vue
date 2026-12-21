<script setup lang="ts">
import { computed } from 'vue'
import type { PairView, PersonView } from '@engine/src/features/scene'
import TrackBar from '../TrackBar.vue'
import Hint from '../Hint.vue'

/**
 * 成人場景的參與者卡（UI.md 第 10 節）：名字與身分、感載條、餘韻的格子、部位一排（連著的粉框、這個體位碰得到的細框、碰不到的變暗）。
 * 多人時每個對象一張卡：卡裡多這個人和主角的契合與主動權（引擎的 pairs）、到了幾次、失神退出的變暗；單人沒有對象卡。
 * 數字全是引擎的 sceneView 給的；選部位時每個部位的狀態與原因由畫面（照引擎宣告的選項）傳進來。精簡版不畫部位。
 */
export interface ChipView {
  id: string
  label: string
  state: 'link' | 'reach' | 'off'
  /** 選部位時：can 點得下去、no 點不下去（title 是引擎的原因）、picked 已選的 */
  pick?: 'can' | 'no' | 'picked'
  reason?: string
  /** 引擎說這個部位被揭開了（PersonView.revealed）、是開場指定的部位（PersonView.focus） */
  revealed?: boolean
  focus?: boolean
  /** 這個部位上掛著的東西（引擎的 PartView.mount；0kn-S4）：名字與鎖著嗎 */
  mount?: { name: string; locked: boolean }
}
const props = defineProps<{
  who: 'pc' | 'partner'; person: PersonView; chips: ChipView[]; simple: boolean; roleText: string
  /** 多人：主角和這個人的契合與主動權（沒給就不畫；一對一的在中間那兩條） */
  pair?: PairView
  /** 契合條的刻度 */
  marks?: number[]
  /** 這個人是不是現在被選為行動的對象 */
  picked?: boolean
  /** 部位 id 換成畫面上的名字（內容篩選關掉時收起來的那幾個換成編號） */
  partLabel?: (id: string) => string
}>()
const emit = defineEmits<{ (e: 'part', id: string): void; (e: 'pick'): void }>()
const holder = computed(() => (props.pair ? (props.pair.holder === 'pc' ? '你在帶' : `${props.person.name}在帶`) : ''))
const skills = computed(() => props.person.known?.skills.length ?? 0)
const label = (id: string): string => props.partLabel?.(id) ?? id
/** 夜課技能給的幾項（引擎的 PersonView.load_band、revealed、stances、focus；沒有的人沒有這幾個鍵） */
const stances = computed(() => props.person.stances ?? [])
const revealed = computed(() => (props.person.revealed ?? []).map(label))
const chipTitle = (c: ChipView): string | undefined => [c.reason, c.revealed ? '已經揭開。' : '', c.focus ? '只看這裡指著的部位。' : '', c.mount ? `掛著「${c.mount.name}」${c.mount.locked ? '（鎖著）' : ''}。` : ''].filter(Boolean).join('') || undefined
/** 身上掛著的東西（引擎的 PersonView.mounts；0kn-S4）：名字、掛在哪、鎖著嗎；沒有的人沒有這個鍵 */
const mounts = computed(() => props.person.mounts ?? [])
/** 鏡頭開著的狀態（引擎的 PersonView.states 裡帶 camera 的；0kn-S5）：算有人在看、也算錄影開著；沒有的人沒有這個鍵 */
const cameras = computed(() => (props.person.states ?? []).filter((x) => x.camera))
</script>

<template>
  <article class="panel cut pad person" :class="[who, { out: person.out, picked }]" :data-actor="who" :data-actor-id="person.id">
    <div class="who">
      <b class="t-card">{{ person.name }}</b>
      <span v-if="person.out" class="tag" data-out>已經退出</span>
      <span v-if="pair && pair.contact === false && !person.out" class="tag" :data-no-contact="person.id">還沒碰到</span>
      <small>{{ roleText ? `${roleText}・` : '' }}敏感度 {{ person.sensitivity }}</small>
      <small data-gear-now>同步：{{ person.gear.name }}</small>
      <small v-if="person.climax > 0" data-climax>到了 {{ person.climax }} 次</small>
      <small v-if="skills > 0 && who === 'partner'" data-known>會 {{ skills }} 招夜課</small>
    </div>
    <TrackBar label="感載" :value="person.load.now" :max="person.load.max" color="var(--load)" striped />
    <small v-if="person.load_band" class="band" :data-load-band="person.load_band.id">看得出來：感載{{ person.load_band.name }}</small>
    <div class="after" :aria-label="`餘韻 ${person.glow.now}／${person.glow.max}`" data-glow>
      <span class="k">餘韻</span><i v-for="n in person.glow.max" :key="n" :class="{ on: n <= person.glow.now }" />
    </div>
    <small v-if="who === 'pc' && !person.out && person.glow.max > 0 && person.glow.now >= person.glow.max" class="glow-warn" data-glow-warn role="status">餘韻 {{ person.glow.now }}／{{ person.glow.max }}：再過載一次會失神，場景結束。</small>
    <div v-if="pair" class="pm" :data-pair="person.id">
      <div class="mt"><span class="k">契合<Hint>你和這個人之間的分數，範圍 0～100。刻度是評價的界線。</Hint></span><b class="mono" data-pair-fit>{{ pair.fit }}</b><span class="rate" data-pair-rating>{{ pair.rating.name }}</span></div>
      <div class="fit"><b :style="{ width: pair.fit + '%' }" /><i v-for="m in marks ?? []" :key="m" :style="{ left: m + '%' }" /></div>
      <div class="mt"><span class="k">主動權<Hint>50 以上表示主動權在你手上。體位由誰決定，依主動權計算，結果會顯示在場景畫面上。</Hint></span><b class="mono" data-pair-init>{{ pair.init }}</b><span class="rate" data-pair-holder>{{ holder }}</span></div>
      <div class="ini"><i :style="{ left: pair.init + '%' }" /></div>
    </div>
    <div v-if="stances.length" class="stn" data-stances><span class="k">開著</span><span v-for="x in stances" :key="x.id" class="tag" :data-stance="x.id">{{ x.name }}</span></div>
    <div v-if="!simple" class="parts" data-parts>
      <button v-for="c in chips" :key="c.id" type="button" class="pt" :class="[c.state, c.pick, { 'is-unavailable': c.pick === 'no', rev: c.revealed, foc: c.focus, mnt: !!c.mount }]" :data-mount-part="c.mount ? c.mount.name : undefined" :data-part="`${who}:${c.id}`" :title="chipTitle(c)" @click="emit('part', c.id)">{{ c.label }}</button>
    </div>
    <div v-if="mounts.length" class="stn" data-person-mounts><span class="k">掛著</span><span v-for="m in mounts" :key="m.item" class="tag" :data-mount="m.item" :title="`掛在${label(m.part)}`">{{ m.name }}<template v-if="m.locked">・鎖著</template></span></div>
    <div v-if="cameras.length" class="stn" data-person-camera><span class="k">鏡頭</span><span v-for="c in cameras" :key="c.id" class="tag" :data-camera="c.id" title="鏡頭開著：算有人在看，也算錄影開著。">{{ c.name }}・開著</span></div>
    <small v-if="!simple && (revealed.length || person.focus)" class="seen" data-seen>
      <template v-if="revealed.length">揭開：{{ revealed.join('、') }}</template><template v-if="revealed.length && person.focus">・</template><template v-if="person.focus">只看：{{ label(person.focus.id) }}</template>
    </small>
    <div v-if="who === 'partner'" class="chips"><span v-for="t in person.tags" :key="t" class="tag">{{ t }}</span><span class="tag" title="還不知道的傾向">？</span></div>
    <button v-if="pair && !person.out" type="button" class="btn sm" :class="{ pri: picked }" :aria-pressed="picked" :data-pick-target="person.id" @click="emit('pick')">{{ picked ? '行動的對象' : '選為對象' }}</button>
  </article>
</template>

<style scoped>
.person { display: grid; gap: var(--space-3); align-content: start; min-width: 0; }
.person.out { opacity: .5; filter: saturate(.5); }
.person.picked { box-shadow: inset 0 0 0 2px var(--ap); }
.who small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.after { display: flex; gap: var(--space-2); align-items: center; }
.after i { width: 18px; height: 8px; border-radius: 2px; background: var(--bg-2); }
.after i.on { background: var(--load); }
.pm { display: grid; gap: var(--space-1); }
.pm .mt { display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; }
.rate { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 800; }
.fit { height: 10px; border-radius: 5px; background: var(--bg-2); margin: var(--space-1) 0 var(--space-3); position: relative; overflow: hidden; }
.fit b { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #8E7CC3, var(--ep)); border-radius: 5px; }
.fit i { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--bg); }
.ini { height: 10px; border-radius: 5px; background: linear-gradient(90deg, var(--bg-2) 0 50%, var(--bg-3) 50%); margin-top: var(--space-2); position: relative; }
.ini::after { content: ""; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 2px; background: var(--ink-3); }
.ini i { position: absolute; top: -4px; width: 6px; height: 18px; border-radius: 3px; background: var(--ink); transform: translateX(-50%); }
.parts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.pt { font-size: var(--fs-label); font-weight: 800; padding: var(--space-2) var(--space-4); border-radius: 7px; border: 0; cursor: pointer; background: var(--bg-term); color: var(--ink-3); }
.pt.reach { color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--line-2); }
.pt.link { color: var(--ink); background: color-mix(in srgb, var(--a) 22%, var(--bg-2)); box-shadow: inset 0 0 0 2px var(--a); }
.pt.off { opacity: .55; }
.pt.can { opacity: 1; color: var(--ink); box-shadow: inset 0 0 0 2px var(--ap); }
.pt.picked { opacity: 1; color: var(--ink); background: color-mix(in srgb, var(--ap) 24%, var(--bg-2)); box-shadow: inset 0 0 0 2px var(--ap); }
.chips { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.glow-warn { color: var(--danger, var(--ep)); font-size: var(--fs-fine); font-weight: 800; }
.band { color: var(--ep); font-size: var(--fs-fine); font-weight: 800; }
.stn { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.seen { color: var(--ink-3); font-size: var(--fs-fine); }
.pt.rev { box-shadow: inset 0 -3px 0 var(--ep); }
.pt.mnt { background-image: linear-gradient(135deg, transparent 70%, var(--ep) 70%); }
.pt.foc { box-shadow: inset 0 0 0 2px var(--ap); }
.pt.rev.foc { box-shadow: inset 0 0 0 2px var(--ap), inset 0 -3px 0 var(--ep); }
</style>
