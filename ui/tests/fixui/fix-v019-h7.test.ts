// H7（v0.1.9 小修一批）的畫面：惡意韌體的開關寫中文、沒有生效的原因寫中文、舒適度那兩句不會有兩個句號、店面與家園側欄的欄寬不被內容撐開。不變式 5145～5149。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import MalwarePanel from '../../src/components/body/MalwarePanel.vue'
import statsSrc from '../../src/components/home/HomeStats.vue?raw'
import boardSrc from '../../src/components/combat/BattleBoard.vue?raw'
import relationsSrc from '../../src/dialogs/RelationsDialog.vue?raw'
import shopSrc from '../../src/components/home/ShopPanel.vue?raw'
import sideSrc from '../../src/components/home/HomeSidePane.vue?raw'
import shiftSrc from '../../src/components/home/ShiftBox.vue?raw'
import { MALWARE_FLAGS, MALWARE_FLAG_NAME } from '@engine/src/features/malware'
import { statusText } from '../../src/lib/bodyView'
import { itemIcon } from '../../src/lib/gearView'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'
import { startHomeGame } from '../helpers/cy2b2-home'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

async function html(pinia: ReturnType<typeof createPinia>, comp: object): Promise<string> {
  const app = createSSRApp(comp)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]*>/g, '').replace(/\s+/g, '')

describe('不變式 5145：畫面上的狀態寫給玩家看的話，不寫代號', () => {
  it('惡意韌體的每一種開關都有中文；面板上寫的是它', async () => {
    for (const f of MALWARE_FLAGS) expect(MALWARE_FLAG_NAME[f], f).toMatch(/[\u4e00-\u9fff]/)
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const stage = (flags: string[]) => ({ effects: [], flags })
    expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [{ id: 'h7_mw', content: { malware: [{ id: 'mw_h7', name: '蠕蟲', desc: '測試。', pool: ['lace'], stages: { latent: stage(['no_load_decay', 'load_hourly', 'leak']), active: stage([]), spread: stage([]) } }] } } as never] })).toEqual([])
    const r = e.commit({ summary: '種下', changes: [{ op: 'actor.ext', id: e.pc!.id, key: 'malware', value: [{ id: 'mw_h7', stage: 0, since: 0, next: 9_000_000, known: true }] }] as never })
    expect(r).toBeNull()
    expect(e.malware.view()[0]).toMatchObject({ id: 'mw_h7', hidden: false, flags: ['no_load_decay', 'load_hourly', 'leak'] })
    const t = text(await html(pinia, MalwarePanel))
    for (const w of ['感載不自然消退', '感載每小時自己漲', '做的事都被聽走了']) expect(t).toContain(w)
    expect(t).not.toMatch(/no_load_decay|load_hourly|leak/)
  })

  it('義體沒有生效：引擎寫的每一種原因都有中文', () => {
    const off = (why: string) => statusText({ status: 'off', off: { why } } as never)
    expect(['lock', 'broken', 'wound', 'debt'].map(off)).toEqual(['授權鎖鎖住', '壞了', '重創失效', '欠債被鎖住'])
  })
})

describe('不變式 5146：舒適度的說明只有一個句號', () => {
  it('引擎給的說明自己有句號；畫面在它後面不再加', async () => {
    const { e } = await startHomeGame()
    const base = e.home.bases()[0]!.id
    const c = e.home.comfort(base)!
    expect(c.next!.tier.effect_text).toMatch(/。$/)
    // 說明收在「?」裡，伺服器端渲染看不到，所以看樣板（和 M5-ui-home 同一個做法）
    expect(statsSrc).toContain('comfort.next.tier.effect_text')
    expect(statsSrc).not.toMatch(/effect_text \}\}(）)?。/)
  })
})

describe('不變式 5147：側欄的內容再長也不把欄撐寬', () => {
  it('店面與家園側欄的格線寫明欄寬可以縮', () => {
    expect(shopSrc).toMatch(/\.shop\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
    expect(sideSrc).toMatch(/\.homeside\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
    expect(shiftSrc).toMatch(/\.shift\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
  })
})

const file = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const formal = (JSON.parse(file('../../../engine/packs/base/pack.json')) as { content: Record<string, Array<Record<string, any>>> }).content

describe('不變式 5148：正式包的每一件物品都有自己那一類的圖示', () => {
  it('沒有落到「?」的；圖示都在圖示庫裡；彈藥、無人機、投擲物、腳本不用醫療包的圖', () => {
    const sprite = file('../../public/icons-sprite.svg')
    const items = formal.item!
    expect(items.filter((i) => itemIcon(i as never) === undefined).map((i) => i.id)).toEqual([])
    expect([...new Set(items.map((i) => itemIcon(i as never)!))].filter((id) => !sprite.includes(`id="${id}"`))).toEqual([])
    const icon = (id: string) => itemIcon(items.find((i) => i.id === id)! as never)
    expect(icon('ammo_hollow_point')).toBe('ic-ammo')
    expect(icon('drn_little_bee_200')).toBe('ic-fac_construct')
    expect(icon('it_key_paradise_lock')).toBe('ic-net_hack')
    expect(icon('fu_sofa')).toBe('ic-fac_furniture')
    expect(icon('it_medgel_1')).toBe('ic-consumable')
    // 醫療包的圖只給醫療的東西與營養劑
    expect(items.filter((i) => itemIcon(i as never) === 'ic-consumable' && !i.tags?.includes('medical') && !i.tags?.includes('medkit') && i.trade_category !== 'medicine').map((i) => i.id).sort()).toEqual(['it_nutrient_premium', 'it_nutrient_week'])
  })
})

describe('不變式 5149：說明和現在的畫面、內容對得上', () => {
  it('現實戰鬥的說明寫遮蔽在格子上方；人際關係沒有按了只說「還沒有開放」的關係線', () => {
    expect(boardSrc).toContain('格子上方是那一格的遮蔽')
    expect(boardSrc).not.toContain('格子底下')
    expect(relationsSrc).not.toContain('關係線')
  })
  it('多工連結只寫正式包有的支援型無人機', () => {
    const kinds = new Set(formal.item!.filter((i) => i.drone).map((i) => i.drone.kind as string))
    expect([...kinds].sort()).toEqual(['attack', 'jammer', 'scout', 'shield'])
    const t = formal.ability!.find((a) => a.id === 'sk_pilot_multitask')!.text as string
    expect(t).toContain('護盾型或偵察型')
    expect(t).not.toContain('醫療型')
  })
})
