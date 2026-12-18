// 驗收測試：0kl（預設美術：預設立繪、地點背景、首頁圖）。不變式 3825～3827。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PortraitAvatar from '../../src/components/image/PortraitAvatar.vue'
import avatarSrc from '../../src/components/image/PortraitAvatar.vue?raw'
import frameSrc from '../../src/components/image/PortraitFrame.vue?raw'
import titleSrc from '../../src/screens/TitleScreen.vue?raw'
import {
  AREA_BG, BG_NAMES, BLOCK_BG, BRIDGE_BG, COLONY_BG, COVER_LANDSCAPE, COVER_PORTRAIT, DISTRICT_BG, NET_REGION_BG, NPC_ART, OUTSIDE_BG,
  SHEET_BG, SHOP_BG, SITE_BG, WALL_BG, bgUrl, coverUrl, netBg, npcArtUrl, outsideBg, pickCover, placeBg, portraitSrc, siteBg,
} from '../../src/lib/defaultArt'
import pack from '../../../engine/packs/base/pack.json'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const pub = (rel: string) => fileURLToPath(new URL(`../../public/${rel}`, import.meta.url))
const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content
const ids = (kind: string) => new Set(content[kind]!.map((x) => x.id as string))

describe('0kl 清單裡的每個檔都存在', () => {
  it('預設立繪、背景、首頁圖', () => {
    for (const id of NPC_ART) expect(existsSync(pub(`art/npc/${id}.webp`)), id).toBe(true)
    for (const n of BG_NAMES) expect(existsSync(pub(`art/bg/bg_${n}.webp`)), n).toBe(true)
    for (const c of [...COVER_LANDSCAPE, ...COVER_PORTRAIT]) expect(existsSync(pub(`art/cover/${c}.webp`)), c).toBe(true)
  })
  it('網址從 BASE_URL 開頭', () => {
    const b = import.meta.env.BASE_URL
    expect(npcArtUrl('npc_lian')).toBe(`${b}art/npc/npc_lian.webp`)
    expect(bgUrl('net_reef').startsWith(`${b}art/bg/`)).toBe(true)
    expect(coverUrl('cover_title_main').startsWith(`${b}art/cover/`)).toBe(true)
  })
  it('帶標誌的宣傳版不放在 public', () => {
    expect(existsSync(pub('art/cover/cover_pc_maimai.webp'))).toBe(false)
    for (const c of [...COVER_LANDSCAPE, ...COVER_PORTRAIT]) expect(c === 'cover_title_main' || c.endsWith('.clean')).toBe(true)
  })
})

describe('0kl 預設立繪', () => {
  it('每個 id 都是正式包的 npc；沒有重複', () => {
    const npc = ids('npc')
    for (const id of NPC_ART) expect(npc.has(id), id).toBe(true)
    expect(new Set(NPC_ART).size).toBe(NPC_ART.length)
  })
  it('沒有預設圖的人是 null（照舊畫剪影）', () => {
    expect(npcArtUrl('npc_morrison')).toBeNull()
    expect(npcArtUrl('npc_x')).toBeNull()
    expect(npcArtUrl(null)).toBeNull()
  })
  it('有玩家的圖時一律用玩家的圖；沒有才用預設；主角沒有預設圖', () => {
    expect(portraitSrc({ kind: 'npc', id: 'npc_lian' }, 'blob:mine')).toBe('blob:mine')
    expect(portraitSrc({ kind: 'npc', id: 'npc_lian' }, null)).toBe(npcArtUrl('npc_lian'))
    expect(portraitSrc({ kind: 'npc', id: 'npc_lian' }, undefined)).toBe(npcArtUrl('npc_lian'))
    expect(portraitSrc({ kind: 'player', id: 'npc_lian' }, null)).toBeNull()
    expect(portraitSrc({ kind: 'npc', id: 'npc_x' }, null)).toBeNull()
  })
  it('兩個元件都走同一個 portraitSrc、圖加 loading=lazy、「生成」還在', () => {
    expect(avatarSrc).toContain('portraitSrc')
    expect(frameSrc).toContain('portraitSrc')
    expect(avatarSrc).toMatch(/<img[^>]*loading="lazy"/)
    expect(frameSrc).toMatch(/<img[^>]*loading="lazy"/)
    expect(frameSrc).toContain('data-generate')
  })
})

