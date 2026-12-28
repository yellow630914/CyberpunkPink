// v0.1.8 G1：輿論戰輪流先手（OPINION 4.2 節）——畫面看得出這回合誰先手。規則在引擎（engine/tests/features/fix-v018-g1-turn-order.test.ts），這裡只看畫面照引擎寫。
// 不變式 4979：右欄寫著這回合誰先手，讀引擎的 opinionView().first；律師函與牽制寫的是「下一回合」。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { DRAFT, PACK } from '../commission/fixtures'
import OpSide from '../../src/components/opinion/OpSide.vue'

const TOPIC = {
  id: 'tp_t', name: '測試議題', kind: 'ignite', grade: 2, scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 },
  involves: { factions: ['hizakura'], people: [], types: ['crime'] },
}
const FOE = { id: 'pr_law', name: '律師多的公關', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'lawyer', when: 'always' }] }

beforeEach(() => setActivePinia(createPinia()))

describe('v0.1.8 G1：這回合誰先手', () => {
  it('第一回合寫你先手；結束之後第二回合寫對手先手，它接連兩回合做的都在「上一步」，律師函寫下一回合', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK], testFeatures: [] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.setAi({ useAi: false })
    expect((await e.opinion.start({ topic: TOPIC, foe: FOE, rounds: 4 } as never)).status).toBe('applied')
    const view = () => { const v = e.opinion.view(); if (!v.active) throw new Error('沒有戰役'); return v }
    const draw = async (props: Record<string, unknown>): Promise<string> => { const app = createSSRApp(OpSide, props as never); app.use(pinia); return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '') }
    const side = () => draw({ v: view(), live: true, reserve: [], capturing: false, mode: null, pending: [], actor: null })
    const first = (h: string): string[] => { const m = h.match(/data-first="(\w+)"[^>]*>([^<]*)/)!; return [m[1]!, m[2]!] }
    expect(first(await side())).toEqual(['you', '這回合你先手'])
    expect((await e.opinion.endTurn()).status).toBe('applied')
    const h = await side()
    expect(view()).toMatchObject({ round: 2, first: 'foe' })
    expect(first(h)).toEqual(['foe', '這回合對手先手'])
    expect(h.match(/對手寄律師函/g)).toHaveLength(2)
    expect(h).toContain('下一回合編輯點 −1')
    expect((await e.opinion.endTurn()).status).toBe('applied')
    expect(first(await side())).toEqual(['you', '這回合你先手'])
  })
})
