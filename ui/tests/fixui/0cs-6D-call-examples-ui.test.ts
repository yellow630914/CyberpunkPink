// 0cs-6D：說話面板的稱呼兩格下各有一排稱呼範例（引擎的 callExamples）。點範例只是把字填進輸入框；玩家照樣能改成別的字、存得進去。
// 不變式 3687：稱呼範例只是可以點的字——點了填進輸入框，玩家照樣能改；範例不是白名單，畫面不篩、不提示。
// 最高準則：畫面不篩、不提示「不適合」，範例也不是白名單。清單、排序、內容篩選全是引擎的；這裡只看畫面把它列出來、點了會填。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'
import CallExamples from '../../src/components/CallExamples.vue'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const NPC = 'npc_cs6d'
const EX = [
  { id: 'call_a1', name: '前輩', side: 'them', text: '前輩', group: '敬稱', order: 1 },
  { id: 'call_a2', name: '老闆', side: 'them', text: '老闆', group: '敬稱', order: 2 },
  { id: 'call_b1', name: '小貓', side: 'me', text: '小貓', group: '暱稱', order: 1 },
  { id: 'call_c1', name: '親愛的', side: 'both', text: '親愛的', group: '親近', order: 1 },
  { id: 'call_t1', name: '帶標籤', side: 'me', text: '標籤字', group: '玩笑', tags: ['cs6d_off'] },
]
const PACK: ContentPack = {
  id: 'cs6d',
  content: {
    npc: [{ id: NPC, name: '行者安', kind: 'citizen', age: 30, guard: 12, wealth: 2 }],
    call_example: EX,
  } as unknown as ContentPack['content'],
}
function start(rules?: Rec) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, ...(rules ? { rules } : {}), testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))

async function ssr(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

describe('0cs-6D 稱呼範例', () => {
  it('店裡的接線：callExamples(side) 是引擎的清單（組、順序、兩邊都能用的列兩邊）', () => {
    const { e } = start()
    expect(e.people.callExamples('them').map((x) => x.text)).toEqual(['前輩', '老闆', '親愛的'])
    expect(e.people.callExamples('them').map((x) => x.group)).toEqual(['敬稱', '敬稱', '親近'])
    expect(e.people.callExamples('me').map((x) => x.text)).toEqual(['小貓', '親愛的', '標籤字'])
  })

  it('範例元件：每個範例一顆可點的鈕（點了把字交給父層）；沒有範例就什麼都不畫', async () => {
    const { pinia } = start()
    const items = [{ id: 'call_a1', text: '前輩', group: '敬稱' }, { id: 'call_b1', text: '小貓', group: null }]
    const html = await ssr(pinia, CallExamples as Component, { items })
    expect([...html.matchAll(/<button[^>]*data-call-example[^>]*>([^<]*)<\/button>/g)].map((m) => m[1])).toEqual(['前輩', '小貓'])
    expect(html).toContain('type="button"')
    expect(await ssr(pinia, CallExamples as Component, { items: [] })).not.toContain('data-call-example')
    // 點了只交字出去，不在這裡判斷什麼（接線：父層把字填進輸入框的變數）
    const src = read('../../src/components/CallExamples.vue')
    expect(src).toContain("emit('pick', x.text)")
    const talk = read('../../src/dialogs/TalkDialog.vue')
    expect(talk).toContain('@pick="callThem = $event"')
    expect(talk).toContain('@pick="callMe = $event"')
  })

  it('說話面板：兩個輸入框下各一排範例；畫面沒有任何篩選或「不適合」的字樣', async () => {
    const { e, pinia } = start()
    expect((await e.people.meet(NPC)).status).toBe('applied')
    const html = await ssr(pinia, TalkDialog as Component, { npcId: NPC, entryId: 1 })
    const calls = html.slice(html.indexOf('data-calls'))
    const sections = [...calls.matchAll(/<div[^>]*data-call-examples[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ' ').trim().split(/\s+/))
    expect(sections).toEqual([['前輩', '老闆', '親愛的'], ['小貓', '親愛的', '標籤字']])
    expect(calls.indexOf('data-call-them')).toBeLessThan(calls.indexOf('data-call-examples'))
    expect(calls).not.toMatch(/不適合|不能用|禁止|篩/)
  })

  it('點一個範例填進輸入框，再手改成別的字也存得進去（原樣）', async () => {
    const { e } = start()
    expect((await e.people.meet(NPC)).status).toBe('applied')
    // 點「前輩」就是 callThem = '前輩'（輸入框 v-model 同一個變數）；存的時候送出的就是輸入框的字
    // 存進去
    expect(e.people.callExamples('them').map((x) => x.text)).toContain('前輩')
    expect((await e.people.setCallNames(NPC, { call_them: '前輩', call_me: '' })).status).toBe('applied')
    expect(e.people.callNames(NPC).call_them).toBe('前輩')
    // 再手改成別的字（不在範例裡、任意內容）：照樣存、原樣回來
    const mine = '<阿哲>「…」'
    expect(e.people.callNamesBlock(NPC, { call_them: mine, call_me: '' })).toBeNull()
    expect((await e.people.setCallNames(NPC, { call_them: mine, call_me: '小貓' })).status).toBe('applied')
    expect(e.people.callNames(NPC)).toEqual({ call_them: mine, call_me: '小貓' })
  })

  it('內容篩選關掉的範例不列，玩家自己打同樣的字照樣存得進去', async () => {
    const { e } = start({ contentOff: ['cs6d_off'] })
    const me = e.people.callExamples('me').map((x) => x.text)
    expect(me).not.toContain('標籤字')
    expect((await e.people.meet(NPC)).status).toBe('applied')
    expect((await e.people.setCallNames(NPC, { call_them: '', call_me: '標籤字' })).status).toBe('applied')
    expect(e.people.callNames(NPC).call_me).toBe('標籤字')
  })
})
