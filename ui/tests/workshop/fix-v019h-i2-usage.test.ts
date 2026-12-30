// v0.1.9-hotfix I2-3：工坊的用量帳要收到每一次送出去的請求——任務鏈之外直接送出的（重寫、續寫正文、補寫文字槽、讀玩家寫的字、填表）、
// 重寫把還在寫的那一輪換掉的——而且一次請求只記一筆。拿假的服務商收到的請求來對。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { FakeProvider } from '@engine/src'
import type { Change, Feature, GameState } from '@engine/src'
import { LIVE_PLAN_INTENT } from '@engine/src/features/live'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { DRAFT, PACK } from '../commission/fixtures'

/** 一個寫得回去的文字槽（便條；寫在自己的 ext） */
const NOTE = 'i2_note'
const TOY: Feature = {
  id: 'i2_toy',
  install(k) {
    k.texts.define({
      id: NOTE, owner: 'i2_toy', describe: '寫一張便條。', limits: { text: { max: 40 } },
      input: (_s: GameState, ref: string) => ({ context: { ref }, names: [] }),
      apply: (s: GameState, ref: string, out: { text: string }) => [{ op: 'ext', key: 'i2_toy', value: { ...((s.ext.i2_toy ?? {}) as object), [ref]: out.text } } as Change],
    } as never)
  },
}

async function setup(fake = new FakeProvider()) {
  setActivePinia(createPinia())
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testFeatures: [TOY], testProvider: fake })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const ws = useWorkshop()
  ws.useUsageStorage(memoryUsage())
  await ws.loadUsage()
  e.setAi({ useAi: true })
  await e.textIdle()
  /** 帳上的每一筆照任務數；和服務商真的收到的一樣多 */
  const same = async (): Promise<void> => {
    await e.textIdle()
    await nextTick()
    const count = (list: string[]): Record<string, number> => list.reduce<Record<string, number>>((m, t) => ({ ...m, [t]: (m[t] ?? 0) + 1 }), {})
    expect(count(ws.usage.map((r) => r.task))).toEqual(count(fake.requests.map((r) => r.task)))
  }
  /** 任務鏈的第一份報告（正文寫在它上面） */
  const first = (): string => e.state.reports.find((r) => r.chain && !r.retracted)!.id
  const act = async (text = '我抬頭看那塊霓虹招牌'): Promise<string> => {
    expect((await e.act({ kind: 'free', text })).status).toBe('applied')
    await e.textIdle()
    return first()
  }
  return { e, ws, fake, same, act, first }
}

beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const kv = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => { kv.set(k, v) }, removeItem: (k: string) => { kv.delete(k) } })
})

describe('不變式 5204：用量帳的每一筆對得上一次真的送出去的請求，不漏、不重複', () => {
  it('續寫、照意思重寫（moreText）', async () => {
    const { e, fake, same, act } = await setup()
    const id = await act()
    await same()
    const n = fake.requests.length
    expect((await e.moreText(id, { mode: 'continue' })).status).toBe('applied')
    expect((await e.moreText(id, { mode: 'rewrite', direction: '短一點' })).status).toBe('applied')
    expect(fake.requests.length).toBe(n + 2)
    await same()
  })

  it('重寫正文：整段重跑的那一種，和讀檔之後照報告寫的那一種', async () => {
    const { e, fake, same, act } = await setup()
    const id = await act()
    let n = fake.requests.length
    expect(e.rewriteText(id)).toBeNull()
    await e.textIdle()
    expect(fake.requests.length).toBeGreaterThan(n)
    await same()
    expect(e.load(e.save())).toBeNull()
    n = fake.requests.length
    expect(e.rewriteText(id)).toBeNull()
    await e.textIdle()
    expect(fake.requests.length).toBeGreaterThan(n)
    await same()
  })

  it('還在寫的時候按重寫：被換掉的那一輪也送出去過，照樣一筆', async () => {
    const { e, fake, same, first } = await setup(new FakeProvider({ byTask: { narrate: [{ hang: true }] } }))
    expect((await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    await vi.waitFor(() => expect(fake.requestsFor('narrate').length).toBe(1))
    expect(e.rewriteText(first())).toBeNull()
    await e.textIdle()
    expect(fake.requestsFor('narrate').length).toBeGreaterThan(1)
    await same()
  })

  it('補寫文字槽、讀玩家寫的字、填表', async () => {
    const { e, fake, same } = await setup()
    await e.ai.fill(NOTE, ['a', 'b'])
    expect(fake.requestsFor('text').length).toBe(2)
    await same()
    expect((await e.ai.readIntent(LIVE_PLAN_INTENT, '今天想跳舞'))?.source).toBe('ai')
    expect(fake.requestsFor('intent').length).toBe(1)
    await same()
    await e.fixer.gen({ id: 'of_ui_a', fixer: 'fx_ui' })
    await same()
  })
})
