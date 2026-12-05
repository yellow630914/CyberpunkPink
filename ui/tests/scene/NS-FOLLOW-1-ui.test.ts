// 驗收測試：dev/work/NS-FOLLOW-1.md（cpp-ui）。成人場景畫面接上夜課技能的後續（M7-night-skills 之後要接的）：
// withTarget 不蓋掉已帶的 target、PersonView 四個新鍵（load_band、revealed、stances、focus）、新的拍子、技能選單（姿態開關、說話的技能選部位、選標籤、反應的開關）、開場的 focus。
// 用引擎真的功能；內容是 fixtures.ts 的最小假資料加這個檔自己的幾個夜課技能。畫面用伺服器端渲染轉成 HTML；「點」就是呼叫畫面呼叫的那幾個 store 函式與 lib 函式。
// 所有參與者都是成年人；畫面沒有露骨的字。

import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import type { Actor, Change, ContentPack, Report } from '@engine/src'
import { sceneRawOf } from '@engine/src/features/scene'
import type { SceneInput } from '@engine/src/features/scene'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneActions from '../../src/components/scene/SceneActions.vue'
import SceneNightLog from '../../src/components/scene/SceneNightLog.vue'
import { NIGHT_KIND_NAME, nightBeatsOf } from '../../src/lib/scene/nightBeats'
import { choiceOfInput, hasTarget, withTargetInput } from '../../src/lib/scene/sceneInput'
import { needsPick } from '../../src/lib/scene/sceneView'
import { useEngine } from '../../src/stores/engine'
import { ANN, BEA, DRAFT, PACK, html, text } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const n = (id: string, name: string, scene: Record<string, unknown>) => ({ id, name, branch: 'common', tier: 1, scene })
const NIGHT: ContentPack = {
  id: 'ui_ns_follow',
  content: {
    night_skill: [
      n('ns_puppet', '聽你擺佈', { use: 'stance', ap: 1, while: { load_mult: 0.75 }, on_target: [{ kind: 'tendency_tag', tag: 'tg_dom' }] }),
      n('ns_whisper', '說悄悄話', { use: 'talk', ap: 1, talk_fit: { critical: 12, success: 8, fail: 3, fumble: 0 } }),
      n('ns_script', '照那本來演', { use: 'talk', ap: 2, pick: 'their_tag', effect: { fit: 2 } }),
      n('ns_breath', '讓我喘一下', { use: 'reaction', ap: 1, at: 'load_cap', limit: { scene: 2 }, effect: { halve: true } }),
      n('ns_gaze', '目光不放', { use: 'passive', reveal: ['load_band'] }),
      n('ns_focus', '只看這裡', { use: 'passive', focus: true, part_bonus: [{ at: 'focus', their_load: '1d6', use_fit: 3 }] }),
      n('ns_stetho', '聽診', { ap: 1, my_part: ['hand_l'], their_part: ['chest', 'front', 'back'], on_use: { their_load: '1d6', fit: 4, reveal: 'sensitive' }, link: { their_load: '1d3', fit: 1 } }),
    ],
  },
} as unknown as ContentPack

/** 開一局、建好角色、放好對象與主角會的夜課技能（完整版）；每個人都帶支配的標籤 */
async function start(o: { skills: string[]; people?: Actor[]; setup?: Record<string, unknown> }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.scene.setMode('full')
  e.newGame({ seed: 7, testContent: [PACK, NIGHT] })
  const blocks = e.createCharacter(DRAFT)
  if (blocks.length) throw new Error(`建角被擋：${blocks.map((b) => b.reason).join('；')}`)
  const pc = e.state.pc!
  const dom = { tendency: { axes: {}, points: {}, tags: { tg_dom: 'has' } } }
  const withTags = (a: Actor): Actor => ({ ...a, ext: { ...a.ext, ...dom } }) as Actor
  const changes = [
    { op: 'actor.add', actor: withTags(ANN) },
    ...(o.people ?? []).map((a) => ({ op: 'actor.add', actor: withTags(a) })),
    { op: 'actor.ext', id: pc, key: 'bridge', value: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 } },
    { op: 'actor.ext', id: pc, key: 'tendency', value: dom.tendency },
    { op: 'actor.ext', id: pc, key: 'scene', value: { skills: o.skills, positions: [] } },
  ] as unknown as Change[]
  const why = e.commit({ summary: '放好場景要用的東西', action: 'ui.test_ns_follow', changes }, { attach: true })
  if (why) throw new Error(why)
  const w = await e.scene.begin(o.setup ?? { with: ['npc_ann'], nature: 'mutual', mode: 'full' })
  if (w) throw new Error(`場景開不起來：${w}`)
  return { pinia, e }
}
const ann = 'npc_ann'
const bea = 'npc_bea'
const page = (s: Awaited<ReturnType<typeof start>>) => html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')

