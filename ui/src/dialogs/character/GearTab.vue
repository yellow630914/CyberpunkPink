<script setup lang="ts">
import { computed, ref } from 'vue'
import GradeBadge from '../../components/GradeBadge.vue'
import SplitView from '../../components/SplitView.vue'
import Hint from '../../components/Hint.vue'
import ItemSlot from '../../components/ItemSlot.vue'
import ItemInfo from '../../components/ItemInfo.vue'
import ReasonButton from '../../components/ReasonButton.vue'
import DressPanel from './DressPanel.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { partTypeName } from '@engine/src'
import { weightText } from '../../lib/craftView'
import { bagEntries, withoutGradeMark, slotName, carriedItem, gearGroups, quickCells, quickClear, quickPut, slotCandidates, weaponHint, weaponLines, withOtherKinds } from '../../lib/gearView'
import type { GearCell, GearGroupId } from '../../lib/gearView'

/**
 * 角色詳情的「裝備」分頁（UI.md 8.2 節）：穿著 10、飾品 5、攜帶 3、快取格；右欄是外套、護甲、藏匿、掃描。
 * 這裡只編排：讀 store 的 gear、呼叫它的動作；能不能穿、數字多少都是引擎的答案，原因直接顯示引擎寫的那一句。
 */
const props = defineProps<{ select?: { group: GearGroupId; slot: string } | { quick: number } }>()
const eng = useEngine()
const ui = useUi()

type Sel = { kind: 'slot'; group: GearGroupId; slot: string } | { kind: 'quick'; index: number } | null
const sel = ref<Sel>(
  props.select ? ('quick' in props.select ? { kind: 'quick', index: props.select.quick } : { kind: 'slot', group: props.select.group, slot: props.select.slot }) : null,
)

const look = withOtherKinds(eng.gear.look, eng.contentName, eng.deck.program)
const gear = computed(() => eng.gear.of())
const inventory = computed(() => eng.gear.inventory())
const lock = computed(() => eng.gear.lock())
/** 被別的東西佔著的攜帶格（摺起來背著的機甲；引擎的 dressView.taken） */
const taken = computed(() => eng.gear.dress()?.taken ?? [])
const groups = computed(() => gearGroups(look, inventory.value, gear.value, taken.value))
const cap = computed(() => eng.gear.quickCapacity())
const quick = computed(() => quickCells(look, gear.value, cap.value))
/** 攜帶格沒有武器的提醒（0fu） */
const noWeapon = computed(() => weaponHint(look, inventory.value, gear.value, (what) => eng.gear.equipBlock(what) === null, taken.value))
const quickUsed = computed(() => quick.value.filter((c) => c.item).length)

function say(why: string | null, ok?: string) {
  if (why) ui.toast(why, 'warn')
  else if (ok) ui.toast(ok)
}

// ---- 穿著的鎖（引擎的 dressView：哪一格被誰鎖住、原因句；這裡只顯示） ----
const dress = computed(() => eng.gear.dress())
const slotDress = (slot: string) => dress.value?.slots.find((s) => s.slot === slot) ?? null
/** 鎖住的格：游標停上去（手機是點一下）看到的那一句，引擎的 reason */
const lockTitle = (slot: string): string | undefined => { const v = slotDress(slot); return v?.locked ? v.reason ?? undefined : undefined }

// ---- 選到的格 ----
const selCell = computed<GearCell | null>(() => {
  const s = sel.value
  if (!s || s.kind !== 'slot') return null
  return groups.value.find((g) => g.id === s.group)?.cells.find((c) => c.slot === s.slot) ?? null
})
const selDress = computed(() => (selCell.value ? slotDress(selCell.value.slot) : null))
const selEntry = computed(() => (selCell.value?.uid ? carriedItem(look, inventory.value, selCell.value.group, selCell.value.uid) : null))
const selWeapon = computed(() => (selEntry.value?.category === 'weapon' && selEntry.value.what ? eng.gear.weapon(selEntry.value.what) : null))
const candidates = computed(() => {
  const s = sel.value
  if (!s || s.kind !== 'slot') return []
  return slotCandidates(look, inventory.value, s.group, s.slot).map((e) => ({ e, block: eng.gear.equipBlock(e.what!, s.slot) }))
})

function pickCell(c: GearCell) {
  sel.value = { kind: 'slot', group: c.group, slot: c.slot }
}
function wear(what: string, slot: string) {
  const why = eng.gear.equip(what, slot)
  say(why)
}
function takeOff() {
  const what = selEntry.value?.what
  if (!what) return
  say(lock.value ?? eng.gear.unequip(what))
}

