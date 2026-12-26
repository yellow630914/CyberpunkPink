<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import type { GarageView } from '@engine/src/features/mech'
import { SERVICE_LABEL, chanceText, gradeName, minutesText } from '../../lib/garageView'

/**
 * 升級、換骨架、放哪（領走、放回整備坑、放進車庫、帶出來、放上車、卸下）、重啟核心、每週的帳。
 * 價錢、時間、DC、成功率、能不能做與原因全是引擎的（garageView.upgrade、reframeQuote、各個 block）。
 */
const props = defineProps<{ view: GarageView }>()
const e = useEngine()
const ui = useUi()
function say(r: { why: string | null; lines: string[] }) { if (r.why) ui.toast(r.why, 'warn'); else ui.toast(r.lines[0] ?? '做完了。') }

const up = computed(() => props.view.upgrade)
const upgrade = (how: 'self' | 'shop') => say(e.garage.upgrade(props.view.id, how))

const framing = ref(false)
const frames = computed(() => (framing.value ? e.garage.reframeChoices(props.view.id) : []))
const reframe = (frame: string) => say(e.garage.reframe(props.view.id, frame))

const id = computed(() => props.view.id)
const takeWhy = computed(() => e.garage.takeBlock(id.value))
const stowWhy = computed(() => e.garage.stowBlock(id.value))
const unstowWhy = computed(() => e.garage.unstowBlock(id.value))
const rebootWhy = computed(() => e.garage.rebootBlock(id.value))
</script>

<template>
  <section class="panel cut pad stack" data-change-panel>
    <p class="h">存放<Hint>背在身上的機甲摺起來，會佔機師的主武器格。整備坑的領走與放回，以及車庫與載具的放進與帶出，都在這裡操作；停在整備坑不收錢，沒大修的也能停；變灰的按鈕會寫出原因。</Hint></p>
    <div class="go left">
      <ReasonButton v-for="m in view.moves" :key="m.to" sm :reason="m.block" :data-move="m.to" @go="say(e.garage.move(id, m.to))">{{ m.name }}</ReasonButton>
      <ReasonButton sm :reason="takeWhy" data-take @go="say(e.garage.take(id))">在整備坑領走</ReasonButton>
      <ReasonButton sm :reason="stowWhy" data-stow @go="say(e.garage.stow(id))">放上車</ReasonButton>
      <ReasonButton sm :reason="unstowWhy" data-unstow @go="say(e.garage.unstow(id))">從車上卸下</ReasonButton>
    </div>
    <p v-if="view.where === 'seized'" class="t-fine warn-t" data-seized>{{ view.seized?.text }}：拿不到，也不收整備費。</p>

    <template v-if="view.echo">
      <p class="h">重啟核心<Hint>殘骸的核心還留著回收者的殘響：同步檢定成功才能拿掉，失敗要隔天再試。殘響還在時啟動，要擲一次。</Hint></p>
      <ReasonButton sm pri :reason="rebootWhy" data-reboot @go="say(e.garage.reboot(id))">重啟核心</ReasonButton>
      <p v-if="rebootWhy" class="t-fine">{{ rebootWhy }}</p>
    </template>

    <p class="h">升級骨架<Hint>升到同系列的上一級：價格是下一級骨架價 × 3，再加三件零件；升上去之後，要有對應的同步值才開得動。</Hint></p>
    <template v-if="up">
      <p class="t-fine" data-upgrade-to>{{ withoutGradeMark(up.from.name, up.from.grade) }} {{ gradeName(up.from.grade) }} → {{ withoutGradeMark(up.to.name, up.to.grade) }} {{ gradeName(up.to.grade) }}（骨架耐久 {{ up.to.durability }}），要同步 {{ up.sync_need }} 級。</p>
      <div class="grid2" style="--col-min: 140px">
        <div class="q" data-up="self"><b>自己升<small>（{{ SERVICE_LABEL[up.self.service] }}）</small></b><small><MoneyTag kind="acc" :amount="up.self.money" :size="12" />・{{ minutesText(up.self.minutes) }}</small><small>{{ chanceText(up.self.check) }}</small><ReasonButton sm :reason="up.self.block" @go="upgrade('self')">自己升級</ReasonButton></div>
        <div class="q" data-up="shop"><b>送修升<small>（{{ SERVICE_LABEL[up.shop.service] }}）</small></b><small><MoneyTag kind="acc" :amount="up.shop.money" :size="12" />・{{ minutesText(up.shop.minutes) }}</small><small>不用擲</small><ReasonButton sm pri :reason="up.shop.block" data-upgrade @go="upgrade('shop')">送修升級</ReasonButton></div>
      </div>
      <p v-if="up.self.block && up.self.block === up.shop.block" class="t-fine" data-upgrade-why>{{ up.shop.block }}</p>
    </template>
    <p v-else class="t-fine" data-upgrade-none>這個系列沒有更高的一級了。</p>

    <p class="h">換骨架<Hint>把核心接到另一副骨架上：舊的按骨架價的一半賣回，新的按骨架價購買；機師要擲同步，失敗的那一天不能再試；成功之後，新骨架是損毀狀態，需要大修。獨特機甲不能換。</Hint></p>
    <button type="button" class="btn sm ghost" data-reframe-toggle @click="framing = !framing">{{ framing ? '收起' : '看可以換的骨架' }}</button>
    <div v-for="f in frames" :key="f.to.id" class="lrow" :data-reframe="f.to.id">
      <span class="grow"><b>{{ withoutGradeMark(f.to.name, f.to.grade) }} {{ gradeName(f.to.grade) }}</b><small>買 {{ f.buy }}・賣回 {{ f.sell }}・實付 {{ f.net }}・同步 DC {{ f.dc }}{{ f.chance === null ? '' : `・${Math.round(f.chance * 100)}%` }}</small></span>
      <ReasonButton sm :reason="f.block" @go="reframe(f.to.id)">換上去</ReasonButton>
    </div>

    <p class="h">每週的帳</p>
    <div class="kv"><span>欠了</span><b data-owed-weeks>{{ view.upkeep_owed }} 週</b></div>
    <div class="go left"><button type="button" class="btn sm ghost" data-open-bills @click="ui.open('bills')">看每週帳單</button></div>
  </section>
</template>

<style scoped>
.q { display: grid; gap: var(--space-1); background: var(--bg-2); padding: var(--space-3); justify-items: start; }
.q small { color: var(--ink-3); font-size: var(--fs-fine); }
.q b small { margin-left: var(--space-2); }
.lrow small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
</style>
