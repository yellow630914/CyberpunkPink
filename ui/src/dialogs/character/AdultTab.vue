<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { organsOf } from '@engine/src'
import { privateOptions, privateText } from '@engine/src/features/creation'
import type { LookPrivate } from '@engine/src/features/creation'
import { useUi } from '../../stores/ui'
import TrackBar from '../../components/TrackBar.vue'
import Hint from '../../components/Hint.vue'
import { useEngine } from '../../stores/engine'
import { LORE_SLOTS, LORE_SLOT_NAME } from '../../lib/contractView'
import { useSettings } from '../../stores/settings'
import MountList from '../../components/scene/MountList.vue'
import { mountRows } from '../../lib/scene/mountView'
import { hidesIntimate } from '../../lib/scene/sceneView'
import { sexFavoriteName } from '../../lib/peopleView'
import { NIGHT_TREE } from '../../lib/nightView'

/**
 * 角色的「成人」分頁（UI 8.2 節，LEWD_SYSTEM 第 1、5 節、3.4 節）：橋參數四項（一排小條，效果句在橋分頁）、夜課的入口（一行：體悟與已學幾項；夜課本身在技能樹的「夜課」，0lj-C）、豔名各區一列標籤、性經歷的紀錄；
 * 右欄是傾向：四條軸 0～5 每軸一行，標籤是膠囊，「深」的粉底加一個「深」字。潛在的標籤與被篩選關掉的標籤都不顯示。只看。
 */
const eng = useEngine()
/** 找過主角的流竄 AI（引擎的 lureView：順著、拒絕、問過幾次，揭開了哪幾格「牠的事」，沒揭開的寫問號） */
const lures = computed(() => eng.lure.view())
const loreOf = (row: { lore: Array<{ slot: string; text: string }> }, slot: string): string | null => row.lore.find((l) => l.slot === slot)?.text ?? null
const st = useSettings()
const ui = useUi()
/** 建角之後也能改私處的描述：現在的樣子、選項、組字、改的動作都是引擎的（creation.private：privateOf、privateOptions、privateText、privateDraft）；性別看主角現在的性別 */
const gender = computed(() => eng.pc?.gender)
const current = computed(() => eng.creation.privateNow())
/** 私處的組：明寫了器官（手術之後）照器官，沒寫照性別（核心的 organsOf）；舊存檔不變 */
const organs = computed(() => organsOf(gender.value, current.value))
const privOpts = computed(() => privateOptions(gender.value, organs.value))
const privLine = computed(() => privateText(current.value, gender.value))
const editing = ref(false)
const draft = reactive<Record<string, string>>({})
function startEdit() {
  const cur = current.value
  for (const grp of privOpts.value.groups) { draft[`${grp.key}_size`] = cur[grp.key]?.size ?? ''; draft[`${grp.key}_shape`] = cur[grp.key]?.shape ?? '' }
  draft.detail = cur.detail ?? ''; draft.text = cur.text ?? ''
  editing.value = true
}
async function saveEdit() {
  const out: LookPrivate = {}
  const keep = current.value
  // 不屬於現在性別的那一組保留不刪（CHARACTER 1.2 節）
  for (const key of ['penis', 'vulva'] as const) if (keep[key] && !privOpts.value.groups.some(x => x.key === key)) out[key] = keep[key]
  for (const grp of privOpts.value.groups) {
    const size = draft[`${grp.key}_size`], shape = draft[`${grp.key}_shape`]
    if (size || shape) out[grp.key] = { ...(size ? { size } : {}), ...(shape ? { shape } : {}) }
  }
  if (draft.detail) out.detail = draft.detail
  if (draft.text) out.text = draft.text
  const r = await eng.creation.setPrivate(Object.keys(out).length > 0 ? out : null)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在改不了。', 'warn'); return }
  editing.value = false
  ui.toast('私處的描述改好了。之後的場景與正文照新的寫。')
}
/**
 * 掛在身上的東西（0kn-S4 掛載）：場景結束時帶出場的，主角與別的角色各列一組；資料是引擎的 mountInfos。
 * 「解開」走 store 的 scene.unmount（包 unmountDraft：有鑰匙免檢定 1 分鐘、沒有鑰匙擲機械檢定 10 分鐘）；store 還沒接上時只提示、不自己算。
 */
