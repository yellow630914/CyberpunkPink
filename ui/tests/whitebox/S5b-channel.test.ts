// 白箱 S5b：頻道的開一集草稿與預算草稿（ui/src/lib/useEpisodeDraft.ts、useBudgetDraft.ts）接正式包。只加測試、不改程式。
// 規格：MEDIA 4 節（節目、放料、編制、業配、加開的選項）、9 節（偶像的握手會）；UI 1.1 節（做不到的說原因、能改掉）。報告：dev/reports/whitebox/S5b.md。
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountHeadless } from '../helpers/headlessMount'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useEpisodeDraft } from '../../src/lib/useEpisodeDraft'
import { useBudgetDraft } from '../../src/lib/useBudgetDraft'
import EpisodePanel from '../../src/components/channel/EpisodePanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }
let pinia: Pinia
let e: ReturnType<typeof useEngine>
beforeEach(async () => {
  pinia = createPinia(); setActivePinia(pinia); e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]); e.setAi({ useAi: false } as never)
  expect(e.commit({ summary: '備料', changes: [{ op: 'cred', delta: 60000 }, { op: 'cash', delta: 2000 }, { op: 'actor.ext', id: e.state.pc, key: 'paths', value: [{ path: 'idol', slot: 'main', tier: 1 }] }] as never })).toBeNull()
  expect((await e.channel.open('夜班之後')).status).toBe('applied')
})
/** 一定不需要公演的別種節目 */
const other = (d: ReturnType<typeof useEpisodeDraft>) => d.shows.value.find((s) => s.id !== 'concert')!

describe('開一集的草稿（MEDIA 4、9 節）', () => {
  it('前提：偶像上公演有握手會可以加開，再按一次拿掉；沒選過的時候換節目，不會冒出加開選項的原因', () => {
    const d = useEpisodeDraft(); d.pickShow('concert')
    expect(d.preview.value.options.map((o) => [o.id, o.name, o.chosen])).toEqual([['handshake', '握手會', false]])
    d.toggleOption('handshake'); expect(d.preview.value.options[0]!.chosen).toBe(true); d.toggleOption('handshake'); expect(d.options.value).toEqual([])
    d.pickShow(other(d).id); expect(d.preview.value.block ?? '').not.toContain('加開的選項'); expect(JSON.stringify(d.preview.value)).not.toContain('加開的選項')
  })
  it.fails('S5b-15a 公演選了握手會再換別的節目：那個節目沒有握手會，不能卡在「沒有「handshake」這個加開的選項」（畫面上也沒有按鈕可以拿掉它）', () => {
    const d = useEpisodeDraft(); d.pickShow('concert'); d.toggleOption('handshake'); d.pickShow(other(d).id)
    expect(d.preview.value.options).toEqual([]) // 這個節目不列任何加開的選項，所以沒得取消
    expect(JSON.stringify(d.preview.value)).not.toContain('加開的選項')
  })
  it('換節目清掉料、換檔問引擎、換上鏡的人、編制加減、業配按兩次取消、開不了時說原因不開', async () => {
    const said = vi.spyOn(useUi(pinia), 'toast'); const d = useEpisodeDraft()
    expect(d.current.value).toBeTruthy(); expect(d.hostId.value).toBe(e.state.pc)
    for (const t of ['edgy', 'adult', 'all'] as const) { const o = d.current.value!.tiers.find((x) => x.id === t); said.mockClear(); d.setTier(t); if (t !== 'all' && o && !o.can) { expect(d.tier.value).not.toBe(t); expect(said.mock.calls[0]![0]).toBe(o.why) } else expect(d.tier.value).toBe(t) }
    d.setHost('zz'); expect(d.hostId.value).toBe('zz'); expect(() => d.preview.value).not.toThrow(); d.setHost('')
    d.toggleStaff('producer'); expect(d.staff.value).toEqual(['producer']); expect(d.preview.value.block).toBeTruthy(); d.toggleStaff('producer'); expect(d.staff.value).toEqual([])
    d.setPlug('f'); d.setPlug('f'); expect(d.plug.value).toBe('')
    d.setPlug('zz'); said.mockClear(); const why = await d.air(); expect(why).toBeTruthy(); expect(said).toHaveBeenCalledWith(why, 'warn'); expect(d.aired.value).toBeNull(); said.mockRestore()
  })
  const sponsor = () => {
    const f = e.channel.view() as unknown as { sponsors: Array<{ faction: string }> }
    expect(f).toBeTruthy()
    const faction = 'kurenai'
    return e.commit({ summary: '贊助', changes: [{ op: 'channel.sponsor', sponsor: { faction, every_weeks: 2, amount: 1500, plug_every: 3, plug_pay: 300, tiers_off: ['edgy', 'adult'], since: 0, weeks_left_to_pay: 1, eps_since_plug: 0 } }, { op: 'channel.budget', pool: faction, cred: 1000, quota: 400 }] as never })
  }
  it.fails('S5b-15b 掛了業配再換到金主不接的檔：按那顆亮著的業配要能取消', async () => {
    expect(sponsor()).toBeNull()
    const d = useEpisodeDraft()
    d.setPlug('kurenai'); d.tier.value = 'edgy'; await nextTick()
    const h = mountHeadless(EpisodePanel, { view: e.channel.view(), draft: d }, [pinia] as never)
    const row = (h.setup().plugRows as Array<{ s: { faction: string }; block: string | null }>).find((r) => r.s.faction === 'kurenai')!
    h.setup().onPlug('kurenai', row.block); h.unmount()
    expect(row.block).toContain('不接') // 前提：金主不接這一檔
    expect(d.plug.value).toBe('')
  })
  it('前提（S5b-15b）：全年齡檔時按第二次就取消', () => {
    expect(sponsor()).toBeNull(); const d = useEpisodeDraft()
    const h = mountHeadless(EpisodePanel, { view: e.channel.view(), draft: d }, [pinia] as never)
    h.setup().onPlug('kurenai', null); expect(d.plug.value).toBe('kurenai'); h.setup().onPlug('kurenai', null); expect(d.plug.value).toBe(''); h.unmount()
  })
})

describe('預算的補貼與拿出來（MEDIA 4 節）', () => {
  it('零、負數、超過餘額都有原因；拿出來先確認、取消不送、確認才送；數字和引擎一致', async () => {
    const said = vi.spyOn(useUi(pinia), 'toast'); const b = useBudgetDraft()
    for (const n of [0, -5, 99999999]) { b.fundAmount.value = n; expect(b.fundReason.value, String(n)).toBeTruthy() }
    b.fundAmount.value = 0; await b.fund(); expect(said.mock.calls.at(-1)![1]).toBe('warn')
    b.fundAmount.value = 1000; expect(b.fundReason.value).toBeNull(); const cred = e.state.money.cred; await b.fund(); expect(said.mock.calls.at(-1)).toEqual(['從帳戶投了 1000 進預算。', undefined]); expect(e.state.money.cred).toBe(cred - 1000)
    b.amount.value = 99999999; expect(b.begin()).toBeTruthy(); expect(b.confirming.value).toBeNull(); await b.confirm()
    b.amount.value = 300; expect(b.begin()).toBeNull(); expect(b.confirming.value).toMatchObject({ pool: 'own', amount: 300 }); b.cancel(); expect(b.confirming.value).toBeNull()
    b.begin(); said.mockClear(); await b.confirm(); expect([b.confirming.value, said.mock.calls.length]).toEqual([null, 0])
    b.pool.value = 'zz'; expect(b.begin()).toBeTruthy(); said.mockRestore()
  })
})
