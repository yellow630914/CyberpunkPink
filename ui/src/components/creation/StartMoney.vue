<script setup lang="ts">
import MoneyTag from '../MoneyTag.vue'
import Hint from '../Hint.vue'

/**
 * 開局的錢怎麼組成（0ap U8）：基本現金＋沒花完的義體點數換的＋沒花完的裝備點數換的＝進遊戲時的錢，照比例分放現金晶片與帳戶（0i8；CHARACTER 5.4 節）。
 * 六個數字全是引擎的 creationSummary.money（base、cyber、gear、total、cash、cred），建角提交時引擎收的就是 cash 與 cred；這裡只列出來，不算。
 * 步驟 6、9 的側欄與總覽共用，所以每個地方看到的都是同一組數字。
 */
defineProps<{ money: { base: number; cyber: number; gear: number; total: number; cash: number; cred: number } }>()
</script>

<template>
  <div class="startmoney" data-start-money>
    <p class="h">開局的錢<Hint>進遊戲時的錢＝基本現金＋沒花完的義體點數換成的錢＋沒花完的裝備點數換成的錢；其中一半放現金晶片、一半放帳戶（比例見規則表）。買了東西、點數減少，換成的錢就跟著減少；最後一步與進遊戲後看到的是同一組數字。基本現金可以在第 9 步調整。</Hint></p>
    <div class="kv"><span>基本現金</span><b data-sm-base><MoneyTag kind="cash" :amount="money.base" /></b></div>
    <div class="kv"><span>義體點數換的</span><b data-sm-cyber><MoneyTag kind="cash" :amount="money.cyber" /></b></div>
    <div class="kv"><span>裝備點數換的</span><b data-sm-gear><MoneyTag kind="cash" :amount="money.gear" /></b></div>
    <div class="kv"><span>進遊戲的錢</span><b data-sm-total><MoneyTag kind="cash" :amount="money.total" /></b></div>
    <div class="kv"><span>放進現金晶片</span><b data-sm-cash><MoneyTag kind="cash" :amount="money.cash" /></b></div>
    <div class="kv total"><span>放進帳戶</span><b data-sm-cred><MoneyTag kind="acc" :amount="money.cred" /></b></div>
  </div>
</template>

<style scoped>
.startmoney { display: grid; gap: 0; }
.startmoney .h { margin: var(--space-3) 0 var(--space-1); }
.kv span:first-child { white-space: nowrap; }
.kv.total { border-bottom: 0; }
.kv.total span:first-child { color: var(--ink-2); font-weight: 800; }
</style>
