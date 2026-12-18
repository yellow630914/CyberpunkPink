<script setup lang="ts">
import { computed } from 'vue'
import type { ItemStack } from '@engine/src'
import { partStatEffects } from '@engine/src'
import type { PartEntry } from '@engine/src/features/gear'
import { traitEffects } from '@engine/src/features/cyberware'
import { useEngine } from '../stores/engine'
import { bridgeCapRows, modelSuffixNote, withPartStatEffects, withTraitEffects } from '../lib/itemInfo'
import { toyUses } from '../lib/toyView'

/**
 * 義體與裝備的詳細性能與功用（0bb）：建角、背包、裝備、商店、診所共用的一塊。
 * 規格（大小、重量、價錢、部位、護甲、武器的骰數射程、義體的侵入度與沉溺成本與授權鎖……）、
 * 一直生效的效果、戰鬥裡多出來的行動與開關、道具的用法。內容與數字是引擎的（store 的 gear.info），這裡只排版。
 * fold：收在一個「詳細性能」的摺疊裡（清單的卡片用，手機也好按）；沒給就直接展開（詳情欄用）。
 * lean：宿主已經寫了價錢、大小、合法性這幾列（背包的詳情），這裡不重複。
 */
const props = defineProps<{ id: string; part?: PartEntry; fold?: boolean; lean?: boolean; /** 背包裡組好的成品：武器與護甲的數字由宿主寫（那一件自己的），這裡不放原廠組合的 */ crafted?: boolean; /** 組好的成品那一疊（帶 uid 與現在的零件）：效果用它現在的零件算，不用原廠組合（0io） */ stack?: ItemStack; /** 宿主已經列了效果（身體分頁的已裝義體） */ noEffects?: boolean; /** 宿主已經寫了說明（背包的構裝：說明在標題下面，這裡不再寫第二次；0iu-C） */ noDesc?: boolean; /** 宿主有自己的價錢（商店的報價）：不列設計圖的原價，免得和報價對不上（0gg） */ noPrice?: boolean; label?: string }>()
const eng = useEngine()
// 設計圖原廠組合的特性給的效果（內建錄影 → 錄影等級 +N；0g2）：數字是引擎的 traitEffects（成品＝設計圖加零件，productOf）。
// 背包裡組好的成品（crafted）零件可能換過：給了 stack 就用那一件現在的零件算（eng.craft.detail）；沒給的成品（商店的報價）不列這一層。零件、物品本身沒有這一層
const info = computed(() => {
  const i = eng.gear.info(props.id, props.part)
  if (!i || i.kind !== 'blueprint' || (props.crafted && !props.stack)) return i
  const product = eng.craft.detail(props.crafted && props.stack ? props.stack : ({ id: props.id, qty: 1 } as ItemStack))?.info
  if (!product) return i
  // 原廠零件的數值鍵（體格類、感知類、隱藏、耐受……）換成的效果（0em；橋不算親和）：沒有這一層，義臂、義眼寫成「沒有額外的效果」
  return withPartStatEffects(withTraitEffects(i, traitEffects(product), eng.body.names), partStatEffects(product, { affinity: !i.isBridge }), eng.body.names)
})
const modelNote = computed(() => (info.value ? modelSuffixNote(info.value.name, info.value.grade) : null))
const LEAN_HIDE = new Set(['legal', 'size', 'price', 'weight', 'type', 'brand', 'cells'])
const PREFIX_HIDE = ['stat.', 'drawback.']
const CRAFTED_HIDE = ['w.', 'class', 'armor']
const hidden = (key: string): boolean => (!!props.noPrice && key === 'price') || (props.lean && (LEAN_HIDE.has(key) || PREFIX_HIDE.some((p) => key.startsWith(p)))) || (!!props.crafted && CRAFTED_HIDE.some((p) => key === p || key.startsWith(p)))
/** 橋的容量：gear.info 帶的是設計圖原廠組合的；身上現在裝著的那一座改用引擎的 bridgeCapacityOf（eng.body.capacity，含實際零件與親和） */
const isCapRow = (key: string): boolean => key.startsWith('bridge.') && key !== 'bridge.capacity' && key !== 'bridge.split'
const installedCap = computed(() => (info.value?.isBridge && eng.body.bridge()?.bp === props.id ? eng.body.capacity() : null))
const rows = computed(() => {
  const i = info.value
  if (!i) return []
  const cap = installedCap.value
  const base = cap ? i.rows.filter((r) => !isCapRow(r.key)) : i.rows
  // 成人道具一份可以用幾次、還剩幾次（引擎記的用過次數；gear.info 只帶醫療包的）
  const left = i.kind === 'item' && !i.rows.some((r) => r.key === 'uses_left') ? toyUses(eng.gear.look.item(props.id), eng.state.counters) : null
  const leftRow = left && left.total > 1 ? [{ key: 'uses_left', label: '剩下的次數', value: `${left.left}／${left.total} 次` }] : []
  // 授權鎖的義體：商店寫「每週授權費」，背包的詳情也要寫（0ku-2；數字是引擎的 licenseAnswer，和帳單同一個式子）；身體分頁的已裝義體（noEffects）自己有一行
  const fee = i.kind === 'blueprint' && !props.noEffects && !i.rows.some((r) => r.key === 'license_fee') ? eng.creation.licenseFee(props.id) : 0
  const feeRow = fee > 0 ? [{ key: 'license_fee', label: '每週授權費', value: `C$ ${fee.toLocaleString('en-US')}（帳單從帳戶扣；沒付就鎖）` }] : []
  return [...leftRow, ...base, ...feeRow, ...(cap ? bridgeCapRows(cap) : [])].filter((r) => !hidden(r.key))
})
</script>

