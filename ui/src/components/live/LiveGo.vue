<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import GradeBadge from '../GradeBadge.vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { houseLines, houseName } from '../../lib/liveView'

/**
 * 活動直播的開播入口（戰鬥、成人場景、委託副本；MEDIA 1.2、第 6 節）：一顆「開播」，點開是一張小卡——模板的名字、這一場的目標（一到三條，開播時就定好）、
 * 風險、鏡頭（第一人稱直播的標示與修正）——確認才送 goLive。不能開時按鈕灰掉，原因用引擎 livePreview 的句子。
 * 成人場景上它和「略過場景」是同一個時機：還沒有做任何行動（引擎的 firstStepBlock 說了算，畫面不判斷第幾步）。
 * 抽到的比平常多（live_goal_extra）時，要在這張卡上挑掉引擎說的那麼多條。直播開著時什麼都不畫（頂列在別處）。
 */
const props = defineProps<{ opened?: boolean }>()
const e = useEngine()
const ui = useUi()
const camera = ref<string | undefined>(undefined)
const open = ref(props.opened === true)
/** 玩家挑掉的目標（抽多了才有） */
const dropped = ref<string[]>([])
const busy = ref(false)
const on = computed(() => e.live.view().on)
const pv = computed(() => e.live.preview(camera.value))
const rules = computed(() => e.live.rules())
const lenses = computed(() => e.live.lenses())
const why = computed(() => (pv.value.ok ? null : pv.value.blocks.join('')))
/** 第一人稱的修正：成人場景是熱度加幾點（起始熱度已經含了），其餘是收播的訂閱乘幾（數字是規則表的） */
const fpLine = computed(() => (pv.value.host?.kind === 'scene' ? `成人場景的第一人稱直播：熱度 +${rules.value.first_person.adult_heat}（已算進起始熱度）。` : `第一人稱直播：收播時換成的訂閱 ×${rules.value.first_person.subs_mult}。`))
/** 館的條件（迷宮館：館方抽打賞；簾後館：不進頻道、觀看數打折、館方的打賞加倍）：數字是引擎給的（livePreview.house、curtainView.live），畫面只排句子 */
const houseNote = computed(() => (pv.value.house ? houseLines(pv.value.house, pv.value.house.id === 'curtain' ? e.curtain.view()?.live.tips_mult ?? null : null) : []))
const openText = computed(() => (pv.value.house && !pv.value.house.to_channel ? '開內場直播' : '開播'))

// 鏡頭：挑到現在用不了的（例：收起來了）就退回預設
watch(() => pv.value.cameras.map((c) => c.id).join(), () => { if (camera.value && !pv.value.cameras.some((c) => c.id === camera.value)) camera.value = undefined })
watch(open, (o) => { if (o) { dropped.value = []; camera.value = undefined } })

function toggleDrop(id: string): void {
  dropped.value = dropped.value.includes(id) ? dropped.value.filter((x) => x !== id) : [...dropped.value, id]
}
async function go(): Promise<void> {
  if (busy.value) return
  busy.value = true
  let r: Awaited<ReturnType<typeof e.live.go>>
  try { r = await e.live.go({ ...(pv.value.drop > 0 ? { drop: dropped.value } : {}), ...(camera.value ? { camera: camera.value } : {}) }) } finally { busy.value = false }
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在開不了直播。', 'warn'); return }
  open.value = false
}
// SSR（測試）時在原地畫；瀏覽器裡搬到 body：面板的斜切角會把 fixed 的卡片裁掉
const mounted = ref(false)
onMounted(() => { mounted.value = true })
</script>