describe('2522 withTarget 不蓋掉已帶的 target', () => {
  const targeted = new Set(['skill', 'talk'])
  it('沒帶 target 的補上選中的對象；已帶的（姿態開在自己身上）保持原樣；不是照對象算的行動不補', () => {
    expect(withTargetInput({ kind: 'talk' }, bea, targeted)).toEqual({ kind: 'talk', target: bea })
    expect(withTargetInput({ kind: 'skill', id: 'ns_puppet', target: 'pc' }, bea, targeted)).toEqual({ kind: 'skill', id: 'ns_puppet', target: 'pc' })
    expect(withTargetInput({ kind: 'skill', id: 'ns_puppet', target: ann }, bea, targeted)).toEqual({ kind: 'skill', id: 'ns_puppet', target: ann })
    expect(withTargetInput({ kind: 'switch', position: 'pos_face' }, bea, targeted)).toEqual({ kind: 'switch', position: 'pos_face' })
    expect(withTargetInput({ kind: 'talk' }, null, targeted)).toEqual({ kind: 'talk' })
    expect(hasTarget({ kind: 'skill', id: 'x', target: 'a' })).toBe(true)
    expect(hasTarget({ kind: 'skill', id: 'x' })).toBe(false)
  })

  it('三個人一圈選中貝，姿態開在自己身上：開在主角自己的座位上，沒有跑到貝身上', async () => {
    const s = await start({ skills: ['ns_puppet'], people: [BEA], setup: { with: [ann, bea], nature: 'mutual', mode: 'full' } })
    const opts = s.e.scene.options(bea)!
    const skill = opts.actions.find((a) => a.id === 'skill')!
    const mine = skill.choices!.find((c) => c.id === 'ns_puppet')!
    expect(mine.input).toMatchObject({ kind: 'skill', id: 'ns_puppet', target: s.e.state.pc })
    const targeted = new Set(opts.actions.filter((a) => a.targeted).map((a) => a.id as string))
    const input = withTargetInput(mine.input, bea, targeted)
    expect(input).toEqual(mine.input)
    const r = await s.e.scene.act(input)
    expect(r.reason).toBeUndefined()
    const seats = sceneRawOf(s.e.state)!.seats
    expect(seats.find((x) => x.id === s.e.state.pc)!.stances).toEqual([{ id: 'ns_puppet', by: s.e.state.pc }])
    expect(seats.find((x) => x.id === bea)!.stances).toBeUndefined()
    // 放在貝身上的是另一個選項（id 帶對象），它的 input 自己帶 target
    const onBea = s.e.scene.options(bea)!.actions.find((a) => a.id === 'skill')!.choices!.find((c) => c.id === `ns_puppet:${bea}`)!
    expect(onBea.input).toMatchObject({ target: bea })
    expect((await s.e.scene.act(withTargetInput(onBea.input, ann, targeted))).reason).toBeUndefined()
    expect(sceneRawOf(s.e.state)!.seats.find((x) => x.id === bea)!.stances).toEqual([{ id: 'ns_puppet', by: s.e.state.pc }])
  })
})