// ---- 快取格 ----
const selQuick = computed(() => (sel.value?.kind === 'quick' ? quick.value[sel.value.index] ?? null : null))
const quickChoices = computed(() => bagEntries(look, inventory.value).filter((e) => e.quickable))
function putQuick(itemId: string) {
  if (sel.value?.kind !== 'quick') return
  say(lock.value ?? eng.gear.setQuick(quickPut(gear.value, sel.value.index, itemId)))
}
function clearQuick() {
  if (sel.value?.kind !== 'quick') return
  say(lock.value ?? eng.gear.setQuick(quickClear(gear.value, sel.value.index)))
}

// ---- 右欄：外套、護甲、藏匿、掃描 ----
const armor = computed(() => eng.gear.armor())
const armorParts = computed(() => eng.gear.armorSplit())
/** 別人看到的樣子與負重：曝露度、風格、重量與上限、超重（全是引擎的 styleOf 與衍生數值） */
const look2 = computed(() => eng.gear.style())
const EXPOSURE_NAME = ['包得很緊', '稍微露', '很露', '幾乎沒穿']
const selParts = computed(() => (selEntry.value?.crafted ? eng.craft.detail(selEntry.value.stack)?.info.parts ?? [] : []))
const conceal = computed(() => eng.gear.concealment())
const strength = ref(2)
const STRENGTHS = [1, 2, 3]
const carried = computed(() =>
  (groups.value.find((g) => g.id === 'carry')?.cells ?? []).filter((c) => c.uid && c.item && !c.taken).map((c) => ({ uid: c.uid!, name: c.item!.name, slot: c.label })),
)
const found = computed(() => new Set(eng.gear.scanFinds(strength.value)))
/** 露出來的：引擎說藏不住的武器，加上背著的機甲（藏不住，ITEMS 14.1） */
const shownNames = computed(() => [...taken.value.map((t) => t.name), ...conceal.value.shown.map(nameOfUid)])
const nameOfUid = (uid: string) => carried.value.find((c) => c.uid === uid)?.name ?? uid
function setCoat(coat: 'open' | 'closed') {
  if (gear.value.coat === coat) return
  say(lock.value ?? eng.gear.setCoat(coat))
}
</script>

