// 不變式 5001：選目標時按 Enter 只出手一次。useBattle 的 onKey 先收到並擋下預設動作，焦點還在圓環上的那個行動不再被選一次（v0.1.8；S3 用瀏覽器看到）。
import { expect, it } from 'vitest'
import ActionRing from '../../src/components/combat/ActionRing.vue'
import type { RingItem } from '../../src/components/combat/ActionRing.vue'
import { mountHeadless } from '../helpers/headlessMount'

const item: RingItem = { k: 'shoot', n: '射擊', c: 1, g: 'atk', icon: 'tool', d: '射擊。', w: '', cost: 2, reason: null, key: 1 }
const press = (used: boolean) => {
  const e = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter' })
  if (used) e.preventDefault()
  return e
}

it('不變式 5001：已經被出手用掉的 Enter 不再選同一個行動；沒被用掉的照常選', () => {
  const sent: string[] = []
  const m = mountHeadless(ActionRing, { items: [item], selected: 'shoot', onAct: (k: string) => sent.push(k), onSkill: () => sent.push('skill') }, [])
  const s = m.setup()
  s.key(press(true), item)
  s.skillKey(press(true))
  expect(sent).toEqual([])
  s.key(press(false), item)
  s.skillKey(press(false))
  expect(sent).toEqual(['shoot', 'skill'])
  m.unmount()
})
