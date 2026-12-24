// 長局的設計決定 D1（dev/work/fix-decisions.md）：契約「做完了」、主動要一條、答應還人情，在畫面上寫出要花多久、不行時寫原因。正式世界、AI 關著。
import { describe, expect, it, vi } from 'vitest'
import type { Component } from 'vue'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { toMinutes } from '@engine/src'
import BoundPanel from '../../src/components/contract/BoundPanel.vue'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import { orderRows } from '../../src/lib/contractView'
import { setBound } from '../helpers/cy2ca-contractWorld'
import type { Eng, Pinia } from '../helpers/gapsWorld'
import { startGame } from '../helpers/gapsWorld'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

async function render(pinia: Pinia, comp: Component): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const button = (h: string, mark: string): string => h.match(new RegExp(`<button[^>]*${mark}[^>]*>[^<]*`))?.[0] ?? ''
const now = (e: Eng): number => toMinutes(e.state.time)

describe('契約', () => {
  it('「做完了」寫出一小時；走到之後正式的指令事件沒花時間，做完就過一小時', async () => {
    const { e, pinia } = startGame()
    setBound(e)
    const work = e.contract.bound()!.queue.find((o) => o.kind === 'work')!
    expect(e.contract.choose(work.id, 'comply')).toBeNull()
    expect(button(await render(pinia, BoundPanel), 'data-complete')).toContain('做完了（1 小時）')
    const at = now(e)
    expect(e.contract.arrive(work.id)).toBeNull()
    const ev = e.event.view()
    if (ev) expect((await e.event.choose(ev.options.find((o) => !o.scene && !o.locked)!.id)).status).toBe('applied')
    const spent = now(e) - at
    expect(e.contract.complete(work.id)).toBeNull()
    expect(now(e) - at).toBe(Math.max(60, spent))
    expect(e.contract.bound()!.queue.find((o) => o.id === work.id)!.state).toBe('done')
  })

  it('不用再花時間的只寫「做完了」', () => {
    const { e } = startGame()
    setBound(e)
    const v = e.contract.bound()!
    const row = (minutes: number) => orderRows({ ...v, queue: [{ ...v.queue[0]!, state: 'doing', minutes }] })[0]!.doneText
    expect([row(60), row(40), row(0)]).toEqual(['做完了（1 小時）', '做完了（40 分鐘）', '做完了'])
  })

  it('今天要過一條：還沒選種類就看得到原因', async () => {
    const { e, pinia } = startGame()
    setBound(e)
    const errand = e.contract.bound()!.queue.find((o) => o.kind === 'errand')!
    expect(e.contract.choose(errand.id, 'comply')).toBeNull()
    expect(e.commit({ summary: '收掉一條', changes: [{ op: 'ext', key: 'contract', value: { ...(e.state.ext.contract as object), mine: { ...(e.state.ext.contract as { mine: { queue: Array<{ id: string }> } }).mine, queue: [] } } }] } as never)).toBeNull()
    expect(button(await render(pinia, BoundPanel), 'data-ask')).toContain('先選一種指令。')
    expect(e.contract.askOrder('errand')).toBeNull()
    expect(e.contract.askBlock('errand')).toBe('今天已經向伊甸園要過一條指令了，明天再要。')
    expect(button(await render(pinia, BoundPanel), 'data-ask')).toContain('今天已經向伊甸園要過一條指令了，明天再要。')
  })
})

describe('人情', () => {
  it('「答應」寫出要花多久、按了時間就過那麼久；活動裡是灰的並寫原因', async () => {
    const { e, pinia } = startGame()
    const owe = (size: string) => ({ op: 'favor.add', dir: 'owed_by_pc', who: 'npc_lulu', size })
    expect(e.commit({ summary: '人情。', changes: ['small', 'mid', 'big'].map(owe) } as never)).toBeNull()
    const h = await render(pinia, RelationsDialog)
    for (const t of ['答應（1 小時）', '答應（3 小時）', '答應（8 小時）']) expect(h).toContain(t)
    const mid = e.people.favors().owed_by_pc.find((f) => f.size === 'mid')!
    const at = now(e)
    expect((await e.people.favorAnswer(mid.id, 'do')).status).toBe('applied')
    expect(now(e) - at).toBe(180)
    expect(e.people.favors().owed_by_pc.map((f) => f.size)).toEqual(['small', 'big'])
    // 事件開著（指令事件）：不能答應
    setBound(e)
    const work = e.contract.bound()!.queue.find((o) => o.kind === 'work')!
    expect(e.contract.choose(work.id, 'comply')).toBeNull()
    expect(e.contract.arrive(work.id)).toBeNull()
    expect(e.event.view()).not.toBeNull()
    const small = e.people.favors().owed_by_pc[0]!
    expect(e.people.favorAnswerBlock(small.id)).toMatch(/眼前有一件事要先回應/)
    expect(button(await render(pinia, RelationsDialog), 'data-answer-do')).toContain('眼前有一件事要先回應')
    expect((await e.people.favorAnswer(small.id, 'do')).status).toBe('refused')
  })
})
