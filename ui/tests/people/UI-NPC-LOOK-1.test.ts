// 驗收：dev/work/UI-NPC-LOOK-1.md。生成 NPC 的外貌上畫面（名冊詳情的三段描述、說話視窗的可折疊外觀）、
// 共同記憶只列這個人參與過的（新到舊）、外觀送進 AI 的人物描述與立繪的描述。
// 引擎用真的（示意世界包）；畫面用 Vue 的伺服器端渲染轉成 HTML；生成的人由引擎的 generateNpc 抽，用 npcs.roster 放進存檔。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Change } from '@engine/src'
import { Game, FakeProvider } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { generateNpc, memoriesWith, npcLookText, npcView } from '@engine/src/features/npcs'
import { answerSubject } from '@engine/src/features/npcs/subject'
import type { Npc } from '@engine/src/features/npcs'
import { profileFor } from '@engine/src/shell/ai/people'
import { useEngine } from '../../src/stores/engine'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import { descRows } from '../../src/lib/peopleView'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')

function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function oracle(e: ReturnType<typeof useEngine>): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 抽一個有外貌句子的生成人（八區找得到的第一個），放進存檔 */
function addGen(e: ReturnType<typeof useEngine>): Npc {
  const g = oracle(e)
  for (const d of ['hive', 'sakuramachi', 'kabuki42', 'old_port']) {
    for (let i = 1; i <= 40; i++) {
      const n = generateNpc(g.k, g.state, d, 900 + i, { kind: 'citizen' })
      if (n && npcLookText(g.k, g.state, n).body !== '') {
        try {
          if (e.commit({ summary: '放進一個生成的人。', changes: [{ op: 'npcs.roster', district: d, ids: [n.id], gen: [n], seq: 1 } as unknown as Change] }) === null) return n
        } catch { /* 這區的名單已經建好：換下一區 */ }
        break
      }
    }
  }
  throw new Error('抽不到有外貌句子的人')
}

beforeEach(() => setActivePinia(createPinia()))

describe('descRows（只編排）', () => {
  it('固定 NPC 讀 desc；生成的人讀 look；沒有的段不給', () => {
    expect(descRows({ desc: { appearance: 'a', outfit: '', personality: 'p' } })).toEqual([{ key: 'appearance', label: '外觀', text: 'a' }, { key: 'personality', label: '性格', text: 'p' }])
    expect(descRows({ desc: null, look: { body: 'b', outfit: 'o' } }).map((r) => r.key)).toEqual(['appearance', 'outfit'])
    expect(descRows({ desc: null })).toEqual([])
    expect(descRows(null)).toEqual([])
  })
})

describe('生成的人的外貌上畫面', () => {
  it('名冊詳情與說話視窗顯示外觀與穿著；說話視窗的外觀是可折疊的 details', async () => {
    const { e, pinia } = start()
    const n = addGen(e)
    const g = oracle(e)
    const t = npcLookText(g.k, g.state, n)
    expect(npcView(g.k, g.state, n.id)!.look).toEqual(t)
    expect(e.people.view(n.id)!.look).toEqual(t)
    const talk = clean(await render(pinia, TalkDialog, { npcId: n.id }))
    expect(talk).toMatch(/<details[^>]*data-look/)
    expect(talk).toContain(t.body)
    if (t.outfit) expect(talk).toContain(t.outfit)
    expect(talk).not.toContain('data-look-part="personality"')
    expect(talk).toMatch(/<details[^>]*\bopen\b[^>]*data-look/)
  })

  it('固定 NPC 在說話視窗也有外觀；沒有外觀的人不畫這一塊', async () => {
    const { e, pinia } = start()
    const d = e.people.view('npc_xiaomai')!.desc
    const html = clean(await render(pinia, TalkDialog, { npcId: 'npc_xiaomai' }))
    expect(html.includes('data-look')).toBe(!!(d && (d.appearance || d.outfit)))
  })
})

describe('共同記憶只列這個人參與過的，新到舊', () => {
  it('memoriesOf 不含別人的記憶；說話視窗與名冊詳情都用它', async () => {
    const { e, pinia } = start()
    const add = (who: string[], text: string) => expect(e.commit({ summary: text, changes: [{ op: 'npcs.memory.add', where: { district: 'd_t' }, who, text, weight: 2 } as unknown as Change] })).toBeNull()
    add(['npc_xiaomai'], '何伯的事甲。')
    add(['npc_ray'], '別人的事乙。')
    add(['npc_xiaomai', 'npc_ray'], '兩個人的事丙。')
    const mine = e.people.memoriesOf('npc_xiaomai')
    expect(mine.map((m) => m.text)).toEqual(['兩個人的事丙。', '何伯的事甲。'])
    expect(e.people.memoriesOf('npc_nobody')).toEqual([])
    const g = oracle(e)
    expect(mine).toEqual(memoriesWith(g.state, 'npc_xiaomai'))
    const talk = clean(await render(pinia, TalkDialog, { npcId: 'npc_xiaomai' }))
    expect(talk).toContain('何伯的事甲。')
    expect(talk).toContain('兩個人的事丙。')
    expect(talk).not.toContain('別人的事乙。')
    expect(talk.indexOf('兩個人的事丙。')).toBeLessThan(talk.indexOf('何伯的事甲。'))
  })
})

describe('外觀送進 AI 的描述與立繪的描述', () => {
  it('生成的人的 profileFor 帶外貌句子與穿著；立繪的描述讀同一份', async () => {
    const { e } = start()
    const n = addGen(e)
    await e.people.meet(n.id)
    const g = oracle(e)
    const t = npcLookText(g.k, g.state, n)
    const p = profileFor(g.k, g.state, n.id)
    expect(p.desc?.appearance).toBe(t.body)
    expect(p.desc?.outfit ?? '').toBe(t.outfit)
    const sub = answerSubject(g.k, g.state, { kind: 'npc', id: n.id } as never)
    expect(sub?.text).toBe([t.body, t.outfit].filter((x) => x !== '').join('\n'))
  })
})