<template>
  <span v-if="pv.host && !on" class="lgo" data-live-go>
    <ReasonButton sm :pri="pv.ok" :reason="why" data-live-open @go="open = true">{{ openText }}</ReasonButton>
    <Teleport to="body" :disabled="!mounted">
      <div v-if="open" class="ov" role="dialog" aria-modal="true" aria-label="開播" data-live-card @mousedown.self="open = false">
        <div class="box panel cut pad">
          <h3 data-card-title>{{ pv.template?.name ?? '直播' }}<small>{{ pv.host?.label }}</small><span v-if="pv.house" class="tag hot" data-house-tag>{{ houseName(pv.house) }}</span></h3>
          <div v-if="houseNote.length" class="hn" data-house-note><p v-for="(l, i) in houseNote" :key="i" class="lockline" data-house-line><span class="lk">館</span>{{ l }}</p></div>
          <p class="h">這一場的目標・開播時就定好<Hint title="直播目標">每達成一條，熱度加上它寫的點數，並另外拿一筆打賞；沒達成不扣。亮點（要害、過載、打倒敵人……）照舊讓熱度慢慢上升。「最多幾次」的目標要打完才算。目標裡的「他」是這一場位階最高的敵人（有首領就是首領，沒有就是精英）；「釘住」是內海戰鬥的「釘住」行動（餘韻疊滿、近身的敵人）。</Hint></p>
          <p v-if="pv.goals.length === 0" class="empty-note" data-no-goals>這一場沒有直播目標。</p>
          <p v-if="pv.drop > 0" class="warn" data-drop-note>抽到的比平常多：要挑掉 {{ pv.drop }} 條才能開播（已挑 {{ dropped.length }} 條）。</p>
          <div v-for="g in pv.goals" :key="g.id" class="goal" :class="{ out: dropped.includes(g.id) }" data-goal :data-goal-id="g.id">
            <label v-if="pv.drop > 0" class="pick"><input type="checkbox" :checked="dropped.includes(g.id)" :aria-label="`挑掉：${g.text}`" data-goal-drop @change="toggleDrop(g.id)"> 挑掉</label>
            <span class="tx">{{ g.text }}</span>
            <small class="mono">+{{ g.heat }} 熱度<template v-if="g.tip > 0">・打賞 {{ g.tip }}</template></small>
          </div>
          <div v-if="pv.start_heat > 0" class="kv"><span>起始熱度</span><b class="mono" data-start-heat>{{ pv.start_heat }}</b></div>

          <p v-if="pv.risk.length" class="h">風險</p>
          <p v-for="(l, i) in pv.risk" :key="i" class="lockline" data-risk><span class="lk">風險</span>{{ l }}</p>
          <div v-if="pv.consent.length" class="kv" data-consent><span>對象同意</span><b>{{ pv.consent.map((c) => `${c.name}${c.ok ? '：同意' : '：沒有同意'}`).join('、') }}</b></div>

          <template v-if="lenses.length">
            <p class="h">用哪個鏡頭開播<Hint title="鏡頭">你選的鏡頭的視角，就是這場直播的視角，也是播完留下的紀錄的視角。只用主角自己的錄影義體開播，是第一人稱直播，主角不會出現在畫面裡；監視器（含針孔）與別人的義眼不能開直播。</Hint></p>
            <label v-for="l in lenses" :key="l.id" class="lens" :class="{ no: !l.live }" data-lens :data-lens-id="l.id">
              <input type="radio" name="live-lens" :disabled="!l.live" :checked="camera === l.id || (camera === undefined && pv.camera?.id === l.id)" :aria-label="l.label" @change="camera = l.id">
              <span class="tx"><b>{{ l.label }}</b><small data-lens-pov>{{ l.pov_text }}</small></span>
              <GradeBadge :grade="l.grade" small />
              <span v-if="l.first_person" class="tag">第一人稱</span>
              <span v-if="!l.live" class="tag" data-lens-no>不能開直播</span>
            </label>
          </template>
          <div v-if="pv.first_person" class="fp" data-first-person><span class="tag hot">第一人稱直播</span><small data-first-person-line>{{ fpLine }}</small></div>

          <p v-if="why" class="warn" data-block>{{ why }}</p>
          <div class="go">
            <button type="button" class="btn sm" data-live-cancel @click="open = false">取消</button>
            <ReasonButton sm pri :reason="why" data-live-confirm @go="go">確認開播</ReasonButton>
          </div>
        </div>
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.lgo { display: inline-flex; }
.ov { position: fixed; inset: 0; z-index: var(--z-dialog); background: color-mix(in srgb, var(--scrim) 62%, transparent); display: grid; place-items: center; padding: var(--space-4); overflow-y: auto; }
.box { width: min(520px, 100%); max-height: 100%; overflow-y: auto; display: grid; gap: var(--space-3); align-content: start; background: var(--bg-1); }
h3 { margin: 0; display: flex; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; }
h3 small { color: var(--ink-3); font-size: var(--fs-xs); font-weight: 700; }
.h { margin: 0; display: flex; align-items: center; gap: var(--space-2); font-weight: 800; font-size: var(--fs-sm); }
.warn { margin: 0; color: var(--warn); font-size: var(--fs-sm); }
.goal { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); }
.goal .tx { flex: 1; min-width: 0; }
.goal small { color: var(--ink-3); font-weight: 800; white-space: nowrap; }
.goal.out { opacity: .5; text-decoration: line-through; }
.pick { font-size: var(--fs-xs); display: inline-flex; gap: var(--space-2); align-items: center; }
.lens { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); cursor: pointer; }
.lens.no { opacity: .6; cursor: not-allowed; }
.lens .tx { flex: 1; display: grid; min-width: 0; }
.lens small { color: var(--ink-3); font-size: var(--fs-fine); }
.hn { display: grid; gap: var(--space-2); }
.hn p { margin: 0; }
.fp { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.fp small { color: var(--ink-2); }
.go { display: flex; gap: var(--space-3); justify-content: flex-end; flex-wrap: wrap; }
</style>