describe('2523 技能選單：說話的技能選部位、選標籤、姿態開關、反應的開關', () => {
  it('說話的技能要選部位（引擎的 picks 在選項上）；選標籤的每個標籤一個選項，選項的 input 帶 tag，認得回自己的選項', async () => {
    const s = await start({ skills: ['ns_whisper', 'ns_script', 'ns_puppet'] })
    const opts = s.e.scene.options()!
    const choices = opts.actions.find((a) => a.id === 'skill')!.choices!
    const whisper = choices.find((c) => c.id === 'ns_whisper')!
    expect(needsPick(whisper)).toBe(true)
    const tagged = choices.filter((c) => c.id.startsWith('ns_script:'))
    expect(tagged.length).toBeGreaterThan(0)
    for (const c of tagged) {
      expect((c.input as { tag?: string }).tag).toBe(c.id.split(':')[1])
      expect(choiceOfInput(opts, c.input)).toBe(c)
      expect(needsPick(c)).toBe(true)
    }
    // 送出去的是同一份 input 的複本時，照技能、標籤、對象認回
    expect(choiceOfInput(opts, { ...tagged[0]!.input } as SceneInput)).toBe(tagged[0])
    expect(choiceOfInput(opts, { kind: 'talk' })).toBeNull()
    // 選了部位送出去：引擎收
    const pick = whisper.pairs.find((p) => p.blocks.length === 0)!
    const r = await s.e.scene.act({ ...whisper.input, pick: { my_part: pick.my_part, their_part: pick.their_part } } as SceneInput)
    expect(r.reason).toBeUndefined()
    expect(r.status).toBe('applied')
  })

  it('姿態開著時選項名字是收起、不花行動點；開關後 PersonView.stances 與畫面同步', async () => {
    const s = await start({ skills: ['ns_puppet'] })
    const skill = () => s.e.scene.options()!.actions.find((a) => a.id === 'skill')!.choices!.find((c) => c.id === 'ns_puppet')!
    expect(skill().name).toBe('聽你擺佈')
    expect((await s.e.scene.act(skill().input)).reason).toBeUndefined()
    expect(skill()).toMatchObject({ name: '收起「聽你擺佈」', ap: 0 })
    expect(s.e.scene.view()!.seats[0]!.stances).toEqual([{ id: 'ns_puppet', name: '聽你擺佈' }])
    expect(text(await page(s))).toContain('聽你擺佈')
    expect(await page(s)).toContain('data-stances')
    expect((await s.e.scene.act(skill().input)).reason).toBeUndefined()
    expect(s.e.scene.view()!.seats[0]!.stances).toBeUndefined()
  })

  it('反應的開關：引擎列在 reactions（預設開）；技能清單展開時畫面列出來；點一下送 react_switch、不花行動點；關掉之後選單與畫面都是關', async () => {
    const s = await start({ skills: ['ns_breath', 'ns_whisper'] })
    const r0 = s.e.scene.options()!.reactions!
    expect(r0).toMatchObject([{ id: 'ns_breath', name: '讓我喘一下', on: true, at_name: '感載要到上限時' }])
    // 技能清單（SceneActions 的 initial 展開）：反應的開關在裡面
    const open = (o: NonNullable<ReturnType<typeof s.e.scene.options>>) => html(s.pinia, SceneActions, { opts: o, playing: false, theirName: '安', selected: 'dominate', initial: 'skill' })
    const h0 = await open(s.e.scene.options()!)
    expect(h0).toContain('data-reaction="ns_breath"')
    expect(h0).toContain('aria-checked="true"')
    expect(text(h0)).toContain('自動用：開')
    const ap = s.e.scene.options()!.ap.now
    const r = await s.e.scene.act(r0[0]!.input)
    expect(r.reason).toBeUndefined()
    expect(s.e.scene.options()!.ap.now).toBe(ap)
    expect(s.e.scene.options()!.reactions![0]!.on).toBe(false)
    const h1 = await open(s.e.scene.options()!)
    expect(h1).toContain('aria-checked="false"')
    expect(text(h1)).toContain('自動用：關')
    // 只有反應技能沒有別的技能時，技能那一鍵也開得了（引擎不擋）
    const only = await start({ skills: ['ns_breath'] })
    expect(only.e.scene.options()!.actions.find((a) => a.id === 'skill')!.blocks).toEqual([])
  })
})

describe('2524 PersonView 的四個新鍵上畫面', () => {
  it('load_band：目光不放揭開對方的感載在哪一段，卡上寫「看得出來」；沒有被動就沒有這一行', async () => {
    const s = await start({ skills: ['ns_gaze'] })
    const v = s.e.scene.view()!
    expect(v.seats[1]!.load_band).toMatchObject({ id: 'far' })
    const h = await page(s)
    expect(h).toContain('data-load-band="far"')
    expect(text(h)).toContain(`看得出來：感載${v.seats[1]!.load_band!.name}`)
    const none = await start({ skills: [] })
    expect(await page(none)).not.toContain('data-load-band')
  })

  it('revealed 與 focus：聽診揭開對方最敏感的部位，只看這裡指著開場給的部位；部位上標出來、卡上寫一行', async () => {
    const s = await start({ skills: ['ns_stetho', 'ns_focus'], setup: { with: [ann], nature: 'mutual', mode: 'full', focus: { [ann]: 'chest' } } })
    const before = s.e.scene.view()!.seats[1]!
    expect(before.focus).toMatchObject({ id: 'chest' })
    expect(before.revealed).toBeUndefined()
    const h0 = await page(s)
    expect(h0).toMatch(/class="[^"]*\bfoc\b[^"]*"[^>]*data-part="partner:chest"/)
    expect(text(h0.slice(h0.indexOf('data-seen')))).toContain('只看：')
    const st = s.e.scene.options()!.actions.find((a) => a.id === 'skill')!.choices!.find((c) => c.id === 'ns_stetho')!
    const pair = st.pairs.find((p) => p.blocks.length === 0)!
    expect((await s.e.scene.act({ ...st.input, pick: { my_part: pair.my_part, their_part: pair.their_part } } as SceneInput)).reason).toBeUndefined()
    const after = s.e.scene.view()!.seats[1]!
    expect(after.revealed!.length).toBeGreaterThan(0)
    const h1 = await page(s)
    for (const id of after.revealed!) expect(h1).toMatch(new RegExp(`class="[^"]*\\brev\\b[^"]*"[^>]*data-part="partner:${id}"`))
    expect(text(h1.slice(h1.indexOf('data-seen')))).toContain('揭開：')
  })

  it('開場給 focus：store 的 begin 原樣交給引擎；沒給的是最敏感的部位；給了不是他的部位也不報錯（引擎改挑）', async () => {
    const given = await start({ skills: ['ns_focus'], setup: { with: [ann], nature: 'mutual', mode: 'full', focus: { [ann]: 'back' } } })
    expect(given.e.scene.view()!.seats[1]!.focus).toMatchObject({ id: 'back' })
    const none = await start({ skills: ['ns_focus'] })
    expect(none.e.scene.view()!.seats[1]!.focus).toBeDefined()
    const bad = await start({ skills: ['ns_focus'], setup: { with: [ann], nature: 'mutual', mode: 'full', focus: { [ann]: 'no_such_part' } } })
    expect(bad.e.scene.view()!.seats[1]!.focus).toBeDefined()
    expect(bad.e.scene.view()!.seats[1]!.focus!.id).not.toBe('no_such_part')
  })
})

