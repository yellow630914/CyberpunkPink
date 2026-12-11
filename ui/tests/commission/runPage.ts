// 0ew-6：RunTab.vue 拿掉之後，舊測試要看的「副本畫面」由新的元件合起來：抬頭、階段對話框、狀態列、這裡。
// 舊測試照原本的方式 html(pinia, RunPage)；原始碼檢查用 runSrc（四個元件的原始碼接在一起）。
import { defineComponent, h } from 'vue'
import RunHeader from '../../src/components/commission/RunHeader.vue'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import RunStatusBar from '../../src/components/commission/RunStatusBar.vue'
import RunHere from '../../src/components/commission/RunHere.vue'
import ContactCard from '../../src/components/commission/ContactCard.vue'
import headerSrc from '../../src/components/commission/RunHeader.vue?raw'
import dialogSrc from '../../src/components/commission/StageDialog.vue?raw'
import statusSrc from '../../src/components/commission/RunStatusBar.vue?raw'
import hereSrc from '../../src/components/commission/RunHere.vue?raw'

export const RunPage = defineComponent({
  name: 'RunPage',
  render: () => h('div', { 'data-run': '' }, [h(RunHeader), h(StageDialog), h(RunStatusBar), h(RunHere), h(ContactCard)]),
})
export const runSrc = [headerSrc, dialogSrc, statusSrc, hereSrc].join('\n')