describe('0kl 小頭像畫出來', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } }
  let pinia: ReturnType<typeof createPinia>
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }); pinia = createPinia(); setActivePinia(pinia) })
  const render = async (comp: Component, props: Record<string, unknown>) => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await router.push('/'); await router.isReady()
    const app = createSSRApp(comp, props)
    app.use(pinia); app.use(router)
    return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
  }
  it('有預設圖又沒有玩家的圖：畫預設圖（lazy）', async () => {
    const h = await render(PortraitAvatar, { subject: { kind: 'npc', id: 'npc_lian' }, name: '阿蓮' })
    expect(h).toContain('art/npc/npc_lian.webp')
    expect(h).toContain('loading="lazy"')
    expect(h).toContain('data-has-image')
  })
  it('沒有預設圖：還是名字第一個字', async () => {
    const h = await render(PortraitAvatar, { subject: { kind: 'npc', id: 'npc_x' }, name: '小麥' })
    expect(h).not.toContain('<img')
    expect(h).toContain('>小<')
  })
  it('主角沒有預設圖，即使 id 和 npc 同名', async () => {
    const h = await render(PortraitAvatar, { subject: { kind: 'player', id: 'npc_lian' }, name: '雨' })
    expect(h).not.toContain('<img')
  })
})

describe('0kl 地點背景', () => {
  const used = () => {
    const names = new Set<string>([
      ...Object.values(DISTRICT_BG), ...Object.values(BLOCK_BG), BRIDGE_BG, ...Object.values(SHOP_BG),
      ...Object.values(SHEET_BG).flatMap((m) => Object.values(m)), ...Object.values(SITE_BG), ...Object.values(AREA_BG),
      ...Object.values(NET_REGION_BG), ...Object.values(COLONY_BG), ...Object.values(OUTSIDE_BG), WALL_BG,
    ])
    return names
  }
  it('每張背景至少被一個地點對到；表裡用的名字都在清單裡', () => {
    const u = used()
    for (const n of BG_NAMES) expect(u.has(n), `${n} 沒有地點用`).toBe(true)
    for (const n of u) expect(BG_NAMES.includes(n), `${n} 不在清單`).toBe(true)
    expect(BG_NAMES.length).toBe(33)
  })
  it('表的鍵都是正式包裡有的區、街區、要地、任務區域、群落、店主', () => {
    const d = ids('district'), b = ids('block'), s = ids('site'), a = ids('area'), n = ids('net_site'), npc = ids('npc')
    for (const k of Object.keys(DISTRICT_BG)) expect(d.has(k), k).toBe(true)
    for (const k of Object.keys(BLOCK_BG)) expect(b.has(k), k).toBe(true)
    for (const k of Object.keys(SITE_BG)) expect(s.has(k), k).toBe(true)
    for (const k of Object.keys(AREA_BG)) expect(a.has(k), k).toBe(true)
    for (const k of Object.keys(COLONY_BG)) expect(n.has(k), k).toBe(true)
    for (const k of [...Object.keys(SHOP_BG), ...Object.keys(SHEET_BG)]) expect(npc.has(k), k).toBe(true)
  })
  it('每一區都有預設；中間人的店的主人真的是那間設施的 npc', () => {
    for (const d of content.district!) expect(DISTRICT_BG[d.id as string], d.id).toBeTruthy()
    const owners = new Set<string>()
    for (const b of content.block!) for (const f of Object.values((b.facilities ?? {}) as Record<string, { npc?: string; map?: unknown }>)) if (typeof f.map === 'string' && f.map.startsWith('map_fac_p_') && f.npc) owners.add(f.npc)
    expect([...owners].sort()).toEqual(Object.keys(SHOP_BG).sort())
  })
  it('placeBg：店優先於街區、街區優先於區；橋與查不到用全景', () => {
    expect(placeBg({ district: 'oldport', block: 'b_oldport_pier', shopNpc: 'npc_lubo', sheet: 'f1' })).toBe('shop_haitang_1f')
    expect(placeBg({ district: 'oldport', block: 'b_oldport_pier', shopNpc: 'npc_lubo', sheet: 'f3' })).toBe('shop_haitang_3f')
    expect(placeBg({ district: 'oldport', block: 'b_oldport_pier', shopNpc: 'npc_lubo', sheet: 'f2' })).toBe('shop_haitang_1f')
    expect(placeBg({ district: 'hive', block: 'b_hive_atrium' })).toBe('hive_atrium')
    expect(placeBg({ district: 'hive', block: 'b_hive_west' })).toBe('hive_exterior')
    expect(placeBg({ district: 'hive', block: 'b_hive_atrium', shopNpc: 'npc_x' })).toBe('hive_atrium')
    expect(placeBg({ district: 'oldport', block: 'br_canal_bridge', blockKind: 'bridge' })).toBe(BRIDGE_BG)
    expect(placeBg({})).toBe(BRIDGE_BG)
  })
  it('地點畫面、子網、牆外', () => {
    expect(siteBg({ kind: 'site', id: 'st_refinery', district: 'rustbelt' })).toBe('rustbelt_refinery')
    expect(siteBg({ kind: 'site', id: 'st_cathedral', district: 'under' })).toBe('under_platform')
    expect(siteBg({ kind: 'area', id: 'ar_cat_maze', district: 'under' })).toBe('under_platform')
    expect(netBg('wreck')).toBe('net_wreck')
    expect(netBg(undefined)).toBe('net_harbor')
    expect(outsideBg('colony', 'ns_colony_body')).toBe('colony_specimen')
    expect(outsideBg('colony', 'ns_wall_ferry')).toBe('wall_ferry')
    expect(outsideBg('reef', null)).toBe('net_reef')
    expect(outsideBg('colony', 'ns_unknown')).toBe(WALL_BG)
  })
  it('四個畫面都掛了背景', () => {
    for (const f of ['MainScreen', 'SubnetScreen', 'SiteScreen', 'OutsideScreen']) {
      const src = readFileSync(fileURLToPath(new URL(`../../src/screens/${f}.vue`, import.meta.url)), 'utf8')
      expect(src, f).toContain('<ArtBackdrop')
      expect(src, f).toContain('art-on')
    }
  })
})

