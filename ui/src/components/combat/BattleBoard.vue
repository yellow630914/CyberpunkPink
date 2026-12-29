<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { END_TURN } from '@engine/src'
import Hint from '../Hint.vue'
import LogLiveText from '../LogLiveText.vue'
import ActionRing from './ActionRing.vue'
import HoldButton from './HoldButton.vue'
import BattlePicks from './BattlePicks.vue'
import LiveBar from '../live/LiveBar.vue'
import LiveGo from '../live/LiveGo.vue'
import LiveLayer from '../live/LiveLayer.vue'
import Danmaku from './Danmaku.vue'
import DefeatPanel from './DefeatPanel.vue'
import SpoilsPanel from './SpoilsPanel.vue'
import DirectionField from '../scene/DirectionField.vue'
import NetSync from './NetSync.vue'
import NetTrace from './NetTrace.vue'
import NetAdmin from './NetAdmin.vue'
import MechPanel from './MechPanel.vue'
import { COMBAT_ICONS } from '../../data/combatIcons'
import { FLAG_NAMES, disabledReason, fallenText, outLabel, type CellUnit, type StatusChip } from '../../lib/battleView'
import { unitMarks, type UnitMark } from '../../lib/netView'
import { useBattle } from '../../lib/useBattle'
import { useUi } from '../../stores/ui'
import { hpBlur } from '../../lib/bodyView'
import { escortNote } from '../../lib/netEscort'

/**
 * 戰鬥的畫面本體（現實戰鬥 CombatScreen 與內海戰鬥 NetCombatScreen 共用一組，COMBAT_SYSTEM 第 10 節、dev/adr/0018 第十二節）：
 * 先攻條、雙方四格、行動圓環、目標與 picks 的流程、紀錄、回合按鈕、戰敗與戰利品的面板。畫面只編排：狀態、能不能做、為什麼不能、命中率、花幾點、誰先動，
 * 都讀引擎（useBattle 讀 store 的 battle、battleOptions、netBattle）；這裡不寫規則。
 * 是哪一種戰場看引擎給的戰場資料（battleMode().layer），不看網址：內海多出同步檔位、追蹤度條、管理行動三塊，卡片換成感載一條加 RAM 分格，遮蔽叫防火牆。
 */
const props = defineProps<{ from: string; fast?: boolean; enc?: string; fallback?: boolean }>()
const router = useRouter()
const ui = useUi()

/** 戰鬥結束時玩家寫的「想怎麼寫這一場」（原樣交給結算；引擎截到 200 字、AI 關著時回提醒） */
const direction = ref('')
const dm = ref<InstanceType<typeof Danmaku> | null>(null)
const bt = useBattle({ from: () => props.from, fast: () => !!props.fast, enc: () => props.enc, fallback: !!props.fallback })
bt.bindDanmaku((text, kind) => dm.value?.push(text, kind))
const {
  engine, hint, skillOpen, lines, proseOf, proseOn, settling, mobile, noKeys, layout, traceBump,
  battle, options, isNet, view, net, mech, auto, setAuto, myTurn, over, cur, ring, place, cellOf,
  iconOf, reasonOf, ringItems, systemActions, skillList, gears, trace, admin, inCommission,
  selId, selAction, flow, hit, unitHit, slotHit, fallenHit, tapFallen, stateOf, isFocused, chooseAction, activate, pickOption, cancel, submit, fire, shiftTo, shiftMech, runAction, chanceOf,
  resultName, retreat, lost, leave, settle, stage, retry, pct, fieldStyle, rankLabel, afterBattle,
} = bt

/** 帶潛開戰：誰帶誰潛、借來的構裝槽只在這一場（0ho②；引擎寫在這一場的 origin.ext.escort） */
const escort = computed(() => escortNote(engine.battle))

/**
 * 一張卡片上的標記（引擎給的：閃斷、被停用的構裝、破損、標記、檔位）；只有內海才有。
 * 藏起來的敵人也畫（0kw）：讀的是畫面看到的那一份——狀態已經被引擎篩成我方放的，檔位只有我方有（netBattle 只列我方），標記是我方打上去的；敵方的破損看得到的才寫
 */
function marksOf(u: CellUnit): UnitMark[] {
  if (!isNet.value) return []
  return unitMarks(u, battle.value?.units[u.id], net.value?.units.find((x) => x.unit === u.id), (id) => engine.contentName('construct', id))
}
/** 斷路標記的說明（引擎的規則：到第 until 輪結束前，這一格換不了位、補不進來） */
function cutLabel(until: number): string {
  return `斷路：${until > (battle.value?.round ?? 0) ? `到第 ${until} 回合結束` : '這一輪'}，站在這一格的人換不了位，後面的人也補不進來。`
}
/** 卡片上其餘的狀態小牌子（兩層以上寫「流血 ×2」、有次數的寫「剩 N 次」；M7-DD1、DD2）：已經畫成標記的不重複 */
function plainStatuses(u: CellUnit): StatusChip[] {
  const shown = new Set(marksOf(u).map((m) => m.key))
  // 標記已經畫成「標記 +N」（marksOf 的 mark），代幣來源 net_mark 的牌子不重複
  return u.statusChips.filter((c) => c.source !== 'net_mark' && (c.source !== 'status' || !shown.has(`st:${c.id}`)))
}
/**
 * 有雙形象的敵人（CYBERSPACE 8.7 節）：名牌與立繪的鍵讀引擎的 unitFormView（對它鎖定的目標是 A 還是擲到的那一個；沒鎖定照主角）。
 * 對它鎖定的目標是哪一個形象由引擎算（BattleUnit.lock 與 lockedTarget，store 的 unitForm 內部讀）；沒鎖定照主角。名字與外觀由引擎給，畫面不判斷性別。
 */
