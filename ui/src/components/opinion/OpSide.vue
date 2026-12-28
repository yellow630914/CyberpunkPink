<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { isPhone } from '../../lib/breakpoints'
import { pips, signed, windPos } from '../../lib/opinionView'
import type { ActiveView } from '../../lib/opinionView'
import type { MoveView } from '@engine/src/features/opinion'

/**
 * 右欄（UI 6.1）：雙方的分數與這回合誰先手、你的聲量、風向的滑標、對手的聲量、每個坐著的人的編輯點、對手與它上一步、技能（先選誰出）、佔領與結束回合（可以勾「留幾點給反應」）。
 * 數字、花費、剩幾次、灰掉的原因都是引擎給的（opinionView 與 movesView）；花錢與人情的招在結算才扣，這裡寫「待扣」。
 */
const props = defineProps<{ v: ActiveView; live: boolean; reserve: string[]; capturing: boolean; mode: string | null; pending: string[]; actor: string | null }>()
const emit = defineEmits<{
  (e: 'move', m: MoveView): void; (e: 'capture'): void; (e: 'end'): void; (e: 'concede'): void; (e: 'settle'): void; (e: 'toggle-reserve', key: string): void; (e: 'actor', id: string): void
}>()
const e = useEngine()
const rules = computed(() => e.opinion.rules())
const nameOf = (id: string): string => e.fixer.actorName(id)
/** 這一招做什麼（技能的說明）：滑鼠停留、手指長按看；做不到的加上原因 */
const moveTip = (m: MoveView): string => [e.skills.abilities().find((a) => m.id.split(/[:@/]/).includes(a.id))?.text.replaceAll('**', ''), e.judgeWhy ?? (!props.live ? NOT_NOW.value : m.reason)].filter(Boolean).join('\n')
const seatMoves = computed(() => props.v.moves.filter((m) => props.actor === null || m.actor === props.actor))
const capReason = computed(() => (props.v.can_capture ? null : props.v.cells.find((c) => c.reason && c.owner !== 'you')?.reason ?? '現在沒有可以佔的格子。'))
const NOT_NOW_DEFAULT = '現在不是你可以動的時候。'
/** 不能動的原因：引擎有給（已分出勝負、等著回應）就用它的，沒有才是對手的回合（0jd） */
const NOT_NOW = computed(() => props.v.end_turn ?? NOT_NOW_DEFAULT)
/** 手機版：技能收進一個可以展開的區塊（UI 6.1 最後一條；沒有 matchMedia 的環境照桌機展開） */
const sheet = ref(!isPhone())
</script>

