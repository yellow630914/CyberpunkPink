import { computed, ref } from 'vue'
import type { WithdrawPreview } from '@engine/src/features/channel'
import { useEngine } from '../stores/engine'
import { useEscCancel } from './useEscCancel'
import { useUi } from '../stores/ui'

/**
 * 預算的補貼與拿出來（左下）：補貼是把自己的錢投進自有的那一格；拿出來先給預覽（會扣哪個勢力多少好感、加多少敵對值——引擎的 withdrawPreview），確認才送，取消不送。
 * 能不能做、代價是多少全是引擎的答案；這裡只管「現在填了什麼」與「確認中」。
 */
export function useBudgetDraft() {
  const e = useEngine()
  const ui = useUi()
  const fundAmount = ref(500)
  const fundPurse = ref<'cred' | 'cash'>('cred')
  /** 從哪一格拿：own 或勢力的 id */
  const pool = ref('own')
  const amount = ref(500)
  const purse = ref<'cred' | 'cash'>('cred')
  /** 確認中的預覽（按下「拿出來」之後才有；取消或確認後清掉） */
  const confirming = ref<WithdrawPreview | null>(null)
  useEscCancel(() => confirming.value !== null, () => { confirming.value = null })

  const fundReason = computed(() => e.channel.fundBlock({ purse: fundPurse.value, amount: fundAmount.value }))
  const input = computed(() => ({ pool: pool.value, amount: amount.value, ...(pool.value === 'own' ? { purse: purse.value } : {}) }))
  const preview = computed<WithdrawPreview>(() => e.channel.withdrawPreview(input.value))

  async function fund(): Promise<void> {
    const r = await e.channel.fund({ purse: fundPurse.value, amount: fundAmount.value })
    ui.toast(r.status === 'applied' ? `從${fundPurse.value === 'cred' ? '帳戶' : '現金'}投了 ${fundAmount.value} 進預算。` : r.reason ?? '現在補貼不了。', r.status === 'applied' ? undefined : 'warn')
  }
  /** 按「拿出來」：先給預覽；引擎說不行的原因直接說，不進確認 */
  function begin(): string | null {
    const p = preview.value
    if (!p.ok) { ui.toast(p.block ?? '現在拿不了。', 'warn'); return p.block }
    confirming.value = p
    return null
  }
  function cancel(): void { confirming.value = null }
  async function confirm(): Promise<void> {
    const p = confirming.value
    if (!p) return
    confirming.value = null
    const r = await e.channel.withdraw({ pool: p.pool, amount: p.amount, ...(p.pool === 'own' ? { purse: p.purse } : {}) })
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在拿不了。', 'warn')
  }
  return { fundAmount, fundPurse, pool, amount, purse, confirming, fundReason, preview, fund, begin, cancel, confirm }
}
