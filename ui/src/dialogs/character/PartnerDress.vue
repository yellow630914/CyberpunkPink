<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../../components/Hint.vue'
import ReasonButton from '../../components/ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { slotName } from '../../lib/gearView'
import { infoIdOf } from '../../lib/itemInfo'
import ItemInfo from '../../components/ItemInfo.vue'

/**
 * 夥伴的換、脫、染（M6-fix-ui 己 12；UI.md 3.9 節關係詳情的穿著區）：這個人身上每一格穿著什麼，脫下、從背包換上、染色。
 * 全部呼叫 store 的 gear.equip／unequip（引擎的 equip／unequip 收 actor）與染色對話框（dye 的 actor）。
 * 脫下灰不灰、原因讀引擎的 unequipBlock（鎖住、收起來、戰鬥中不能換）；背包裡換不上的不列（引擎的 equipBlock 不是 null）。
 * 夥伴自己的角色卡不做（留）。
 */
const props = defineProps<{ actor: string }>()
const eng = useEngine()
const ui = useUi()

const view = computed(() => eng.gear.dress(props.actor))
/** 不在場（引擎的 reachBlock）：穿著還能看，換、脫、染的按鈕灰掉並寫這個原因 */
const away = computed(() => eng.gear.reach(props.actor))
/** 身上有東西、或被鎖著的格（空的又沒鎖的不列） */
const rows = computed(() => (view.value?.slots ?? []).filter((s) => s.item !== null || s.locked))
/** 她／他：關係面板的空話用對方的性別（0gz⑦）；查不到用「對方」 */
const PRONOUN: Record<string, string> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }
const who = computed(() => PRONOUN[eng.people.npc(props.actor)?.gender ?? ''] ?? '對方')
/** 這個人自己身上已經穿著、帶著的（物品 id 或 uid）：不列在「從背包換上」（0hj：列出來是他自己正穿著的） */
const ownHeld = computed(() => new Set([...(view.value?.slots ?? []).map((s) => s.item), ...(view.value?.carry ?? []).map((c) => c.item)].filter((x): x is string => !!x)))
/**
 * 別人（主角、別的夥伴）穿著的不列：同一件成品只有一件；同名的衣服是份數，剩下的還能給他穿（引擎的 equipBlock 看份數，0hj）。
 * 所以這裡不再自己用名字去擋，全交給引擎。
 */
/** 背包裡現在能給對方穿上的（引擎說可以：equipBlock 是 null）；名字是引擎的內容名 */
const bag = computed(() => away.value ? [] : eng.gear.inventory().filter((st) => st.qty > 0 && eng.gear.equipBlock(typeof st.data?.uid === 'string' ? st.data.uid : st.id, undefined, props.actor) === null)
  .map((st) => { const what = typeof st.data?.uid === 'string' ? st.data.uid : st.id; return { what, name: eng.contentName('item', st.id) ?? eng.contentName('blueprint', st.id) ?? st.id } })
  .filter((b) => !ownHeld.value.has(b.what)))
const carry = computed(() => view.value?.carry ?? [])
/** 被機甲佔著的攜帶格：那一把留在背包、戰鬥裡不帶（引擎的 dressView.taken） */
const taken = computed(() => view.value?.taken ?? [])
const takenIn = (slot: string): string | null => taken.value.find((t) => t.slot === slot)?.name ?? null
const pick = ref('')

const say = (why: string | null, ok: string): void => { if (why) ui.toast(why, 'warn'); else ui.toast(ok) }
const takeOff = (what: string, name: string | null): void => say(eng.gear.unequip(what, props.actor), `${name ?? '這一件'}脫下來了。`)
const putOn = (): void => {
  if (!pick.value) return
  const why = eng.gear.equip(pick.value, undefined, props.actor)
  if (!why) pick.value = ''
  say(why, '換上了。')
}
const dyeBlock = (uid: string): string | null => eng.dye.block({ uid, by: 'shop', actor: props.actor })
</script>

<template>
  <section v-if="view" class="pdress" data-partner-dress :data-actor="actor">
    <p class="h">身上的穿著<Hint title="替夥伴換衣服">脫下、換上、染色的做法和你自己換衣服一樣；被鎖住的格子（事件、任務、打工要求對方穿的）不能動，每個鎖旁邊都寫著原因。換上的衣物從你的背包拿。</Hint></p>
    <p v-if="away" class="empty-note" data-pd-away>{{ away }}只能看穿著，不能換、脫、染。</p>
    <div v-if="!rows.length" class="empty-note" data-pd-empty>{{ who }}身上沒有穿著什麼。</div>
    <div v-for="s in rows" :key="s.slot" class="prow" :data-pd-slot="s.slot" :data-locked="s.locked ? 'true' : undefined">
      <span class="sn">{{ slotName(s.slot) }}</span>
      <b>{{ s.name ?? '（空）' }}</b>
      <ReasonButton v-if="s.item" sm :reason="away ?? eng.gear.unequipBlock(s.slot, actor)" data-pd-takeoff @go="takeOff(s.item!, s.name)">脫下</ReasonButton>
      <ReasonButton v-if="s.item" sm :reason="away ?? (s.locked ? s.reason : dyeBlock(s.item))" data-pd-dye @go="ui.open('dye', { uid: s.item, actor, label: s.name ?? undefined })">染色</ReasonButton>
      <small v-if="s.locked" class="blocking" data-pd-lock>{{ s.reason }}</small>
      <ItemInfo v-if="s.item" class="pinfo" :id="infoIdOf(eng.gear.inventory(), s.item)" fold data-pd-info />
    </div>
    <template v-if="carry.length || taken.length">
      <p class="h">手上帶的</p>
      <div v-for="t in taken" :key="`taken-${t.slot}`" class="prow" :data-pd-taken="t.slot"><span class="sn">{{ slotName(t.slot) }}</span><b>{{ t.name }}</b></div>
      <div v-for="c in carry" :key="c.slot" class="prow" :data-pd-carry="c.slot">
        <span class="sn">{{ slotName(c.slot) }}</span>
        <b>{{ c.name }}<template v-if="takenIn(c.slot)">（留在背包，放下機甲才帶）</template></b>
        <ReasonButton sm :reason="away ?? eng.gear.unequipBlock(c.slot, actor)" data-pd-stow @go="takeOff(c.item, c.name)">收起</ReasonButton>
        <ItemInfo class="pinfo" :id="infoIdOf(eng.gear.inventory(), c.item)" fold data-pd-info />
      </div>
    </template>
    <div class="put">
      <select v-model="pick" class="inp" :disabled="!!away" aria-label="從背包換上" data-pd-pick>
        <option value="">從背包換上……</option>
        <option v-for="b in bag" :key="b.what" :value="b.what">{{ b.name }}</option>
      </select>
      <ReasonButton sm :reason="away ?? (pick ? null : '先從背包挑一件。')" data-pd-puton @go="putOn">換上</ReasonButton>
    </div>
  </section>
</template>

<style scoped>
.pdress { padding: var(--space-3) var(--space-4); background: var(--bg-2); display: grid; gap: var(--space-3); }
.prow { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); font-size: var(--fs-sm); }
.pinfo { flex-basis: 100%; }
.sn { color: var(--ink-3); min-width: 3em; }
.put { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
</style>