/** 生命值要模糊顯示的單位（引擎的衍生數值 hp_blur；痛覺編輯器生效中）：只有分段、沒有數字 */
const blurHp = (id: string): boolean => engine.body.painBlind(id)
const formOf = (id: string) => (engine.inBattle ? engine.curtain.unitForm(id) : null)
const nameOf = (u: { id: string; name: string; side: string }): string => (u.side === 'foe' ? formOf(u.id)?.current.name ?? u.name : u.name)
/** 選了行動之後戰場底下那一條（行動名、提示、取消）：手機版面與沒有鍵盤的畫面才有，桌機用 Esc */
const selBar = computed(() => (mobile.value || noKeys) && !!selAction.value)
/** 直播開著（引擎的 liveView）：頂列出現、重新開始灰掉 */
const liveOn = computed(() => engine.live.view().on)
const noBattle = computed(() => !engine.inBattle && !engine.pendingDefeat && !afterBattle.spoils.value)
// 戰鬥、戰敗事件進行到一半讀檔（快速讀檔、讀檔）：讀回來的局面沒有這一場了，不停在「現在沒有進行中的戰鬥」要多按一次回去，直接回去（0jn）。
// 只在「剛才還有戰鬥或戰敗」變成沒有時回去；自己打開這一頁看到的說明照舊。
watch(noBattle, (now, before) => { if (now && before === false) leave() })
</script>

