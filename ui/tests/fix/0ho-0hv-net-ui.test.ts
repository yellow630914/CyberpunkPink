// 0ho（內海戰鬥的構裝顯示）與 0hv（內海的去處與說明）的介面面。dev/work/0ho-0hv.md。
// 不變式3088：①行動圓環每一格底下寫短名（去框、最多 4 字），完整名稱仍在泡泡與 aria-label；②帶潛開戰的內海戰鬥畫面說誰帶誰潛、借的槽只限這一場；
//   ③潛入中主畫面的提示條說清楚在網內、身體躺哪、現實的街區圖與出口動不了，沒潛入不出現；出口的鎖（lock）只補沒有原因的出口；
//   ④潛入中沒有有效會員證時簾後館按鈕灰掉並先說要登出；⑤潛入中的內海分頁說 SKIN 可以換、顏色可以染。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；引擎用真的（示意世界，和 M4-ui-curtain 同一個開法）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Component } from 'vue'
import { useEngine } from '../../src/stores/engine'
import ActionRing from '../../src/components/combat/ActionRing.vue'
import type { RingItem } from '../../src/components/combat/ActionRing.vue'
import NetBanner from '../../src/components/NetBanner.vue'
import DiveDialog from '../../src/dialogs/DiveDialog.vue'
import NetTab from '../../src/dialogs/character/NetTab.vue'
import { ringLabel } from '../../src/lib/ringLabel'
import { escortNote } from '../../src/lib/netEscort'
import { diveExitLock, diveHere } from '../../src/lib/diveView'
import { exitList } from '../../src/lib/worldView'
import { DIVE_SHOP } from '../../src/data/demo/net'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')

beforeEach(() => setActivePinia(createPinia()))

