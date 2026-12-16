// 0iu-B：選項上的 🔞 依「選了會不會開成人場景」（引擎的旗標）；「修女」題材開關（設定頁、建角的篩選步驟、FILTER_TAGS）。
// 新不變式（待編號）見 dev/work/0iu-b.md；每條的測試標題開頭寫「0iu-B 不變式 N」。
// 引擎用真的（測試自帶的小任務線與替身功能開的事件；不載示意世界）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Feature } from '@engine/src'
import { THEMES, themeOffTags } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { FILTER_ROWS, FILTER_TAGS, THEME_FILTER_DEFAULTS, contentOffWith, filterIsOn, rulesFromUi } from '../../src/lib/engineView'
import { withAdultMark, withoutAdultMark } from '../../src/lib/adultMark'
import EventBody from '../../src/components/EventBody.vue'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import { DRAFT as EV_DRAFT, PACK } from '../commission/fixtures'
import { QUEST_BLOCK, QUEST_ID, QUEST_START_MARK, questPack } from '../helpers/cy2b1-quest'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Pinia = ReturnType<typeof createPinia>
type Rec = Record<string, any>

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
/** 帶這個屬性的那一個標籤（開頭到 >） */
const tagOf = (html: string, attr: string): string => {
  const i = html.indexOf(attr)
  if (i < 0) return ''
  return html.slice(html.lastIndexOf('<', i), html.indexOf('>', i) + 1)
}
/** 設定頁某一列開關的 aria-checked */
const switchOf = (html: string, label: string): string | null => html.match(new RegExp(`role="switch"[^>]*aria-checked="(true|false)"[^>]*aria-label="${label}"|aria-label="${label}"[^>]*aria-checked="(true|false)"`))?.slice(1).find(Boolean) ?? null

const ADULT = '🔞'
const SCENE = { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', goal: 'none', solo: true }

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

describe('0iu-B 不變式 1：選項上的 🔞 只標「選了會進成人場景」的選項，記號跟著引擎的旗標走', () => {
  it('withAdultMark：有場景才加；名字自己已經帶了不重複加；沒有場景的不加也不拿', () => {
    expect(withAdultMark('走進格窗的另一邊', true)).toBe(`${ADULT} 走進格窗的另一邊`)
    expect(withAdultMark('只隔著格窗說話', false)).toBe('只隔著格窗說話')
    expect(withAdultMark('只隔著格窗說話', undefined)).toBe('只隔著格窗說話')
    expect(withAdultMark(`${ADULT} 世界包自己寫的`, true)).toBe(`${ADULT} 世界包自己寫的`)
    expect(withAdultMark(`${ADULT} 世界包自己寫的`, false)).toBe(`${ADULT} 世界包自己寫的`)   // 不替玩家的內容拿掉
    expect(withoutAdultMark(withAdultMark('走進去', true))).toBe('走進去')   // 結果彈窗與日誌照舊拿掉（0hg）
  })

  it('事件視窗：選項帶 adult_scene 的前面有 🔞，沒有的沒有', async () => {
    const stub: Feature = {
      id: 'ui_0iub_event_stub',
      install(k) {
        k.hooks.on('report.after', 'ui_0iub_event_stub', ({ report }) => (report.action === 'ui.legacy' && !report.args ? [{
          kind: 'event', action: 'stub.launch', location: { ...report.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '事件。' },
          launch: [{ kind: 'event', setup: { inline: { id: 'ui_0iub_ev', version: 'default', text: '模板的開頭。', stages: [{ text: '第一段。', options: [
            { id: 'a', text: '一個人待著', end: true, adult_scene: SCENE },
            { id: 'b', text: '退後', end: true },
          ] }] } }, origin: { by: 'stub' } }],
        }] : undefined))
      },
    }
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK], testFeatures: [stub] })
    expect(e.createCharacter(EV_DRAFT)).toEqual([])
    e.setAi({ useAi: false })
    expect(e.commit({ summary: '開事件', changes: [] })).toBeNull()
    await vi.waitFor(() => expect(e.event.view()).not.toBeNull())
    expect(e.event.view()!.options.map((o) => [o.id, o.scene])).toEqual([['a', true], ['b', false]])
    const html = await render(pinia, EventBody)
    expect(tagOf(html, 'data-opt="a"')).toBeTruthy()
    expect(html).toContain(`${ADULT} 一個人待著`)
    expect(html).toContain('退後')
    expect(html).not.toContain(`${ADULT} 退後`)
    expect(html.split(ADULT).length - 1).toBe(1)
  })

  it('任務視窗：選項帶 adult_scene 的前面有 🔞（旗標是引擎給的 adult），名字沒有寫 🔞 也一樣；沒有場景的選項不標', async () => {
    const pack = questPack() as unknown as { content: { quest: Rec[] } }
    const node = pack.content.quest[0]!.nodes[0]!
    node.kind = 'choice'
    delete node.success
    node.options = [
      { label: '留下來聊', tags: ['tendency:服從'], adult_scene: SCENE, success: { set_flags: ['oth_cy_key'] } },
      { label: '收下鑰匙就走', success: { set_flags: ['oth_cy_key'] } },
    ]
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: EV_DRAFT as never, testContent: [pack as never] })).toEqual([])
    expect((await e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)).status).toBe('applied')
    expect((await e.quest.talk(QUEST_ID)).status).toBe('applied')
    expect((await e.quest.open(QUEST_ID, 'key')).status).toBe('applied')
    const win = e.quest.window()!
    expect(win.options.map((o) => [o.label, o.adult ?? false])).toEqual([['留下來聊', true], ['收下鑰匙就走', false]])
    const html = await render(pinia, QuestDialog)
    expect(html).toContain(`${ADULT} 留下來聊`)
    expect(html).toContain('收下鑰匙就走')
    expect(html).not.toContain(`${ADULT} 收下鑰匙就走`)
    // 選項的名字（送給引擎的 label）沒有被加字
    expect(tagOf(html, 'data-label="留下來聊"')).toBeTruthy()
  })

  it('原始碼：事件視窗讀 o.scene、任務視窗讀 o.adult，介面不靠名字或標籤猜', async () => {
    const ev = (await import('../../src/components/EventBody.vue?raw')).default as string
    const qd = (await import('../../src/dialogs/QuestDialog.vue?raw')).default as string
    expect(ev).toContain('withAdultMark(o.text, o.scene)')
    expect(qd).toContain('withAdultMark(o.label, o.adult)')
    expect(ev).not.toMatch(/tags\.includes|adult_scene/)
    expect(qd).not.toMatch(/tags\.includes|adult_scene/)
  })
})