<template>
  <div :ref="(el) => { bt.wrap.value = el as HTMLElement | null }" class="bt-wrap" :data-layer="isNet ? 'net' : 'meat'">
    <section v-if="!engine.hasCharacter" class="panel cut bt-end" data-nochar>
      <h3>還沒有角色</h3>
      <p>戰鬥要有隊伍：先開新局、把主角建好。</p>
      <div class="bt-btns"><button type="button" class="btn pri" @click="router.push('/newgame')">去建角</button></div>
    </section>

    <DefeatPanel v-else-if="!engine.inBattle && engine.pendingDefeat" :note="hint" @leave="leave" @retry="retry" @stage="stage" />

    <SpoilsPanel v-else-if="!engine.inBattle && afterBattle.spoils.value" :spoils="afterBattle.spoils.value" :place="engine.battlePlace()" @leave="leave" />

    <section v-else-if="noBattle" class="panel cut bt-end" data-nobattle>
      <h3>沒有戰鬥</h3>
      <p>戰鬥由系統開：{{ props.fallback ? '從地點、委託或街上遇到的事走進來。' : '潛入子網遇上敵人，或接了網內的委託，才會開打。' }}</p>
      <div class="bt-btns"><button type="button" class="btn pri" data-back @click="leave">回去</button></div>
    </section>

    <template v-else-if="battle && options && view">
      <section class="panel cut bt-top">
        <span class="ttl">{{ isNet ? `INNER SEA // ${place}` : place }}</span>
        <span class="tag hot" data-round>第 {{ view.round }} 回合</span>
        <NetTrace v-if="trace" :bar="trace" :bump="traceBump" />
        <span class="grow" />
        <span v-if="view.field.dark" class="tag warn" data-field="dark">黑暗<Hint>全場迴避 +2；有夜視的單位攻擊時不受影響。</Hint></span>
        <template v-for="n in view.nodes" :key="n.id">
          <button v-if="hit(`n:${n.id}`)" type="button" class="tag tgt" :class="stateOf(hit(`n:${n.id}`))" :title="hit(`n:${n.id}`)?.reason || undefined" :data-node="n.id" @click="activate(hit(`n:${n.id}`))">{{ n.name }}・{{ n.used ? '用過了' : n.taken ? '拿下了' : '沒拿下' }}</button>
          <span v-else class="tag" :class="{ hot: n.taken && !n.used }" :data-node="n.id">{{ n.name }}・{{ n.used ? '用過了' : n.taken ? '拿下了' : '沒拿下' }}</span>
        </template>
        <LiveGo v-if="!isNet" />
        <button v-if="!over" type="button" class="btn sm" :class="{ pri: auto }" :aria-pressed="auto" data-auto @click="setAuto(!auto)">{{ auto ? '停止自動' : '自動戰鬥' }}</button>
        <HoldButton class="sm" :reason="engine.judgeWhy ?? engine.live.retryBlock()" data-restart @fire="retry()" @hint="(t) => ui.toast(t)">重新開始</HoldButton>
        <Hint v-if="isNet" title="內海戰鬥">內海戰鬥的版面和現實戰鬥相同，但卡片上只有感載一條，遮蔽換成防火牆。攻擊要花 RAM；同步檔位每回合換一次，越深檢定越高、受到的感載也越重。餘韻在內海裡是加成。感載在內海不會自己消退（基礎值是 0），只有技能、甲板的散熱、休息點與腳本能把它降下來。追蹤度隨回合往上，超過刻度時對方會增援，被定位就會被強制斷線。過載的人會閃斷：RAM 斷掉，要到狀態結束才回復。長按拔線會讓這個人登出；人在沉溺的區域時，要先過一次意志檢定，沒過就留在戰鬥裡。全隊都拔線就是撤退。<span class="by-key">鍵盤：1～9 按圓環的格，Tab 換目標、Enter 確定、Esc 取消，空白鍵結束回合。</span></Hint>
        <Hint v-else title="現實戰鬥">雙方各一排四格，面對面；格子底下是那一格的遮蔽。卡片上紅色是生命、粉色是感載，圓點是餘韻（疊滿之後再過載就會倒下）。<span class="by-key">鍵盤：1～9 按圓環的格，Tab 換目標、Enter 確定、Esc 取消，空白鍵結束回合。</span>脫離與投降要長按。手機上敵人在上排、我方在下排，兩排的第 1 格都在左邊。</Hint>
        <LiveBar v-if="liveOn" class="bt-live" style="flex-basis: 100%" />
        <div class="bt-order" aria-label="先攻條" style="flex-basis: 100%">
          <span v-for="o in view.order" :key="o.id" class="bt-chip" :class="{ e: o.side === 'foe', now: o.now, gone: !!o.out, pinned: o.out === 'pinned' }" :title="o.out ? outLabel(o.out) : undefined" :data-out="o.out || undefined" :data-delayed="o.delayed ? '1' : undefined">{{ nameOf(o) }}<small v-if="o.out === 'pinned' || o.out === 'jacked_out'">　{{ outLabel(o.out) }}</small><small v-if="o.delayed" class="dly" title="這一輪他延後行動，排在最後。" data-delayed-mark>　延後中</small></span>
        </div>
      </section>

      <section class="panel cut bt-fieldp">
        <Danmaku ref="dm" band />
        <div class="bt-field" :class="mobile ? 'm' : 'd'" data-field-grid :data-layout="mobile ? 'mobile' : 'desktop'">
          <template v-for="p in layout" :key="p.side + p.slot">
            <template v-if="cellOf(p)">
              <div class="bt-slot" :style="fieldStyle(p)" :class="[stateOf(slotHit(cellOf(p)!)), { foc: isFocused(`s:${p.side}:${p.slot}`) }]"
                :role="slotHit(cellOf(p)!) ? 'button' : undefined" :tabindex="slotHit(cellOf(p)!) ? 0 : undefined" :data-slot="(p.side === 'ally' ? 'P' : 'E') + p.slot" :data-cell="p.side + p.slot"
                :title="slotHit(cellOf(p)!)?.reason || undefined"
                @click="activate(slotHit(cellOf(p)!))">
                <div class="bt-sh" :aria-label="`第 ${p.slot} 格，${cellOf(p)!.cover.name}`" data-cover>
                  <template v-if="cellOf(p)!.cover.level">
                    <svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[cellOf(p)!.cover.level === 2 ? 'cov' : 'half']" /></svg>
                    <span class="bt-bar" :class="{ half: cellOf(p)!.cover.level === 1 }"><i :style="{ width: pct(cellOf(p)!.cover.hp, cellOf(p)!.cover.max), background: 'var(--sink)' }" /></span>
                    <span v-if="cellOf(p)!.cover.soft" class="t-fine">{{ cellOf(p)!.cover.soft }}</span>
                    <template v-else>{{ cellOf(p)!.cover.hp }}</template>
                  </template>
                  <span v-else class="t-fine">{{ cellOf(p)!.cover.name }}</span>
                </div>
                <div v-if="cellOf(p)!.cut" class="bt-cut" data-cut :data-until="cellOf(p)!.cut!.until" role="img" :aria-label="cutLabel(cellOf(p)!.cut!.until)" :title="cutLabel(cellOf(p)!.cut!.until)">斷路<small>{{ cellOf(p)!.cut!.until > battle.round ? `到第 ${cellOf(p)!.cut!.until} 回合` : '這一輪' }}</small></div>
                <div v-for="c in cellOf(p)!.charges" :key="c.by" class="bt-charge" :class="{ e: c.bySide === 'foe', ready: c.ready }" data-charge :data-by="c.by" :title="`${c.byName}的主砲瞄著這一格：${c.ready ? '下一個他的回合就會開火' : '充能中，下一個他的回合才能開火'}。人換走了就落空。`">
                  <svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS.aim" /></svg>{{ c.byName }}的主砲<small>{{ c.ready ? '下回合開火' : '充能中' }}</small>
                </div>
                <div v-if="cellOf(p)!.unit" class="bt-u" :class="[{ e: p.side === 'foe', act: cellOf(p)!.unit!.id === options.current && !over }, stateOf(unitHit(cellOf(p)!)), { foc: isFocused(`u:${cellOf(p)!.unit!.id}`) }, { stealth: cellOf(p)!.unit!.stealth }]"
                  :data-stealth="cellOf(p)!.unit!.stealth ? '1' : undefined" :role="unitHit(cellOf(p)!) ? 'button' : undefined" :tabindex="unitHit(cellOf(p)!) ? 0 : undefined"
                  :data-unit="cellOf(p)!.unit!.id" :data-form="formOf(cellOf(p)!.unit!.id)?.current.form" :title="formOf(cellOf(p)!.unit!.id)?.current.look" :data-hidden="cellOf(p)!.unit!.hidden ? '1' : undefined" :aria-label="cellOf(p)!.unit!.hidden ? `${nameOf(cellOf(p)!.unit!)}，細節看不到，只看得出大概`: `${nameOf(cellOf(p)!.unit!)}，${cellOf(p)!.unit!.hull ? `機體${cellOf(p)!.unit!.hull!.name}耐久 ${cellOf(p)!.unit!.hull!.hp.now}／${cellOf(p)!.unit!.hull!.hp.max}，` : ''}${cellOf(p)!.unit!.hp ? (blurHp(cellOf(p)!.unit!.id) ? '生命（模糊），' : `生命 ${cellOf(p)!.unit!.hp!.now}，`) : ''}感載 ${cellOf(p)!.unit!.load?.now ?? '無'}`"
                  @click.stop="activate(unitHit(cellOf(p)!))"
                  @keydown.enter.stop.prevent="activate(unitHit(cellOf(p)!))">
                  <div class="bt-nm"><b data-nameplate>{{ nameOf(cellOf(p)!.unit!) }}</b><small><span v-if="chanceOf(unitHit(cellOf(p)!))" class="hc" data-chance>{{ chanceOf(unitHit(cellOf(p)!)) }}</span> {{ rankLabel(p.side, cellOf(p)!.unit!.rank) }}</small></div>
                  <div v-if="cellOf(p)!.unit!.hull" class="bt-hull" :class="[cellOf(p)!.unit!.hull!.track, { stalled: cellOf(p)!.unit!.hull!.stalled, open: cellOf(p)!.unit!.hull!.open }]" data-row="hull" :data-track="cellOf(p)!.unit!.hull!.track">
                    <div class="bt-row"><svg class="bt-i" viewBox="0 0 512 512" aria-label="機體"><path :d="COMBAT_ICONS[cellOf(p)!.unit!.hull!.track === 'load' ? 'body' : 'mech']" /></svg><b class="hn" data-hull-name>{{ cellOf(p)!.unit!.hull!.name }}</b><span class="bt-bar"><i data-hull-bar :style="{ width: pct(cellOf(p)!.unit!.hull!.hp.now, cellOf(p)!.unit!.hull!.hp.max), background: cellOf(p)!.unit!.hull!.track === 'load' ? 'var(--load)' : 'var(--ep)' }" /></span><span v-if="!cellOf(p)!.unit!.hidden" class="num" data-hull-hp>{{ cellOf(p)!.unit!.hull!.hp.now }}／{{ cellOf(p)!.unit!.hull!.hp.max }}</span></div>
                    <div v-if="!cellOf(p)!.unit!.hidden" class="bt-st hs"><span data-hull-armor title="啟動期間加在護甲上的值（停機、開艙時不算）">護甲 +{{ cellOf(p)!.unit!.hull!.armor }}</span><span data-hull-backlash title="機體受到的傷害有多少比例變成機師的感載">回灌 {{ cellOf(p)!.unit!.hull!.backlashPct }}%</span><span v-if="cellOf(p)!.unit!.hull!.turns !== undefined" data-hull-turns title="還剩幾個自己的回合">剩 {{ cellOf(p)!.unit!.hull!.turns }} 回合</span><span v-if="cellOf(p)!.unit!.hull!.stalled" class="m-warn" data-hull-stalled title="機師過載：護甲加值不算、行動點加值不給、不能用武器攻擊">停機</span><span v-if="cellOf(p)!.unit!.hull!.open" class="m-bad" data-hull-open title="艙蓋被撬開：傷害直接打在機師身上">開艙</span></div>
                    <div class="bt-st hs"><span v-for="w in cellOf(p)!.unit!.hull!.weapons" :key="w.id" :class="{ off: w.off }" :data-hull-weapon="w.id" :data-off="w.off ? 'true' : undefined" :title="w.off ? `${w.name}被打掉了，不能開火` : w.name">{{ w.name }}</span></div>
                  </div>
                  <div v-if="cellOf(p)!.unit!.hp" class="bt-row" style="color: var(--hp)" data-row="hp"><svg class="bt-i" viewBox="0 0 512 512" aria-label="生命"><path :d="COMBAT_ICONS.hp" /></svg><template v-if="cellOf(p)!.unit!.hidden"><span class="bt-bar" data-bar-only title="只看得出大概"><i :style="{ width: pct(cellOf(p)!.unit!.hp!.now, cellOf(p)!.unit!.hp!.max), background: 'var(--hp)' }" /></span></template><template v-else-if="blurHp(cellOf(p)!.unit!.id)"><span class="bt-blur" data-hp-blur role="img" aria-label="生命值（模糊）" title="生命值：痛覺編輯器讓你只感覺得到大概"><i v-for="n in hpBlur(cellOf(p)!.unit!.hp!.now, cellOf(p)!.unit!.hp!.max).segments" :key="n" :class="{ on: n <= hpBlur(cellOf(p)!.unit!.hp!.now, cellOf(p)!.unit!.hp!.max).filled }" /></span></template><template v-else><span class="bt-bar"><i :style="{ width: pct(cellOf(p)!.unit!.hp!.now, cellOf(p)!.unit!.hp!.max), background: 'var(--hp)' }" /></span><span class="num">{{ cellOf(p)!.unit!.hp!.now }}</span></template></div>
                  <div v-if="cellOf(p)!.unit!.load" class="bt-row" style="color: var(--load)" data-row="load"><svg class="bt-i" viewBox="0 0 512 512" aria-label="感載"><path :d="COMBAT_ICONS.load" /></svg><span class="bt-bar"><i :style="{ width: pct(cellOf(p)!.unit!.load!.now, cellOf(p)!.unit!.load!.max), background: 'var(--load)' }" /></span><span v-if="!cellOf(p)!.unit!.hidden" class="num">{{ cellOf(p)!.unit!.load!.now }}</span></div>
                  <div class="bt-row" :title="isNet ? '餘韻層數（每層檢定加成；疊滿之後再過載就斷線）' : '餘韻層數（疊滿之後再過載就倒下）'"><span class="bt-pips l"><i v-for="n in cellOf(p)!.unit!.layersMax" :key="n" :class="{ f: n <= cellOf(p)!.unit!.layers }" /></span></div>
                  <div class="bt-row" style="color: var(--ap)"><svg class="bt-i" viewBox="0 0 512 512" aria-label="行動點"><path :d="COMBAT_ICONS.ap" /></svg><span class="bt-pips"><i v-for="n in cellOf(p)!.unit!.ap.max" :key="n" :class="{ f: n <= cellOf(p)!.unit!.ap.now }" /></span></div>
                  <div v-if="cellOf(p)!.unit!.ram" class="bt-row" style="color: var(--ram)" data-row="ram" :title="`RAM ${cellOf(p)!.unit!.ram!.now}／${cellOf(p)!.unit!.ram!.max}`"><svg class="bt-i" viewBox="0 0 512 512" aria-label="RAM"><path :d="COMBAT_ICONS.ram" /></svg><span v-if="cellOf(p)!.unit!.ram!.max <= 12" class="bt-pips r"><i v-for="n in cellOf(p)!.unit!.ram!.max" :key="n" :class="{ f: n <= cellOf(p)!.unit!.ram!.now }" /></span><span v-else class="mono">{{ cellOf(p)!.unit!.ram!.now }}/{{ cellOf(p)!.unit!.ram!.max }}</span></div>
                  <div class="bt-row wpn">{{ cellOf(p)!.unit!.weapon }}<template v-if="cellOf(p)!.unit!.mag"><span v-if="cellOf(p)!.unit!.mag!.max <= 12" class="bt-pips m"><i v-for="n in cellOf(p)!.unit!.mag!.max" :key="n" :class="{ f: n <= cellOf(p)!.unit!.mag!.now }" /></span><span v-else class="mono">{{ cellOf(p)!.unit!.mag!.now }}/{{ cellOf(p)!.unit!.mag!.max }}</span></template></div>
                  <div class="bt-st"><span v-for="m in marksOf(cellOf(p)!.unit!)" :key="m.key" :class="`m-${m.tone}`" :title="m.title" :data-mark="m.key">{{ m.text }}</span><span v-for="t in plainStatuses(cellOf(p)!.unit!)" :key="`${t.source}:${t.id}`" class="tk" :class="[`k-${t.kind}`, { dot: t.dot, flipped: t.flipped }]" :title="t.title || undefined" :data-status="t.id" :data-token-source="t.source" :data-kind="t.kind" :data-dot="t.dot ? '1' : undefined" :data-flipped="t.flipped ? '1' : undefined" :data-flip-to="t.flipTo ?? undefined" :data-stacks="t.stacks" :data-charges="t.charges ?? undefined" :data-flags="t.flags.length ? t.flags.join(' ') : undefined"><svg v-for="f in t.flags" :key="f" class="bt-i fg" viewBox="0 0 512 512" fill-rule="evenodd" role="img" :aria-label="FLAG_NAMES[f] ?? f" :data-flag="f"><path :d="COMBAT_ICONS[f]" /></svg>{{ t.text }}<small v-if="t.flipped && !t.name.startsWith('反')" class="flp" data-flip-mark>反</small><small v-if="t.sub" class="sub" data-token-sub>・{{ t.sub }}</small></span></div>
                </div>
                <div v-else-if="!cellOf(p)!.fallen.length" class="bt-down">空格</div>
                <!-- 倒下的隊友：變暗的卡片留在原地，不佔格；有人站上來就縮成卡片底下的一條。點了不搶焦點，不然接著用 Tab 換目標、Enter 確定會變成點它 -->
                <button v-for="f in cellOf(p)!.fallen" :key="`x:${f.id}`" type="button" class="bt-out" :class="[stateOf(fallenHit(f)), { slim: !!cellOf(p)!.unit, foc: isFocused(`u:${f.id}`) }]" :data-fallen="f.id" :data-out="f.out" :tabindex="fallenHit(f) ? 0 : -1"
                  :title="fallenHit(f)?.reason || fallenText(f, blurHp(f.id))" :aria-label="fallenText(f, blurHp(f.id))" @mousedown.prevent @click.stop="tapFallen(cellOf(p)!, f)">
                  <span class="bt-nm"><b>{{ f.name }}</b><small>{{ outLabel(f.out) }}</small></span>
                  <template v-if="!cellOf(p)!.unit">
                    <span v-if="f.hp && !blurHp(f.id)" class="bt-row" style="color: var(--hp)"><svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS.hp" /></svg><span class="bt-bar"><i :style="{ width: pct(f.hp.now, f.hp.max), background: 'var(--hp)' }" /></span><span class="num">{{ f.hp.now }}</span></span>
                    <span v-if="f.load" class="bt-row" style="color: var(--load)"><svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS.load" /></svg><span class="bt-bar"><i :style="{ width: pct(f.load.now, f.load.max), background: 'var(--load)' }" /></span><span class="num">{{ f.load.now }}</span></span>
                  </template>
                </button>
                <template v-for="o in cellOf(p)!.overlays" :key="o.id">
                  <component :is="hit(`o:${o.id}`) ? 'button' : 'div'" class="bt-drone" :class="[stateOf(hit(`o:${o.id}`)), { foc: isFocused(`o:${o.id}`) }]" :data-drone="o.kind" :title="hit(`o:${o.id}`)?.reason || (o.hidden ? `${o.name}：耐久只看得出大概；永遠暴露` : `${o.name}：耐久 ${o.hp.now}／${o.hp.max}；永遠暴露`)" :data-hidden="o.hidden ? '1' : undefined"
                    @click.stop="activate(hit(`o:${o.id}`))">
                    <b>{{ o.name }}</b><span class="bt-bar"><i :style="{ width: pct(o.hp.now, o.hp.max), background: 'var(--ram)' }" /></span><template v-if="!o.hidden">{{ o.hp.now }}</template>
                  </component>
                </template>
              </div>
            </template>
          </template>
          <div class="bt-mid" :style="mobile ? { gridColumn: '1 / -1', gridRow: '2' } : { gridColumn: '5', gridRow: '1' }">近身</div>
        </div>
        <div v-if="!mobile" class="bt-dir" aria-hidden="true"><span class="p">◀ 後排　我方　前排 ▶</span><span class="e">◀ 前排　敵方　後排 ▶</span></div>
        <!-- 選了行動：疊在戰場底下那條空白上，不推動版面 -->
        <div v-if="selBar" class="bt-selbar" data-selbar>
          <BattlePicks v-if="mobile && flow?.picks.length" :picks="flow.picks" @pick="pickOption" />
          <div class="row"><p><b>{{ selAction!.name }}</b>　{{ hint }}</p><button type="button" class="btn" data-cancel @click="cancel">取消</button></div>
        </div>
      </section>

      <section v-if="over" class="panel cut bt-end" :class="{ lose: lost }" :data-end="retreat ? 'retreat' : isNet ? 'net' : 'real'">
        <h3>{{ resultName }}</h3>
        <p data-end-text>{{ battle.result?.text }}</p>
        <DirectionField v-if="!retreat" v-model="direction" :live="engine.scene.route() !== 'pure'" label="想怎麼寫這一場（選填）" hint="寫給 AI 的寫法指令：照它寫這一場的經過與文風。它不會改變戰鬥的結果與任何數字。" />
        <div class="bt-btns">
          <button type="button" class="btn pri" :class="{ 'is-unavailable': !!engine.judgeWhy || settling }" :aria-disabled="engine.judgeWhy || settling ? 'true' : undefined" :title="engine.judgeWhy ?? undefined" data-settle @click="!settling && settle(direction)">{{ retreat ? '回去' : '結算' }}</button>
        </div>
        <div class="bt-hint" aria-live="polite">{{ hint }}</div>
      </section>

      <div class="bt-lower">
        <section class="panel cut bt-actp" :data-phase="myTurn ? 'player' : over ? 'over' : 'enemy'">
          <ActionRing :items="ringItems" :selected="selId" :off="!myTurn" :skill-open="skillOpen" ram-label @act="chooseAction" @skill="skillOpen = !skillOpen" />
          <div class="bt-side">
            <div v-if="cur" class="bt-who"><span class="k">現在</span><b>{{ cur.side === 'foe' ? '敵・' : '' }}{{ nameOf(cur) }}</b><span class="t-fine">第 {{ cur.slot }} 格</span><span v-if="myTurn" class="t-fine" data-ap>行動點 {{ cur.ap.now }}／{{ cur.ap.max }}<template v-if="cur.pools.ram">・RAM {{ cur.pools.ram.now }}／{{ cur.pools.ram.max }}</template><small class="mono" data-ap-regen title="每個回合開始回的行動點；上限另外算。">行動點每回合回 {{ cur.ap.regen }}</small></span></div>
            <div v-if="view.distances.length" class="t-fine" data-distances>距離：{{ view.distances.map((d) => `${d.name} ${d.distance}`).join('・') }}</div>
            <NetSync v-if="gears && !auto" :panel="gears" @shift="shiftTo" />
            <MechPanel v-if="mech" :panel="mech" :icon="iconOf" @act="(id) => { const a = options?.actions.find((x) => x.id === id); if (a) runAction(a) }" @shift="shiftMech" />
            <NetAdmin v-if="admin && !auto" :panel="admin" :selected="selId" @pick="chooseAction" />
            <div v-if="ring || (mobile && auto)" class="bt-btns">
              <!-- 手機：上面那一顆在操作圓環、看紀錄時捲出畫面，這裡再放一顆 -->
              <button v-if="mobile && !over" type="button" class="btn" :class="{ pri: auto }" :aria-pressed="auto" data-auto-row @click="setAuto(!auto)">{{ auto ? '停止自動' : '自動戰鬥' }}</button>
              <template v-for="a in systemActions" :key="a.id">
                <HoldButton v-if="a.hold" :reason="auto ? '自動戰鬥中，先停下來。' : !myTurn ? '現在不是你的回合。' : reasonOf(a)" :desc="a.desc" :data-action="a.id" @fire="fire(a)" @hint="(t) => (hint = t)"><svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[iconOf(a)]" /></svg>{{ a.name }}<small v-if="a.cost.ap">{{ a.cost.ap }}</small></HoldButton>
                <button v-else type="button" class="btn" :class="{ pri: a.id === END_TURN, 'is-unavailable': !myTurn || !a.ok || !!engine.judgeWhy }" :aria-disabled="!myTurn || !a.ok || engine.judgeWhy ? 'true' : undefined" :title="engine.judgeWhy ?? undefined" :data-action="a.id"
                  @click="a.id === END_TURN ? (myTurn && (a.ok ? submit({ action: a.id }) : (hint = reasonOf(a) ?? ''))) : runAction(a)"><svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[iconOf(a)]" /></svg>{{ a.name }}<kbd v-if="a.id === END_TURN">Space</kbd></button>
              </template>
            </div>
            <p v-if="isNet && escort" class="t-fine" data-escort-note>{{ escort }}</p>
            <p v-if="isNet && inCommission" class="t-fine why" data-commission-note>這一場在委託副本裡：全員拔線會回到進副本之前。</p>
            <div class="bt-hint" aria-live="polite" data-hint>{{ myTurn ? hint || `輪到 ${cur?.name ?? ''}。選一個行動。` : over ? '' : hint || `${cur?.name ?? '敵人'}的回合……` }}</div>
            <BattlePicks v-if="selAction && flow?.picks.length && !mobile" :picks="flow.picks" @pick="pickOption" />
            <div v-if="skillOpen" class="bt-skl" data-skills>
              <b>技能清單・{{ cur?.name }}</b>
              <div v-if="!skillList.length" class="t-fine">{{ cur?.name }}沒有可以在戰鬥裡用的主動技能。</div>
              <button v-for="{ a, admin: adm, cd } in skillList" :key="a.id" type="button" class="bt-sk" :class="{ on: selId === a.id, 'is-unavailable': !a.ok }" :title="disabledReason(a) ?? a.desc" :data-skill="a.id" @click="chooseAction(a.id)">
                <svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[iconOf(a)]" /></svg><b>{{ a.name }}</b><small class="mono">{{ a.cost.ap }} 點<template v-if="a.cost.ram">・RAM {{ a.cost.ram }}</template></small><small v-if="adm" class="mono adm" data-skill-admin>管理行動 {{ adm }} 次</small><small v-if="cd" class="mono cd" :title="cd.title" data-skill-cd>{{ cd.text }}</small><span class="t-fine sd">{{ a.desc }}</span><span v-if="!a.ok" class="t-fine sd no">{{ disabledReason(a) }}</span>
              </button>
            </div>
          </div>
        </section>
        <section class="panel cut bt-logp">
          <p class="h">戰鬥紀錄</p>
          <div class="bt-log" aria-live="polite" data-log><template v-for="(l, i) in lines.slice().reverse()" :key="lines.length - i"><template v-if="l.prose"><p v-if="proseOf(l.prose) && !engine.liveOf(l.prose)?.text" class="bt-prose" data-round-prose data-no-convert>{{ proseOf(l.prose) }}</p><LogLiveText v-if="proseOn" :report-id="l.prose" show-text live-only class="bt-prose" data-round-live data-no-convert /></template><p v-else :class="l.c" :data-beat-icon="l.i" :data-beat-kind="l.k" :data-turn-start="l.ts" :data-guard-from="l.gd?.from" :data-guard-to="l.gd?.to"><b v-if="l.k" class="bt-tb" data-beat-label>{{ l.kn }}</b><svg v-if="l.i" class="bt-i bt-li" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[l.i]" /></svg>{{ l.t }}</p></template></div>
        </section>
      </div>
      <LiveLayer />
    </template>
  </div>
