// fix-v018 G11：隊上的夥伴會的預備與姿態，備戰那一塊列得出來、按得下去；動刀與破解選得到隊友。
// 誰會、能不能、原因都是引擎的（prepList／prepBlock／stanceList／stanceBlock、surgeons、crackQuote）；這裡看 store 有沒有把「是誰」交給引擎、畫面有沒有照著畫。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { makeActor } from '@engine/src/testkit'
import { NEXT_JOB, useEngine } from '../../src/stores/engine'
import OutOfFight from '../../src/components/abilities/OutOfFight.vue'
import ClinicDialog from '../../src/dialogs/ClinicDialog.vue'
import clinicSrc from '../../src/dialogs/ClinicDialog.vue?raw'
import { DRAFT, PACK as FIXER_PACK } from '../commission/fixtures'
import { GEAR, NETPACK, OFFERS_FEATURE, give } from '../commission/netFixtures'
import { wearDeck } from '../helpers/wearDeck'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

const ab = (id: string, kind: string, more: object = {}) => ({ id, name: `技${id}`, path: 'tg', category: 'meat', tier: 1, layer: 'front', after: 'tg_sig', kind, cap: 1, cells: 0, xp: 20, use: {}, text: '說明', meat: null, net: null, opinion: null, ...more })
const PACK = { id: 'g11_ui', content: {
  path: [{ id: 'tg', name: '甲路', tree: '甲樹', category: 'meat', domains: { meat: 'strong', net: 'weak', opinion: 'none' }, signature: 'tg_sig', resonance: [1, 2, 3, 4, 5].map((tier) => ({ tier, text: `第 ${tier} 階的共鳴`, cells: 0 })) }],
  ability: [
    ab('tg_sig', 'passive', { layer: 'signature', after: undefined, meat: { mods: [{ kind: 'hit', value: 1 }] } }),
    ab('tg_care', 'prep', { prep: { slot: 1, scope: 'next_battle', meat: { mods: [{ kind: 'hit', value: 1 }] } } }),
    ab('tg_plan', 'prep', { prep: { slot: 0, scope: 'next_battle', meat: { mods: [{ kind: 'initiative', value: 1, who: 'allies' }] } } }),
    ab('tg_pose', 'stance', { meat: { mods: [{ kind: 'hit', value: 1 }], out: { check: { tags: ['infiltrate'], value: 2 } } } }),
    ab('tg_cut', 'daily', { meat: null, daily: { kind: 'surgery', text: '自己動刀。' } }),
  ],
  special_map: [{ id: 'm_street', kind: 'street', size: [10, 5], sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }] }],
  facility_type: [{ id: 'fac_clinic', name: '正規診所', clinic: { grade: 'clinic' } }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
  block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_clinic', name: '清和診所' } } }],
  part: [{ id: 'pt_lens', name: '鏡片', type: 'sensor', material: 'mech', brand: 'hz', grade: 2, price: 500, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new' }],
  blueprint: [
    { id: 'bp_eye', kind: 'cyberware', name: '義眼', desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, slot: 'eye', invasiveness: 'light', sink_cost: 3, require: [{ type: 'sensor' }], optional: [], effects: [{ stat: 'max_hp', amount: 1 }] },
    { id: 'bp_sub', kind: 'cyberware', name: '訂閱義眼', desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, slot: 'eye', invasiveness: 'light', sink_cost: 2, lock: 'subscription', require: [{ type: 'sensor' }], optional: [], effects: [{ stat: 'max_hp', amount: 1 }] },
  ],
} } as unknown as ContentPack

function setup(party = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  const ann = makeActor({ id: 'r_ann', name: '安', role: 'npc', ext: { paths: [{ path: 'tg', slot: 'main', tier: 1 }] } } as never)
  expect(e.commit({ summary: '安來了', changes: [{ op: 'actor.add', actor: ann }, ...(party ? [{ op: 'party', id: 'r_ann' }] : [])] as never })).toBeNull()
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const mates = <T extends { who?: string }>(rows: T[]): T[] => rows.filter((r) => r.who === 'r_ann')

describe('不變式 5065：備戰那一塊列出隊上的人會的', () => {
  it('不在隊上：沒有這一塊；進隊之後，她會的列出來、前面寫是她', async () => {
    const out = setup(false)
    expect(out.e.abilities.prep.list()).toEqual([])
    expect(await html(out.pinia, OutOfFight)).not.toContain('data-out-panel')
    const { pinia, e } = setup()
    expect(mates(e.abilities.prep.list()).map((a) => a.id).sort()).toEqual(['tg_care', 'tg_plan'])
    const h = await html(pinia, OutOfFight)
    expect(h).toMatch(/data-prep="tg_care" data-who="r_ann"/)
    expect(h).toContain('安・技tg_care')
    expect(h).toContain('data-act="prep:tg_care@r_ann"')
  })

  it('按下去：報告寫她、記在她身上、「現在準備好的」列出她的；整隊的那一種主角也會時擋下，寫是誰備好的', async () => {
    const { pinia, e } = setup()
    const pc = e.pc!.id
    expect(e.commit({ summary: '主角學會', changes: [{ op: 'actor.ext', id: pc, key: 'abilities', value: { xp: 0, learned: ['tg_sig', 'tg_care', 'tg_plan'], equipped: ['tg_sig', 'tg_care', 'tg_plan'], spent: { tg: 60 } } }] as never })).toBeNull()
    expect(e.abilities.prep.do('tg_care', undefined, 'r_ann').why).toBeNull()
    expect(e.abilities.prep.do('tg_plan', undefined, 'r_ann').why).toBeNull()
    expect(JSON.stringify(e.log)).toContain('安預備了技tg_care，花了 1 個時段')
    expect(e.abilities.prep.prepared().map((p) => [p.who, p.id])).toEqual([['r_ann', 'tg_care'], ['r_ann', 'tg_plan']])
    expect(e.abilities.prep.block('tg_care')).toBeNull()
    expect(e.abilities.prep.block('tg_plan')).toBe('安已經備好技tg_plan了，不能疊加。')
    const h = await html(pinia, OutOfFight)
    expect(h).toMatch(/data-prepared="tg_care" data-who="r_ann"/)
    expect(h).toContain('安已經備好技tg_plan了，不能疊加。')
  })

  it('姿態：替她開、再按收起；目前的姿態寫是誰的，主角的不動', async () => {
    const { pinia, e } = setup()
    expect(mates(e.abilities.stance.list()).map((a) => a.id)).toEqual(['tg_pose'])
    expect(e.abilities.stance.set('tg_pose', 'r_ann')).toBeNull()
    expect([e.abilities.stance.current('r_ann'), e.abilities.stance.current()]).toEqual(['tg_pose', null])
    expect(await html(pinia, OutOfFight)).toMatch(/data-stance-now[^>]*>目前的姿態：<b[^>]*>安・技tg_pose</)
    expect(e.abilities.stance.set('tg_pose', 'r_ann')).toBeNull()
    expect(e.abilities.stance.current('r_ann')).toBeNull()
  })
})

describe('不變式 5066：診所：隊上會手術的人也能動刀，破解選得到誰來做', () => {
  it('隊友多一項；選了他，報價是他的檢定，紀錄寫是他動刀；破解也照選的人算', async () => {
    const { pinia, e } = setup()
    const eye = (id: string, uid: string, more: object = {}) => ({ op: 'item', id, qty: 1, data: { uid, parts: { sensor: 'pt_lens' }, ...more } })
    expect(e.commit({ summary: '給東西', changes: [{ op: 'cred', delta: 50000 }, eye('bp_eye', 'U_EYE'), eye('bp_sub', 'U_SUB', { lock: { kind: 'subscription', owed: 0 } })] as never })).toBeNull()
    expect((await e.world.arrive('b_street', 'F1')).status).toBe('applied')
    expect(e.body.surgeons().map((s) => [s.id, s.by, s.block === null])).toEqual([['clinic', undefined, true], ['self', undefined, false], ['self', 'r_ann', true]])
    const h = await html(pinia, ClinicDialog, { entryId: 1, tab: 'install', pick: 'U_EYE', via: 'r_ann' })
    expect(h).toMatch(/class="on" data-surgeon="r_ann"[^>]*>安動刀</)
    const q = e.body.installQuote({ uid: 'U_EYE', via: 'self', by: 'r_ann' })!
    expect(h).toContain(`DC ${q.self!.dc}`)
    expect(e.body.install({ uid: 'U_EYE', via: 'self' })).toBe('動刀的人還沒有學會手術這項技能。')
    expect(e.body.install({ uid: 'U_SUB', via: 'clinic' })).toBeNull()
    const uid = e.body.locks()[0]!.uid
    expect([e.body.crackQuote(uid)?.by, e.body.crackQuote(uid, 'r_ann')?.by]).toEqual([e.pc!.id, 'r_ann'])
    expect(clinicSrc).toMatch(/<CrewPicker v-model="crackBy" \/>/)
    expect(e.body.install({ uid: 'U_EYE', via: 'self', by: 'r_ann' })).toBeNull()
    expect(JSON.stringify(e.log)).toContain('安替')
  })
})

describe('不變式 5067：出發前的預備算在手上的那件委託：副本裡做不了，後門與情報網都是出發前做', () => {
  const JOB_PACK = { id: 'g11_jobs', content: {
    path: PACK.content.path,
    ability: [
      ab('tg_sig', 'passive', { layer: 'signature', after: undefined, meat: { mods: [{ kind: 'hit', value: 1 }] } }),
      ab('tg_door', 'prep', { prep: { slot: 1, scope: 'commission', net: { trace_start: -15 } } }),
      ab('tg_intel', 'prep', { use: { per_commission: 1 }, prep: { slot: 0, scope: 'next_battle', meat: { mods: [{ kind: 'initiative', value: 3, who: 'allies' }] }, effects: [{ kind: 'scout_reveal', job: '$commission' }] } }),
    ],
  } } as unknown as ContentPack

  it('夥伴備好後門再出發：那件委託的第一段潛入，追蹤度從 −15 起算；兩件在手上時選得到是哪一件', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, testContent: [FIXER_PACK, NETPACK, JOB_PACK], testFeatures: [OFFERS_FEATURE, GEAR] })).toEqual([])
    expect(e.createCharacter(DRAFT as never)).toEqual([])
    const ann = makeActor({ id: 'r_ann', name: '安', role: 'npc', ext: { paths: [{ path: 'tg', slot: 'main', tier: 1 }], cyber: { pieces: [{ uid: 'D2', bp: 'dk_ii', kind_of: 'deck', slot: 'brain', parts: {}, sink: 0, at: 0 }] } } } as never)
    expect(e.commit({ summary: '開場', changes: [give('dk_ii', { uid: 'D1' }), give('cs_rifle'), { op: 'actor.add', actor: ann }, { op: 'party', id: 'r_ann' }] as never })).toBeNull()
    expect(wearDeck(e, 'D1')).toBeNull()
    expect(e.abilities.prep.block('tg_intel', undefined, 'r_ann')).toContain('要先指定是哪一件委託')
    expect((await e.fixer.accept({ id: 'of_meat3', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect(e.abilities.prep.block('tg_intel', undefined, 'r_ann')).toBeNull()
    // 只有一件在手上：後門那一列還是要選（這一件，或下一件委託）；情報網那一列只有這一件可以算，不出現選單（v0.1.9 H7）
    const one = await html(pinia, OutOfFight)
    expect(one).toMatch(/data-prep-job="tg_door@r_ann"/)
    expect(one).not.toContain('data-prep-job="tg_intel@r_ann"')
    expect((await e.fixer.accept({ id: 'of_net4', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    const [last, first] = e.abilities.prep.jobs()
    expect([last!.title, first!.title]).toEqual(['內海的四階段', '純現實'])
    expect(await html(pinia, OutOfFight)).toMatch(/data-prep-job="tg_door@r_ann"/)
    expect(e.abilities.prep.do('tg_intel', undefined, 'r_ann', first!.id).why).toBeNull()
    expect(e.abilities.prep.block('tg_intel', undefined, 'r_ann', first!.id)).toBe('這件委託的次數用完了（每件委託 1 次）。')
    expect(e.abilities.prep.do('tg_door', undefined, 'r_ann').why).toBeNull()
    expect(e.abilities.prep.prepared().find((p) => p.id === 'tg_door')).toMatchObject({ keyLabel: '內海的四階段', left: '綁的那件委託裡，每一場內海戰鬥都有效。' })
    expect((await e.fixer.go('of_net4')).reason).toBeUndefined()
    expect(e.abilities.prep.prepared().find((p) => p.id === 'tg_door')?.keyNow).toBe(true)
    expect((await e.commission.chooseFace('net')).status).toBe('applied')
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    expect(e.net.view()!.trace.value).toBe(-15)
  })

  it('不變式 5150：後門的委託選單多一項「下一件委託」：選它時不綁，留給下一件委託的第一段潛入；情報網沒有這一項；一件都沒有時沒有選單', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, testContent: [FIXER_PACK, NETPACK, JOB_PACK], testFeatures: [OFFERS_FEATURE, GEAR] })).toEqual([])
    expect(e.createCharacter(DRAFT as never)).toEqual([])
    const ann = makeActor({ id: 'r_ann', name: '安', role: 'npc', ext: { paths: [{ path: 'tg', slot: 'main', tier: 1 }] } } as never)
    expect(e.commit({ summary: '開場', changes: [{ op: 'actor.add', actor: ann }, { op: 'party', id: 'r_ann' }] as never })).toBeNull()
    const row = (id: string) => e.abilities.prep.list().find((r) => r.id === id)!
    expect([row('tg_door').forNext, row('tg_intel').forNext]).toEqual([true, false])
    expect(await html(pinia, OutOfFight)).not.toContain('data-prep-job')
    expect((await e.fixer.accept({ id: 'of_meat3', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    const menu = (h: string, id: string): string => h.match(new RegExp(`<select[^>]*data-prep-job="${id}@r_ann"[\\s\\S]*?</select>`))?.[0] ?? ''
    const opts = (s: string): string[] => [...s.matchAll(/<option[^>]*>([^<]*)</g)].map((m) => m[1]!)
    expect(opts(menu(await html(pinia, OutOfFight), 'tg_door'))).toEqual(['純現實', '下一件委託'])
    expect((await e.fixer.accept({ id: 'of_net4', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    const two = await html(pinia, OutOfFight)
    expect(opts(menu(two, 'tg_door'))).toEqual(['內海的四階段', '純現實', '下一件委託'])
    expect(opts(menu(two, 'tg_intel'))).toEqual(['內海的四階段', '純現實'])
    expect(e.abilities.prep.block('tg_door', undefined, 'r_ann', NEXT_JOB)).toBeNull()
    expect(e.abilities.prep.do('tg_door', undefined, 'r_ann', NEXT_JOB).why).toBeNull()
    const got = e.abilities.prep.prepared().find((p) => p.id === 'tg_door')!
    expect([got.key, got.keyLabel, got.left]).toEqual([null, null, '下一件委託的第一段潛入帶進去。'])
  })
})
