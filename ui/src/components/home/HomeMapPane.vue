<script setup lang="ts">
import { computed } from 'vue'
import GridMap from '../GridMap.vue'
import Hint from '../Hint.vue'
import Tabs from '../Tabs.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import type { useHomeBoard } from '../../lib/useHomeBoard'
import type { Point } from '../../data/types'

/**
 * 家園的地圖區（0az；UI.md 12 節）：主畫面左欄，取代街區圖。走路與擺設兩個模式、格子地圖、擺設的工具列。
 * 全部狀態與動作來自 `useHomeBoard`（lib）；放不放得下、能不能做與原因都是引擎的，這裡只編排。
 */
defineProps<{ b: ReturnType<typeof useHomeBoard>; /** 指路要標的那一格（大門；lib/wayView） */ way?: Point | null }>()
const e = useEngine()
const ui = useUi()
/** 還沒出過門（0hy）：開場白停在「門外有人」之類的地方，玩家不知道下一步是出門；人在家裡、從來沒有出門的報告，就在地圖上寫一句。出過門之後不再出現 */
const neverWent = computed(() => !e.state.reports.some((r) => r.action === 'home.exit'))
</script>

<template>
  <div class="homepane" data-home-map>
    <div class="mh">
      <Tabs :model-value="b.mode" :tabs="[{ id: 'walk', label: '走路', disabled: !b.inside }, { id: 'build', label: '擺設' }]" @update:model-value="b.switchMode" @blocked="ui.toast('你不在家裡面，先回家才能走動。', 'warn')" />
      <span v-if="b.sizeText" class="k" data-map-size>{{ b.sizeText }}</span>
      <button v-if="!b.inside" type="button" class="btn sm" data-home-close @click="b.closeBrowse">回街上</button>
      <Hint title="家園地圖">走路：點地板，你會照最短的路走過去；走到大門或家具旁邊時，右欄「這裡」會列出能做的事（黃框、帶 E 的是預設選項，按 E 就會做，大門是出門）。住戶與訪客會自己走動。擺設：點家具選取，可以轉向（R）、移動、收起；從右欄「家具」分頁擺新的，預覽綠色是放得下、紅色是放不下並寫出原因。鍵盤：方向鍵或 WASD 走一格（擺設時是移動游標），E 互動或放下；不必先點地圖。擺設只能在家裡。日誌與行動列照常顯示在旁邊，在家裡也能開直播、休息、自由行動；擺設時工具列只留「地圖」與「更多」，沒有背包，家具都在右欄「家具」分頁。</Hint>
    </div>
    <template v-if="!b.layout || !b.sheet">
      <div class="empty-note" data-no-layout>{{ b.cur ? `${b.cur.name}的這一級還沒有畫好地圖。` : '你現在沒有住處。' }}</div>
      <div v-if="b.cur" class="nomap" data-nomap-actions>
        <ReasonButton sm :reason="e.rest.sleepBlock()" data-nomap-sleep @go="b.sleepInBed">睡覺</ReasonButton>
        <button type="button" class="btn sm" data-nomap-tidy @click="b.tidy">整理家具</button>
      </div>
    </template>
    <GridMap v-else :w="b.sheet.w" :h="b.sheet.h" :cell="b.cellView" :objects="b.objects" :tokens="b.tokens" :areas="b.areas" :way="way" :max-cell="62" label="家園的格子地圖"
      @cell="b.onCell" @object="b.onObject" @hover="(p) => (b.hover = p)" @step="b.onStep" @enter="b.onEnter" />
    <p v-if="b.inside && neverWent" class="t-fine out-hint" data-out-hint>想出門的時候：走到大門那一格，按 E（或點右欄「這裡」的「出門」）。</p>
    <div v-if="!b.inside && b.layout" class="outside" data-outside>
      <span>你不在家裡面，只能擺設。走到住處的設施上，「這裡」會列出「回家」。</span>
      <ReasonButton sm :reason="e.home.enterBlock()" data-enter @go="b.enterHome">回家</ReasonButton>
    </div>
    <div v-if="b.mode === 'build'" class="buildbar" data-buildbar>
      <template v-if="b.placing">
        <span class="tag hot">擺放：{{ b.placing.name }}</span>
        <button type="button" class="btn sm" data-rotate @click="b.rotate">轉向（R）</button>
        <button type="button" class="btn sm" @click="b.placing = null; b.lastReason = null">取消</button>
        <span v-if="b.ghostReason || b.lastReason" class="blocking" data-ghost-reason>{{ b.ghostReason || b.lastReason }}</span>
      </template>
      <template v-else-if="b.selFurn">
        <span class="tag hot">{{ b.selFurn.name }}</span>
        <button type="button" class="btn sm" data-rotate @click="b.rotate">轉向（R）</button>
        <button type="button" class="btn sm" data-move @click="b.startMove">移動</button>
        <ReasonButton sm :reason="e.home.pickUpBlock(b.selFurn.uid)" data-pick-up @go="b.putAway">收起</ReasonButton>
        <span v-if="b.lastReason" class="blocking">{{ b.lastReason }}</span>
      </template>
      <span v-else class="k">點一件家具選取，或從右欄「家具」分頁擺一件新的。</span>
    </div>
  </div>
</template>

<style scoped>
.mh { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); flex-wrap: wrap; }
.mh .k { margin-left: auto; }
.buildbar { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); min-height: 34px; }
.out-hint { margin: var(--space-3) 0 0; color: var(--ink-2); }
.outside { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); font-size: var(--fs-fine); color: var(--ink-3); }
.nomap { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
</style>