<template>
  <component :is="fold ? 'details' : 'div'" v-if="info" class="iinfo" :class="{ fold }" :data-iinfo="id">
    <summary v-if="fold">{{ label ?? '詳細性能與功用' }}</summary>
    <div :class="{ body: fold }">
      <p v-if="modelNote" class="plain" data-iinfo-model>{{ modelNote }}</p>
      <p v-if="info.alias" class="alias" data-iinfo-alias>是：{{ info.alias }}</p>
      <p v-if="info.desc && !noDesc" class="desc" data-iinfo-desc>{{ info.desc }}</p>
      <div v-if="fold || info.tags.length" class="chips"><span v-if="fold" class="tag" data-iinfo-type>{{ info.typeName }}</span><span v-for="t in info.tags" :key="t" class="tag">{{ t }}</span></div>
      <div v-if="rows.length" class="rows"><div v-for="r in rows" :key="r.key" class="kv" data-iinfo-row :data-key="r.key"><span>{{ r.label }}</span><b>{{ r.value }}</b></div></div>
      <template v-if="info.effects.length && !noEffects"><p class="h">一直生效</p><ul class="list" data-iinfo-effects><li v-for="(e, i) in info.effects" :key="i">{{ e }}</li></ul><p v-if="info.effects.some(l => l.includes('設計圖') || l.includes('零件'))" class="plain" data-iinfo-stack>設計圖與零件的效果各算各的、會相加；寫了「同類只算最高的一件」的，身上同類的零件只算最高的那一件。</p></template>
      <template v-if="info.actions.length"><p class="h">戰鬥裡的行動</p><ul class="list" data-iinfo-actions><li v-for="a in info.actions" :key="a.key"><b>{{ a.name }}</b><small>{{ a.cost }}</small><span v-if="a.text">{{ a.text }}</span></li></ul></template>
      <template v-if="info.extras.length"><p class="h">戰鬥裡的修正</p><ul class="list" data-iinfo-extras><li v-for="(e, i) in info.extras" :key="i">{{ e }}</li></ul></template>
      <template v-if="info.uses.length"><p class="h">怎麼用</p><ul class="list" data-iinfo-uses><li v-for="(e, i) in info.uses" :key="i">{{ e }}</li></ul></template>
      <p v-if="info.plain && !info.effects.length && !noEffects" class="plain" data-iinfo-plain>沒有額外的效果。</p>
    </div>
  </component>
</template>

<style scoped>
.iinfo { display: grid; gap: var(--space-2); min-width: 0; }
.iinfo > div:not(.body) { display: grid; gap: var(--space-2); min-width: 0; }
.iinfo.fold { display: block; margin-top: var(--space-2); }
.fold > summary { cursor: pointer; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); padding: var(--space-2) 0; list-style: none; }
.fold > summary::before { content: '▸ '; }
.fold[open] > summary::before { content: '▾ '; }
.body { display: grid; gap: var(--space-2); padding: var(--space-2) var(--space-3) var(--space-3); background: var(--bg-2); min-width: 0; }
.alias { margin: 0; font-weight: 800; font-size: var(--fs-sm); color: var(--ink); }
.desc { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); column-gap: var(--space-5); }
.rows .kv { max-width: none; }
.h { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.list { margin: 0; padding: 0 0 0 var(--space-5); display: grid; gap: var(--space-1); font-size: var(--fs-sm); color: var(--ink-2); }
.list small { color: var(--ink-3); margin: 0 var(--space-2); font-size: var(--fs-fine); }
.plain { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); }
</style>
