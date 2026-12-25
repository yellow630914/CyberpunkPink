<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelGrade, ChannelView } from '@engine/src/features/channel'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useRouter } from 'vue-router'
import type { useEpisodeDraft } from '../../lib/useEpisodeDraft'
import { GRADE_COLOR, GRADE_ORDER, GRADE_TEXT, money, pctText, signed } from '../../lib/channelView'

/**
 * 中欄下半：預覽與開拍（UI 6.2、MEDIA 4.4）。算式一項一項（沒有媒體型技能的 +3 用橘字）、難度、四種評價各自的機率與結果（觀看、訂閱、打賞、公演的門票、廣告）、這一集的其他影響；
 * 全部讀引擎的 episodePreview。開拍之後顯示結果：評價的色塊、擲了多少、每一項變化。獨家播完多一顆「直接開戰」（連到輿論戰的準備）。
 */
const props = defineProps<{ view: Extract<ChannelView, { open: true }>; draft: ReturnType<typeof useEpisodeDraft> }>()
const e = useEngine()
const d = props.draft
const pv = computed(() => d.preview.value)
const rules = computed(() => e.channel.rules())
const result = computed(() => (d.aired.value ? e.channel.lastEpisode() : null))
const beat = computed(() => result.value?.timeline[0] ?? null)
const data = computed(() => (beat.value?.data ?? {}) as Record<string, unknown>)
const rolled = computed(() => beat.value?.roll ?? null)
const grade = computed(() => (data.value.grade as ChannelGrade | undefined) ?? null)
const num = (k: string): number => (typeof data.value[k] === 'number' ? (data.value[k] as number) : 0)
const effectLines = computed(() => (Array.isArray(data.value.effect_lines) ? (data.value.effect_lines as string[]) : []))
const router = useRouter()
/** 獨家播完：那一件料的編號在報告的 data.scoop；直接開戰連到輿論戰的準備（引擎的 scoopSetup 決定能不能：料用完、有戰役在打是原因） */
const scoopRef = computed(() => (typeof data.value.scoop === 'string' ? data.value.scoop : null))
const scoopWhy = computed(() => (scoopRef.value ? e.opinion.scoopBlock(scoopRef.value) : null))
const toWar = (): void => { if (scoopRef.value) void router.push({ path: '/opinion', query: { scoop: scoopRef.value, from: '/' } }) }
</script>

