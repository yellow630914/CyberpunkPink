<script setup lang="ts">
import { computed } from 'vue'
import type { SpiritSubView } from '@engine/src/features/mech'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import { spiritRow } from '../../lib/garageView'

/**
 * 崑崙器靈訂閱一列（機庫頁；只有帶器靈的崑崙骨架才有 spirit_sub）：每週金額、欠了幾週、下個週一要付多少與是哪一刻、停掉了沒；
 * 欠著或停掉時寫「器靈不說話」。金額、欠幾週、說不說話都是引擎的 spirit_sub（ownView 與 garageView 同一份），這裡只排字。
 */
const props = defineProps<{ sub: SpiritSubView }>()
const row = computed(() => spiritRow(props.sub))
</script>

<template>
  <section class="panel cut pad" data-spirit-sub>
    <p class="h">器靈訂閱<Hint title="器靈訂閱">崑崙骨架上的器靈每週收一次訂閱費，和整備費一起從帳單扣。沒付成的那一週起，器靈不再說話（命中的加值消失），但不會鎖機甲、不扣耐久；補付之後，下一次啟動就會恢復。</Hint></p>
    <div class="kv"><span>{{ row.name }}</span><b data-spirit-weekly>每週 <MoneyTag kind="acc" :amount="row.weekly" /></b></div>
    <div v-if="row.owed" class="kv"><span>欠</span><b class="warn-t" data-spirit-owed>{{ row.owed }} 週</b></div>
    <div v-if="row.next" class="kv"><span>下次</span><b data-spirit-next><MoneyTag kind="acc" :amount="row.next.due" />・{{ row.next.at }}</b></div>
    <div v-if="row.stopped" class="kv"><span>狀態</span><b data-spirit-stopped>你停掉了訂閱</b></div>
    <p v-if="row.mute" class="blocking" data-spirit-mute>{{ row.mute }}</p>
  </section>
</template>
