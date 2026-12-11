// 驗收測試：dev/work/M7-ui-creation-knobs.md（cpp-ui）。建角的起始數字（基本功點數與單項上限、義體點數、特質點、歷練點、錢）
// 在各自的步驟就地調，第 10 步留唯讀摘要；調到比已經花的少時照引擎的步驟檢查擋住、不自動退。
// 不變式 1980～1989（dev/invariants.md「M7-ui-creation-knobs」）。畫面用 SSR 轉成 HTML 或無頭掛載檢查；規則一律問引擎。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, nextTick } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { DEFAULT_RULES, sanitizeRules } from '@engine/src'
import type { CreationDraft } from '@engine/src/features/creation'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { rulesFromUi } from '../../src/lib/engineView'
import { KNOBS, KNOB_KEYS, knobNext, knobRange, knobText } from '../../src/lib/creationKnobs'
import { mountHeadless } from '../helpers/headlessMount'
import KnobRow from '../../src/components/creation/KnobRow.vue'
import CyberStep from '../../src/components/creation/CyberStep.vue'
import AbilitiesStep from '../../src/components/creation/AbilitiesStep.vue'
import GearStep from '../../src/components/creation/GearStep.vue'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import screenSrc from '../../src/screens/NewGameScreen.vue?raw'
import ruleFieldsSrc from '../../src/components/RuleFields.vue?raw'
import knobRowSrc from '../../src/components/creation/KnobRow.vue?raw'
import knobsLibSrc from '../../src/lib/creationKnobs.ts?raw'
import cyberSrc from '../../src/components/creation/CyberStep.vue?raw'
import abilitiesSrc from '../../src/components/creation/AbilitiesStep.vue?raw'
import gearSrc from '../../src/components/creation/GearStep.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const BASE = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
const draftOf = (over: Record<string, unknown> = {}): CreationDraft => ({ ...BASE, ...over }) as CreationDraft

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')

function fresh() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const st = useSettings()
  /** 把設定的數字交給引擎預覽（和畫面的 watch 做同一件事） */
  const preview = () => e.creation.previewRules(rulesFromUi(st.s))
  preview()
  return { pinia, e, st, preview }
}
const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