<template>
  <section class="side panel cut pad" data-side>
    <div class="score" data-score><span class="a" data-score-you>{{ v.score.you }}</span><small>你　對</small><span class="b" data-score-foe>{{ v.score.foe }}</span><small>對手</small><span class="tag" :class="{ warn: v.first === 'foe' }" :data-first="v.first">{{ v.first === 'you' ? '這回合你先手' : '這回合對手先手' }}</span></div>
    <div class="m"><span>你的聲量</span><div class="pp"><i v-for="n in pips(rules.voice_max)" :key="n" :class="{ f: n < v.voice.you }" /></div><b data-voice-you>{{ v.voice.you }}</b></div>
    <div class="m"><span>風向<Hint title="風向">風向雙方共用一條，正值偏向你：你的格子難被搶、對手的格子好搶；偏向你那一邊的一半，是你的顏色。</Hint></span><div class="wind" data-wind-bar><i :style="{ left: `${windPos(v.wind, rules.wind_max)}%` }" /></div><b data-wind>{{ signed(v.wind) }}</b></div>
    <div class="m"><span>對手聲量</span><div class="pp foe"><i v-for="n in pips(rules.voice_max)" :key="n" :class="{ f: n < v.voice.foe }" /></div><b data-voice-foe>{{ v.voice.foe }}</b></div>
    <div v-for="s in v.seats" :key="s.actor" class="m seat" :data-seat="s.actor"><span>{{ nameOf(s.actor) }}<Hint title="編輯點">這個人這回合還能花的編輯點，已包含義體與藥給的加成。</Hint></span><div class="pp ep"><i v-for="n in pips(s.ep_max)" :key="n" :class="{ f: n < s.ep }" /></div><b data-ep>{{ s.ep }}／{{ s.ep_max }}</b></div>
    <p v-if="v.ep_penalty" class="t-fine warn-t">下一回合編輯點 −{{ v.ep_penalty }}（對手的律師函）。</p>
    <p v-if="v.stunned" class="t-fine warn-t" data-stunned>編輯台被牽制：這一回合編輯點 0、不能佔領。</p>
    <p v-if="v.stun_next" class="t-fine warn-t" data-stun-next>編輯台被牽制：下一回合編輯點 0、不能佔領。</p>
    <p v-if="pending.length" class="pend" data-pending><b>待扣</b>（結算時才扣）：<span v-for="(l, i) in pending" :key="i" class="tag warn" data-pending-line>{{ l }}</span></p>

    <div class="foe" data-foe>
      <b data-foe-name>{{ v.foe.name }}</b><span class="tag warn" data-foe-strength>強度 {{ v.foe.strength }}</span><span class="tag" data-foe-pr>公關點 {{ v.foe.pr }}</span>
      <span v-if="v.foe.signature" class="tag hot" data-sig>招牌：{{ v.foe.signature.text }}</span>
      <span class="grow" />
      <Hint title="對手">單數回合你先手，雙數回合對手先手。對手每回合有一些公關點，照它的行動表發稿、否認、追擊、寄律師函、下架……；落後時會開價收買、找上門。強度越高，公關點越多。</Hint>
    </div>
    <p v-if="v.foe.line" class="line" data-foe-line>「{{ v.foe.line }}」<small class="t-fine">——{{ v.foe.name }}</small></p>
    <p v-if="v.foe.steps.length" class="t-fine" data-foe-steps>對手會做：<span v-for="(st, i) in v.foe.steps" :key="st.id" :data-foe-step="st.id">{{ i > 0 ? '、' : '' }}{{ st.label }}</span></p>
    <div v-if="v.foe.last.length" class="last" data-foe-last><small>上一步</small><span v-for="(l, i) in v.foe.last" :key="i">{{ l }}</span></div>

    <details class="sheet" :open="sheet" data-moves-sheet @toggle="sheet = ($event.target as HTMLDetailsElement).open"><summary class="h">技能（{{ v.moves.length }}）<Hint title="技能">不在牌庫裡、隨時能用的能力：要花編輯點（由一個人付），有每場或每回合的次數限制。花錢與人情的招，到結算時才扣。換姿態的招，每個人每回合一次、不花點。</Hint></summary>
    <div class="moves" data-moves>
      <div v-if="v.seats.length > 1" class="who" data-who><span class="t-fine">先選誰出</span><button v-for="s in v.seats" :key="s.actor" type="button" class="btn sm" :class="{ pri: actor === s.actor }" :data-who="s.actor" @click="emit('actor', s.actor)">{{ nameOf(s.actor) }}</button></div>
      <div v-if="!seatMoves.length" class="empty-note" data-no-moves>沒有可以用的招。</div>
      <ReasonButton v-for="m in seatMoves" :key="m.id" sm :pri="mode === `move:${m.id}`" :reason="!live ? NOT_NOW : m.reason" :title="moveTip(m)" :data-move="m.id" :data-can="m.can ? '1' : '0'" @go="emit('move', m)">
        {{ m.name }}<small class="cost">{{ m.cost }} 點</small><small v-if="m.limit" class="cost" data-move-left>剩 {{ m.limit.left }}／{{ m.limit.n }}（每{{ m.limit.per === 'war' ? '場' : '回合' }}）</small><small v-if="m.id.startsWith('stance:')" class="cost">姿態</small>
      </ReasonButton>
      <p v-if="v.moves_skipped.length" class="t-fine" data-skipped>有 {{ v.moves_skipped.length }} 招的資料有問題，略過了。</p>
    </div>
    </details>
    <ul v-if="v.passives.length" class="pas t-fine" data-passives>
      <li v-for="p in v.passives" :key="p.id" :data-passive="p.id"><b>{{ p.name }}</b><span v-if="p.need" data-passive-need>　需要：{{ p.need }}</span><span data-passive-out>　效果：{{ p.out }}</span></li>
    </ul>

    <div class="btns">
      <ReasonButton :pri="capturing" :reason="!live ? NOT_NOW : capReason" data-cap @go="emit('capture')">佔領<small class="cost">{{ v.captured }}／{{ v.captures }}<template v-if="v.extra_captures">＋{{ v.extra_captures }}</template></small></ReasonButton>
      <ReasonButton pri :reason="!live ? NOT_NOW : v.end_turn" data-endturn @go="emit('end')">結束回合<kbd>Space</kbd></ReasonButton>
      <ReasonButton sm :reason="!live ? NOT_NOW : v.concede" data-concede @go="emit('concede')">認輸</ReasonButton>
    </div>
    <div v-if="v.reserve.length" class="reserve" data-reserve>
      <small>結束回合時留幾點給反應<Hint title="反應">有些被動技能會在對手出手時自動反應，但要先從你這回合沒用完的編輯點裡預留。勾了就預留，沒用到也不會退還。</Hint></small>
      <label v-for="r in v.reserve" :key="r.key" class="rv" :class="{ 'is-unavailable': !r.can }" :data-reserve-key="r.key" :title="r.reason ?? undefined">
        <input type="checkbox" :checked="reserve.includes(r.key)" :disabled="!r.can" @change="emit('toggle-reserve', r.key)">
        {{ r.name }}（{{ r.cost }} 點）<small v-if="r.need" class="t-fine" data-reserve-need>需要：{{ r.need }}</small><small class="t-fine" data-reserve-out>效果：{{ r.out }}</small><small v-if="r.reason" class="warn-t">{{ r.reason }}</small>
      </label>
    </div>
    <div v-if="v.turn === 'ended'" class="settle" data-settle-row>
      <p class="t-fine">這場輿論戰分出勝負了。</p>
      <ReasonButton pri :reason="v.settle" data-settle @go="emit('settle')">結算</ReasonButton>
    </div>
  </section>