describe('0kl 首頁', () => {
  it('依方向挑對的組：寬 < 高只挑直的，否則只挑橫的', () => {
    for (let i = 0; i < 20; i++) {
      const r = i / 20
      expect(COVER_PORTRAIT).toContain(pickCover(900, 1600, () => r))
      expect(COVER_LANDSCAPE).toContain(pickCover(1920, 1080, () => r))
    }
    expect(COVER_PORTRAIT).toContain(pickCover(1000, 1001, () => 0.5))
    expect(COVER_LANDSCAPE).toContain(pickCover(1000, 1000, () => 0.5)) // 正方形算橫的
  })
  it('四張橫的、三張直的；亂數 0 與接近 1 都挑得到頭尾', () => {
    expect(COVER_LANDSCAPE.length).toBe(4)
    expect(COVER_PORTRAIT.length).toBe(3)
    expect(pickCover(1, 0, () => 0)).toBe(COVER_LANDSCAPE[0])
    expect(pickCover(1, 0, () => 0.999999)).toBe(COVER_LANDSCAPE[3])
    expect(pickCover(0, 1, () => 0.999999)).toBe(COVER_PORTRAIT[2])
  })
  it('標題畫面用 pickCover、圖是 object-fit: cover、有暗化漸層', () => {
    expect(titleSrc).toContain('pickCover')
    expect(titleSrc).toMatch(/object-fit: cover/)
    expect(titleSrc).toMatch(/\.shade[^}]*linear-gradient/)
  })
})
