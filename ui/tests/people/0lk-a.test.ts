// 0lk-A：關係頁詳情分兩欄（左立繪、右詳情）、勢力獨立頁簽、「我的車」改名車庫與機甲。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { useEngine } from '../../src/stores/engine'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import FactionsPanel from '../../src/dialogs/FactionsPanel.vue'
import PeopleDialog from '../../src/dialogs/PeopleDialog.vue'
import relationsSrc from '../../src/dialogs/RelationsDialog.vue?raw'
import factionsSrc from '../../src/dialogs/FactionsPanel.vue?raw'
import partWindowSrc from '../../src/components/PartWindow.vue?raw'
import peopleSrc from '../../src/dialogs/PeopleDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function start() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))

describe('0lk-A 關係頁詳情兩欄（不變式 4362）', () => {
  it('原始碼：立繪在 dleft，關係標籤與記憶在 dright；窄螢幕退回單欄', () => {
    const tpl = relationsSrc.slice(relationsSrc.indexOf('<template>'), relationsSrc.indexOf('<style'))
    const l = tpl.indexOf('class="dleft"'), r = tpl.indexOf('class="dright"')
    expect(l).toBeGreaterThan(-1)
    expect(r).toBeGreaterThan(l)
    expect(tpl.indexOf('<PortraitFrame')).toBeGreaterThan(l)
    expect(tpl.indexOf('<PortraitFrame')).toBeLessThan(r)
    expect(tpl.indexOf('data-rel-tag-row')).toBeGreaterThan(r)
    expect(tpl.indexOf('data-memory')).toBeGreaterThan(r)
    expect(relationsSrc).toMatch(/max-width: 900px\) \{ \.dgrid \{ grid-template-columns: 1fr/)
  })
  it('渲染：選了人，詳情裡有兩欄，沒有敵對值區', async () => {
    const { e, pinia } = start()
    const id = e.people.known()[0]
    if (!id) return
    const h = await render(pinia, RelationsDialog, { npcId: id })
    expect(h).toContain('class="dgrid"')
    expect(h).toContain('class="dleft"')
    expect(h).toContain('class="dright"')
    expect(h).not.toContain('data-hostility')
  })
})

describe('0lk-A 勢力頁簽', () => {
  it('人脈視窗有三個頁簽，勢力在其中', () => {
    expect(peopleSrc).toContain("{ id: 'factions', label: '勢力' }")
    expect(peopleSrc).toContain('FactionsPanel')
  })
  it('勢力頁有敵對值列；沒資料時寫空狀態；人脈視窗停在勢力頁時畫出它', async () => {
    const { e, pinia } = start()
    const spy = vi.spyOn(e.unreg, 'windowOptions').mockReturnValue([])
    expect(await render(pinia, FactionsPanel)).toContain('data-factions-empty')
    spy.mockRestore()
    expect(await render(pinia, FactionsPanel)).not.toContain('data-factions-empty')
    expect(e.commit({ summary: '敵對', changes: [{ op: 'meter', kind: 'hostility', key: 'hizakura', set: 10 }] as never })).toBeNull()
    const h = await render(pinia, FactionsPanel)
    expect(h).toContain('data-hostility-row="hizakura"')
    expect(h).not.toContain('data-factions-empty')
    expect(await render(pinia, RelationsDialog)).not.toContain('data-hostility')
    expect(await render(pinia, PeopleDialog, { initial: 'factions' })).toContain('data-factions')
  })
})

describe('0lk-A 勢力窗口搬到勢力頁簽', () => {
  it('關係頁不再有 PartWindow；勢力頁有；標題是「勢力窗口」', () => {
    expect(relationsSrc).not.toContain('PartWindow')
    expect(factionsSrc).toContain('<PartWindow />')
    expect(partWindowSrc).toContain('<p class="h">勢力窗口<Hint')
  })
})

describe('0lk-A 改名', () => {
  it('ui/src 的畫面字串沒有「我的車」', () => {
    const hits: string[] = []
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(vue|ts)$/.test(f) && readFileSync(p, 'utf8').includes('我的車')) hits.push(p) } }
    walk(join(__dirname, '../../src'))
    expect(hits).toEqual([])
  })
})