describe('2525 新的拍子：夜課的紀錄', () => {
  const rep = (id: string, action: string, beats: Array<{ tag?: string; text: string }>): Report => ({ id, action, timeline: beats }) as unknown as Report

  it('nightBeatsOf：只挑引擎寫的夜課拍子、分類；只算最近一份 scene.start 之後；最多 max 筆', () => {
    const reports = [
      rep('r1', 'scene.start', [{ tag: 'night.passive', text: '上一場的' }]),
      rep('r2', 'scene.start', [{ tag: 'scene.start', text: '開場' }]),
      rep('r3', 'scene.act', [{ tag: 'night.passive', text: '被動' }, { tag: 'night.reaction', text: '反應' }, { tag: 'night.take_switch', text: '壓回去' }, { tag: 'skill', text: '連接' }]),
      rep('r4', 'scene.next', [{ tag: 'night.active', text: '主動' }, { tag: 'night.item', text: '道具' }, { tag: 'night.stance', text: '姿態' }, { tag: 'night.react_switch', text: '開關' }, { tag: 'position.per_round', text: '體位' }, { text: '沒有 tag' }]),
    ]
    const all = nightBeatsOf(reports)
    expect(all.map((b) => [b.kind, b.text])).toEqual([['passive', '被動'], ['reaction', '反應'], ['reaction', '壓回去'], ['active', '主動'], ['item', '道具'], ['stance', '姿態'], ['switch', '開關'], ['position', '體位']])
    expect(nightBeatsOf(reports, 3).map((b) => b.text)).toEqual(['姿態', '開關', '體位'])
    expect(nightBeatsOf([])).toEqual([])
    expect(Object.keys(NIGHT_KIND_NAME).sort()).toEqual(['active', 'item', 'passive', 'position', 'reaction', 'stance', 'switch'])
  })

  it('場景裡：開姿態、關反應都記成夜課拍子，store 與畫面都看得到；篩選鍵只列出現過的類別', async () => {
    const s = await start({ skills: ['ns_puppet', 'ns_breath'] })
    expect(s.e.scene.nightBeats()).toEqual([])
    expect(await page(s)).not.toContain('data-night-log')
    const opts = s.e.scene.options()!
    await s.e.scene.act(opts.actions.find((a) => a.id === 'skill')!.choices!.find((c) => c.id === 'ns_puppet')!.input)
    await s.e.scene.act(opts.reactions![0]!.input)
    const beats = s.e.scene.nightBeats()
    expect(beats.map((b) => b.kind)).toEqual(['stance', 'switch'])
    const h = await page(s)
    expect(h).toContain('data-night-log')
    expect(h).toContain('data-night-kind="stance"')
    expect(h).toContain('data-night-kind="switch"')
    expect(h).not.toContain('data-night-kind="passive"')
    expect(text(h.slice(h.indexOf('data-night-log')))).toContain(beats[0]!.text)
  })

  it('SceneNightLog：沒有拍子整塊不出現；新的在上面', async () => {
    const pinia = createPinia()
    expect(await html(pinia, SceneNightLog, { beats: [] })).not.toContain('data-night-log')
    const h = await html(pinia, SceneNightLog, { beats: [{ id: 'a', kind: 'passive', text: '先' }, { id: 'b', kind: 'reaction', text: '後' }] })
    expect(h.indexOf('後')).toBeLessThan(h.indexOf('先'))
  })
})
