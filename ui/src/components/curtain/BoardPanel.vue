<script setup lang="ts">
import { computed } from 'vue'
import type { BoardRowView } from '@engine/src/features/curtain'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import { useEngine } from '../../stores/engine'

/**
 * 檔期榜與月榜（CYBERSPACE 8.8 節「檔期榜」；dev/work/M5-curtain-board.md）：這一週到現在的打賞、上一週的名次與每一隊的數字（自己那一列標出來）、拿到的獎金、月榜的累計與還剩幾週。
 * 數字全部讀引擎的 boardView（別隊只有代號與一個數字）；名次、獎金、升席都是引擎週結時算好的，這裡只排版。沒有會員證（或停權）時整個分頁不顯示（引擎的 board.active）。
 */
const e = useEngine()
const b = computed(() => e.curtain.board())
const tierName = (id: string | null): string => (id ? e.curtain.member()?.tiers.find((t) => t.id === id)?.name ?? id : '')
const rowCls = (r: BoardRowView): Record<string, boolean> => ({ me: r.mine, top: r.top })
</script>

<template>
  <section v-if="b && b.active" class="bd" data-board>
    <div class="panel cut pad" data-board-week>
      <p class="h">這一週<Hint title="檔期榜">每週一早上結算上一週：把你這一週的總打賞，和別隊（館方模擬的，只有代號與數字）排名；前 {{ b.top }} 名各拿一份獎金（等於這個席次的破關獎金）。{{ tierName(b.tier) }}的一份是 <MoneyTag kind="cash" :amount="b.prize" />。這一週一場都沒上，就不上榜。</Hint></p>
      <div class="kv"><span>到現在的打賞</span><b data-week-tips><MoneyTag kind="cash" :amount="b.thisWeek.tips" /></b></div>
      <div class="kv"><span>上了幾場</span><b data-week-runs>{{ b.thisWeek.runs }} 場</b></div>
      <p v-if="b.thisWeek.runs === 0" class="note" data-week-empty>這一週還沒有上場，沒上場不上榜。</p>
    </div>

    <div class="panel cut pad" data-board-last>
      <p class="h">上一次的榜<template v-if="b.last">・第 {{ b.last.index }} 週（{{ tierName(b.last.tier) }}）</template></p>
      <template v-if="b.last">
        <div class="kv"><span>你的名次</span><b data-last-rank>第 {{ b.last.rank }} 名</b></div>
        <div class="kv"><span>獎金</span><b data-last-prize><template v-if="b.last.prize > 0"><MoneyTag kind="cash" :amount="b.last.prize" /></template><template v-else>沒有（前 {{ b.top }} 名才有）</template></b></div>
        <ol class="rows" data-last-rows>
          <li v-for="r in b.last.rows" :key="r.name" :class="rowCls(r)" :data-row="r.name" :data-mine="r.mine || undefined"><span class="rk mono">{{ r.rank }}</span><b>{{ r.name }}</b><span v-if="r.mine" class="tag hot">你</span><span class="grow" /><MoneyTag kind="cash" :amount="r.tips" /></li>
        </ol>
      </template>
      <p v-else class="note" data-last-empty>還沒有結過榜。</p>
    </div>

    <div class="panel cut pad" data-board-month>
      <p class="h">月榜<Hint title="月榜">每 {{ b.month.weeks }} 週為一段，把這幾週你與每一隊的打賞各自加總。一段結束時，如果你在前 {{ b.top }} 名，館方會把你請到下一個席次（不用面談）；已經是最高席次的，改拿一份獎金。</Hint></p>
      <div class="kv"><span>這一段的累計</span><b data-month-mine><MoneyTag kind="cash" :amount="b.month.mine" /></b></div>
      <div class="kv"><span>還有幾週結算</span><b data-month-left>{{ b.month.left }} 週<small v-if="b.month.from !== null">（從第 {{ b.month.from }} 週起算，一段 {{ b.month.weeks }} 週）</small></b></div>
      <div v-if="b.month.rank !== null" class="kv"><span>目前名次</span><b data-month-rank>第 {{ b.month.rank }} 名</b></div>
      <div class="kv"><span>在前 {{ b.top }} 名的話</span><b data-month-reward>{{ b.month.reward === 'promote' ? '升一個席次' : '拿一份獎金（已經是最高席次）' }}</b></div>
      <ol v-if="b.month.rows.length" class="rows" data-month-rows>
        <li v-for="r in b.month.rows" :key="r.name" :class="rowCls(r)" :data-row="r.name" :data-mine="r.mine || undefined"><span class="rk mono">{{ r.rank }}</span><b>{{ r.name }}</b><span v-if="r.mine" class="tag hot">你</span><span class="grow" /><MoneyTag kind="cash" :amount="r.tips" /></li>
      </ol>
      <p v-else class="note" data-month-empty>這一段還沒有累計。</p>
    </div>

    <div v-if="b.history.length" class="panel cut pad" data-board-history>
      <p class="h">最近幾週</p>
      <div v-for="h in b.history" :key="h.index" class="kv" data-history :data-week="h.index"><span>第 {{ h.index }} 週</span><b>第 {{ h.rank }} 名・打賞 <MoneyTag kind="cash" :amount="h.mine" /><template v-if="h.prize > 0">・獎金 <MoneyTag kind="cash" :amount="h.prize" /></template></b></div>
    </div>
  </section>
</template>

<style scoped>
.bd { display: grid; gap: var(--space-4); margin-top: var(--space-4); min-width: 0; }
.h { margin: 0 0 var(--space-2); display: flex; align-items: center; gap: var(--space-2); font-weight: 800; flex-wrap: wrap; }
.note { margin: var(--space-2) 0 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.rows { list-style: none; margin: var(--space-3) 0 0; padding: 0; display: grid; gap: var(--space-1); }
.rows li { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); min-width: 0; }
.rows li.top { box-shadow: inset 3px 0 0 var(--ap); }
.rows li.me { background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--a); }
.rows .rk { min-width: 1.5em; color: var(--ink-3); font-weight: 800; }
.rows .grow { flex: 1; }
</style>
