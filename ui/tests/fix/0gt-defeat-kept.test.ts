// 工單 0gt：戰敗面板在玩家按下之前就寫出「這一趟沒有失敗，委託還在」。資料是引擎 defeatView 的 accept.fails_commission 與 commissionView；畫面不判斷。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import DefeatPanel from '../../src/components/combat/DefeatPanel.vue'
import { COMMISSION_KEPT_NOTE, commissionKept } from '../../src/lib/afterBattleView'

const ev = (id: string, fails: boolean) => ({ id, name: id, kind: 'generic', factions: [], fails_commission: fails, versions: { default: { text: '被放倒了。', stages: [{ options: [{ id: 'o', text: '爬起來。', outcomes: { any: [] } }] }] } } })
const PACK: ContentPack = {
  id: 'kept_ui',
  content: {
    enemy: [{ id: 'en_k', name: '打手', desc: '。', faction: 'hizakura', rank: 'minion', grades: [1, 5], kind: 'human', position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 } }],
    defeat_event: [ev('df_k_soft', false), ev('df_k_hard', true)],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function lost(event: string, inCommission: boolean) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const base = BATTLE_SETUPS.hopeless()
  e.startBattle({ ...base, origin: { ...base.origin, ext: { defeat_event: event } } })
  for (let i = 0; i < 500 && e.battleOptions()?.waiting !== 'over'; i++) {
    if (e.battleOptions()?.waiting === 'ai') e.battleNext()
    else e.battleAct({ action: 'surrender' })
  }
  await e.finishBattle()
  // 引擎的副本狀態由 commission 功能管；這裡只換掉「人在不在副本裡」那一個查詢，旗標 fails_commission 仍是引擎 defeatView 給的
  if (inCommission) e.defeatFlow.commission = () => ({ id: 'cm', name: '押金', stage: 1, stages: 3 })
  const app = createSSRApp(DefeatPanel)
  app.use(pinia)
  return { e, html: (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '') }
}

describe('0gt 戰敗面板的「委託還在」', () => {
  it('commissionKept：在副本裡且引擎說不失敗才有字', () => {
    const soft = { accept: { fails_commission: false } } as never
    const hard = { accept: { fails_commission: true } } as never
    expect(commissionKept(soft, { name: 'x' })).toBe(COMMISSION_KEPT_NOTE)
    expect(commissionKept(hard, { name: 'x' })).toBeNull()
    expect(commissionKept(soft, null)).toBeNull()
    expect(COMMISSION_KEPT_NOTE).toContain('這一趟沒有失敗，委託還在，可以重來或先去準備')
  })

  it('不算失敗的戰敗事件、人在副本裡：按下之前面板就有那一句', async () => {
    const { e, html } = await lost('df_k_soft', true)
    expect(e.defeatFlow.view()!.accept.fails_commission).toBe(false)
    expect(html).toContain('data-defeat-kept')
    expect(html).toContain('這一趟沒有失敗，委託還在，可以重來或先去準備')
  })

  it('算失敗的事件：沒有那一句（照舊）', async () => {
    const { html } = await lost('df_k_hard', true)
    expect(html).not.toContain('data-defeat-kept')
    expect(html).toContain('算失敗')
  })

  it('不在副本裡：沒有那一句', async () => {
    const { html } = await lost('df_k_soft', false)
    expect(html).not.toContain('data-defeat-kept')
  })
})