describe('0iu-B 不變式 2：「修女」題材開關：設定頁一列、建角的篩選步驟、FILTER_TAGS 一組標籤', () => {
  const NUN = THEMES.find((t) => t.id === 'nun')!

  it('FILTER_ROWS 有「修女」這一列（鍵 filterTheme_nun）；FILTER_TAGS 是引擎題材表的全部寫法（nun、修女、tendency:修女、ai:神父不在、rogue:神父不在）', () => {
    const row = FILTER_ROWS.find((r) => r.k === 'filterTheme_nun')!
    expect(row.name).toBe('修女')
    expect(row.hint).toContain('神父不在')
    expect([...FILTER_TAGS.filterTheme_nun].sort()).toEqual(themeOffTags(NUN).sort())
    expect([...FILTER_TAGS.filterTheme_nun].sort()).toEqual(['nun', '修女', 'tendency:修女', 'ai:神父不在', 'rogue:神父不在'].sort())
  })

  it('預設是開的（設定 store 與 THEME_FILTER_DEFAULTS）；關掉之後 rulesFromUi 的 contentOff 有那一組、別的題材不受影響', () => {
    expect(THEME_FILTER_DEFAULTS.filterTheme_nun).toBe(true)
    const st = useSettings()
    expect(st.s.filterTheme_nun).toBe(true)
    expect(rulesFromUi(st.s).contentOff).toBeUndefined()
    const off = rulesFromUi({ filterTheme_nun: false }).contentOff as string[]
    expect([...off].sort()).toEqual([...FILTER_TAGS.filterTheme_nun].sort())
    expect(rulesFromUi({ filterTheme_nun: true }).contentOff).toBeUndefined()
    expect(rulesFromUi({ filterTheme_tg_sub: false }).contentOff).not.toContain('nun')
  })

  it('contentOffWith／filterIsOn 對這一列：關了寫進那一組、開回來拿掉，別的標籤原樣', () => {
    const off = contentOffWith(['contract'], 'filterTheme_nun', false)
    for (const t of FILTER_TAGS.filterTheme_nun) expect(off).toContain(t)
    expect(off).toContain('contract')
    expect(filterIsOn(off, 'filterTheme_nun')).toBe(false)
    expect(contentOffWith(off, 'filterTheme_nun', true)).toEqual(['contract'])
  })

  it('一局進行中從設定頁改：寫進這一局的 contentOff（引擎的修女題材關掉），設定頁顯示這一局的值', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] } as never })).toEqual([])
    e.setAi({ useAi: false })
    expect(e.contentFilter.isOn('filterTheme_nun')).toBe(true)
    expect(e.contentFilter.set('filterTheme_nun', false)).toBeNull()
    for (const t of FILTER_TAGS.filterTheme_nun) expect(e.state.rules.contentOff).toContain(t)
    const h = await render(pinia, SettingsDialog, { tab: 'filter' })
    expect(switchOf(h, '修女')).toBe('false')
    expect(e.contentFilter.set('filterTheme_nun', true)).toBeNull()
    expect(switchOf(await render(pinia, SettingsDialog, { tab: 'filter' }), '修女')).toBe('true')
  })

  it('建角的篩選步驟照 FILTER_ROWS 畫（原始碼）：新增的一列不用另外接', async () => {
    const src = (await import('../../src/screens/NewGameScreen.vue?raw')).default as string
    expect(src).toContain('v-for="r in FILTER_ROWS"')
  })
})
