<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import { LORE_DEFAULTS, LORE_MODES, BUDGET_DEFAULTS, BUDGET_NAMES, budgetUse, type LoreEntry, type BudgetKey } from '../../lib/lorebook'

/**
 * 世界書（PROMPTS 第 9 節）：條目、注入方式、字數預算。**舊的示意版**，存在這個瀏覽器的 localStorage；接引擎是第 26 張（M7-ui-workshop-b）的事，
 * 這張只把它搬出 AiWorkshopScreen（原來和任務頁混在一起），內容與行為不變。
 */
const LKEY = 'cpp-ui-lore-v1'
const loadLS = <T,>(k: string, def: T): T => { try { const r = localStorage.getItem(k); if (r) return JSON.parse(r) } catch { /* 用預設 */ } return structuredClone(def) }
const lore = reactive<{ entries: LoreEntry[]; budgets: Record<BudgetKey, number> }>(loadLS(LKEY, { entries: LORE_DEFAULTS, budgets: BUDGET_DEFAULTS }))
watch(lore, (v) => { try { localStorage.setItem(LKEY, JSON.stringify(v)) } catch { /* 存不了就算了 */ } }, { deep: true })
const loreId = ref(lore.entries[0]?.uid ?? '')
const loreSel = computed(() => lore.entries.find((e) => e.uid === loreId.value) ?? null)
const loreUse = computed(() => budgetUse(lore.entries, lore.budgets))
const DISTRICT_IDS = ['hive', 'ave42', 'sakura', 'crown', 'oldport', 'glass', 'rust', 'under']
function addLore() { const uid = `wb_new_${lore.entries.length + 1}`; lore.entries.push({ uid, comment: '新的條目', key: [], content: '', order: 50, mode: 'keyword' }); loreId.value = uid }
function resetLore(uid: string) { const d = LORE_DEFAULTS.find((x) => x.uid === uid); const i = lore.entries.findIndex((x) => x.uid === uid); if (d && i >= 0) lore.entries[i] = structuredClone(d); else if (i >= 0) { lore.entries.splice(i, 1); loreId.value = lore.entries[0]?.uid ?? '' } }
function stepBudget(k: BudgetKey, d: number) { lore.budgets[k] = Math.max(0, Math.min(40000, lore.budgets[k] + d)) }
const keysText = computed({ get: () => loreSel.value?.key.join('、') ?? '', set: (v) => { if (loreSel.value) loreSel.value.key = v.split(/[,，、]/).map((x) => x.trim()).filter(Boolean) } })
</script>

