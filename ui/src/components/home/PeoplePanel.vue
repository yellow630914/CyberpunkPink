<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine, type ActOutcome } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { leftText, pct } from '../../lib/homeView'
import { heOf } from '../../lib/peopleView'

/**
 * 人（UI 第 12 節）：主角、住戶（留宿、同居、契約人）與效果、訪客與剩多久、家務與週薪；請住進來先顯示機率、請離開先確認、送走訪客、留下來過夜；雇與辭；
 * 最下面是「這一週有人找上門的機會」與式子的每一項。名單、效果、住不下的原因、機率、能不能做與原因全是引擎的（peopleView、…Chance、…Block、visitChance）。
 */
const props = defineProps<{ base: string }>()
const e = useEngine()
const ui = useUi()
const pv = computed(() => e.home.people(props.base))
const visit = computed(() => e.home.visit())
const known = computed(() => e.home.knownPeople())
const jobs = computed(() => e.home.jobs())
const who = ref('')
/** 他／她／對方：照那個人的性別（heOf）；id 對不上是「對方」 */
const heId = (id: string | null | undefined): string => heOf(id ? e.people.npc(id) : null)
const jobPick = ref('')
const alt = ref(false)
/** 看門的：付保護費給哪個勢力（M7-npc-gaps；職位資料有「看門」的效果才列，不寫就用職位自己的勢力）。耳目、被駭的旗標不給畫面看 */
const faction = ref('')
const traits = computed(() => (jobSel.value ? e.home.jobTraits(jobSel.value.id) : null))
const factions = computed(() => e.home.factions())
const hireOpts = (extra: Record<string, unknown> = {}) => ({ ...(alt.value ? { mode: 'alt' as const } : {}), ...(traits.value?.guard && faction.value ? { faction: faction.value } : {}), ...extra })
const confirming = ref<string | null>(null)
// 換了一局（讀檔）：上一局挑的人與選項收掉（fix-v016 S7）
watch(() => `${e.newGameSeq}|${e.loadSeq}`, () => { who.value = ''; jobPick.value = ''; alt.value = false; faction.value = ''; confirming.value = null })
const KIND: Record<string, string> = { lodger: '留宿', cohabit: '同居', contract: '契約人', staff: '家務', visitor: '訪客' }
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const odds = (o: { chance: number; dc: number; bonus: number; skill: string } | null): string => (o ? `成功率 ${pct(o.chance)}（DC ${o.dc}，加值 ${o.bonus}，${skillName(o.skill)}）` : '')
async function run(p: Promise<ActOutcome>, fallback: string) {
  const r = await p
  const why = failText(r, fallback)
  if (why) ui.toast(why, 'warn')
  else ui.toast(lastReport(r)?.outcome.summary ?? '好了。')
}
async function askLeave(npc: string) {
  if (confirming.value !== npc) { confirming.value = npc; return }
  confirming.value = null
  await run(e.home.askLeave(npc), '現在請不走。')
}
const wageText = (j: { wage: number; wage_range?: [number, number] }): string => (j.wage_range ? `${j.wage_range[0]}～${j.wage_range[1]}` : `${j.wage}`)
const jobSel = computed(() => jobs.value.find((j) => j.id === jobPick.value) ?? jobs.value[0] ?? null)
const VISIT_ROWS = computed(() => {
  const v = visit.value
  if (!v) return []
  return [
    { k: '來的勢力', v: e.contentName('faction', v.faction) ?? v.faction },
    { k: '敵對值', v: String(v.hostility) },
    { k: '隱蔽', v: String(v.conceal) },
    { k: '看門的', v: `−${v.guard}%` },
    ...(v.shop_bonus ? [{ k: '黑診所的加成', v: `+${v.shop_bonus}` }] : []),
    { k: '曝光', v: v.exposed ? '是（已經被找到了）' : '沒有' },
    { k: '算出來', v: `${v.raw}%` },
    { k: '擲幾次', v: String(v.rolls) },
  ]
})
</script>

