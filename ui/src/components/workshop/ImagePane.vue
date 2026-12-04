<script setup lang="ts">
import { reactive, watch } from 'vue'
import Hint from '../Hint.vue'
import { useUi } from '../../stores/ui'
import { IMAGE_DEFAULTS, LOCKED_NEGATIVE, IMAGE_ROUTES } from '../../lib/lorebook'

/** 生圖（PROMPTS 第 10 節）：**舊的示意版**，存在這個瀏覽器的 localStorage；原來和任務頁混在 AiWorkshopScreen 裡，這張只把它搬出來，內容與行為不變。 */
const ui = useUi()
const IKEY = 'cpp-ui-image-v1'
const loadLS = <T,>(k: string, def: T): T => { try { const r = localStorage.getItem(k); if (r) return JSON.parse(r) } catch { /* 用預設 */ } return structuredClone(def) }
const img = reactive(loadLS(IKEY, IMAGE_DEFAULTS))
watch(img, (v) => { try { localStorage.setItem(IKEY, JSON.stringify(v)) } catch { /* 存不了就算了 */ } }, { deep: true })
function resetImage() { Object.assign(img, structuredClone(IMAGE_DEFAULTS)); ui.toast('生圖恢復預設了。') }
</script>

<template>
<div data-image-pane>
  <h3>生圖<Hint title="生圖">照搬那邊的兩個任務（image_prompt、storyboard）。介面本身的美術不畫露骨的圖；這一頁只管玩家自己用生圖產生的紀錄插圖與立繪。</Hint></h3>
  <label class="fld"><span>預處理（image_prompt）</span><textarea v-model="img.preprocess" class="inp" rows="3" /></label>
  <div class="locked"><b>所有人物都是成年人</b><span class="k">世界的固定規則 H5：引擎固定，沒有開關</span></div>
  <label class="fld"><span>分鏡（storyboard）</span><textarea v-model="img.storyboard" class="inp" rows="3" /></label>
  <p class="setgrp">畫風預設</p>
  <div class="row-list"><button v-for="x in img.styles" :key="x.id" type="button" class="lrow" :class="{ on: img.style === x.id }" @click="img.style = x.id"><span class="grow"><b>{{ x.name }}</b><small class="mono">{{ x.tags }}</small></span></button></div>
  <p class="setgrp">標籤對照<Hint>義體、獸化、服裝的風格、體型對應到生圖的標籤。內容篩選關掉的題材的標籤不出現在對照表裡。</Hint></p>
  <div v-for="(t, i) in img.tagMap" :key="i" class="setrow"><span class="nm">{{ t.k }}</span><input v-model="t.v" class="inp" :aria-label="`${t.k}的標籤`"></div>
  <p class="setgrp">負面提示詞</p>
  <div class="locked"><span class="mono">{{ LOCKED_NEGATIVE }}</span><span class="k">鎖住：年齡相關，只能往後加</span></div>
  <label class="fld"><span>一般（往後加）</span><input v-model="img.negative" class="inp"></label>
  <label class="fld"><span>成人（往後加）</span><input v-model="img.negativeAdult" class="inp"></label>
  <p class="setgrp">路由<Hint>只讀。</Hint></p>
  <div v-for="r in IMAGE_ROUTES" :key="r.what" class="kv"><span>{{ r.what }}</span><b>{{ r.route }}</b></div>
  <div class="go"><button type="button" class="btn sm" @click="resetImage">恢復預設</button></div>
</div>
</template>