<template>
<div data-lore-pane>
  <h3>世界書<Hint title="世界書">只寫散文：氣氛、歷史、用語、人物與勢力的公開面貌、地方的樣子。規則與數字不放世界書。格式照 SillyTavern 的世界書，本遊戲的欄位放在 extensions.cpp。秘密靠 gate 保護：拆成「公開」與「揭露後」兩條，後者要旗標或沉溺才存在。</Hint></h3>
    <p class="setgrp">條目 {{ lore.entries.length }}</p>
    <div class="row-list">
      <button v-for="e in [...lore.entries].sort((a, b) => a.order - b.order)" :key="e.uid" type="button" class="lrow sub" :class="{ on: loreId === e.uid, 'is-off': e.mode === 'off' }" :data-lore="e.uid" @click="loreId = e.uid">
        <span class="grow">{{ e.comment }}</span><small>{{ LORE_MODES.find((m) => m.id === e.mode)?.name }}</small><small v-if="loreUse.state[e.uid] === '超出預算'" class="warn-t">超出</small>
      </button>
    </div>
    <div class="go left"><button type="button" class="btn sm" data-addlore @click="addLore">新增條目</button></div>

  <template v-if="loreSel">
    <label class="fld"><span>名稱（comment）</span><input v-model="loreSel.comment" class="inp"></label>
    <div class="setrow"><span class="nm">注入方式<Hint><p v-for="m in LORE_MODES" :key="m.id"><b>{{ m.name }}</b>：{{ m.when }}。</p></Hint></span><span class="segs"><button v-for="m in LORE_MODES" :key="m.id" type="button" :class="{ on: loreSel.mode === m.id }" :data-mode="m.id" @click="loreSel.mode = m.id">{{ m.name }}</button></span></div>
    <label v-if="loreSel.mode === 'keyword'" class="fld"><span>關鍵字（key）<Hint>比對前繁簡兩種寫法都比。用逗號或頓號分開。</Hint></span><input v-model="keysText" class="inp"></label>
    <div v-if="loreSel.mode === 'district'" class="setrow"><span class="nm">哪些區</span><span class="segs"><button v-for="d in DISTRICT_IDS" :key="d" type="button" :class="{ on: loreSel.districts?.includes(d) }" @click="loreSel.districts = loreSel.districts?.includes(d) ? loreSel.districts.filter(x => x !== d) : [...(loreSel.districts ?? []), d]">{{ d }}</button></span></div>
    <div v-if="loreSel.mode === 'layer'" class="setrow"><span class="nm">哪一層</span><span class="segs"><button v-for="l in (['net', 'meat'] as const)" :key="l" type="button" :class="{ on: loreSel.layer === l }" @click="loreSel.layer = l">{{ l === 'net' ? '內海' : '現實' }}</button></span></div>
    <div class="grid2" style="--col-min: 200px">
      <div class="setrow"><span class="nm">排序（order）</span><input v-model.number="loreSel.order" class="inp sel" type="number" min="0" max="999"></div>
      <div class="setrow"><span class="nm">成人向<Hint>只在成人路由送。</Hint></span><button type="button" class="switch" :class="{ on: loreSel.adult }" :aria-pressed="!!loreSel.adult" aria-label="成人向" @click="loreSel.adult = !loreSel.adult" /></div>
    </div>
    <div class="setrow" :class="{ off: loreSel.builtin }"><span class="nm">揭露條件（gate）<Hint>內建條目的 topics 與 gate 只讀；玩家新增的條目可以設。</Hint></span><span class="val">{{ loreSel.gate ? `旗標 ${(loreSel.gate.flags ?? []).join('、') || '—'}・沉溺 ${loreSel.gate.minSink ?? 0} 以上` : '沒有（一直存在）' }}</span><span class="df">{{ loreSel.builtin ? '只讀' : '可改' }}</span></div>
    <label class="fld"><span>內容（content）・{{ loreSel.content.length }} 字・{{ loreUse.state[loreSel.uid] }}</span><textarea v-model="loreSel.content" class="inp" rows="7" /></label>
    <div class="go"><button type="button" class="btn sm" @click="resetLore(loreSel.uid)">{{ LORE_DEFAULTS.some(x => x.uid === loreSel!.uid) ? '恢復預設' : '刪掉這一條' }}</button><button type="button" class="btn sm" @click="loreSel.mode = loreSel.mode === 'off' ? 'keyword' : 'off'">{{ loreSel.mode === 'off' ? '啟用' : '停用' }}</button></div>
  </template>
  <p class="setgrp">字數預算<Hint>超過時依 order 保留前面的；超出的標「超出預算」，預覽裡看得到。城市常駐超過只警告、不截。成人常駐另計，只在成人路由。</Hint></p>
  <div v-for="(n, k) in lore.budgets" :key="k" class="setrow budget" :class="{ chg: n !== BUDGET_DEFAULTS[k] }">
    <span class="nm">{{ BUDGET_NAMES[k] }}</span>
    <span class="val"><span class="bbar"><i :style="{ width: `${Math.min(100, (loreUse.used[k] / Math.max(1, n)) * 100)}%` }" :class="{ over: loreUse.used[k] > n }" /></span>{{ loreUse.used[k].toLocaleString('en-US') }}／{{ n.toLocaleString('en-US') }}</span>
    <span class="stepper"><button type="button" :aria-label="`${BUDGET_NAMES[k]}減少`" @click="stepBudget(k, -500)">−</button><button type="button" :aria-label="`${BUDGET_NAMES[k]}增加`" @click="stepBudget(k, 500)">＋</button></span>
  </div>
</div>
</template>

<style scoped>
.is-off { opacity: .55; }
.budget .val { display: flex; align-items: center; gap: var(--space-3); }
.bbar { flex: 1; height: 8px; background: var(--bg-term); position: relative; min-width: 60px; }
.bbar i { position: absolute; inset: 0 auto 0 0; background: var(--ram); }
.bbar i.over { background: var(--warn); }
</style>