const mounts = computed(() => mountRows(eng.state, eng.creation.entryOf))
const sceneOn = computed(() => eng.scene.active())
const hideIntimate = computed(() => hidesIntimate(eng.scene.contentOff()))
const unmounting = ref(false)
async function unmount(actor: string, item: string): Promise<void> {
  if (sceneOn.value) { ui.toast('場景進行中：要在場景裡用「解開」這個行動。', 'warn'); return }
  if (unmounting.value) return
  const call = (eng.scene as unknown as { unmount?: (actor: string, item: string) => Promise<string | null> | string | null }).unmount
  if (!call) { ui.toast('這裡還不能解開：場外的解開還沒接上。', 'warn'); return }
  unmounting.value = true
  try {
    const why = await call.call(eng.scene, actor, item)
    if (why) ui.toast(why, 'warn')
  } finally { unmounting.value = false }
}
/** 橋參數：和「橋與義體」分頁同一份（引擎的有效值與基本值；義體、藥、調校改的都算進去）。每一項的效果句（引擎給的 effect）只寫在橋分頁，這裡不重複 */
const params = computed(() => eng.body.bridgeParams())
const PARAM_COLOR: Record<string, string> = { sensitivity: 'var(--sink)', tolerance: 'var(--ram)', craving: 'var(--a)', docility: 'var(--ep)' }
/** 傾向、性經歷、豔名、體悟：全部讀引擎（store 的 adult、night），這個分頁只看 */
const axes = computed(() => eng.adult.tendency())
const sex = computed(() => eng.adult.sex())
/** 最喜歡的人要顯示的字：人已經不在（路過的人）就用記錄裡當時存的名字，不顯示內部 id（0ku-2） */
const favoriteText = computed<string | null>(() => {
  if (sex.value.favorite === null) return null
  const pc = eng.state.pc
  const rec = pc ? (eng.state.actors[pc]?.ext.sex_record as { favorite?: unknown; names?: unknown } | undefined) : undefined
  const id = typeof rec?.favorite === 'string' ? rec.favorite : null
  return id ? sexFavoriteName(id, eng.state.actors[id]?.name, rec) : sex.value.favorite
})
const fame = computed(() => eng.adult.fame())
const insight = computed(() => eng.night.list()?.insight ?? 0)
/** 夜課入口那一行的「已學幾項」：數引擎夜課清單裡狀態是學會了的技能 */
const nightLearned = computed(() => (eng.night.list()?.branches ?? []).reduce((n, b) => n + b.skills.filter((x) => x.status === 'learned').length, 0))
</script>

