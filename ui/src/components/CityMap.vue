<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CityDistrictView } from '../lib/worldView'
import Hint from './Hint.vue'
import CustomsFold from './CustomsFold.vue'
import DistrictStateTags from './DistrictStateTags.vue'

/**
 * 城市地圖（UI.md 3.13 節）：底圖是 docs/art/city-map.svg，每個區一個熱點；點區看街區，點街區選它（go 事件）。
 * 區與街區怎麼連、你在哪裡都是引擎給的（cityGraph、worldView），由外面整理成 districts 傳進來；這裡只畫。
 * 選了之後怎麼去由外面決定（城市地圖對話框：計程車；大眾運輸要到街區圖上的車站搭）。
 */
const props = defineProps<{ districts: CityDistrictView[]; current: string | null; currentBlock: string | null; pickedBlock?: string | null; pickedDistrict?: string | null }>()
const emit = defineEmits<{ (e: 'go', d: string, block: string): void }>()
const picked = ref<string | null>(props.pickedDistrict ?? props.current ?? props.districts[0]?.id ?? null)
watch(() => props.districts.length, () => { if (!picked.value) picked.value = props.current ?? props.districts[0]?.id ?? null })
/** 外面（城市地圖對話框的 target）換了區，這邊跟著選同一區（0h9⑤：右欄與地圖永遠是同一個選擇） */
watch(() => props.pickedDistrict, (d) => { if (d) picked.value = d })
const pickedDistrict = computed(() => props.districts.find(d => d.id === picked.value) ?? null)
const placed = computed(() => props.districts.filter(d => d.x !== null && d.y !== null))
/**
 * 點區（熱點或下面的區按鈕）：右欄跟著換（0gg：在舊港選了夜市碼頭之後按回蜂巢，右欄還停在舊港）。
 * 外面的 target 是「選了哪一塊街區」；換區時替它選這一區的一塊：你在這一區就選你站的那一塊，不然選這一區的第一塊（沒有街區的區不動）。
 */
function pickDistrict(id: string) {
  picked.value = id
  const d = props.districts.find(x => x.id === id)
  if (!d || d.blocks.length === 0) return
  const here = id === props.current ? d.blocks.find(b => b.id === props.currentBlock) : undefined
  emit('go', id, (here ?? d.blocks[0]!).id)
}
const base = import.meta.env.BASE_URL
/**
 * 圓點的位置微調（0hd）：底圖上斜寫的區名（四十二番街）會被正上方的圓點蓋住前兩個字，這一區的圓點挪到字的右上方。
 * 單位是圓點直徑的倍數（x 向右、y 向下），所以地圖縮小時跟著縮；只是版面，與規則無關。
 */
const SPOT_NUDGE: Record<string, [number, number]> = { kabuki42: [1.2, -0.7] }
function spotStyle(d: CityDistrictView) {
  const [dx, dy] = SPOT_NUDGE[d.id] ?? [0, 0]
  const top = ((d.y ?? 0) / 1000) * 100 + '%'
  return {
    left: ((d.x ?? 0) / 1600) * 100 + '%',
    top,
    '--ty': top, // 樣式表用它把頂端夾在「至少留一個圓點高」（見 .spot）
    translate: `calc(var(--sp) * ${dx}) calc(var(--sp) * ${dy})`,
  }
}
</script>

<template>
  <div class="city">
    <div class="mapbox">
      <img :src="base + 'city-map.svg'" alt="緋夜城的地圖" draggable="false">
      <button v-for="d in placed" :key="d.id" type="button" class="spot" data-spot :title="d.name" :class="{ on: d.id === picked, here: d.id === current }" :style="spotStyle(d)" :aria-label="d.name" @click="pickDistrict(d.id)">
        <span>{{ d.id === current ? '你' : '' }}</span>
      </button>
    </div>
    <!-- 每一區一顆按鈕：地圖上的熱點位置是資料的（map_x、map_y），沒寫位置的區沒有熱點，這一排保證每一區都選得到、手機上也好點 -->
    <div class="dists" role="group" aria-label="區">
      <button v-for="d in districts" :key="d.id" type="button" class="dbtn" data-district :data-id="d.id" :class="{ on: d.id === picked, here: d.id === current }" :aria-pressed="d.id === picked" @click="pickDistrict(d.id)">{{ d.name }}<template v-if="d.id === current">（你在這）</template></button>
    </div>
    <div v-if="pickedDistrict" class="blocks">
      <div class="dh">
        <b>{{ pickedDistrict.name }}</b>
        <span v-if="pickedDistrict.price !== null" class="tag">物價 ×{{ pickedDistrict.price }}</span>
        <!-- 這一區現在的區域狀態（DOWNTIME 6.3 節；引擎的 cityStateView） -->
        <DistrictStateTags :rows="pickedDistrict.states" />
        <Hint v-if="pickedDistrict.security || pickedDistrict.style" title="治安與風格">{{ pickedDistrict.security }}<template v-if="pickedDistrict.style">。主場風格：{{ pickedDistrict.style }}</template>。</Hint>
      </div>
      <CustomsFold v-if="pickedDistrict.customs" :text="pickedDistrict.customs" title="這一區的規矩" />
      <div class="chips">
        <button v-for="b in pickedDistrict.blocks" :key="b.id" type="button" class="blk" data-reveal :class="{ here: b.id === currentBlock, sel: b.id === pickedBlock }" :aria-pressed="b.id === pickedBlock" @click="emit('go', pickedDistrict.id, b.id)">{{ b.name }}<template v-if="b.kind === 'bridge'">（橋接區）</template></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mapbox { container-type: inline-size; --sp: clamp(18px, 2.2cqw, 26px); position: relative; aspect-ratio: 1600 / 1000; width: 100%; overflow: hidden; border-radius: 6px; background: var(--bg-term); }
.mapbox img { width: 100%; height: 100%; display: block; user-select: none; }
/* 圓點放在區名的上方（區名畫在底圖的熱點座標下面一點），不蓋住字（0gr-5） */
.spot { top: max(var(--ty), calc(var(--sp) * 1.5)) !important; /* 最上面的區（玻璃岸）在手機上圓點不被地圖頂端切掉（0hd） */ position: absolute; width: var(--sp); height: var(--sp); margin: calc(var(--sp) * -1.4) 0 0 calc(var(--sp) * -0.5); border-radius: 50%; border: 2px solid var(--ink); background: color-mix(in srgb, var(--bg-term) 80%, transparent); cursor: pointer; display: grid; place-items: center; padding: 0; }
.spot span { font: 900 var(--fs-tiny) var(--font); color: var(--on-a); }
.spot.on { border-color: var(--a); box-shadow: 0 0 0 3px color-mix(in srgb, var(--a) 35%, transparent); }
.spot.here { background: var(--a); }
.dists { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-3); }
.dbtn { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); border: 0; cursor: pointer; min-height: 36px; }
@media (--bp-touch) { .dbtn { min-height: 40px; } }
.dbtn:hover { background: var(--bg-3); }
.dbtn.here { box-shadow: inset 0 0 0 2px var(--a); }
.dbtn.on { background: var(--a); color: var(--on-a); }
.blocks { margin-top: var(--space-3); }
.dh { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.blk { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); border: 0; cursor: pointer; }
.blk:hover { background: var(--bg-3); }
.blk.here { background: var(--a); color: var(--on-a); }
.blk.sel { box-shadow: inset 0 0 0 2px var(--ap); }
</style>
