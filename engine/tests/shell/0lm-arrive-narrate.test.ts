/**
 * 0lm-乙：走進新地方那一份的正文（narrate／polish）讀「去處」的狀態（ChainDef.promptState）。
 * 原本寫正文時狀態還沒套用，<block>、場景、世界書都是出發的地方，AI 寫「到了四號塔」其實是剛離開的那一塊（r47）。
 */
import { describe, expect, it, vi } from 'vitest'
import type { AiRequest } from '../../src'
import { arrivalState, narrateInputOf } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { arrive } from '../../src/features/world'
import { BODY_BLOCKS, makeBodyGame } from '../../src/testkit'

const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')

describe('不變式 4393：走進新地方的正文讀去處', () => {
  it('從診所街走到店街：寫正文請求的 <here> 在店街、不是診所街；狀態照樣只在套用後才改', async () => {
    const t = makeBodyGame({ fake: true, promptDefaults: PROMPT_DEFAULTS, at: { block: BODY_BLOCKS.clinics, marker: 'E1' } })
    const g = t.game
    const draft = arrive(g.k, g.state, BODY_BLOCKS.shops)
    const r = await g.commitNarrated(draft, { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(g.state.location.block).toBe(BODY_BLOCKS.shops)
    const req = t.fake!.requestsFor('narrate').at(-1)!
    const text = userText(req)
    const here = /<here>\n([\s\S]*?)\n<\/here>/.exec(text)?.[1] ?? '（沒有 <here>）'
    expect(here).toContain(BODY_BLOCKS.shops)
    expect(here).not.toContain(BODY_BLOCKS.clinics)
  })
})

describe('不變式 4399：身邊的人也是到了的地方', () => {
  it('從診所街走到店街：寫正文的 bystanders 等於到了之後的狀態算出來的，不是出發那一刻的；真正的狀態不動', () => {
    const t = makeBodyGame({ fake: true, promptDefaults: PROMPT_DEFAULTS, at: { block: BODY_BLOCKS.clinics, marker: 'E1' } })
    const g = t.game
    // 替身：站在哪一塊，附近就是哪一塊的人
    vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue([{ owner: 't', fn: (ctx: any) => [{ id: `p_${ctx.state.location.block}`, name: `站在${ctx.state.location.block}的人`, at: [ctx.at.x, ctx.at.y], role: 'npc' }] }] as never)
    const draft = arrive(g.k, g.state, BODY_BLOCKS.shops)
    const at = arrivalState(g.k, g.state, draft)!
    expect(at.location.block).toBe(BODY_BLOCKS.shops)
    expect(g.state.location.block).toBe(BODY_BLOCKS.clinics)
    const input = narrateInputOf(g.k, g.state, draft, 'new') as { bystanders?: Array<{ name: string }> }
    expect(input.bystanders?.map((x) => x.name)).toEqual([`站在${BODY_BLOCKS.shops}的人`])
  })
})