<template>
  <section class="ad">
    <div class="stack">
      <div class="panel cut pad">
        <p class="h">橋參數<Hint>這個數值的範圍是 0～100，在世界裡是改造師量得出來、寫在病歷上的硬體規格。經歷會慢慢推高它；改造師可以直接調整，藥物會暫時改變它，治療可以讓它降回來。每一項的效果在「橋」分頁。</Hint></p>
        <p v-if="!params" class="empty-note" data-no-bridge>沒有橋，沒有橋參數。</p>
        <div v-else class="params">
          <div v-for="p in params" :key="p.id" class="param" :data-param="p.id">
            <TrackBar :label="p.name" :value="p.value" :max="100" :color="PARAM_COLOR[p.id] ?? 'var(--a)'" />
            <small>有效值 <b data-param-value>{{ p.value }}</b>・基本 <span data-param-base>{{ p.base }}</span></small>
          </div>
        </div>
      </div>
      <div v-if="st.s.filterIntimateBody" class="panel cut pad" data-privates :data-organs="organs.join('+')">
        <template v-if="!editing">
          <div class="pline">
            <b class="h">私處<Hint>這是建立角色第 1 步寫下的外觀描述，之後也能在這裡修改（例：做過手術、換了私密義體、剃了毛）。成人場景與 AI 寫正文時會用到。所有角色都是成年人。內容篩選關掉「身體的私密描寫」時，這一格不顯示。</Hint></b>
            <span v-if="privLine" class="t-fine grow" data-privates-line>{{ privLine }}</span>
            <span v-else class="empty-note grow">（不寫）</span>
            <button type="button" class="btn sm" data-edit-privates @click="startEdit">改描述</button>
          </div>
        </template>
        <div v-else class="pedit">
          <p class="h">私處</p>
          <template v-for="grp in privOpts.groups" :key="grp.key">
            <label class="fld"><span class="k">{{ grp.name }}：{{ grp.sizeName }}</span><select v-model="draft[`${grp.key}_size`]" class="inp" :aria-label="grp.sizeName"><option value="">（不選）</option><option v-for="o in grp.size" :key="o">{{ o }}</option></select></label>
            <label class="fld"><span class="k">{{ grp.name }}：{{ grp.shapeName }}</span><select v-model="draft[`${grp.key}_shape`]" class="inp" :aria-label="grp.shapeName"><option value="">（不選）</option><option v-for="o in grp.shape" :key="o">{{ o }}</option></select></label>
          </template>
          <label class="fld"><span class="k">細節</span><select v-model="draft.detail" class="inp" aria-label="私處的細節"><option value="">（不寫）</option><option v-for="o in privOpts.detail" :key="o">{{ o }}</option></select></label>
          <label class="fld"><span class="k">補充（選用）</span><input v-model="draft.text" class="inp" placeholder="用自己的話寫，例：左邊大腿內側有一顆小痣" data-privates-input></label>
          <div class="go left"><button type="button" class="btn sm" @click="editing = false">取消</button><button type="button" class="btn sm pri" data-save-privates @click="saveEdit">存下來</button></div>
        </div>
      </div>
      <div class="panel cut pad nline" data-night-entry>
        <p class="h">夜課<Hint>五個分支的夜課在技能樹的「夜課」。學一招要花體悟；體悟從成人場景與成人事件來，不能用歷練點換。</Hint></p>
        <span class="grow">體悟 <b style="color: var(--a)" data-adult-insight>{{ insight }}</b>・已學 {{ nightLearned }} 項</span>
        <button type="button" class="btn sm" data-act="to-night" @click="ui.open('skills', { tree: NIGHT_TREE })">到技能樹看夜課</button>
      </div>
      <MountList :rows="mounts" :hide="hideIntimate" :scene-on="sceneOn" :busy="unmounting" @unmount="unmount" />
      <div v-if="lures.length" class="panel cut pad" data-lures>
        <p class="h">找過你的流竄 AI<Hint>牠們會在你登入、長休醒來或沉溺過高時找上你。你順著牠、拒絕或問牠是誰，都會留下紀錄；問牠是誰會揭開一格「牠的事」，沒揭開的顯示問號。累計次數與線索由遊戲計算，顯示在這裡。</Hint></p>
        <div v-for="a in lures" :key="a.id" class="ai" :data-lure="a.id">
          <div class="aih"><b>{{ a.name }}</b><span class="tag" data-follow>順著 {{ a.follow }} 次</span><span class="tag">拒絕 {{ a.refused }}</span><span class="tag">問過 {{ a.asked }}</span><span v-if="a.clue" class="tag hot" data-clue>有線索</span><span v-if="a.kiss" class="tag warn" data-kiss>身上有牠的吻</span></div>
          <div v-for="slot in LORE_SLOTS" :key="slot" class="kv" :data-lore="slot" :data-unknown="loreOf(a, slot) === null"><span>{{ LORE_SLOT_NAME[slot] }}</span><b :class="{ q: loreOf(a, slot) === null }">{{ loreOf(a, slot) ?? '？' }}</b></div>
        </div>
      </div>
      <div class="panel cut pad">
        <p class="h">豔名<Hint>每一區各自記錄，範圍 0～100：表示這一區有多少人看過你、認得你的身體。它和街頭信譽分開計算。誘惑與表演會增加這個數值；數值越高，被認出來的機率也越高。</Hint></p>
        <div class="fame">
          <span v-for="d in fame" :key="d.id" class="pill fc" :class="{ here: d.here }" :data-fame="d.id">{{ d.name }} <b class="mono">{{ d.value }}</b></span>
        </div>
      </div>
      <div class="panel cut pad">
        <p class="h">紀錄<Hint>性經歷記錄：AI 在場景結束後，記下誰和誰、做了哪一種、第一次是何時、最喜歡的人。AI 之後寫到這個人時，會把這份記錄當成記憶使用。回退時這份記錄會保留。</Hint></p>
        <div class="recs">
        <div class="kv"><span>次數</span><b data-sex-times>{{ sex.times }}</b></div>
        <div class="kv"><span>親密過幾位</span><b data-sex-partners>{{ sex.partners }}</b></div>
        <div v-if="sex.services > 0" class="kv"><span>做過幾次服務</span><b data-sex-services>{{ sex.services }}</b></div>
        <div class="kv"><span>第一次</span><b data-sex-first>{{ sex.first ? `${sex.first.who}${sex.first.note ? `・${sex.first.note}` : ''}` : '還沒有' }}</b></div>
        <div class="kv"><span>最喜歡的人</span><b data-sex-favorite>{{ favoriteText ?? '還沒有' }}</b></div>
        <div class="kv"><span>契約</span><b data-contract-line>持約 {{ eng.contract.held().length }}・身上 {{ eng.contract.bound() ? 1 : 0 }}</b></div>
        </div>
      </div>
    </div>
    <aside class="panel cut pad">
      <p class="h">傾向<Hint>四條軸各分 0～5 級；標籤只有沒有、有、深三種狀態。傾向沒有好壞，也不影響戰鬥數值。做了對應的事，那一軸會慢慢累積；「有」要變成「深」，需要靠事件。</Hint></p>
      <div v-for="ax in axes" :key="ax.axis" class="axis" :data-axis="ax.axis">
        <b>{{ ax.name }}</b><span class="pips"><i v-for="n in 5" :key="n" :class="{ on: n <= ax.level }" /></span><span class="mono" data-axis-level>{{ ax.level }}</span>
        <span v-for="t in ax.tags" :key="t.id" class="pill" :class="{ hot: t.deep }" :data-tag="t.id">{{ t.name }}<template v-if="t.deep"> 深</template></span>
      </div>
    </aside>
  </section>
</template>

<style scoped>
.ad { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: var(--space-4); align-items: start; }
.params { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.param small { display: block; color: var(--ink-3); font-size: var(--fs-fine); margin-top: var(--space-1); }
.grow { flex: 1; min-width: 0; }
.pline, .nline { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.pline .h, .nline .h { margin: 0; }
.fame { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.fc.here { box-shadow: inset 0 0 0 2px var(--a); }
.recs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--space-6); }
.mt { margin-top: var(--space-4); }
.ai { padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); }
.aih { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-bottom: var(--space-2); }
.q { color: var(--ink-3); font-family: var(--mono); }
.axis { display: flex; gap: var(--space-2) var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.pips { display: flex; gap: var(--space-1); }
.pips i { width: 16px; height: 8px; border-radius: 3px; background: var(--bg-2); }
.pips i.on { background: var(--a); }
@media (max-width: 1100px) { .ad { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .recs { grid-template-columns: minmax(0, 1fr); } }
.pedit { display: grid; gap: var(--space-3); }
.pedit .fld { display: grid; gap: var(--space-2); max-width: 640px; }
.pedit .inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-md) var(--font); }
</style>
