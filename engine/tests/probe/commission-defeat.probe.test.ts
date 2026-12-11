// 探針：正式世界委託第一階段在地面面輸了之後的戰敗順序（工單 PROBE-commission-defeat）。
//   B-新2  輸了 → 戰敗事件 → takeDefeat（冒煙的寫法）卡在哪；哪一個活動（core defeat 或 defeat.entry）擋住 go／chooseFace；正確順序。
//   B-新1  七個出身接的第一件委託：怎麼挑、敵人是誰、我方隊伍多強、單人打不打得過；對照示意世界。
// 只讀不寫 engine/src。輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/commission-defeat.probe.test.ts

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { accept, board, go, jobsOf, latestJob, readFixer } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { acceptDefeat, defeatOf } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { fightOut as fightOut0 } from '../../src/testkit/scenarios'

/** 打到分出結果；打不完（2000 步）時把場上每個單位的現況寫進紀錄再丟出去。 */
async function fightOut(g: Game): ReturnType<typeof fightOut0> {
  const units0 = (g.state as unknown as { battle?: { units?: Record<string, unknown> } }).battle?.units ?? {}
  w(`- 開打：${short(Object.values(units0).map((u) => { const x = u as { id: string; side?: string; grade?: number; hp?: { now: number }; armor?: number; name?: string; weapons?: Array<{ name: string; dice: number; flat: number; hit: number }> }; return `${x.id}/${x.side}/g${x.grade}/${x.name}/hp${x.hp?.now}/arm${x.armor}/${x.weapons?.map((q) => `${q.name} ${q.dice}d+${q.flat} hit${q.hit}`).join('+')}` }), 1500)}`)
  try { return await fightOut0(g) } catch (e) {
    const b = g.battle as unknown as { round?: number; state?: { units?: unknown } } | null
    const st = (g.state as unknown as { battle?: { round?: number; turn?: unknown; units?: Record<string, unknown> } }).battle
    w(`- 戰鬥打不完：${(e as Error).message}；回合 ${st?.round ?? b?.round}；單位 ${short(Object.values(st?.units ?? {}).map((u) => { const x = u as { id: string; side: string; name: string; hp: { now: number }; ap?: unknown; control?: string; statuses?: unknown[] }; return { id: x.id, side: x.side, name: x.name, hp: x.hp.now, ap: x.ap, control: x.control, st: x.statuses } }), 1500)}`)
    w(`- 單位細節：${short(Object.values(st?.units ?? {}).map((u) => { const x = u as Record<string, unknown>; return { id: x.id, slot: x.slot, pos: x.pos, cover: x.cover, wield: x.wield, weapons: x.weapons, ai: x.ai, down: x.down, out: x.out, fled: x.fled } }), 3500)}`)
    w(`- 戰鬥 state 欄位：${short(Object.keys(st ?? {}))}；turn ${short((st as Record<string, unknown> | undefined)?.turn)}；log 尾 ${short(((st as Record<string, unknown> | undefined)?.log as unknown[] | undefined)?.slice(-6), 1500)}`)
    throw e
  }
}
import { walkTo } from '../../src/testkit'
import { sceneAct } from '../../src/features/scene'
import { muster, rosterView } from '../../src/features/roster'
import { equip } from '../../src/features/gear/equip'
import { gearOf } from '../../src/features/gear/model'

vi.setConfig({ testTimeout: 280_000 })

const OUT = process.env.PROBE_OUT
const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const L: string[] = []
const w = (...s: string[]): void => void L.push(...(s.length ? s : ['']))
const short = (v: unknown, n = 300): string => { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.length > n ? `${s.slice(0, n)}…` : s }

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

function clear(g: Game): number {
  let n = 0
  while (eventView(g.k, g.state) && n < 20) {
    const ev = eventView(g.k, g.state)!
    const o = ev.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
    n++
  }
  return n
}

function place(g: Game, block: string): void {
  const district = String(FORMAL.content.block!.find((b) => b.id === block)?.district ?? '')
  g.commit({ kind: 'system', action: 'probe.place', location: {}, party: [], timeline: [], changes: [{ op: 'location', to: { district, block } }], outcome: { result: 'ok', summary: 'probe' } } as never)
}

/** 活動堆疊：現在有哪些活動、誰在擋。 */
function acts(g: Game): string {
  const a = (g.k.activity as unknown as { current?: (s: unknown) => unknown; list?: (s: unknown) => unknown })
  try { return short((a.list ?? a.current)?.call(g.k.activity, g.state)) } catch (e) { return `(${(e as Error).message})` }
}

function tryDo(label: string, fn: () => unknown): string {
  try { fn(); w(`- ${label}：成功`); return '' } catch (e) { const m = (e as Error).message; w(`- ${label}：被擋「${m}」`); return m }
}