</template>

<style scoped>
/* 倒下的隊友（v0.1.8 G5）：變暗、去色的一張卡；能點的目標（拉回來）亮回來。slim 是那一格又站了人：只留名字與「倒下」一條 */
.bt-out { flex: 1; display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; padding: var(--space-3); border: 0; background: var(--bg-2); color: var(--ink-2); font: inherit; text-align: left; cursor: pointer; opacity: .55; filter: grayscale(1); box-shadow: inset 0 0 0 2px var(--line-2); }
.bt-out .bt-nm small { color: var(--ink); font-weight: 800; }
.bt-out.slim { flex: none; padding: var(--space-1) var(--space-3); }
.bt-out.slim .bt-nm b { font-size: var(--fs-fine); }
.bt-out.tg { opacity: 1; filter: none; box-shadow: inset 0 0 0 3px var(--ok); }
.bt-out.tg-no { box-shadow: inset 0 0 0 2px var(--ink-3); cursor: help; }
.bt-out.foc { box-shadow: inset 0 0 0 3px var(--ok), 0 0 0 3px var(--a); }
.bt-blur { display: flex; gap: var(--space-2); flex: 1; min-width: 0; }
.bt-blur i { flex: 1; height: 8px; background: var(--bg-3); border-radius: 3px; filter: blur(1.5px); }
.bt-blur i.on { background: var(--hp); }
.bt-chip.gone { opacity: .45; text-decoration: line-through; }
.bt-chip.pinned { opacity: .8; color: var(--warn); box-shadow: inset 0 0 0 2px var(--warn); }
.bt-chip small { font-weight: 700; }
.bt-chip .dly { color: var(--warn); }
.bt-sk .cd { color: var(--warn); }
.bt-field.d { grid-template-columns: repeat(4, minmax(0, 1fr)) 26px repeat(4, minmax(0, 1fr)); }
.bt-field.m { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: auto auto auto; }
/* 目標：能選的是綠框，選不了的（有原因）是灰框 */
.bt-slot.tg-no, .bt-u.tg-no, .bt-drone.tg-no, .tag.tg-no { box-shadow: inset 0 0 0 2px var(--ink-3); opacity: .75; cursor: help; }
.bt-slot.tg-no .bt-u.tg-no { box-shadow: inset 0 0 0 2px var(--ink-3); }
button.bt-drone { border: 0; color: inherit; font: inherit; cursor: pointer; text-align: left; }
button.tag.tgt { border: 0; cursor: pointer; font: inherit; }
button.tag.tg { box-shadow: inset 0 0 0 3px var(--ok); }
.bt-btns .btn .bt-i, .bt-sk .bt-i { display: inline-block; vertical-align: -3px; margin-right: var(--space-2); }
.bt-sk .bt-i { width: 18px; height: 18px; }
[data-ap-regen] { margin-left: var(--space-2); color: var(--ink-3); }
.bt-sk .no { color: var(--hp); white-space: pre-line; }
.bt-sk .adm { color: var(--ram); }
.bt-hint { white-space: pre-line; }
/* 機體條（M6-ui-mech）：機甲吃生命類的傷害，條用機甲的顏色；內海的構裝體吃感載，條照感載的顏色 */
.bt-hull { display: grid; gap: var(--space-1); padding: var(--space-2); background: var(--bg-term); border-radius: 6px; box-shadow: inset 2px 0 0 var(--ep); }
.bt-hull.load { box-shadow: inset 2px 0 0 var(--load); }
.bt-hull .hn { font-size: var(--fs-fine); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 7em; }
.bt-hull .hs { min-height: 0; }
.bt-hull.stalled { opacity: .85; }
.bt-st span.tk.k-buff { color: var(--ok); }
.bt-st span.tk.k-debuff, .bt-st span.tk.k-wound { color: var(--hp); }
.bt-st span.tk.k-control { color: var(--warn); }
.bt-st span.tk.k-mark { color: var(--ram); }
.bt-st span.tk.dot { box-shadow: inset 0 -2px 0 currentColor; }
.bt-st span.tk.flipped { font-style: italic; box-shadow: inset 0 0 0 1px currentColor; }
.bt-st span.tk .fg { width: 1em; height: 1em; vertical-align: -0.12em; margin-right: var(--space-1); fill: currentColor; }
.bt-st span.tk .flp { font-weight: 900; margin-left: var(--space-1); }
.bt-u.stealth { opacity: .55; }
.bt-st span.tk .sub { font-weight: 400; color: var(--ink-3); }
.bt-st span.off { text-decoration: line-through; color: var(--ink-3); }
.bt-st span.m-warn { color: var(--warn); box-shadow: inset 0 0 0 1px var(--warn); }
.bt-st span.m-bad { color: var(--hp); box-shadow: inset 0 0 0 1px var(--hp); }
/* 主砲瞄的格：標在格子上，敵方充能是紅、我方是綠；到開火之前一直在 */
.bt-cut { display: flex; align-items: center; justify-content: center; gap: var(--space-2); font: 800 var(--fs-fine) var(--mono); color: var(--warn); padding: var(--space-1) var(--space-2); box-shadow: inset 0 0 0 2px var(--warn); border-radius: 4px; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--warn) 14%, var(--bg-term)) 0 6px, var(--bg-term) 6px 12px); }
.bt-cut small { font-weight: 700; }
.bt-charge { display: flex; align-items: center; gap: var(--space-2); font: 800 var(--fs-fine) var(--mono); color: var(--ok); padding: var(--space-1) var(--space-2); box-shadow: inset 0 0 0 2px var(--ok); border-radius: 4px; background: color-mix(in srgb, var(--ok) 12%, var(--bg-term)); }
.bt-charge.e { color: var(--hp); box-shadow: inset 0 0 0 2px var(--hp); background: color-mix(in srgb, var(--hp) 12%, var(--bg-term)); }
.bt-charge.ready { --fx-pulse-min: .6; animation: fx-pulse 1.2s ease-in-out infinite; }
.bt-charge small { font-weight: 700; }
.bt-li { display: inline-block; vertical-align: -2px; margin-right: var(--space-2); width: 13px; height: 13px; }
.why { margin: 0; color: var(--warn); }
.bt-st span.m-bad { color: var(--hp); box-shadow: inset 0 0 0 1px var(--hp); }
.bt-st span.m-warn { color: var(--warn); }
.bt-st span.m-info { color: var(--ram); }
.bt-end .story { white-space: pre-line; line-height: var(--lh-prose); max-width: 70ch; }
.bt-end .happen ul { margin: var(--space-2) 0 0; padding-left: 1.4em; display: grid; gap: var(--space-2); }
@media (--bp-battle-phone) {
  .bt-chip { font-size: var(--fs-fine); padding: var(--space-1) var(--space-3); }
  .bt-top { gap: var(--space-2) var(--space-3); }
  .bt-field.m .bt-row .num { display: inline; font-size: var(--fs-tiny); min-width: 0; }
  .bt-field.m .bt-nm b { font-size: var(--fs-xs); }
  .bt-out { padding: var(--space-2); gap: var(--space-1); }
  .bt-out.slim { padding: var(--space-1) var(--space-2); }
  .bt-out.slim .bt-nm { flex-flow: row wrap; gap: 0 var(--space-2); }
  .bt-lower .bt-btns .btn { min-height: 40px; }
}
</style>