</template>

<style scoped>
.side { display: grid; gap: var(--space-3); align-content: start; }
.score { display: flex; gap: var(--space-3); font: 900 var(--fs-num) var(--mono); align-items: baseline; flex-wrap: wrap; }
.score small { font: 700 var(--fs-xs) var(--font); color: var(--ink-3); }
.score .tag { align-self: center; margin-left: auto; font-family: var(--font); }
.score .a { color: var(--a); } .score .b { color: var(--warn); }
.m { display: grid; grid-template-columns: 96px minmax(0, 1fr) 56px; gap: var(--space-3); align-items: center; font-size: var(--fs-xs); color: var(--ink-2); }
.m b { font-family: var(--mono); text-align: right; }
.pp { display: flex; gap: var(--space-1); flex-wrap: wrap; }
.pp i { flex: 1; height: 10px; min-width: 6px; background: var(--bg-term); box-shadow: inset 0 0 0 1px var(--line-2); max-width: 22px; }
.pp i.f { background: var(--a); box-shadow: none; }
.pp.foe i.f { background: var(--warn); }
.pp.ep i.f { background: var(--ep); }
.wind { height: 12px; background: linear-gradient(90deg, var(--warn), var(--bg-2) 50%, var(--a)); position: relative; }
.wind i { position: absolute; top: -4px; width: 4px; height: 20px; background: var(--ink); transform: translateX(-2px); transition: left var(--dur); }
.warn-t { color: var(--warn); }
.pend { margin: 0; display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); }
.line { margin: 0; padding: var(--space-2) var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.foe { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; padding-top: var(--space-2); border-top: 1px solid var(--line-2); }
.grow { flex: 1; }
.pas { margin: 0; padding-left: var(--space-5); display: grid; gap: var(--space-1); }
.last { display: grid; gap: var(--space-1); font-size: var(--fs-fine); color: var(--ink-2); }
.last small { color: var(--ink-3); }
.sheet > summary { cursor: pointer; list-style: none; margin-bottom: var(--space-2); }
.sheet > summary::-webkit-details-marker { display: none; }
.moves { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.moves .h, .moves .who, .moves .empty-note, .moves p { flex-basis: 100%; }
.who { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.cost { margin-left: var(--space-3); font: 800 var(--fs-tiny) var(--mono); opacity: .85; }
.btns { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
.reserve { display: grid; gap: var(--space-2); font-size: var(--fs-sm); }
.rv { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.settle { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.settle p { margin: 0; }
@media (--bp-phone) {
  /* 技能摺著時看得出能展開 */
  .sheet > summary { display: flex; align-items: center; gap: var(--space-2); min-height: 40px; padding: 0 var(--space-3); background: var(--bg-2); }
  .sheet > summary::after { content: '▾'; margin-left: auto; color: var(--ink-2); }
  .sheet[open] > summary::after { content: '▴'; }
  .m { grid-template-columns: 76px minmax(0, 1fr) 48px; }
}
</style>
