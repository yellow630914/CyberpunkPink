<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { moneyKind } from '../lib/lifeView'

/**
 * 感官擂台（LEWD_SYSTEM 第 6 節；EVENTS 4.7；M7-deferred-entry）：站在帶 arena 的設施上，右欄「這裡」的「感官擂台」打開這一頁。
 * 兩個人接上同一條線，比誰先過載；擂台發一把神經武器，先過載的輸，可以押自己那一場。
 * 只編排：對手的報價（賠率、贏了拿多少、雙方的感載上限）、押的上限、這一場行不行與原因、戰績全是引擎的（features/arena 的 arenaView、enterDraft）。
 * 對手是引擎列的「今天的對手」（arena_foe 內容照存檔的種子與第幾天抽，讀檔重來一樣；arenaView 不給 foes 就是它）；報名開打之後 App 換到現實戰鬥畫面。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
const opt = computed(() => e.arena.options())
const grades = computed(() => opt.value?.grades ?? [])
const grade = ref<number | null>(null)
const stake = ref(0)
/** 場次的級別：玩家沒選就不送（引擎取最接近這一區等級的） */
const gradeNow = computed(() => (grade.value !== null && grades.value.includes(grade.value) ? grade.value : undefined))
const view = computed(() => e.arena.view({ stake: Number.isFinite(stake.value) ? stake.value : 0, ...(gradeNow.value !== undefined ? { grade: gradeNow.value } : {}) }))
const rows = computed(() => (view.value?.rows ?? []).map((r) => ({ ...r, name: r.today?.name ?? r.quote?.foe.name ?? r.foe })))
/** 報名費從哪裡付：引擎報價的 pay（先帳戶，不夠才現金）；還沒有報價寫帳戶 */
const feeKind = computed(() => moneyKind(rows.value.find(r => r.quote?.pay)?.quote?.pay ?? 'cred'))
const weaponName = computed(() => (opt.value ? e.contentName('weapon_class', opt.value.rules.weapon.class) ?? opt.value.rules.weapon.class : ''))
const cash = computed(() => e.money.cash)
/** 比誰先過載（感官擂台，預設）還是打到一方全員退場（化身對化身）；規則是引擎的，這裡只換說法 */
const isKo = computed(() => opt.value?.rule === 'ko')
const isNet = computed(() => opt.value?.mode === 'net')
const title = computed(() => opt.value?.name ?? '感官擂台')
const ruleText = computed(() => (isKo.value ? '打到一方全員退場為止' : '比誰先過載'))
const venueText = computed(() => (isNet.value ? '網內（化身）' : '現實'))
/** 這一場抽到的場地（每個對手的報價帶同一張；沒有是空場） */
const field = computed(() => rows.value.find(r => r.quote?.field)?.quote?.field ?? null)
const ladder = computed(() => opt.value?.ladder ?? null)
const rankLabel = computed(() => (ladder.value ? ladder.value.name ?? '還沒有名次' : ''))
/** 押多少的快捷：不押、一百、五百、這裡一場最多押的（引擎的 stake_max）；押得起押不起由引擎的原因說 */
const presets = computed(() => {
  const list = [0, 100, 500]
  const max = opt.value?.stake_max
  if (max !== null && max !== undefined && !list.includes(max)) list.push(max)
  return list
})
watch(grades, (g) => { if (grade.value !== null && !g.includes(grade.value)) grade.value = null })
function setStake(raw: string): void { const n = Math.floor(Number(raw)); stake.value = Number.isFinite(n) && n > 0 ? n : 0 }
function enter(foe: string): void {
  const why = e.arena.enter({ foe, stake: Number.isFinite(stake.value) ? stake.value : 0, ...(gradeNow.value !== undefined ? { grade: gradeNow.value } : {}) })
  if (why) { ui.toast(why, 'warn'); return }
  // 報名成功：引擎開了一場現實戰鬥，關掉這個視窗，App 自己換到戰鬥畫面
  ui.close()
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" :title="title" :sub="opt?.name ? undefined : '這裡不是擂台'" size="lg">
    <template #header>
      <Hint v-if="isKo" :title="title">化身對化身：雙方都用自己的裝備，打到一方全員退場就分出勝負，不看過載。輸了不會倒下，沒有戰敗的後果。可以押自己那一場：贏了拿押金乘上賠率，輸了押金就沒了。有排名的擂台，贏的場數越多名次越高，每週一依名次發獎金。</Hint>
      <Hint v-else :title="title">兩個人接上同一條線，比誰先過載。擂台會發一把只有神經傷害的武器，雙方都不帶自己的裝備；先過載的輸，輸了也不會倒下（沒有戰敗的後果，但餘韻會留著）。可以押自己那一場：贏了拿押金乘上賠率，輸了押金就沒了。賠率看雙方的感載上限，對手比你高越多，賠率越高。</Hint>
    </template>

    <div v-if="!opt || opt.name === null" class="empty-note" data-arena-none>這裡不是感官擂台。</div>
    <template v-else>
      <section class="panel cut pad rules" data-arena-rules>
        <div class="stats">
          <div><span class="k">戰績</span><b class="mono" data-record>{{ opt.wins }} 勝 {{ opt.losses }} 敗</b></div>
          <div><span class="k">比法</span><b data-rule>{{ ruleText }}・{{ venueText }}</b></div>
          <div v-if="!isKo"><span class="k">你的感載上限</span><b class="mono" data-cap>{{ opt.cap ?? '沒有橋' }}</b></div>
          <div v-if="!isKo"><span class="k">擂台發的武器</span><b data-weapon>{{ weaponName }}・{{ opt.rules.weapon.dice }} 顆骰</b></div>
          <div><span class="k">報名費</span><b class="mono" data-fee><template v-if="opt.fee > 0"><MoneyTag :kind="feeKind" :amount="opt.fee" /></template><template v-else>免費</template></b></div>
          <div data-field><span class="k">這一場的場地</span><b data-field-name>{{ field ? field.name : '空場' }}</b><small v-if="field" class="k" data-field-text>{{ field.text }}</small></div>
          <div v-if="opt.stake_max !== null"><span class="k">一場最多押</span><b class="mono" data-stake-max><MoneyTag kind="cash" :amount="opt.stake_max" /></b></div>
        </div>
        <ul v-if="opt.blocks.length" class="why-list" data-arena-blocks>
          <li v-for="b in opt.blocks" :key="b" class="why">{{ b }}</li>
        </ul>
      </section>

      <section v-if="ladder" class="panel cut pad ladder" data-arena-ladder>
        <p class="h">排名賽<Hint title="排名賽">在這座擂台贏的場數越多，名次越高（輸了不扣）。每週一早上依你的名次發獎金，同一週只發一次。</Hint></p>
        <div class="stats">
          <div><span class="k">現在的名次</span><b data-rank-name>{{ rankLabel }}</b></div>
          <div><span class="k">這裡的勝場</span><b class="mono" data-rank-wins>{{ ladder.wins }} 勝</b></div>
          <div><span class="k">下一名</span><b data-rank-next><template v-if="ladder.next">{{ ladder.next.name }}，還差 {{ ladder.next.need }} 場</template><template v-else>已經是最高名次</template></b></div>
          <div><span class="k">每週一的獎金</span><b class="mono" data-rank-prize><template v-if="ladder.prize > 0"><MoneyTag kind="cash" :amount="ladder.prize" /></template><template v-else>沒有</template></b></div>
        </div>
        <ol class="ranks" data-rank-table>
          <li v-for="(r, i) in ladder.ranks" :key="r.name" :class="{ cur: i + 1 === ladder.rank }" data-rank-row :data-rank-cur="i + 1 === ladder.rank ? '1' : undefined">
            <span>{{ r.name }}</span><span class="k">{{ r.wins }} 勝起</span><span class="mono"><template v-if="r.prize > 0"><MoneyTag kind="cash" :amount="r.prize" /></template><template v-else>—</template></span>
          </li>
        </ol>
      </section>

      <section class="panel cut pad ctl" data-arena-ctl>
        <div class="ctl-row">
          <span class="h2">場次的級別</span>
          <div class="seg" role="group" aria-label="場次的級別">
            <button type="button" class="btn sm" :class="{ pri: gradeNow === undefined }" data-grade="auto" @click="grade = null">照這一區</button>
            <button v-for="g in grades" :key="g" type="button" class="btn sm" :class="{ pri: gradeNow === g }" :data-grade="g" @click="grade = g">第 {{ g }} 級</button>
          </div>
        </div>
        <div class="ctl-row">
          <label class="h2" for="arena-stake">押多少</label>
          <input id="arena-stake" class="inp stake" type="number" inputmode="numeric" min="0" step="50" :value="stake" data-stake @input="setStake(($event.target as HTMLInputElement).value)">
          <div class="seg">
            <button v-for="p in presets" :key="p" type="button" class="btn sm" :data-stake-preset="p" @click="stake = p">{{ p === 0 ? '不押' : p }}</button>
          </div>
          <span class="k">身上現金 <MoneyTag kind="cash" :amount="cash" /></span>
        </div>
      </section>

      <section class="panel cut pad foes" data-arena-foes>
        <p class="h">對手<Hint title="對手">今天的對手每天換一批（依存檔的種子決定，讀檔重來也一樣）。賠率、贏了能拿多少，以及能不能報名，都由遊戲計算。</Hint></p>
        <div class="grid2">
          <article v-for="r in rows" :key="r.foe" class="foe cut-sm" :class="{ 'is-unavailable': r.block }" data-foe :data-foe-id="r.foe">
            <header><span class="fn"><b>{{ r.name }}</b><small v-if="r.today?.text" class="k" data-foe-text>{{ r.today.text }}</small></span><span v-if="r.quote" class="tag" data-foe-grade>第 {{ r.quote.grade }} 級</span></header>
            <dl v-if="r.quote" class="nums">
              <div v-if="!isKo"><dt>他的感載上限</dt><dd class="mono" data-foe-cap>{{ r.quote.theirs.cap }}</dd></div>
              <div><dt>賠率</dt><dd class="mono" data-foe-odds>×{{ r.quote.odds }}</dd></div>
              <div><dt>贏了拿到</dt><dd class="mono" data-foe-payout><template v-if="stake > 0"><MoneyTag kind="cash" :amount="r.quote.payout" /></template><template v-else>—</template></dd></div>
            </dl>
            <p v-else class="why" data-foe-why>{{ r.block }}</p>
            <ReasonButton data-sfx="confirm" pri :reason="r.block" :data-enter="r.foe" @go="enter(r.foe)">報名開打</ReasonButton>
          </article>
        </div>
        <div v-if="!rows.length" class="empty-note">今天沒有對手。</div>
      </section>
    </template>
  </Dialog>
</template>

<style scoped>
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: var(--space-4); }
.stats > div { display: grid; gap: var(--space-1); }
.why-list { margin: var(--space-3) 0 0; padding: 0; list-style: none; display: grid; gap: var(--space-2); }
.why { margin: 0; color: var(--warn); font-size: var(--fs-sm); }
.ladder { display: grid; gap: var(--space-3); }
.ranks { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--space-1); }
.ranks li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-4); padding: var(--space-2) var(--space-3); box-shadow: inset 0 0 0 1px var(--line); font-size: var(--fs-sm); }
.ranks li.cur { box-shadow: inset 0 0 0 2px var(--accent, var(--ink)); font-weight: 800; }
.ctl { display: grid; gap: var(--space-4); }
.ctl-row { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; }
.h2 { font-weight: 800; font-size: var(--fs-sm); min-width: 6em; }
.seg { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 500 var(--fs-body) var(--mono); min-width: 0; }
.stake { width: 8em; }
.foe { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); }
.fn { display: grid; gap: var(--space-1); min-width: 0; }
.foe header { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; }
.nums { margin: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.nums > div { display: grid; gap: var(--space-1); }
.nums dt { color: var(--ink-3); font-size: var(--fs-fine); }
.nums dd { margin: 0; font-size: var(--fs-body); }
@media (max-width: 720px) {
  .nums { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .h2 { min-width: 0; }
}
</style>
