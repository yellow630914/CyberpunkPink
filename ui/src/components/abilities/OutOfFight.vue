<script setup lang="ts">
import { computed, reactive } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { NEXT_JOB, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { richText } from '../../lib/skillView'

/**
 * 戰鬥外的預備與姿態（SKILLS 1.11；M7-deferred-entry）：技能樹對話框最上面一塊，主角或隊上的人會預備技能或姿態才出現；隊友的列前面寫是誰。
 * 只編排：能不能預備（要先裝上、要選人、每件委託的次數、戰鬥中）與能不能開姿態都是引擎的 prepBlock、stanceBlock，灰掉時原因逐字用引擎的；
 * 預備好的是引擎記在角色身上的，剩多久（left）與提示（hint）是引擎的 prepView 寫好的，畫面照抄；預備與開姿態走 stores/engine.ts 的 abilities.prep、abilities.stance，報告進紀錄。
 */
const e = useEngine()
const ui = useUi()
const preps = computed(() => e.abilities.prep.list())
const stances = computed(() => e.abilities.stance.list())
const prepared = computed(() => e.abilities.prep.prepared())
const people = computed(() => e.abilities.prep.people())
const current = computed(() => e.abilities.stance.current())
/** 一列的鑰匙：隊友的列（who 有值）後面加上是誰 */
const keyOf = (r: { id: string; who?: string }): string => (r.who ? `${r.id}@${r.who}` : r.id)
const isOn = (r: { id: string; who?: string }): boolean => e.abilities.stance.current(r.who) === r.id
/** 現在開著的姿態：主角的寫名字，隊友的前面加上是誰 */
const nowText = computed(() => [
  ...(current.value ? [stances.value.find((s) => !s.who && s.id === current.value)?.name ?? current.value] : []),
  ...stances.value.filter((s) => s.who && isOn(s)).map((s) => `${s.whoName}・${s.name}`),
].join('、') || '沒有')
/** 每個要選人的預備各自選的人 */
const who = reactive<Record<string, string>>({})
/** 要說算在哪一件委託的預備，手上不只一件時各自選的那一件（沒選是最近接的）；後門另外可以選「下一件委託」，只有一件在手上也要選 */
const jobs = computed(() => e.abilities.prep.jobs())
const job = reactive<Record<string, string>>({})
const blockOf = (ab: { id: string; who?: string }): string | null => e.abilities.prep.block(ab.id, who[keyOf(ab)], ab.who, job[keyOf(ab)])
const costOf = (slot: number | undefined): string => (slot ? `花 ${slot} 個時段` : '不花時段')
const textOf = (ab: { text: string; prep?: { text?: string } | null }): string => ab.prep?.text ?? ab.text

function doPrep(ab: { id: string; name: string; who?: string }): void {
  const r = e.abilities.prep.do(ab.id, who[keyOf(ab)], ab.who, job[keyOf(ab)])
  if (r.why) { ui.toast(r.why, 'warn'); return }
  ui.toast(r.lines[0] ?? e.madeSummary() ?? `預備了${ab.name}。`)
}
function toggleStance(ab: { id: string; who?: string }): void {
  const why = e.abilities.stance.set(ab.id, ab.who)
  if (why) ui.toast(why, 'warn')
  else ui.toast(e.madeSummary() ?? '好了。')
}
</script>

<template>
  <section v-if="preps.length || stances.length" class="panel cut pad oof" data-out-panel>
    <p class="h">備戰<Hint title="預備與姿態">預備：花一點時間先做好，下一場戰鬥（或同一件委託裡的戰鬥）會帶進去，用掉就清除。姿態：戰鬥外也能開啟；開著時，帶有對應標籤的檢定有加成，開打時還開著，就會帶進戰鬥。要先把技能裝進橋（角色的「橋」分頁）。變灰的按鈕點開可看原因。</Hint></p>

    <div class="cols">
      <div class="col" data-prep-list>
        <p class="h2">預備</p>
        <article v-for="ab in preps" :key="keyOf(ab)" class="item cut-sm" :data-prep="ab.id" :data-who="ab.who">
          <header><b><template v-if="ab.whoName">{{ ab.whoName }}・</template>{{ ab.name }}</b><small class="k">{{ costOf(ab.prep?.slot) }}</small></header>
          <p class="txt"><template v-for="(t, i) in richText(textOf(ab))" :key="i"><b v-if="t.bold">{{ t.text }}</b><template v-else>{{ t.text }}</template></template></p>
          <div class="go">
            <label v-if="ab.prep?.target === 'person'" class="pick">
              <span class="k">對象</span>
              <select v-model="who[keyOf(ab)]" class="inp" :data-prep-target="keyOf(ab)">
                <option value="">（選一個人）</option>
                <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
            <label v-if="ab.forJob && jobs.length > (ab.forNext ? 0 : 1)" class="pick">
              <span class="k">委託</span>
              <select class="inp" :value="job[keyOf(ab)] ?? jobs[0]!.id" :data-prep-job="keyOf(ab)" @change="job[keyOf(ab)] = ($event.target as HTMLSelectElement).value">
                <option v-for="j in jobs" :key="j.id" :value="j.id">{{ j.title }}</option>
                <option v-if="ab.forNext" :value="NEXT_JOB">下一件委託</option>
              </select>
            </label>
            <ReasonButton sm pri :reason="blockOf(ab)" :data-act="`prep:${keyOf(ab)}`" @go="doPrep(ab)">準備</ReasonButton>
          </div>
          <p v-if="blockOf(ab)" class="k why" data-prep-why>{{ blockOf(ab) }}</p>
        </article>
        <div v-if="!preps.length" class="empty-note">還沒有學預備技能。</div>
      </div>

      <div class="col" data-stance-list>
        <p class="h2">姿態</p>
        <p class="k" data-stance-now>目前的姿態：<b>{{ nowText }}</b></p>
        <article v-for="ab in stances" :key="keyOf(ab)" class="item cut-sm" :class="{ on: isOn(ab) }" :data-stance="ab.id" :data-who="ab.who">
          <header><b><template v-if="ab.whoName">{{ ab.whoName }}・</template>{{ ab.name }}</b><small v-if="isOn(ab)" class="tag" data-stance-on>開著</small></header>
          <p class="txt"><template v-for="(t, i) in richText(ab.text)" :key="i"><b v-if="t.bold">{{ t.text }}</b><template v-else>{{ t.text }}</template></template></p>
          <div class="go"><ReasonButton sm :pri="!isOn(ab)" :reason="e.abilities.stance.block(ab.id, ab.who)" :data-act="`stance:${keyOf(ab)}`" @go="toggleStance(ab)">{{ isOn(ab) ? '收起姿態' : '進入姿態' }}</ReasonButton></div>
          <p v-if="e.abilities.stance.block(ab.id, ab.who)" class="k why" data-stance-why>{{ e.abilities.stance.block(ab.id, ab.who) }}</p>
        </article>
        <div v-if="!stances.length" class="empty-note">還沒有學姿態。</div>
      </div>

      <div class="col" data-prepared-list>
        <p class="h2">現在準備好的</p>
        <ul v-if="prepared.length" class="plist">
          <li v-for="p in prepared" :key="keyOf(p)" :data-prepared="p.id" :data-who="p.who">
            <span class="pn"><b><template v-if="p.whoName">{{ p.whoName }}・</template>{{ p.name }}</b><Hint :title="p.name">{{ p.hint }}</Hint></span>
            <small class="k" data-prepared-left>{{ p.left }}</small>
            <small v-if="p.targetName" class="k">對象 {{ p.targetName }}</small>
            <small v-if="p.keyLabel" class="k">綁在 {{ p.keyLabel }}</small>
          </li>
        </ul>
        <div v-else class="empty-note" data-prepared-none>沒有準備好的東西。</div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.oof { display: grid; gap: var(--space-4); margin-bottom: var(--space-4); }
.h, .h2 { margin: 0; font-weight: 800; }
.h2 { font-size: var(--fs-sm); color: var(--ink-2); }
.cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); align-items: start; }
.col { display: grid; gap: var(--space-3); min-width: 0; }
.item { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); }
.item.on { box-shadow: inset 0 0 0 2px var(--a); }
.item header { display: flex; gap: var(--space-3); align-items: baseline; justify-content: space-between; flex-wrap: wrap; }
.txt { margin: 0; font-size: var(--fs-sm); line-height: 1.6; overflow-wrap: anywhere; }
.go { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 500 var(--fs-sm) var(--font); min-width: 0; }
.pick { display: flex; gap: var(--space-2); align-items: center; }
.why { color: var(--warn); margin: 0; }
.plist { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.pn { display: flex; gap: var(--space-2); align-items: center; }
.plist li { display: grid; gap: var(--space-1); }
@media (max-width: 900px) {
  .cols { grid-template-columns: minmax(0, 1fr); }
}
</style>
