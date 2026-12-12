<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import BattleBoard from '../components/combat/BattleBoard.vue'
import { useEngine } from '../stores/engine'
import '../styles/battle.css'

/**
 * 現實戰鬥（全頁，COMBAT_SYSTEM 第 10 節）：外殼。戰鬥的畫面本體是 components/combat/BattleBoard（和內海戰鬥共用一組），這裡只管標題與網址。
 * 規則都在引擎（dev/work/M1-ui-combat.md）；畫面不寫規則。
 * 從子網、地點、委託連過來：#/combat?enc=<遭遇的 id>&from=/site。?fast=1 讓敵人的回合不等（測試用）。
 */
const route = useRoute()
const engine = useEngine()
const from = computed(() => (typeof route.query.from === 'string' ? route.query.from : '/'))
const fast = computed(() => !!route.query.fast)
const enc = computed(() => (typeof route.query.enc === 'string' ? route.query.enc : undefined))
/** 戰鬥發生的地方（引擎給的）；沒有就空：標題只有一個「現實戰鬥」，不寫成「現實戰鬥：現實戰鬥」（0io） */
const place = computed(() => engine.battle?.origin.place ?? '')
const title = computed(() => (engine.inBattle ? (place.value && place.value !== '現實戰鬥' ? `現實戰鬥：${place.value}` : '現實戰鬥') : defeatNet.value ? '內海戰鬥' : '現實戰鬥'))
/** 待處理的戰敗一律走到這個網址（pendingView）；內海的戰敗不能寫「現實戰鬥」（0i8；batch5 N3）：看引擎的戰敗檢視有沒有 net */
const defeatNet = computed(() => !engine.inBattle && engine.defeatFlow.view()?.net === true)
</script>

<template>
  <div class="bt-screen">
    <StatusBar :back="!engine.pendingDefeat" :title="title" />
    <BattleBoard :from="from" :fast="fast" :enc="enc" fallback />
  </div>
</template>
