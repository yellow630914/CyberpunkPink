<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 重擲鈕（0hp／0fq）：放在回退旁邊，平常就看得到，不必等任務鏈列展開。
 * 能不能按、按了怎麼算都是引擎的（store 的 stepActions 的 reroll 欄、store 的 reroll）；這裡只挑「引擎說能重擲的那一步」去呼叫。
 * 回退不會重擲（回到那一刻再選還是同一個點數），所以按鈕的提示直接這樣寫。
 */
const e = useEngine()
const ui = useUi()
const NOT_DICE = '這一步不是擲骰，不能重擲。'
const rerollId = computed<string | null>(() => e.chainSteps.find((s) => e.stepActions(s.id).reroll === null)?.id ?? null)
/** 不能按的原因：整條鏈都因為同一個原因（例如這一樓之後已經做了別的事）就照引擎的句子；否則說清楚這一樓的骰子是誰擲的（0i8：事件選項擲了骰卻說「沒有擲骰」，和日誌矛盾） */
const reason = computed<string | null>(() => {
  if (rerollId.value !== null) return null
  if (e.chainSteps.length === 0) return '還沒有擲過骰。回退不會重擲；要換一顆骰子，擲過之後按這裡。'
  const why = new Set(e.chainSteps.map((s) => e.stepActions(s.id).reroll))
  const only = why.size === 1 ? [...why][0] : null
  // 引擎對「這一步不是擲骰」的句子只說這一步；整條鏈都是它時（事件選項、規則擲的骰子不走任務鏈），照畫面上的骰子講清楚
  return only !== null && only !== NOT_DICE ? only : '這一樓的骰子是事件的選項（或規則）擲的，不能重擲；只有自由行動的判定可以重擲。'
})
async function go(): Promise<void> {
  if (rerollId.value === null) return
  const r = await e.reroll(rerollId.value)
  if (r.status === 'refused') ui.toast(r.reason ?? '現在重擲不了。', 'warn')
}
</script>

<template>
  <ReasonButton sm :reason="reason" data-reroll title="重擲這一樓的骰子（回退不會重擲）" @go="go">重擲</ReasonButton>
</template>