<template>
  <div class="panel cut pad" data-preview>
    <p class="h">預覽<Hint>擲 1d20，加上下面每一項，與難度比較。評價、機率與結果的算法，和真的開拍時完全相同。</Hint></p>
    <div v-if="pv.blocks.length" class="blocking" data-blocks><p v-for="b in pv.blocks" :key="b" data-block>{{ b }}</p></div>
    <template v-if="pv.roll">
      <div class="formula mono" data-formula>
        <span>1d20</span>
        <span v-for="p in pv.roll.parts" :key="p.label" class="term" :data-part="p.label">＋ {{ p.label }} {{ p.value }}</span>
        <span class="vs">對 DC {{ pv.roll.dc }}</span>
        <span v-for="p in pv.roll.dc_parts" :key="p.label" class="term" :class="{ 'warn-t': p.warn }" :data-dc-part="p.label">（{{ p.label }} {{ signed(p.value) }}）</span>
      </div>
    </template>
    <div v-if="pv.chance && pv.results" class="odds" data-odds>
      <div v-for="g in GRADE_ORDER" :key="g" class="odd" :style="{ '--c': GRADE_COLOR[g] }" :data-grade="g">
        <b>{{ GRADE_TEXT[g] }}</b>
        <span class="mono" :data-chance="g">{{ pctText(pv.chance[g]) }}</span>
        <small :data-views="g">觀看 {{ money(pv.results[g].views) }}</small>
        <small :data-subs="g">訂閱 {{ signed(pv.results[g].subs) }}</small>
        <small :data-tips="g">打賞 {{ money(pv.results[g].tips) }}</small>
        <small v-if="pv.tickets" :data-tickets="g">門票 {{ money(pv.results[g].tickets) }}</small>
        <small :data-ad="g">廣告 {{ money(pv.results[g].ad) }}</small>
        <small class="more" :data-more="g">公信力 {{ signed(pv.results[g].cred) }}<template v-if="pv.results[g].fame">・豔名 +{{ pv.results[g].fame }}</template><template v-if="pv.results[g].reco">・推薦權重 {{ signed(pv.results[g].reco) }}</template></small>
      </div>
    </div>
    <div v-if="pv.show" class="kv"><span>製作費與時間</span><b data-cost>{{ pv.cost !== null ? money(pv.cost) : '還不知道' }}・{{ pv.minutes / rules.slot_minutes }} 個時段</b></div>
    <div v-if="pv.risk" class="kv" data-risk><span>假料</span><b class="warn-t">放了假料：擲 d20 ≤ {{ pv.risk.risk }}（{{ pctText(Math.round(pv.risk.chance * 100)) }}）會被拆穿，公信力 −{{ rules.expose }}</b></div>
    <p v-for="l in pv.lines" :key="l" class="t-fine" data-line>{{ l }}</p>
    <div v-if="pv.events.length" class="kv" data-events-preview><span>這一集可能遇到的事</span><b><span v-for="(ev, i) in pv.events" :key="ev.id" :data-event="ev.id">{{ i > 0 ? '、' : '' }}{{ ev.name }}（{{ ev.chance }}%）</span></b></div>
    <div class="go">
      <ReasonButton data-sfx="confirm" pri :reason="pv.block" data-air @go="d.air()">開拍</ReasonButton>
    </div>

    <div v-if="result && grade" class="result" :style="{ '--c': GRADE_COLOR[grade] }" data-result>
      <p class="h"><i class="gd" /> 這一集：<b data-result-grade>{{ GRADE_TEXT[grade] }}</b></p>
      <p v-if="rolled" class="mono" data-result-roll>擲 {{ rolled.natural }}<template v-for="p in rolled.parts" :key="p.label"> ＋ {{ p.label }} {{ p.value }}</template> ＝ {{ rolled.total }}，對 DC {{ rolled.dc }}</p>
      <div class="kv"><span>觀看</span><b data-result-views>{{ money(num('views')) }}</b></div>
      <div class="kv"><span>訂閱</span><b data-result-subs>{{ signed(num('subs')) }}</b></div>
      <div class="kv"><span>公信力</span><b data-result-cred>{{ signed(num('cred')) }}</b></div>
      <div class="kv"><span>廣告（進預算）</span><b data-result-ad>{{ money(num('ad')) }}</b></div>
      <div class="kv"><span>打賞</span><b data-result-tips>{{ money(num('tips')) }}（你拿到 {{ money(num('tips_pc')) }}）</b></div>
      <div v-if="typeof data.tickets === 'number'" class="kv"><span>門票</span><b data-result-tickets>{{ money(num('tickets')) }}（你拿到 {{ money(num('tickets_pc')) }}）</b></div>
      <div v-if="num('fame')" class="kv"><span>豔名</span><b>{{ signed(num('fame')) }}</b></div>
      <div v-if="num('reco')" class="kv"><span>推薦權重</span><b>{{ signed(num('reco')) }}</b></div>
      <p v-if="data.exposed" class="warn-t" data-exposed>藏在裡頭的假料被人拆穿了。</p>
      <p v-for="l in effectLines" :key="l" class="t-fine">{{ l }}</p>
      <p v-for="l in result.narration?.results ?? []" :key="l" class="t-fine">{{ l }}</p>
      <div v-if="data.scoop" class="go left"><ReasonButton :reason="scoopWhy" data-scoop @go="toWar">直接開戰</ReasonButton></div>
    </div>
  </div>
</template>

<style scoped>
.formula { font-size: var(--fs-sm); padding: var(--space-3) var(--space-4); background: var(--bg-term); margin-bottom: var(--space-3); overflow-wrap: anywhere; display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); }
.odds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); margin-bottom: var(--space-3); }
.odd { padding: var(--space-3); background: var(--bg-2); box-shadow: inset 0 3px 0 var(--c); display: grid; gap: var(--space-1); align-content: start; }
.odd span { font-size: var(--fs-section); font-weight: 900; }
.odd small { font-size: var(--fs-tiny); color: var(--ink-3); }
.odd .more { margin-top: var(--space-1); }
.result { margin-top: var(--space-5); padding: var(--space-4); background: var(--bg-2); box-shadow: inset 4px 0 0 var(--c); display: grid; gap: var(--space-1); }
.result .gd { display: inline-block; width: 10px; height: 14px; background: var(--c); border-radius: 2px; }
@media (max-width: 720px) { .odds { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
