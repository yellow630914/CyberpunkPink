<script setup lang="ts">
import { useSettings } from '../../stores/settings'
import { useWorkshop } from '../../stores/workshop'

/** 紀錄與回報：任務鏈列的顯示方式與自動重試（和設定共用同一組值；自動重試寫進引擎的設定，所有任務一樣）。用量統計在「用量」分頁。 */
const s = useSettings().s
const ws = useWorkshop()
</script>

<template>
<div data-log-pane>
  <h3>紀錄與回報</h3>
  <div class="setrow"><span class="nm">任務鏈列</span><span class="segs"><button v-for="v in ['出錯時展開', '一直展開', '隱藏'] as const" :key="v" type="button" :class="{ on: s.chainRow === v }" @click="s.chainRow = v">{{ v }}</button></span><span class="df">設定裡也有</span></div>
  <div class="setrow"><span class="nm">自動重試（全部）</span><span class="segs"><button v-for="n in [0, 1, 2, 3]" :key="n" type="button" :class="{ on: s.retries === n }" @click="s.retries = n">{{ n }}</button></span><span class="df">設定裡也有</span></div>
  <div class="setrow"><span class="nm">逾時</span><span class="val">閒置 3 分鐘，所有任務一致</span><span class="df">只讀</span></div>
  <p class="setgrp">用量統計</p>
  <p class="note">每次請求的次數、token、快取、失敗與延遲，在左邊的「用量」分頁。</p>
  <div class="go left"><button type="button" class="btn sm" data-to-usage @click="ws.cat = 'usage'">看用量</button></div>
</div>
</template>