describe('0ho③：行動圓環每一格的短名', () => {
  it('ringLabel：去掉資料的框、最多 4 字', () => {
    expect(ringLabel('換構裝')).toBe('換構裝')
    expect(ringLabel('構裝「光刃」')).toBe('光刃')
    expect(ringLabel('程式「迴圈攝影機」')).toBe('迴圈攝影')
    expect(ringLabel('近戰攻擊')).toBe('近戰攻擊')
    expect(ringLabel('結束這一回合再說')).toBe('結束這一')
    expect(ringLabel('')).toBe('')
  })

  it('每一格畫出短名，完整名稱還在 aria-label；灰掉的原因照舊', async () => {
    const items: RingItem[] = [
      { k: 'net_attack', n: '攻擊', c: 1, g: 'atk', icon: 'attack', d: '用武器攻擊。', w: '', cost: 1, reason: '武器構裝破損了，戰鬥結束前用不了；身上還有別的武器構裝，可以用「換構裝」換一把。', key: 1 },
      { k: 'net_swap', n: '換構裝', c: 1, g: 'res', icon: 'swap', d: '換一個。', w: '', cost: 1, reason: null, key: 2 },
      { k: 'net_tool:x', n: '構裝「光刃」', c: 1, g: 'tac', icon: 'tool', d: '光刃。', w: '', cost: 1, reason: null, key: 3 },
    ]
    const html = clean(await render(createPinia(), ActionRing, { items, selected: null }))
    const names = [...html.matchAll(/data-ring-name[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(names.sort()).toEqual(['光刃', '換構裝', '攻擊'].sort())
    expect(html).toContain('aria-label="3. 構裝「光刃」')
    expect(html).toContain('可以用「換構裝」換一把')
  })
})

describe('0ho②：帶潛開戰的說明', () => {
  const unit = (actor: string, name: string) => ({ actor, name })
  it('有 origin.ext.escort：誰帶誰潛、只在這一場；沒有、格式不對是 null', () => {
    const battle = {
      origin: { ext: { escort: { by: '阿蓮', to: ['pc'], grade: 2, firewall: 10, constructs: ['cs_a', 'cs_b'] } } },
      units: { u1: unit('pc', '露'), u2: unit('lian', '阿蓮') },
    } as never
    const t = escortNote(battle)!
    expect(t).toContain('阿蓮帶露潛')
    expect(t).toContain('只在這一場')
    expect(escortNote({ origin: {}, units: {} } as never)).toBeNull()
    expect(escortNote({ origin: { ext: { escort: { by: '阿蓮', to: [], constructs: [] } } }, units: {} } as never)).toBeNull()
    expect(escortNote(null)).toBeNull()
    expect(escortNote({ origin: { ext: { escort: { by: '阿蓮', to: ['nobody'], grade: 1, firewall: 0, constructs: [] } } }, units: {} } as never)).toContain('阿蓮帶隊友潛')
  })
})

describe('0hv C6：潛入中的主畫面', () => {
  const view = (diving: boolean, blockId = 'b1') => ({ diving, dive: diving ? { name: '潛艙店', body: { block: blockId } } : null }) as never
  it('diveHere：沒潛入是 null；人還在身體的街區、已經去了網內的街區各說各的', () => {
    expect(diveHere(view(false), 'b1')).toBeNull()
    const at = diveHere(view(true), 'b1')!
    expect(at.atBody).toBe(true)
    expect(at.title).toContain('身體躺在潛艙店')
    expect(at.text).toContain('現在不能走')
    const away = diveHere(view(true), 'net_b', '鯨落')!
    expect(away.atBody).toBe(false)
    expect(away.title).toContain('內海・鯨落')
  })

  it('exitList 的 lock 蓋過每個出口自己的原因（0i7：先登出才是根本）；diveExitLock 只在人站在身體的街區時給原因', () => {
    const w = { exits: [{ marker: 'E1', at: [1, 1], to: 'a', toName: 'A', blocked: null }, { marker: 'E2', at: [2, 1], to: 'b', toName: 'B', blocked: '你在店裡，先從門口出去。' }] } as never
    const out = exitList(w, '你的意識在網內。先登出。')
    expect(out.map((x) => x.blocked)).toEqual(['你的意識在網內。先登出。', '你的意識在網內。先登出。'])
    expect(exitList(w).map((x) => x.blocked)).toEqual([null, '你在店裡，先從門口出去。'])
    expect(diveExitLock(view(true), 'b1', '先登出')).toBe('先登出')
    expect(diveExitLock(view(true), 'other', '先登出')).toBeNull()
    expect(diveExitLock(view(false), 'b1', '先登出')).toBeNull()
  })

  it('真的潛入之後：提示條出現、走動被引擎擋下（原因是「先登出」）、簾後館按鈕先說要登出、內海分頁說 SKIN 可以染；登出之後提示條消失', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 11, draft: DRAFT as never })
    const shop = e.world.entry<{ block: string; facility: string }>('shop', DIVE_SHOP)!
    expect((await e.world.arrive(shop.block, shop.facility)).status).toBe('applied')
    expect(clean(await render(pinia, NetBanner))).not.toContain('data-net-here')
    expect((await e.dive.enter()).status).toBe('applied')
    const banner = clean(await render(pinia, NetBanner))
    expect(banner).toContain('data-net-here')
    expect(banner).toContain('data-at-body="1"')
    expect(banner).toContain('去處與登出')
    const w = e.world.view()
    const lock = diveExitLock(e.dive.view(), w.block?.id, e.blockOf('grid.move'))
    expect(lock).toContain('先登出')
    expect(exitList(w, lock).every((x) => x.blocked !== null)).toBe(true)
    // 簾後館：沒有會員證，按鈕灰掉並先說清楚
    const dive = clean(await render(pinia, DiveDialog, { entryId: 1 }))
    const btn = dive.match(/<button[^>]*data-curtain-open[^>]*>/)![0]
    expect(btn).toContain('aria-disabled="true"')
    expect(btn).toContain('先登出')
    // 內海分頁：甲板、構裝、腳本唯讀，SKIN 可以換、顏色可以染
    const net = clean(await render(pinia, NetTab))
    expect(net).toContain('SKIN 可以換，顏色也可以染。')
    expect((await e.dive.exit()).status).toBe('applied')
    expect(clean(await render(pinia, NetBanner))).not.toContain('data-net-here')
  })
})