<template>
  <div class="ppl" data-people-panel>
    <div v-if="!pv" class="empty-note">安全屋沒有住戶，只能睡、存東西、躲。</div>
    <template v-else>
      <p class="sub k" data-people-count>同住 {{ pv.residents.used }} 位（最多 {{ pv.residents.cap }}）・家務 {{ pv.chores.used }} 項（最多 {{ pv.chores.cap }}）・訪客 {{ pv.visitors.now }} 位（最多 {{ pv.visitors.cap }}）・床 {{ pv.beds.total }} 張</p>
      <div class="pp me"><span class="dot me" /><b>你</b><small>主角</small></div>
      <div v-for="(p, i) in pv.people" :key="(p.npc ?? p.job_id ?? p.job ?? '') + p.kind + i" class="pp row" :class="{ 'is-unavailable': p.fits === false }" :data-person="p.npc ?? p.job"  :data-job-id="p.job_id" :data-kind="p.kind">
        <span class="dot" :class="p.kind" />
        <div class="who">
          <b>{{ p.name }}</b>
          <small>{{ KIND[p.kind] }}<template v-if="p.job_name">・{{ p.job_name }}</template><template v-if="p.mode === 'alt'" data-mode>・看家</template><template v-if="p.room_name">・在{{ p.room_name }}</template>
            <template v-if="p.wage !== undefined">・<MoneyTag kind="acc" :amount="p.wage" :size="11" />／週</template>
            <template v-if="p.left_minutes !== undefined">・還剩 {{ leftText(p.left_minutes) }}</template><template v-if="p.overnight">・過夜</template></small>
          <small v-if="p.note" :class="{ warn: p.fits === false }" data-note>{{ p.note }}</small>
        </div>
        <div class="acts">
          <template v-if="p.kind === 'lodger' || p.kind === 'cohabit'">
            <template v-if="confirming === p.npc">
              <span class="ask">{{ p.kind === 'cohabit' ? '同居的人搬走會掉親密度。' : `${heId(p.npc)}會搬走。` }}確定嗎？</span>
              <button type="button" class="btn sm" data-confirm v-reveal-ask @click="askLeave(p.npc!)">確定</button>
              <button type="button" class="btn sm" @click="confirming = null">取消</button>
            </template>
            <ReasonButton v-else sm :reason="e.home.askLeaveBlock(p.npc!)" data-ask-leave @go="askLeave(p.npc!)">請{{ heId(p.npc) }}搬走</ReasonButton>
          </template>
          <template v-else-if="p.kind === 'contract'"><button type="button" class="btn sm" @click="ui.openRoot('contract')">契約面板</button></template>
          <template v-else-if="p.kind === 'visitor'">
            <ReasonButton sm :reason="e.home.seeOffBlock(p.npc!)" data-see-off @go="run(e.home.seeOff(p.npc!), '現在送不走。')">送走</ReasonButton>
            <ReasonButton sm :reason="e.home.stayOverBlock(p.npc!)" data-stay @go="run(e.home.stayOver(p.npc!), '現在留不住。')">留{{ heId(p.npc) }}過夜</ReasonButton>
            <ReasonButton sm :reason="e.home.stayOverBlock(p.npc!, true)" data-stay-shared @go="run(e.home.stayOver(p.npc!, true), '現在留不住。')">同床</ReasonButton>
          </template>
          <template v-else-if="p.kind === 'staff'">
            <template v-if="e.home.jobTraits(p.job!)?.hackable">
              <span v-if="e.home.reflashed(p.job_id!)" class="tag" data-reflashed>同人韌體</span>
              <ReasonButton v-else sm :reason="e.home.reflashBlock(p.job_id ?? p.job!)" data-reflash @go="run(e.home.reflash(p.job_id ?? p.job!), '現在換不了。')">換同人韌體</ReasonButton>
            </template>
            <ReasonButton sm :reason="e.home.fireBlock(p.job_id ?? p.job!)" data-fire @go="run(e.home.fire(p.job_id ?? p.job!), '現在辭不了。')">辭掉</ReasonButton>
          </template>
        </div>
      </div>
      <p class="h" style="margin-top: var(--space-4)">家務 {{ pv.chores.used }}／{{ pv.chores.cap }}・週薪合計 <MoneyTag kind="acc" :amount="pv.wage_total" :size="12" />
        <Hint title="家務">工錢是每週帳單的一項；同一個職位雇兩個人，效果只算一個。缺家具的職位沒有效果。</Hint></p>
      <div v-if="pv.exposed.length" class="exposed" data-exposed>曝光中：{{ pv.exposed.map((f) => e.contentName('faction', f) ?? f).join('、') }}（搬家可以解除）</div>

      <p class="h" style="margin-top: var(--space-4)">找人</p>
      <div class="pick">
        <label class="sr-only" for="home-who">認識的人</label>
        <select id="home-who" v-model="who" class="sel" data-who>
          <option value="">挑一個認識的人……</option>
          <option v-for="n in known" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
      </div>
      <div v-if="who" class="rows" data-who-rows>
        <div class="line"><span>留宿（名冊上的人）</span><small>不用擲</small><ReasonButton sm :reason="e.home.inviteBlock(who, 'lodger')" data-invite-lodger @go="run(e.home.invite(who, 'lodger'), '現在請不進來。')">請{{ heId(who) }}留宿</ReasonButton></div>
        <div class="line"><span>同居</span><small data-odds-cohabit>{{ e.home.inviteBlock(who, 'cohabit') === null ? odds(e.home.inviteChance(who)) : '現在還不行' }}</small><ReasonButton sm :reason="e.home.inviteBlock(who, 'cohabit')" data-invite-cohabit @go="run(e.home.invite(who, 'cohabit'), '現在請不進來。')">請{{ heId(who) }}同居</ReasonButton></div>
        <div class="line"><span>帶回來坐坐</span><small data-odds-bring>{{ e.home.bringBlock(who) === null ? odds(e.home.bringChance(who)) : '現在還不行' }}</small><ReasonButton sm :reason="e.home.bringBlock(who)" data-bring @go="run(e.home.bringHome(who), '現在帶不回來。')">帶{{ heId(who) }}回來</ReasonButton></div>
      </div>
      <div v-if="jobs.length" class="rows" data-hire>
        <div class="pick">
          <label class="sr-only" for="home-job">家務的職位</label>
          <select id="home-job" :value="jobSel?.id" class="sel" data-job @change="jobPick = ($event.target as HTMLSelectElement).value">
            <option v-for="j in jobs" :key="j.id" :value="j.id">{{ j.name }}（週薪 {{ wageText(j) }}）</option>
          </select>
          <label v-if="jobSel?.alt" class="chk"><input v-model="alt" type="checkbox" data-job-alt /> 看家</label>
        </div>
        <p v-if="jobSel?.how" class="t-fine">{{ jobSel.how }}</p>
        <div v-if="traits?.guard" class="pick" data-hire-faction>
          <label for="home-faction" class="k">保護費付給</label>
          <select id="home-faction" v-model="faction" class="sel" data-faction>
            <option value="">職位預設的勢力</option>
            <option v-for="f in factions" :key="f.id" :value="f.id">{{ f.name }}</option>
          </select>
          <Hint title="保護費">看門的人每週收的保護費，是付給某個勢力的；那個勢力對你的好感，每週會變好一點。</Hint>
        </div>
        <div v-if="jobSel" class="line">
          <span>派遣來做</span><small>{{ jobSel.needs ? '要有對應的家具' : '' }}</small>
          <ReasonButton sm :reason="e.home.hireBlock(jobSel.id, hireOpts())" data-hire-btn @go="run(e.home.hire(jobSel.id, hireOpts()), '現在雇不了。')">雇</ReasonButton>
        </div>
        <div v-if="jobSel && who" class="line">
          <span>請{{ heId(who) }}來做</span><small data-odds-hire>{{ odds(e.home.hireChance(who)) }}</small>
          <ReasonButton sm :reason="e.home.hireBlock(jobSel.id, hireOpts({ npc: who }))" data-hire-npc @go="run(e.home.hire(jobSel.id, hireOpts({ npc: who })), '現在請不動。')">請{{ heId(who) }}做</ReasonButton>
        </div>
      </div>

      <div v-if="visit" class="visit" data-visit>
        <span>這一週有人找上門的機會 <b data-visit-chance>{{ visit.chance }}%</b></span>
        <Hint title="上門的機率">
          <ul class="parts"><li v-for="r in VISIT_ROWS" :key="r.k">{{ r.k }} <b>{{ r.v }}</b></li></ul>
          <p>每週一擲一次（敵對值很高時擲兩次），中了就有人找上門；曝光之後機率更高。</p>
        </Hint>
      </div>
    </template>
  </div>