<template>
  <SplitView class="gear-tab" nested>
      <div v-if="lock" class="blocking" data-lock>{{ lock }}</div>
      <p v-if="noWeapon" class="blocking weapon-hint" :data-weapon-hint="noWeapon.kind">{{ noWeapon.text }}</p>
      <template v-for="grp in groups" :key="grp.id">
        <p class="h">{{ grp.title }}・{{ grp.cells.length }} 格</p>
        <div class="eqgrid" :data-group="grp.id">
          <ItemSlot v-for="c in grp.cells" :key="c.slot" :item="c.taken ? null : c.item" :slot-icon="c.icon" :label="c.label" show-name :covered="c.covered" :locked="!!slotDress(c.slot)?.locked" :title="lockTitle(c.slot)" :note="slotDress(c.slot)?.locked ? '被鎖住' : c.taken ? `背著${c.taken}` : c.covered ? '被外套蓋住' : undefined"
            :selected="sel?.kind === 'slot' && sel.group === c.group && sel.slot === c.slot" :data-slot="c.slot" data-reveal @select="pickCell(c)" />
        </div>
      </template>
      <DressPanel v-if="dress && (dress.locks.length || dress.stash.length)" class="mt" />
      <p class="h">快取格 <span data-quick-count>{{ quickUsed }}／{{ cap }}</span><Hint title="快取格">戰鬥中只能使用這裡的道具（每次用 1 點行動點）。一格放一件小東西；快取格只是記下要帶哪些，東西本身仍在背包裡。</Hint></p>
      <div class="eqgrid" data-group="quick">
        <ItemSlot v-for="q in quick" :key="q.index" :item="q.item" slot-icon="ic-consumable" label="快取" show-name size="sm" :selected="sel?.kind === 'quick' && sel.index === q.index" :data-quick="q.index" data-reveal @select="sel = { kind: 'quick', index: q.index }" />
      </div>

    <template #detail>
      <!-- 選到快取格 -->
      <template v-if="sel?.kind === 'quick'">
        <p class="h">快取格・第 {{ sel.index + 1 }} 格</p>
        <template v-if="selQuick?.item">
          <div class="dh"><ItemSlot :item="selQuick.item" size="md" inert /><div><h3 :style="{ color: `var(--g${selQuick.item.grade})` }">{{ withoutGradeMark(selQuick.item.name, selQuick.item.grade) }}</h3><GradeBadge :grade="selQuick.item.grade" /></div></div>
          <ItemInfo :id="selQuick.item.id" lean data-quick-info />
        </template>
        <div v-else class="empty-note">這一格是空的。</div>
        <p class="h mt">背包裡能放進來的</p>
        <div v-if="!quickChoices.length" class="empty-note">背包裡沒有消耗品。</div>
        <div class="qgrid">
          <ItemSlot v-for="e in quickChoices" :key="e.key" :item="e.slotItem" :qty="e.qty" size="sm" show-name :unavailable="lock" :data-pick="e.key" @select="putQuick(e.key)" />
        </div>
      </template>

      <!-- 選到一格 -->
      <template v-else-if="selCell">
        <p class="h">{{ selCell.label }}</p>
        <div v-if="selCell.taken" class="blocking" data-slot-taken>這一格背著{{ selCell.taken }}<template v-if="selEntry">，{{ withoutGradeMark(selEntry.name, selEntry.grade) }}留在背包，戰鬥裡不帶。放下機甲就回到這一格</template>。</div>
        <template v-if="selEntry">
          <div class="dh">
            <ItemSlot :item="selEntry.slotItem" size="md" inert />
            <div>
              <div class="k">{{ selEntry.type }}<template v-if="selEntry.brand">・{{ selEntry.brand }}</template></div>
              <h3 :style="{ color: `var(--g${selEntry.grade})` }">{{ withoutGradeMark(selEntry.name, selEntry.grade) }}</h3>
              <div class="chips">
                <GradeBadge :grade="selEntry.grade" />
                <span v-if="selEntry.legal !== '自由'" class="tag warn">{{ selEntry.legal }}</span>
                <span v-if="selCell.covered" class="tag">被外套蓋住</span>
              </div>
            </div>
          </div>
          <div v-for="l in selWeapon ? weaponLines(selWeapon) : []" :key="l.label" class="kv"><span>{{ l.label }}</span><b>{{ l.value }}</b></div>
          <div v-for="(p, i) in selParts" :key="i" class="kv" data-part><span>{{ partTypeName(p.type) }}</span><b :style="{ color: `var(--g${p.part.grade})` }">{{ p.part.name }}</b></div>
          <div v-if="selEntry.crafted && selEntry.category === 'armor'" class="kv" data-protect><span>護甲</span><b>{{ Math.floor(eng.gear.armorOfStack(selEntry.stack)) }}</b></div>
          <ItemInfo :id="selEntry.stack.id" lean :crafted="selEntry.crafted" data-gear-info />
        </template>
        <div v-else-if="!selCell.taken" class="empty-note">這一格是空的。</div>
        <div v-if="selDress?.locked" class="blocking" data-slot-lock>{{ selDress.reason }}</div>
        <div v-if="selDress?.stashed" class="kv" data-slot-stash><span>原本穿的（收起來了）</span><b>{{ selDress.stashed.name }}</b></div>
        <p class="h mt">背包裡放得進{{ selCell.label }}的</p>
        <div v-if="!candidates.length" class="empty-note">背包裡沒有可以放進這一格的東西。</div>
        <div class="qgrid">
          <ItemSlot v-for="c in candidates" :key="c.e.key" :item="c.e.slotItem" :qty="c.e.qty" size="sm" show-name :unavailable="c.block" :data-pick="c.e.key" @select="wear(c.e.what!, selCell.slot)" />
        </div>
      </template>
      <div v-else class="empty-note">點一格看裡面的東西，或從背包換上別的。</div>

      <hr class="hr">
      <p class="h">外套<Hint title="外套">外套扣上時，會蓋住護甲、上身衣物與內衣，藏匿量也會跟著改變。</Hint></p>
      <div class="seg" role="group" aria-label="外套">
        <button type="button" :class="{ on: gear.coat === 'open' }" data-coat="open" @click="setCoat('open')">敞開</button>
        <button type="button" :class="{ on: gear.coat === 'closed' }" data-coat="closed" @click="setCoat('closed')">扣上</button>
      </div>
      <div class="kv"><span>護甲</span><b data-armor>{{ armor }}</b></div>
      <div v-if="armorParts.extra > 0" class="kv" data-protect-split><span>其中</span><b>衣物 {{ armorParts.worn }}・義體等 +{{ armorParts.extra }}</b></div>
      <template v-if="look2">
        <div class="kv"><span>曝露度<Hint title="曝露度">別人看到你的露出程度，範圍 0～3，由看得到的那幾件衣服決定；外套扣上時，上身算 0。</Hint></span><b data-exposure>{{ look2.exposure }}／3・{{ EXPOSURE_NAME[look2.exposure] ?? '' }}</b></div>
        <div class="kv"><span>風格<Hint title="風格">看得到的每一件衣物的風格值加總。看得到的有風格的衣物中，有 {{ look2.unifiedMin }} 件以上屬於同一種風格時，風格值再 +{{ look2.unifiedBonus }}。</Hint></span><b data-style><template v-if="look2.main">{{ look2.mainName }}{{ look2.unified ? '・一致' : '・不一致' }}・風格值 {{ look2.styleValue }}</template><template v-else>沒有主要的風格・風格值 {{ look2.styleValue }}</template></b></div>
        <div class="kv"><span>重量<Hint title="重量">身上穿的、帶的、戴的與快取格的重量加總。超過上限就是超重：迴避下降、潛行下降，換位置要多花行動點。</Hint></span><b data-weight :class="{ 'warn-t': look2.over }">{{ weightText(look2.load) }}／{{ weightText(look2.cap) }}<template v-if="look2.over">・超重</template></b></div>
      </template>
      <div class="kv"><span>藏匿量</span><b data-conceal>{{ conceal.capacity }}</b></div>
      <div class="kv"><span>藏著</span><b data-hidden>{{ conceal.hidden.length ? conceal.hidden.map(nameOfUid).join('、') : '沒有' }}</b></div>
      <div class="kv"><span>露出來</span><b data-shown :class="{ 'warn-t': shownNames.length }">{{ shownNames.length ? shownNames.join('、') : '沒有' }}</b></div>
      <p class="h mt">被掃到時<Hint title="掃描強度">掃描強度 1 只掃得到大小 2 以上的物品；強度 2 以上全部掃得到。生體件與防掃描的零件掃不到。</Hint></p>
      <div class="seg" role="group" aria-label="掃描強度">
        <button v-for="n in STRENGTHS" :key="n" type="button" :class="{ on: strength === n }" :data-strength="n" @click="strength = n">強度 {{ n }}</button>
      </div>
      <div v-if="!carried.length && !taken.length" class="empty-note">身上沒有帶武器。</div>
      <div v-for="t in taken" :key="t.slot" class="kv" data-scan-taken><span>{{ slotName(t.slot) }}・{{ t.name }}</span><b class="warn-t">會被發現</b></div>
      <div v-for="w in carried" :key="w.uid" class="kv" data-scan><span>{{ slotName(w.slot) }}・{{ w.name }}</span><b :class="{ 'warn-t': found.has(w.uid) }">{{ found.has(w.uid) ? '會被發現' : '掃不到' }}</b></div>
    </template>
    <template v-if="sel?.kind === 'quick' || selCell" #foot>
        <div v-if="sel?.kind === 'quick'" class="go">
          <ReasonButton sm :reason="lock ?? (selQuick?.item ? null : '這一格是空的。')" @go="clearQuick">清空</ReasonButton>
          <button type="button" class="btn sm" @click="sel = null">回到裝備</button>
        </div>
        <div v-else class="go">
          <ReasonButton sm :reason="lock ?? (selEntry ? (selCell ? eng.gear.unequipBlock(selCell.slot) : null) : '這一格沒有東西。')" data-act="takeoff" @go="takeOff">脫下</ReasonButton>
          <ReasonButton v-if="selEntry && selCell?.group === 'worn'" sm :reason="lock ?? selDress?.reason ?? null" data-act="dye" @go="ui.open('dye', { uid: selEntry.what })">染色</ReasonButton>
        </div>
    </template>
  </SplitView>
</template>

<style scoped>
.weapon-hint { margin: 0 0 var(--space-4); box-shadow: inset 3px 0 0 var(--warn); }
.eqgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: var(--space-3); margin-bottom: var(--space-5); }
.qgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: var(--space-3); }
.dh { display: grid; grid-template-columns: 64px 1fr; gap: var(--space-4); align-items: center; margin-bottom: var(--space-3); }
.dh h3 { margin: var(--space-1) 0 var(--space-2); font-size: var(--fs-section); }
.mt { margin-top: var(--space-4); }
.seg { display: inline-flex; gap: var(--space-2); margin-bottom: var(--space-3); }
.seg button { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-3) var(--space-4); background: var(--bg-term); color: var(--ink-3); border: 0; cursor: pointer; }
.seg button.on { background: var(--a); color: var(--on-a); }
.warn-t { color: var(--warn); }
@media (max-width: 720px) {
  .eqgrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .qgrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