beforeEach(() => { vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

describe('1980 設定的欄位經 rulesFromUi 送進引擎的存檔規則', () => {
  it('六個欄位各對到一個引擎的鍵；沒給的不送；引擎夾值後 limits 與總覽讀得到', () => {
    const s = { traitPoints: 6, startSkillPoints: 12, startSkillMax: 4, startCyberPoints: 14, startXp: 350, startMoney: 2500 }
    expect(rulesFromUi(s)).toEqual({ startPerkPoints: 6, startSkillPoints: 12, startSkillMax: 4, startCyberPoints: 14, startXp: 350, startMoney: 2500 })
    expect(rulesFromUi({})).toEqual({})
    expect(Object.values(KNOBS).map((k) => k.rule).sort()).toEqual(['startCyberPoints', 'startMoney', 'startPerkPoints', 'startSkillMax', 'startSkillPoints', 'startXp'])
    const { e, st, preview } = fresh()
    Object.assign(st.s, s)
    preview()
    const lim = e.creation.limits
    expect([lim.skillPoints, lim.skillMax, lim.cyberPoints, lim.perkPoints, lim.startMoney]).toEqual([12, 4, 14, 6, 2500])
    expect(e.creation.summary(draftOf({ bridge: 'cyb_hive_generic_100', cyber: [] })).xp.total).toBe(350)
  })

  it('預設值就是引擎的預設：沒改過時送出去的規則和引擎預設一樣', () => {
    const { e, st } = fresh()
    const rules = rulesFromUi(st.s)
    expect(sanitizeRules(rules)).toEqual(sanitizeRules({}))
    for (const k of KNOB_KEYS) expect(st.s[k], k).toBe(KNOBS[k].def)
    expect(KNOBS.traitPoints.def).toBe(DEFAULT_RULES.startPerkPoints)
    expect(KNOBS.startXp.def).toBe(DEFAULT_RULES.startXp)
    expect(e.creation.limits.startMoney).toBe(DEFAULT_RULES.startMoney)
  })
})

describe('1981 每個數字在自己的步驟調；第 10 步沒有調整鈕', () => {
  it('第 4、7 步在畫面裡，第 6、8、9 步在各自的元件裡，各用對的欄位', () => {
    expect(screenSrc).toMatch(/<KnobRow k="startSkillPoints"/)
    expect(screenSrc).toMatch(/<KnobRow k="startSkillMax"/)
    expect(screenSrc).toMatch(/<KnobRow k="traitPoints"/)
    expect(cyberSrc).toMatch(/<KnobRow k="startCyberPoints"/)
    expect(abilitiesSrc).toMatch(/<KnobRow k="startXp"/)
    expect(gearSrc).toMatch(/<KnobRow k="startMoney"/)
    // 每一格全畫面只出現一次，沒有第二個地方可以調
    for (const k of KNOB_KEYS) {
      const n = [screenSrc, cyberSrc, abilitiesSrc, gearSrc].reduce((c, src) => c + (src.match(new RegExp(`<KnobRow k="${k}"`, 'g'))?.length ?? 0), 0)
      expect(n, k).toBe(1)
    }
  })

  it('特質點從第 10 步搬走：RuleFields 沒有特質點的列也沒有 show-trait-points', () => {
    expect(ruleFieldsSrc).not.toMatch(/traitPoints|showTraitPoints|特質點/)
    expect(screenSrc).not.toMatch(/show-trait-points/)
  })

  it('三個步驟元件開起來都有自己的調整列', async () => {
    const { pinia } = fresh()
    const d = draftOf({ bridge: 'cyb_hive_generic_100', cyber: [], gear: [], abilities: [] })
    const cy = clean(await render(pinia, CyberStep, { draft: d, bridge: 'cyb_hive_generic_100', cyber: [], beastLine: '貓', hasBeast: false }))
    expect(cy).toContain('data-knob="startCyberPoints"')
    expect(clean(await render(pinia, AbilitiesStep, { draft: d, abilities: [] }))).toContain('data-knob="startXp"')
    expect(clean(await render(pinia, GearStep, { draft: d, gear: [] }))).toContain('data-knob="startMoney"')
  })

  it('無頭掛載：步驟照順序；第 10 步的摘要區塊裡沒有調整鈕', () => {
    const { pinia } = fresh()
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    expect(s.STEPS.map((x: { id: unknown }) => x.id)).toEqual(['world', 'filter', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    h.unmount()
    expect(screenSrc).toMatch(/data-start-summary/)
    const sumBlock = screenSrc.slice(screenSrc.indexOf('data-start-summary'), screenSrc.indexOf('data-overview'))
    expect(sumBlock).not.toMatch(/KnobRow|stepper|<button/)
  })
})

describe('1982 調整鈕的範圍與步進：以引擎為準，沒有定義的才暫定', () => {
  it('單項上限的範圍就是引擎夾的 0～6；超過的值引擎夾回範圍內', () => {
    expect([KNOBS.startSkillMax.lo, KNOBS.startSkillMax.hi]).toEqual([0, 6])
    expect(sanitizeRules({ startSkillMax: 99 }).startSkillMax).toBe(KNOBS.startSkillMax.hi)
    expect(sanitizeRules({ startSkillMax: -3 }).startSkillMax).toBe(KNOBS.startSkillMax.lo)
    expect(KNOBS.startSkillMax.source).toBe('engine')
  })

  it('每一格的預設在範圍內、下限不低於引擎的 0（引擎不收負數）、步進是正整數', () => {
    for (const k of KNOB_KEYS) {
      const kn = KNOBS[k]
      expect(kn.lo, k).toBeGreaterThanOrEqual(0)
      expect(kn.def, k).toBeGreaterThanOrEqual(kn.lo)
      expect(kn.def, k).toBeLessThanOrEqual(kn.hi)
      expect(Number.isInteger(kn.step) && kn.step > 0, k).toBe(true)
      expect(sanitizeRules({ [kn.rule]: kn.lo })[kn.rule], k).toBe(kn.lo)
      expect(sanitizeRules({ [kn.rule]: kn.hi })[kn.rule], k).toBe(kn.hi)
    }
    // 特質點的 0～8 是 UI 15.1 節寫好的
    expect([KNOBS.traitPoints.lo, KNOBS.traitPoints.hi, KNOBS.traitPoints.source]).toEqual([0, 8, 'doc'])
  })

  it('knobNext：照步進加減，出了範圍是 null（畫面說範圍、不改值）', () => {
    expect(knobNext('startXp', 200, 1)).toBe(250)
    expect(knobNext('startXp', 200, -1)).toBe(150)
    expect(knobNext('startXp', 0, -1)).toBeNull()
    expect(knobNext('startMoney', 1500, 1)).toBe(2000)
    expect(knobNext('traitPoints', 8, 1)).toBeNull()
    expect(knobNext('startSkillMax', 6, 1)).toBeNull()
    expect(knobRange('traitPoints')).toBe('範圍是 0～8。')
    expect(knobRange('startMoney')).toBe('範圍是 C$0～C$20,000。')
    expect(knobText('startMoney', 1500)).toBe('C$1,500')
    expect(knobText('startSkillMax', 3)).toBe('3級')
  })

  it('調整鈕的步進接到設定：到頭不再動', () => {
    const { st } = fresh()
    st.s.traitPoints = 8
    expect(knobNext('traitPoints', st.s.traitPoints, 1)).toBeNull()
    st.s.traitPoints = 5
    st.s.traitPoints = knobNext('traitPoints', st.s.traitPoints, -1)!
    expect(st.s.traitPoints).toBe(4)
  })
})

describe('1983 預設值寫在旁邊，改過的標「改過」', () => {
  it('沒改：沒有改過的標記，預設值寫出來；改了：標記出現，預設值還在', async () => {
    const { pinia, st } = fresh()
    const plain = clean(await render(pinia, KnobRow, { k: 'startXp' }))
    expect(plain).toContain('data-knob="startXp"')
    expect(text(plain)).toContain('預設 200點')
    expect(plain).not.toContain('data-knob-changed')
    st.s.startXp = 250
    const changed = clean(await render(pinia, KnobRow, { k: 'startXp' }))
    expect(changed).toContain('data-knob-changed')
    expect(text(changed)).toContain('250點')
    expect(text(changed)).toContain('預設 200點')
    // 改回預設就不再標
    st.s.startXp = 200
    expect(clean(await render(pinia, KnobRow, { k: 'startXp' }))).not.toContain('data-knob-changed')
  })

  it('錢的寫法是 C$ 加千分位；預設的寫法也是', async () => {
    const { pinia } = fresh()
    const t = text(await render(pinia, KnobRow, { k: 'startMoney' }))
    expect(t).toContain('C$1,500')
    expect(t).toContain('預設 C$1,500')
  })

  it('沒有寫死的色碼；預設值在手機版也看得見（不用 .df，那一格手機版會藏）', () => {
    expect(knobRowSrc).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(knobRowSrc).not.toMatch(/class="df"/)
    expect(knobRowSrc).toMatch(/max-width: 720px/)
  })

  it('「超出 N」只有 over 大於 0 才出現', async () => {
    const { pinia } = fresh()
    expect(clean(await render(pinia, KnobRow, { k: 'startCyberPoints', over: 0 }))).not.toContain('data-knob-over')
    const html = await render(pinia, KnobRow, { k: 'startCyberPoints', over: 3 })
    expect(text(html)).toContain('超出 3，要退掉一些。')
  })
})

describe('1984 基本功點數調得比已分配的少：照引擎擋住、不自動退', () => {
  it('點數：引擎的 skillLeft 變負、步驟擋住，已分配的原封不動，畫面寫超出幾點', async () => {
    const { pinia, st, preview } = fresh()
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    s.basic.name = '露'
    const before = { ...s.basics }
    const spent = sumOf(Object.values(before) as number[])
    expect(spent).toBeGreaterThan(2)
    expect(s.engineBlocks.some((b: { step: string }) => b.step === 'skills')).toBe(false)
    st.s.startSkillPoints = spent - 2
    preview()
    await nextTick()
    expect(s.bLeft).toBe(-2)
    const why = s.engineBlocks.find((b: { step: string }) => b.step === 'skills')
    expect(why?.reason).toContain(String(spent - 2))
    // 擋住第 4 步的「下一步」與「開始」：firstBlocked 指到基本功那一步
    expect(s.firstBlocked?.[0]).toBe(s.stepOf(4))
    s.stepIdx = s.stepOf(4)
    await nextTick()
    expect(s.block).toBe(why.reason)
    // 沒有自動退
    expect({ ...s.basics }).toEqual(before)
    // 調回來就放行
    st.s.startSkillPoints = spent
    preview()
    await nextTick()
    expect(s.bLeft).toBe(0)
    expect(s.engineBlocks.some((b: { step: string }) => b.step === 'skills')).toBe(false)
    h.unmount()
  })

  it('單項上限調得比已選的低：引擎說單項最高幾級，擋住，不自動退', async () => {
    const { pinia, st, preview } = fresh()
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    const before = { ...s.basics }
    const top = Math.max(...(Object.values(before) as number[]))
    st.s.startSkillMax = top - 1
    preview()
    await nextTick()
    const why = s.engineBlocks.find((b: { step: string }) => b.step === 'skills')
    expect(why?.reason).toMatch(new RegExp(`^建角時單項最高 ${top - 1} 級：`))
    expect({ ...s.basics }).toEqual(before)
    h.unmount()
  })

  it('第 4 步擋住時，畫面把引擎的原因顯示出來（以前這一步沒有地方顯示）', () => {
    expect(screenSrc).toMatch(/data-basics-block/)
    expect(screenSrc).toMatch(/:over="skillsOver"/)
  })
})

describe('1985 單項上限調高：出身那一項的格子跟著上限走', () => {
  it('格子數是引擎的單項上限加一，不是寫死的 4', () => {
    expect(screenSrc).toMatch(/v-for="n in lim\.skillMax \+ 1"/)
    expect(screenSrc).not.toMatch(/<i v-for="n in 4"/)
  })
})

describe('1986 義體點數調得比已花的少：照引擎擋住、不自動退', () => {
  it('引擎的總覽變負、cyberStepBlock 擋、選的義體照留；畫面的調整列寫超出幾點', async () => {
    const { e, st, pinia, preview } = fresh()
    const d = draftOf({ bridge: 'cyb_hive_generic_100', cyber: [{ blueprint: 'cyb_cat_paw_mod1', side: 'l' }, { blueprint: 'cyb_drug_pump_100' }], gear: [] })
    const spent = e.creation.summary(d).cyber.spent
    expect(spent).toBeGreaterThan(1)
    expect(e.creation.blocks(d).some((b) => b.step === 'cyber')).toBe(false)
    st.s.startCyberPoints = spent - 1
    preview()
    const sm = e.creation.summary(d)
    expect(sm.cyber.left).toBe(-1)
    const block = e.creation.blocks(d).find((b) => b.step === 'cyber')
    expect(block?.reason).toContain('超過了 1 點')
    expect(d.cyber).toHaveLength(2)
    const html = text(await render(pinia, CyberStep, { draft: d, bridge: 'cyb_hive_generic_100', cyber: d.cyber, beastLine: '貓', hasBeast: false }))
    expect(html).toContain('超出 1，要退掉一些。')
    expect(html).toContain('超過了 1 點')
    // 少花的點數換成現金：點數調低，換現金的部分跟著引擎算（調低到剛好花完就沒有）
    st.s.startCyberPoints = spent
    preview()
    expect(e.creation.summary(d).money.cyber).toBe(0)
    expect(e.creation.blocks(d).some((b) => b.step === 'cyber')).toBe(false)
  })
})

describe('1987 特質點調得比已買的少：照引擎擋住、不自動退', () => {
  it('perkBlock 說超過幾點、步驟擋住、已選的特質照留', async () => {
    const { e, st, preview } = fresh()
    const picks = ['smooth_talker', 'tough']
    const used = e.creation.perkSummary(picks)
    const spent = e.creation.limits.perkPoints - used.left
    expect(spent).toBeGreaterThan(0)
    expect(e.creation.perkBlock(picks)).toBeNull()
    st.s.traitPoints = Math.max(0, spent - 1)
    preview()
    expect(e.creation.perkSummary(picks).left).toBe(-1)
    expect(e.creation.perkBlock(picks)).toBe('特質點超過了 1 點。')
    expect(e.creation.blocks(draftOf()).find((b) => b.step === 'perks')?.reason).toBe('特質點超過了 1 點。')
    expect(picks).toEqual(['smooth_talker', 'tough'])
    expect(screenSrc).toMatch(/<KnobRow k="traitPoints" :over="tr\.over"/)
  })
})

describe('1988 歷練點調得比已學的少：照引擎擋住、不自動退', () => {
  it('學不起的那一個，引擎說歷練點不夠；已選的技能照留', async () => {
    const { e, st, preview } = fresh()
    const base = draftOf({ bridge: 'cyb_hive_generic_100', cyber: [] })
    const ids: string[] = []
    for (const ab of e.skills.abilities().filter((a) => a.tier === 1)) {
      if (ids.length >= 2) break
      if (e.creation.addBlock({ ...base, abilities: ids }, { ...base, abilities: [...ids, ab.id] }, 'abilities') === null) ids.push(ab.id)
    }
    expect(ids).toHaveLength(2)
    const d = { ...base, abilities: ids } as CreationDraft
    expect(e.creation.blocks(d).some((b) => b.step === 'abilities')).toBe(false)
    const cost = e.skills.abilities().find((a) => a.id === ids[0])!.xp
    st.s.startXp = cost // 剛好只夠第一個
    preview()
    expect(e.creation.summary(d).xp.total).toBe(cost)
    const why = e.creation.blocks(d).find((b) => b.step === 'abilities')
    expect(why?.reason).toContain('歷練點不夠')
    expect(d.abilities).toEqual(ids)
    st.s.startXp = 0
    preview()
    expect(e.creation.blocks(d).find((b) => b.step === 'abilities')?.reason).toContain('歷練點不夠')
  })
})

describe('1989 起始的錢：改底數，引擎的總覽跟著；第 10 步的唯讀摘要列出六個數字', () => {
  it('錢的底數改了，總覽的 base 與 total 跟著、沒有步驟被擋', () => {
    const { e, st, preview } = fresh()
    const d = draftOf({ bridge: 'cyb_hive_generic_100', cyber: [], gear: [] })
    const was = e.creation.summary(d).money
    st.s.startMoney = 3000
    preview()
    const now = e.creation.summary(d).money
    expect(now.base).toBe(3000)
    expect(now.total - was.total).toBe(3000 - DEFAULT_RULES.startMoney)
    expect(e.creation.blocks(d).some((b) => b.step === 'gear')).toBe(false)
  })

  it('第 10 步的摘要：六個數字讀引擎收到的值，改過的標「改過」，沒改的不標', async () => {
    const { pinia, st, preview } = fresh()
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    expect(s.startRows.map((r: { key: string }) => r.key)).toEqual(['startSkillPoints', 'startSkillMax', 'startCyberPoints', 'traitPoints', 'startXp', 'startMoney'])
    expect(s.startRows.every((r: { changed: boolean }) => !r.changed)).toBe(true)
    st.s.startXp = 300
    st.s.startMoney = 2000
    preview()
    await nextTick()
    const byKey = Object.fromEntries(s.startRows.map((r: { key: string }) => [r.key, r]))
    expect(byKey.startXp).toMatchObject({ now: '300點', def: '200點', changed: true })
    expect(byKey.startMoney).toMatchObject({ now: 'C$2,000', def: 'C$1,500', changed: true })
    expect(byKey.traitPoints.changed).toBe(false)
    expect(byKey.startSkillPoints).toMatchObject({ now: '10點', changed: false })
    h.unmount()
    expect(knobsLibSrc).not.toMatch(/Math\.random/)
  })
})
