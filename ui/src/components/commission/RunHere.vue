<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import PartyRow from '../PartyRow.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { linkKind, linkWhere, lockedNear, netFalloutLine, ratingPartRows, repForecastText } from '../../lib/commissionView'
import { outcomeTitle } from '../../lib/opinionView'

/**
 * 副本模式的「這裡」（右欄，UI 7.4.2 節）：腳下這一格能做的事（★ 上那一顆寫「★ <目標>」）、身邊鎖著的門（每種開法的成功率、會加的警戒、不能用的原因）、
 * 監視器（迴圈）、看得到的守衛卡（站崗或巡邏、下一步往哪、有沒有看到你、打倒了沒；「先動手」）、拿到的連動、小隊（副本模式只放這一處，左欄在副本模式不放；0h8）、輔助面的人。
 * 規則全是引擎的（explore 的 doorView／guardView、commission 的 goal／checkBlock）；這裡只列、只呼叫。成功率與原因逐字照引擎給的。
 */
const e = useEngine()
const ui = useUi()
const v = computed(() => e.commission.view())
const grid = computed(() => e.world.grid())
const uses = computed(() => grid.value?.here.uses ?? [])
const goal = computed(() => e.commission.goal())
/** ★ 那一顆只在站到目標那一格上才列（r55：人在入口，「腳下」卻列著灰色的「★ 機械」）；版面沒有 ★ 的場景哪裡都能開，照列 */
const goalHere = computed(() => !!goal.value && (goal.value.here === true || (goal.value.kind === 'scene' && goal.value.at === null)))
const doors = computed(() => lockedNear(grid.value).map(at => e.commission.door(at)).filter((d): d is NonNullable<typeof d> => !!d))
const master = computed(() => e.commission.master())
const cameras = computed(() => (grid.value ? e.commission.cameras() : []))
const guards = computed(() => e.commission.guards())
/** 遭遇框（「要先動手嗎」之類）開著：選項都在框裡，守衛卡不再放第二顆灰掉的「先動手」（0lc-D） */
const contactOpen = computed(() => !!e.commission.contact())
// ---- 現在做完的話（RunTab 搬來）：預估評價與每一項加減、歷練點、路線留下的後果、街頭信譽的預告；數字全是引擎的 close、repGainOf ----
const job = computed(() => (v.value ? e.fixer.jobs().find(j => j.commission.id === v.value!.id) ?? null : null))
const ratingParts = computed(() => (v.value ? ratingPartRows(v.value.close.parts) : []))
const factionName = (id: string): string => e.contentName('faction', id) ?? id
const netFallout = computed(() => (v.value ? netFalloutLine(v.value.close.fallout, factionName) : null))
/** 每一場輿論戰的結果（第幾階段、輸贏、你與對手的分數，與那一段給的連動） */
const opResults = computed(() => (v.value?.opinion ?? []).map(o => ({ ...o, links: v.value!.links.filter(l => l.from === o.stage && l.face === 'opinion').map(l => l.name) })))

async function act(f: () => Promise<{ status: string; reason?: string }>) {
  const r = await f()
  if (r.status === 'refused' || r.status === 'busy') ui.toast(r.reason ?? '現在做不了。', 'warn')
  else if (r.status !== 'applied') ui.toast('這一步沒有做完，停在半路了：看日誌上的任務鏈，可以重試或照規則判。', 'warn')
}
/** 開法按鈕：撬鎖、破門、駭開走 unlock；用憑證與接管是引擎自動放行或站到面板上做（只列說明） */
const doable = (how: string): how is 'pick' | 'break' | 'hack' => how === 'pick' || how === 'break' || how === 'hack'
const pct = (c: number | null): string => (c === null ? '' : `約 ${Math.round(c * 100)}%`)
</script>