</template>

<style scoped>
.ppl { margin-top: var(--space-4); display: grid; gap: var(--space-2); }
.sub { margin: 0 0 var(--space-2); }
.pp { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); font-size: var(--fs-ui); }
.pp.row { align-items: flex-start; flex-wrap: wrap; }
.who { flex: 1; min-width: 140px; display: grid; gap: var(--space-1); }
.who small, .pp small { color: var(--ink-3); font-size: var(--fs-fine); display: inline-flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.warn { color: var(--warn) !important; }
.acts { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
.ask { font-size: var(--fs-fine); color: var(--warn); }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ink-3); flex: none; margin-top: var(--space-2); }
.dot.me { background: var(--a); } .dot.lodger, .dot.cohabit, .dot.contract { background: var(--ram); } .dot.visitor { background: var(--ap); } .dot.staff { background: var(--b); }
.pick { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.sel { font: 800 var(--fs-sm) var(--font); padding: var(--space-2) var(--space-3); background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--a); color: var(--ink); max-width: 100%; }
.rows { display: grid; gap: var(--space-2); margin-top: var(--space-3); }
.line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-1) var(--space-3); align-items: center; background: var(--bg-2); padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); }
.line small { grid-column: 1 / -1; order: 3; color: var(--ink-3); font-size: var(--fs-fine); }
.line small:empty { display: none; }
.chk { font-size: var(--fs-sm); display: inline-flex; gap: var(--space-2); align-items: center; }
.exposed { color: var(--warn); font-size: var(--fs-sm); margin-top: var(--space-2); }
.visit { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); font-size: var(--fs-sm); }
.parts { margin: 0 0 var(--space-3); padding: 0 0 0 var(--space-5); }
</style>
