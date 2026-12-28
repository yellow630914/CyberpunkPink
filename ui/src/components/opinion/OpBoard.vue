<script setup lang="ts">
import OpEmblem from './OpEmblem.vue'
import Hint from '../Hint.vue'
import { CELL_NAME, ROW_LABEL, emblemOf } from '../../lib/opinionView'
import type { ActiveView } from '../../lib/opinionView'
import type { Cell } from '@engine/src/features/opinion'

/**
 * 棋盤（UI 6.1）：3 × 3，萬華鏡在正中央。每格寫名字、這一場的分數、是誰的、搶下來要多少聲量；可以佔的亮框；不能佔的原因在「?」；設防的一個小盾。
 * 全部讀引擎的 opinionView().cells：分數、擁有者、防守、能不能佔、原因都是引擎的，這裡只畫。點一格交給外面（佔領、或選設防的格子）。
 */
const props = defineProps<{ v: ActiveView; live: boolean; focus: number; pick: Cell[] | null }>()
const emit = defineEmits<{ (e: 'cell', id: Cell): void }>()
const ownerText = (o: 'you' | 'foe' | null): string => (o === 'you' ? '你的' : o === 'foe' ? '對手的' : '沒人的')
const lit = (id: Cell, can: boolean): boolean => props.live && (props.pick ? props.pick.includes(id) : can)
</script>

<template>
  <div class="board" role="grid" aria-label="棋盤" data-board>
    <template v-for="r in 3" :key="r">
      <div class="rl">{{ ROW_LABEL[r - 1] }}</div>
      <button
        v-for="c in v.cells.slice((r - 1) * 3, r * 3)" :key="c.id" type="button" class="cell"
        :class="{ me: c.owner === 'you', foe: c.owner === 'foe', tg: lit(c.id, c.can), foc: live && focus === v.cells.indexOf(c), locked: c.locked, target: c.target, off: !lit(c.id, c.can) && c.owner !== 'you' }"
        :data-cell="c.id" :data-owner="c.owner ?? 'none'" :data-can="c.can ? '1' : '0'" :data-guard="c.guarded ? '1' : undefined"
            :title="c.reason ?? undefined"
        :aria-label="`${c.name}，${c.score} 分，${ownerText(c.owner)}${c.need !== null ? `，要 ${c.need} 聲量` : ''}`"
        @click="emit('cell', c.id)"
      >
        <span class="top"><OpEmblem :id="emblemOf(c.id, c.owner, v.foe.faction)" :size="22" /><b>{{ CELL_NAME[c.id] }}</b></span>
        <span class="pt" :class="{ z: !c.score }" data-score>{{ c.score }}</span>
        <span class="ow" data-owner-text>{{ ownerText(c.owner) }}<template v-if="c.target">・指定的一格</template><template v-if="c.locked">・這回合不能佔</template></span>
        <span v-if="c.need !== null" class="df" data-need>要 {{ c.need }} 聲量</span>
        <span v-else class="df">你的格子<template v-if="c.guarded">・設防中</template></span>
        <span v-if="c.guarded" class="shield" data-shield title="設防：對手下一次動的時候搶不了">🛡</span>
        <span v-if="c.reason && c.owner !== 'you'" class="why" @click.stop><Hint title="不能佔的原因">{{ c.reason }}</Hint></span>
      </button>
    </template>
  </div>
</template>

<style scoped>
.board { display: grid; grid-template-columns: auto repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.rl { writing-mode: vertical-rl; font-size: var(--fs-fine); color: var(--ink-3); letter-spacing: 3px; display: flex; align-items: center; justify-content: center; }
.cell { background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); min-height: 104px; padding: var(--space-3); display: flex; flex-direction: column; gap: var(--space-1); position: relative; text-align: left; font: inherit; color: var(--ink); border: 0; cursor: default; min-width: 0; }
.top { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.top b { font-size: var(--fs-card); overflow-wrap: anywhere; }
.cell.me { box-shadow: inset 0 0 0 3px var(--a); background: color-mix(in srgb, var(--a) 14%, var(--bg-term)); }
.cell.foe { box-shadow: inset 0 0 0 3px var(--warn); background: color-mix(in srgb, var(--warn) 12%, var(--bg-term)); }
.cell.tg { box-shadow: inset 0 0 0 3px var(--ok); cursor: pointer; }
.cell.foc { outline: 3px solid var(--ap); outline-offset: 1px; }
.cell.locked { opacity: .65; }
.cell.target { border-top: 3px dotted var(--ap); }
.pt { position: absolute; right: 8px; top: 6px; font: 900 var(--fs-section) var(--mono); color: var(--ap); }
.pt.z { color: var(--ink-3); }
.ow, .df { font-size: var(--fs-fine); color: var(--ink-2); }
.shield { position: absolute; right: 6px; bottom: 6px; font-size: var(--fs-md); }
.why { position: absolute; left: 6px; bottom: 6px; }
@media (--bp-phone) {
  /* 手機：第一行只放圖標與分數，名字自己一行；「?」移到右下角，不壓「要 N 聲量」 */
  .cell { min-height: 88px; padding: var(--space-7) var(--space-2) var(--space-2); }
  .top > :not(b) { position: absolute; left: 6px; top: 5px; }
  .why { left: auto; right: 4px; bottom: 4px; }
  .top b { font-size: var(--fs-sm); }
  .pt { font-size: var(--fs-md); }
}
</style>