<template>
  <div v-if="v" class="rhere" data-run-here>
    <section class="panel cut pad">
      <p class="h">腳下<Hint>走到標記上，就會列出能做的事，按了才會做。★ 是這一段的目標。</Hint></p>
      <div v-if="grid?.here.marker" class="t-fine" data-here-marker>{{ grid.here.marker.name }}</div>
      <div class="list">
        <ReasonButton v-for="u in uses" :key="u.id" :reason="u.block" :data-use="u.id" @go="act(() => e.commission.use(u.id))">{{ u.name }}</ReasonButton>
        <ReasonButton v-if="goalHere && goal?.kind === 'check'" :reason="e.commission.checkBlock()" data-check @go="act(() => e.commission.check())">★ {{ goal.button ?? goal.text }}<small class="t-fine" data-check-note>（擲骰；沒過警戒會上升，可以再試）</small></ReasonButton>
        <ReasonButton v-if="goalHere && goal?.kind === 'scene'" :reason="e.commission.sceneBlock()" data-scene @go="act(() => e.commission.scene())">★ {{ goal.button ?? goal.text }}</ReasonButton>
        <ReasonButton v-if="goalHere && goal?.kind === 'scene' && goal.alt" :reason="e.commission.checkBlock()" data-scene-alt @go="act(() => e.commission.check())">★ {{ goal.alt }}<small class="t-fine">（擲骰；沒過警戒會上升，可以再試）</small></ReasonButton>
        <span v-if="!uses.length && !(goalHere && (goal?.kind === 'check' || goal?.kind === 'scene'))" class="empty-note">這一格沒有可以做的事。</span>
      </div>
    </section>

    <section v-if="doors.length" class="panel cut pad" data-run-doors>
      <p class="h">身邊上鎖的門<Hint>撬鎖、破門（只有強攻）、駭開，都要擲骰；成功率與失敗時增加的警戒會顯示出來。有憑證或接管了那一區，門會直接放行。</Hint></p>
      <p v-if="master" class="t-fine" data-hacker>快駭由{{ master.name }}出手。</p>
      <div v-for="d in doors" :key="d.at.join(',')" class="door" data-door>
        <b>{{ d.name }}<template v-if="!d.locked">・{{ d.opened ?? '開著' }}</template></b>
        <template v-if="d.locked">
          <div v-for="w in d.ways" :key="w.how" class="way">
            <template v-if="doable(w.how)">
              <ReasonButton sm :reason="w.block" :data-unlock="w.how" @go="act(() => e.commission.unlock(d.at, w.how as 'pick' | 'break' | 'hack'))">{{ w.label }}</ReasonButton>
              <small class="t-fine">{{ pct(w.chance) }}<template v-if="w.alert">・警戒 +{{ w.alert }}</template></small>
            </template>
            <small v-else class="t-fine" :data-way="w.how">{{ w.label }}：{{ w.block ?? '可以用' }}<template v-if="w.where">（{{ w.where }}）</template></small>
          </div>
        </template>
      </div>
    </section>

    <section v-if="cameras.length" class="panel cut pad" data-run-cameras>
      <p class="h">看得到的監視器<Hint>會快駭的人站在它拍得到的那一區，可以把它駭成迴圈，這一區就不會再拍到你。失敗的話你會被拍到。</Hint></p>
      <div v-for="c in cameras" :key="c.id" class="door" data-camera :data-camera-id="c.id">
        <span class="t-fine">{{ c.name }}<template v-if="c.zoneName">・{{ c.zoneName }}</template></span>
        <span v-if="c.looped" class="tag" data-camera-looped>已迴圈</span>
        <span v-if="c.controlled" class="tag" data-camera-controlled>已接管</span>
        <ReasonButton sm :reason="c.block" data-loop @go="act(() => e.commission.loop(c.id))">迴圈</ReasonButton>
        <span v-if="c.block" class="t-fine why" data-loop-why>{{ c.block }}</span>
      </div>
    </section>

    <section v-if="guards.length" class="panel cut pad" data-run-guards>
      <p class="h">看得到的守衛</p>
      <div v-for="g in guards" :key="g.id" class="guard" :class="{ beaten: g.beaten }" data-guard-card :data-group="g.id">
        <b>{{ g.name }}<span v-if="g.beaten" class="tag">打倒了</span><span v-else-if="g.slipped" class="tag">繞過了</span></b>
        <small v-if="g.why" class="t-fine">{{ g.why }}</small>
        <div v-for="m in g.members" :key="m.post" class="mem" data-guard-member :data-post="m.post">
          <span>{{ m.patrol ? '巡邏' : '站崗' }}<template v-if="m.count > 1">×{{ m.count }}</template><template v-if="m.gone">・倒下了</template><template v-else-if="m.patrol && m.nextZone">・往{{ m.nextZone }}走</template></span>
          <span v-if="!m.gone && m.seesYou" class="tag warn-t" data-sees-you>看到你了</span>
          <ReasonButton v-if="!m.gone && !contactOpen" sm :reason="m.ask" data-ask-guard @go="act(() => e.commission.askGuard(m.post))">先動手</ReasonButton>
        </div>
      </div>
    </section>

    <section v-if="opResults.length" class="panel cut pad" data-op-results>
      <p class="h">輿論戰的結果</p>
      <p v-for="o in opResults" :key="o.stage" class="t-fine" data-op-result :data-outcome="o.outcome">第 {{ o.stage }} 階段・輿論：{{ outcomeTitle(o.outcome) }}（你 {{ o.you }} 對 {{ o.foe }}）<template v-if="o.links.length">・給了連動「{{ o.links.join('、') }}」</template></p>
    </section>

    <section class="panel cut pad" data-close-forecast>
      <p class="h">結算預估</p>
      <p class="t-fine" data-close-rating>預估評價 {{ v.close.rating }}，歷練點 {{ v.close.xp }}。</p>
      <ul v-if="ratingParts.length" class="t-fine parts" data-rating-parts><li v-for="r in ratingParts" :key="r.key" :data-part="r.key" :class="r.value < 0 ? 'minus' : 'plus'">{{ r.label }} {{ r.text }}</li></ul>
      <p v-if="netFallout" class="t-fine" data-net-fallout>路線的後果：{{ netFallout }}</p>
      <p v-if="job" class="t-fine" data-rep-forecast>街頭信譽（照預估的評價）：{{ repForecastText(e.fixer.repGain(job.commission, v.close.rating), e.fixer.repFailed()) }}。</p>
    </section>

    <section class="panel cut pad" data-links>
      <p class="h">拿到的連動</p>
      <div v-if="!v.links.length" class="empty-note">還沒有。</div>
      <div v-for="l in v.links" :key="l.id" class="link" :class="{ used: l.used }" data-link><span class="kc" :class="linkKind(l.type).tone">{{ linkKind(l.type).name }}</span><b>{{ l.name }}</b><small>{{ linkWhere(l) }}</small></div>
    </section>

    <section class="panel cut pad" data-run-party>
      <p class="h">小隊</p>
      <PartyRow v-for="m in e.partyRows()" :key="m.id" :m="m" />
    </section>

    <section class="panel cut pad">
      <p class="h">輔助面的人</p>
      <template v-for="a in v.aux" :key="a.face"><div v-for="p in a.people" :key="p.id" class="kv"><span>{{ p.name }}{{ p.borrowed ? '（借的）' : '' }}</span><b>{{ a.name }}・{{ a.resting ? '休息中' : a.rolls ? '待命' : '在那裡' }}</b></div></template>
      <div v-if="!v.aux.some(a => a.people.length)" class="empty-note">沒有派人。</div>
    </section>
  </div>