describe('PROBE-commission-defeat', () => {
  // solo：冒煙的建角（沒買裝備）；gear：照 suggested 買並穿上；trimN：gear，再把保全崗的守備砍成 N 個（模擬「每少一人 −1.5」的最小修法）
  for (const origin of ORIGINS) for (const variant of ['solo', 'gear', 'trim3', 'trim2', 'trim1'] as const) {
    const party = false // 帶夥伴的另一輪（召集小麥、雷）已經跑過：夥伴也是空手，自動戰鬥 170 回合打不完，見紀錄
    it(`B-新1/B-新2 ${origin} ${variant}`, async () => {
      w('', `## 出身 ${origin}（${variant === 'solo' ? '冒煙的建角：沒買裝備' : variant === 'gear' ? '建角照 suggested 買裝備與橋、穿上' : `買裝備穿上，守備砍成 ${variant.slice(4)} 個`}）`, '')
      const g = newFormal()
      const draft = draftFor(g, origin)
      if (variant !== 'solo') {
        const sg = (g.k.content.get<{ id: string; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin))?.suggested
        if (sg?.gear) draft.gear = sg.gear
        if (sg?.bridge) draft.bridge = sg.bridge
        w(`- creationBlocks（買了建議裝備）：${short(creationBlocks(g.k, g.state, draft))}`)
      }
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      clear(g)
      if (variant !== 'solo') {
        const inv = g.state.inventory.map((s) => ({ id: s.id, uid: (s.data as { uid?: string } | undefined)?.uid, qty: s.qty }))
        w(`- 背包：${short(inv.map((s) => `${s.id}${s.uid ? `#${s.uid}` : ''}x${s.qty}`), 900)}`)
        for (const s of inv.filter((x) => /^wpn_|^arm_/.test(x.id))) {
          tryDo(`equip ${s.id}`, () => g.commit(equip(g.k, g.state, 'pc', s.uid ?? s.id)))
        }
        w(`- 穿帶後 gear：${short(gearOf(g.state, 'pc'), 700)}`)
      }
      const rv = rosterView(g.k, g.state)
      w(`- 名冊：${short(rv.members.map((m) => ({ id: m.id, name: m.name, fixed: m.fixed, busy: m.busy })))}；cap ${rv.cap}`)
      if (party) {
        const ids = rv.members.filter((m) => m.busy.length === 0).map((m) => m.id).slice(0, 3)
        if (ids.length) w(`- 召集 ${ids.join('、')}：${g.commit(muster(g.k, g.state, { party: ids, tagalong: [] })).map((r) => r.outcome.summary).join('｜')}`)
      }
      const fixerId = String((FORMAL.content.origin!.find((o) => o.id === origin) as { fixer?: string }).fixer ?? '')
      const fixerRow = FORMAL.content.fixer!.find((x) => x.id === fixerId) as { npc: string }
      const view = board(g.k, g.state, fixerId)
      type Row = { id: string; fixer: string; block?: string | null; offer: { commission: { stages?: { faces?: Record<string, unknown> }[]; grade?: number }; title?: string } }
      const rows = view.offers as unknown as Row[]
      const row = rows.find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)
      w(`- 看板 ${rows.length} 件；挑中的 ${row?.id ?? '無'}`)
      if (!row) return
      const opts = payOptions(g.k, row.offer as never, fixerRow.npc)
      g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0])!.id } as never))
      const job = latestJob(g.state)!
      const c = job.commission as unknown as Record<string, unknown>
      w(`- 委託 ${job.title}；commission 欄位：grade=${short(c.grade)} scale=${short(c.scale)} faction=${short(c.target_faction ?? c.faction)} block=${short(c.block)}`)
      const stage0 = (c.stages as { faces?: { meat?: unknown } }[])[0]!
      w(`- 第一階段 meat 面：${short(stage0.faces?.meat, 900)}`)
      w(`- 我方：${Object.values(g.state.actors).filter((a) => (a as { party?: boolean }).party || (a as { id: string }).id === g.state.pc).map((a) => (a as { id: string }).id).join('、')}；隊伍 ${short(g.state.party)}`)
      const cb = c.block
      if (typeof cb === 'string' && cb) place(g, cb)
      clear(g)
      g.commit(go(g.k, g.state, job.id))
      clear(g)
      g.commit(chooseFace(g.k, g.state, 'meat'))
      clear(g)
      // 模擬最小修法：保全崗的守備砍成 N 個（進場就開打的出身來不及砍，記一筆）
      const trimN = variant.startsWith('trim') ? Number(variant.slice(4)) : 0
      const trimIt = (): void => {
        const at = g.state.maps.at
        const inst = at ? (g.state.maps.instances[at.map] as unknown as { ext?: { guards?: Record<string, { foes: unknown[] }> } }) : undefined
        for (const gd of Object.values(inst?.ext?.guards ?? {})) gd.foes = gd.foes.slice(0, trimN)
      }
      g.commit(chooseBranch(g.k, g.state, 'assault'))
      if (trimN) { if (g.battle) w('- （進場就開打，來不及砍守備；這一輪等於 gear）'); else { trimIt(); w(`- 守備砍成 ${trimN} 個`) } }
      clear(g)
      w(`- run：${short(readRun(g.state), 400)}`)
      w(`- battle：${g.battle ? 'on' : 'off'}`)
      if (g.battle) {
        const b = g.battle as unknown as { foes?: unknown; allies?: unknown; side?: unknown; units?: unknown[] }
        const units = ((g.state as unknown as { battle?: { units?: Record<string, unknown> } }).battle?.units) ?? {}
        w(`- 戰場單位：${short(Object.values(units).map((u) => { const x = u as { id: string; side?: string; grade?: number; hp?: unknown; name?: string; armor?: number; weapons?: Array<{ name: string; dice: number; flat: number; hit: number }> }; return { id: x.id, side: x.side, grade: x.grade, hp: x.hp, armor: x.armor, name: x.name, wpn: x.weapons?.map((q) => `${q.name} ${q.dice}d+${q.flat} hit${q.hit}`) } }), 1800)}`)
        void b
      }
      // 和冒煙的 playStageSafe 同一條路：先打眼前的，沒有就走到崗位／目標再打
      const face = readRun(g.state)!.def.stages[readRun(g.state)!.stage - 1]!.faces.meat as unknown as { post?: string; goal?: { kind: string; at: string } }
      let r = g.battle ? await fightOut(g) : null
      for (const at of [face.post, face.goal?.at]) {
        if (r?.outcome === 'lose' || !at || readRun(g.state)?.step !== 'play') continue
        try { walkTo(g, at) } catch (e) { w(`- walkTo ${at} 失敗：${(e as Error).message}`) }
        clear(g)
        if (g.battle) r = await fightOut(g)
      }
      w(`- fightOut：outcome=${r?.outcome}；報告 ${r?.reports.length}；最後一份：${short(r?.reports.slice(-1).map((x) => x.outcome.summary), 200)}`)
      if (r?.outcome !== 'lose') return
      w('', '### 輸了之後', '')
      const d = defeatOf(g.state)
      w(`- defeatOf：${short(d, 700)}`)
      w(`- pending 有 entry？${d?.entry ? '是' : '否（戰鬥來的，core defeat 活動擋）'}`)
      w(`- 活動：${acts(g)}`)
      const ev0 = eventView(g.k, g.state)
      w(`- 眼前的事件：${ev0?.event ?? '無'}；選項 ${short(ev0?.options.map((o) => ({ id: o.id, locked: o.locked })), 300)}`)
      w(`- scene 活動中？ ${short((g.state as unknown as { ext?: Record<string, unknown> }).ext?.scene ? 'ext.scene 有' : 'ext.scene 無')}`)
      // 冒煙的 takeDefeat 寫法
      w('', '#### 冒煙的 takeDefeat 照做', '')
      let n = 0
      while (eventView(g.k, g.state) && n++ < 10) {
        const ev = eventView(g.k, g.state)!
        const o = ev.options.find((x) => !x.locked)!
        tryDo(`chooseOption ${ev.event}/${o.id}`, () => g.commit(chooseOption(g.k, g.state, o.id)))
      }
      w(`- 事件走完後 defeatOf：${short(defeatOf(g.state), 400)}；活動 ${acts(g)}`)
      const m1 = tryDo('acceptDefeat', () => g.commit(acceptDefeat(g.k, g.state)))
      w(`- 接受後 defeatOf：${defeatOf(g.state) ? '還在' : '清掉了'}；latestJob（只看 active）=${latestJob(g.state)?.status ?? 'null'}；jobsOf=${short(jobsOf(g.state).map((j) => j.status))}；pending=${short(readFixer(g.state).pending)}`)
      if (m1.includes('成人場景')) {
        w('', '#### 補做「停下」（sceneAct stop）再接受', '')
        tryDo('sceneAct stop', () => g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as never)))
        w(`- 活動：${acts(g)}；defeatOf：${short(defeatOf(g.state), 200)}；眼前事件 ${eventView(g.k, g.state)?.event ?? '無'}`)
        tryDo('acceptDefeat', () => g.commit(acceptDefeat(g.k, g.state)))
        w(`- 接受後 defeatOf：${defeatOf(g.state) ? '還在' : '清掉了'}；latestJob=${latestJob(g.state)?.status ?? 'null'}；jobsOf=${short(jobsOf(g.state).map((j) => j.status))}；pending=${short(readFixer(g.state).pending)}`)
      }
      tryDo('chooseFace（接下一件之前，隨便試）', () => chooseFace(g.k, g.state, 'meat'))
      tryDo('walkTo 任一出口', () => { void walkTo; return 0 })
    })
  }
  it('寫檔', () => {
    if (OUT) writeFileSync(OUT, ['# probe: commission-defeat 原始輸出', ...L].join('\n'))
    expect(true).toBe(true)
  })
})