</template>

<style scoped>
.rhere { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; }
.rhere :deep(.btn) { white-space: normal; text-align: left; max-width: 100%; height: auto; }
.rhere > section { min-width: 0; }
.list { display: grid; gap: var(--space-2); margin-top: var(--space-2); }
.door { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-bottom: var(--space-3); }
.door > b { flex-basis: 100%; font-size: var(--fs-sm); }
.way { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; flex-basis: 100%; }
.why { flex-basis: 100%; color: var(--warn); }
.guard { display: grid; gap: var(--space-1); padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.guard.beaten { opacity: .55; }
.mem { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; font-size: var(--fs-sm); color: var(--ink-2); }
.parts { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--space-3); flex-wrap: wrap; font-weight: 800; }
.parts .plus { color: var(--ok); } .parts .minus { color: var(--warn); }
.link { display: grid; grid-template-columns: auto 1fr; gap: var(--space-1) var(--space-3); padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.link small { grid-column: 1 / -1; color: var(--ink-3); font-size: var(--fs-fine); }
.link.used { opacity: .55; }
.kc { font-size: var(--fs-fine); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 4px; color: var(--on-chip); background: var(--ap); }
.kc.mint { background: var(--ram); } .kc.violet { background: var(--ep); } .kc.gold { background: var(--ap); } .kc.warn { background: var(--warn); }
</style>
