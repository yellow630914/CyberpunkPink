import { it } from 'vitest'
import { writeFileSync, appendFileSync } from 'node:fs'
import { M, loadUi, saveUi } from './lib'
const OUT = '/tmp/claude-0/s/689122939558/scratchpad/R62/g/sim/'
const SAVES = '/tmp/claude-0/s/689122939558/scratchpad/R62/g/saves/'
const START = process.env.START ?? '/tmp/claude-0/s/689122939558/scratchpad/R62/g/saves/day01-start.json'
const ENDDAY = Number(process.env.ENDDAY ?? 30)
const TAG = process.env.TAG ?? 'run'
it('sim', async () => {
  const m = await M()
  const { g, ui } = loadUi(m, START)
  const C = m.FORMAL.content as Record<string, any[]>
  const LOG = OUT + TAG + '.log'
  writeFileSync(LOG, '')
  const log = (...a: unknown[]) => appendFileSync(LOG, a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ') + '\n')
  const moneyRows: any[] = []
  const flows: any[] = [] // {day, action, op, delta, summary}
  let ctx = 'misc'
  const seen = new Set<string>((g.state.reports ?? []).map((r: any) => r.id))
  const scan = () => {
    const arr = (g.state.reports ?? []) as any[]
    let st = arr.length
    while (st > 0 && !(arr[st - 1].id && seen.has(arr[st - 1].id))) st--
    for (let ri = st; ri < arr.length; ri++) {
      const r = arr[ri]
      if (!r.id || seen.has(r.id)) continue
      seen.add(r.id)
      for (const c of r.changes ?? []) {
        if ((c.op === 'cash' || c.op === 'cred') && typeof c.delta === 'number' && c.delta !== 0) flows.push({ rid: r.id, day: r.time?.end?.day ?? g.state.time.day, ctx, action: r.action, kind: r.kind, op: c.op, delta: c.delta, s: String(r.outcome?.summary ?? '').slice(0, 100) })
        else if (/cash|cred|debt|money|bill/.test(String(c.op)) || (c.op === 'ext' && c.key === 'bills')) flows.push({ day: g.state.time.day, ctx, action: r.action, op: c.op, raw: JSON.stringify(c).slice(0, 160) })
      }
    }
  }
  const tmin = () => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
  let lastT = tmin()
  let peakT = lastT
  const rewindCheck = () => { const now = tmin(); if (now < lastT) { const ids = new Set((g.state.reports ?? []).map((r: any) => r.id)); let n = 0; for (const f of flows) if (f.rid && !f.rewound && !ids.has(f.rid)) { f.rewound = true; n++ } log(`時間倒回：${lastT} → ${now}，${n} 筆錢的變動被回退`) } lastT = now; if (now > peakT) peakT = now }
  const origCommit = g.commit.bind(g)
  g.commit = (d: any, ...rest: any[]) => { const rs = origCommit(d, ...rest); rewindCheck(); scan(); return rs }
  let optDumped = 0
  const T = () => `D${g.state.time.day} ${String(g.state.time.hour).padStart(2, '0')}:${String(g.state.time.minute).padStart(2, '0')}`
  const money = () => ({ cash: g.state.money.cash, cred: g.state.money.cred })
  const bills = () => { const b = m.bills.readBills(g.state); return { overdue: b.overdue, arrears: b.arrears, debt: (b.debts ?? []).reduce((a: number, d: any) => a + (d.principal ?? 0), 0) } }
  const pcHp = () => { const a = g.state.actors[g.state.pc]; return String(a?.hp) }
  const homeFac = String(g.state.location.facility ?? 'F1')
  const errors: string[] = []
  const pickOpt = (opts: any[]) => {
    if (optDumped++ < 0) log('OPTS', JSON.stringify(opts).slice(0, 1500))
    const ok = opts.filter((o) => !o.locked && !/🔞/.test(String(o.label ?? o.text ?? '')) && !o.adult)
    const score = (o: any) => (o.check ? o.check.chance : 75) - (o.scene ? 200 : 0) - (o.pay ? 30 : 0)
    ok.sort((a, b) => score(b) - score(a))
    return ok[0] ?? opts.find((o) => !o.locked)
  }
  const clearPending = (where = '') => {
    let n = 0
    for (let i = 0; i < 20; i++) {
      const ev = m.director.eventView(g.k, g.state)
      if (ev) {
        const o = pickOpt(ev.options as any[])
        if (!o) { errors.push(`${T()} 事件 ${ev.event} 沒有選得了的選項`); log('EVENT-STUCK', ev.event, ev.options); break }
        log(`${T()} 事件 ${ev.event} → ${String((o as any).label ?? (o as any).text ?? o.id).slice(0, 50)}${where ? '（' + where + '）' : ''}`)
        g.commit(m.director.chooseOption(g.k, g.state, o.id)); n++; continue
      }
      if (m.quest.introView(g.k, g.state) !== null) { g.commit(m.quest.skipIntro(g.k, g.state)); n++; continue }
      const sc = m.scene.sceneRawOf(g.state)
      if (sc) { try { g.commit(m.scene.sceneAct(g.k, g.state, { kind: 'stop' })); log(`${T()} 場景停下`); n++; continue } catch (e) { log('scene stop err', (e as Error).message); break } }
      break
    }
    const win = m.qrun.windowOf(g.state)
    if (win) { try { g.commit(m.qrun.leaveNode(g.k, g.state)) } catch { } }
    return n
  }
  const exitsOf = (b: string) => ((C.block ?? []).find((x) => x.id === b)?.exits ?? {}) as Record<string, { to: string }>
  const walkToBlock = (target: string, banned = new Set<string>(), depth = 0): void => {
    const here = String(g.state.location.block ?? '')
    if (here === target) return
    if (depth > 12) throw new Error(`走到 ${target} 超過 12 段`)
    const seen = new Set([here]); let q: { b: string; path: string[] }[] = [{ b: here, path: [] }]; let found: any
    while (q.length && !found) { const nx: typeof q = []; for (const cur of q) { if (cur.b === target) { found = cur; break } for (const [k, e] of Object.entries(exitsOf(cur.b))) { if (cur.b === here && banned.has(`${here}:${k}`)) continue; if (!seen.has(e.to)) { seen.add(e.to); nx.push({ b: e.to, path: [...cur.path, k] }) } } } q = nx }
    if (!found) throw new Error(`找不到路到 ${target}（從 ${here}）`)
    const first = found.path[0]
    try { m.tk.walkTo(g, first) } catch (e) { banned.add(`${here}:${first}`); log(`走 ${first} 失敗：${(e as Error).message.slice(0, 100)}`); return walkToBlock(target, banned, depth + 1) }
    clearPending('走路')
    if (String(g.state.location.block ?? '') === here) { banned.add(`${here}:${first}`); return walkToBlock(target, banned, depth + 1) }
    return walkToBlock(target, new Set(), depth + 1)
  }
  const origin = C.origin.find((o: any) => o.id === 'oldport')
  const fixerId = origin.fixer
  const fixerNpc = C.fixer.find((x: any) => x.id === fixerId)?.npc
  const homeBlock = String(g.state.location.block)
  const leaveHome = () => { if (m.home.exitBlock(g.k, g.state) === null) { g.commit(m.home.exitDraft(g.k, g.state)); clearPending('出門') } }
  const battleCheck = async (where: string) => {
    for (let i = 0; i < 3 && g.battle; i++) {
      const fr = await m.tk.fightOut(g); log(`${T()} ${where}的戰鬥：${fr?.outcome}`); clearPending(where + '戰後')
      if (m.defeat.defeatOf(g.state)) { const ev = handleDefeat('', 99); log(`${T()} ${where}戰敗：${ev}`) }
    }
  }
  const goHomeSleep = async () => {
    ctx = '回家睡覺'
    if (m.home.exitBlock(g.k, g.state) !== null) {
      // 不在家：走回家
      if (m.qrun.windowOf(g.state)) g.commit(m.qrun.leaveNode(g.k, g.state))
      walkToBlock(homeBlock)
      try { m.tk.walkTo(g, homeFac) } catch (e) { log(`${T()} 走到家門 ${homeFac} 失敗：${(e as Error).message.slice(0, 100)}`) }
      clearPending('家門口')
      try { const eb = m.home.enterBlock(g.k, g.state); if (eb) log('enterBlock', eb); g.commit(m.home.enterDraft(g.k, g.state)) } catch (e) { log(`${T()} 進家門失敗：${(e as Error).message.slice(0, 120)}`); errors.push(`${T()} 進家門失敗：${(e as Error).message.slice(0, 120)}`) }
      clearPending('進家'); await battleCheck('進家')
    }
    for (let i = 0; i < 8; i++) {
      const sb = m.rest.sleepBlock(g.k, g.state)
      if (!sb) break
      log(`${T()} 睡不了：${sb}；喘口氣`)
      await battleCheck('喘口氣')
      try { g.commit(m.rest.breathDraft(g.k, g.state)) } catch (e) { log('breath err', (e as Error).message); await battleCheck('喘口氣'); try { m.tk.passTime(g, 60) } catch { } }
      clearPending('喘口氣'); await battleCheck('喘口氣')
    }
    await battleCheck('睡前')
    const before = pcHp()
    const r = g.commit(m.rest.sleepDraft(g.k, g.state))
    clearPending('睡醒'); await battleCheck('睡醒')
    log(`${T()} 睡醒 生命 ${before} → ${pcHp()}｜${r.map((x: any) => x.outcome.summary).join('｜').slice(0, 200)}`)
  }
  const hasMeat = (r: any) => !!r.offer?.commission?.stages?.[0]?.faces?.meat
  const acceptJob = () => {
    ctx = '接案'
    for (let h = 0; h < 30 && !m.fixer.board(g.k, g.state, fixerId).open; h++) { m.tk.passTime(g, 60); clearPending('等中間人開店') }
    const v = m.fixer.board(g.k, g.state, fixerId)
    const rows = (v.offers as any[]).filter((r) => !r.block && hasMeat(r))
    log(`${T()} 看板 ${v.offers.length} 件：` + (v.offers as any[]).map((r) => `${r.offer.title}(${['', 'I', 'II', 'III', 'IV', 'V'][r.offer.commission.grade]}, ${r.offer.reward}${r.block ? ', 擋:' + String(r.block).slice(0, 30) : ''})`).join('；'))
    if (!rows.length) return null
    // 玩家的挑法：最低等級裡報酬最高的
    const hpNow = Number(g.state.actors[g.state.pc]?.hp ?? 0)
    const bold = g.state.time.day >= 8 && hpNow >= 40
    rows.sort((a, b) => bold ? ((Math.min(b.offer.commission.grade, 2) - Math.min(a.offer.commission.grade, 2)) || (b.offer.reward - a.offer.reward)) : ((a.offer.commission.grade - b.offer.commission.grade) || (b.offer.reward - a.offer.reward)))
    if (bold && rows[0].offer.commission.grade > 2) rows.sort((a, b) => a.offer.commission.grade - b.offer.commission.grade)
    const row = rows[0]
    const opts = m.fboard.payOptions(g.k, row.offer, fixerNpc)
    const pay = (opts.find((o: any) => !o.block) ?? opts[0]) as any
    g.commit(m.fixer.accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: pay.id } as never))
    const job = m.fixer.latestJob(g.state)
    {
      const want = ['npc_nana', 'npc_ray']
      let done = false
      for (const set of [want, ['npc_nana'], ['npc_ray'], []]) {
        try { const rr = g.commit(m.roster.muster(g.k, g.state, { party: set, tagalong: [] } as never)); log(`${T()} 召集進隊伍 [${set.join(',')}]：${rr.map((x: any) => x.outcome.summary).join('｜').slice(0, 120)}`); done = true; break } catch (e) { log(`${T()} 召集 [${set.join(',')}] 被擋：${(e as Error).message.slice(0, 120)}`) }
      }
      if (!done) errors.push(`${T()} 召集全部被擋`)
    }
    log(`${T()} 接案：${row.offer.title}（${row.offer.commission.grade} 級、報酬 ${row.offer.reward}、付法 ${pay.id}）→ ${job?.commission.block}`)
    return job
  }
  const defeatStats = { retry: 0, ransom: 0, accept: 0, events: [] as string[] }
  const handleDefeat = (jobId: string, retriesUsed = 99): string => {
    const d = m.defeat.defeatOf(g.state)
    if (!d) return 'none'
    let opts: any[] = []
    try { opts = m.defeat.defeatOptions(g.k, g.state) as any[] } catch (e) { log('defeatOptions err', (e as Error).message) }
    // 1) 重來這場戰鬥（最多 2 次）
    if (retriesUsed < 2) {
      try { const rr: any = (g as any).retryBattle(); if (typeof rr === 'string') throw new Error(rr); defeatStats.retry++; log(`${T()} 戰敗：重來這場戰鬥（第 ${retriesUsed + 1} 次）`); return 'retry' } catch (e) { log(`${T()} 重來被擋：${(e as Error).message.slice(0, 100)}`) }
    }
    // 2) 被贖回
    const ransom = opts.find((o) => o.id === 'ransom' && !(o.blocks ?? []).length)
    if (ransom) {
      try { g.commit(m.defeat.chooseDefeatOption(g.k, g.state, 'ransom')); defeatStats.ransom++; log(`${T()} 戰敗：被贖回`); clearPending('贖回後'); return 'ransom' } catch (e) { log(`${T()} 贖回被擋：${(e as Error).message.slice(0, 100)}`) }
    } else log(`${T()} 沒有贖回可選：${JSON.stringify(opts.map((o) => [o.id, o.blocks])).slice(0, 200)}`)
    // 3) 看戰敗事件、接受結果
    defeatStats.events.push(d.event)
    for (let i = 0; i < 30 && m.defeat.defeatOf(g.state); i++) {
      const ev = m.director.eventView(g.k, g.state)
      if (ev) { const o = pickOpt(ev.options as any[]); log(`${T()} 戰敗事件 ${ev.event} 選 ${String((o as any)?.text ?? o?.id).slice(0, 40)}${(o as any)?.scene ? '（只剩場景選項）' : ''}`); g.commit(m.director.chooseOption(g.k, g.state, o.id)); continue }
      if (m.scene.sceneRawOf(g.state)) { g.commit(m.scene.sceneAct(g.k, g.state, { kind: 'stop' })); continue }
      try { g.commit(m.defeat.acceptDefeat(g.k, g.state)); defeatStats.accept++; log(`${T()} 戰敗：接受結果`); continue } catch (e) {
        const msg = (e as Error).message
        if (/先看完/.test(msg)) { try { g.commit(m.defeat.watchDefeat(g.k, g.state)); continue } catch (e2) { log('watch err', (e2 as Error).message) } }
        log(`${T()} 接受結果被擋：${msg.slice(0, 120)}`); errors.push(`${T()} 戰敗卡住：${msg.slice(0, 120)}`); break
      }
    }
    clearPending('戰敗後')
    return 'accept'
  }
  const runJob = async (job: any) => {
    ctx = '委託'
    const jobId = job.id
    try { walkToBlock(String(job.commission.block)) } catch (e) { log(`${T()} 走不到委託街區：${(e as Error).message}`); errors.push(`${T()} 走不到委託街區 ${job.commission.block}：${(e as Error).message}`); return 'nowalk' }
    clearPending('委託街區')
    const flowMark = flows.length
    try { g.commit(m.fixer.go(g.k, g.state, jobId)) } catch (e) { log(`${T()} 出發被擋：${(e as Error).message}`); errors.push(`${T()} 出發被擋：${(e as Error).message.slice(0, 150)}`); return 'nogo' }
    clearPending('出發')
    let lost = 0
    for (let i = 0; i < 10 && m.fixer.jobOf(g.state, jobId)?.status === 'active'; i++) {
      try {
        const st0 = m.comm.readRun(g.state)?.step
        if (i === 0 || !['face', 'branch'].includes(String(st0))) log(`${T()} run.step=${st0}`)
        if (st0 === 'face') { g.commit(m.comm.chooseFace(g.k, g.state, 'meat')); clearPending('選面') }
        if (m.comm.readRun(g.state)?.step === 'branch') {
          const bv = (m.comm.branchViews(g.k, g.state, m.comm.readRun(g.state)) as any[]) ?? []
          if (i === 0) log(`${T()} 分支：` + bv.map((b: any) => `${b.id}${b.locked || b.block ? '(擋)' : ''}`).join('、'))
          g.commit(m.comm.chooseBranch(g.k, g.state, 'assault'))
          clearPending('分支')
        }
        const hpb = pcHp()
        const tb = JSON.stringify(g.state.time)
        const r = await m.tk.clearStage(g, { between: () => clearPending('段中') })
        scan()
        if (!r.lost && JSON.stringify(g.state.time) === tb && m.comm.readRun(g.state)?.step === 'play') {
          const run = m.comm.readRun(g.state) as any
          let gv: any = null; try { gv = m.comm.goalView(g.k, g.state, run) } catch (e) { gv = 'err ' + (e as Error).message }
          log(`${T()} 段沒有進展；goalView=${JSON.stringify(gv).slice(0, 500)}`)
          const mk = gv?.at?.marker
          if (mk) { try { m.tk.walkTo(g, mk); clearPending('走到目標'); log(`${T()} 走到目標 ${mk}`) } catch (e) { log(`${T()} 走到目標 ${mk} 失敗：${(e as Error).message.slice(0, 150)}`); errors.push(`${T()} 委託目標走不到 ${mk}：${(e as Error).message.slice(0, 120)}`) } }
          for (let k2 = 0; k2 < 6; k2++) {
            const gv2: any = (() => { try { return m.comm.goalView(g.k, g.state, m.comm.readRun(g.state) as any) } catch { return null } })()
            if (!gv2 || gv2.done) break
            try { const rr = g.commit(m.comm.checkGoal(g.k, g.state)); log(`${T()} checkGoal：${rr.map((x: any) => x.outcome.summary).join('｜').slice(0, 160)}`); clearPending('checkGoal'); if (g.battle) { const fr = await m.tk.fightOut(g); log(`${T()} 動手後戰鬥：${fr?.outcome}`); clearPending('戰後') } } catch (e) { log(`${T()} checkGoal 擋：${(e as Error).message.slice(0, 150)}`); break }
          }
          if (m.comm.readRun(g.state)?.step === 'play') { const r2 = await m.tk.clearStage(g, { between: () => clearPending('段中') }); scan(); log(`${T()} 再走一次 clearStage：${r2.lost ?? '沒輸'}`) }
          const gv3: any = (() => { try { return m.comm.goalView(g.k, g.state, m.comm.readRun(g.state) as any) } catch { return null } })()
          if (gv3 && !gv3.done && JSON.stringify(g.state.time) === tb) { errors.push(`${T()} 委託段卡住：${gv3.text}`); log(`${T()} 段卡住，撤退`); g.commit(m.comm.retreat(g.k, g.state)); clearPending('撤退'); break }
        }
        log(`${T()} 第 ${i + 1} 段 ${r.lost ? '輸（' + r.lost + '）' : '過'}；生命 ${hpb} → ${pcHp()}`)
        let retries = 0
        while (m.defeat.defeatOf(g.state)) {
          lost++
          const how = handleDefeat(jobId, retries)
          log(`${T()} 戰敗處理：${how}；委託 ${m.fixer.jobOf(g.state, jobId)?.status}`)
          if (how !== 'retry') break
          retries++
          const fr = await m.tk.fightOut(g); scan(); clearPending('重打後')
          log(`${T()} 重打結果：${fr?.outcome}；生命 ${pcHp()}`)
          if (!m.defeat.defeatOf(g.state) && m.comm.readRun(g.state)?.step === 'play') { const r3 = await m.tk.clearStage(g, { between: () => clearPending('段中') }); scan(); log(`${T()} 重打後接著走：${r3.lost ?? '沒輸'}`) }
        }
      } catch (e) {
        log(`${T()} 段的步驟丟錯：${(e as Error).message.slice(0, 200)}`)
        errors.push(`${T()} 委託段丟錯：${(e as Error).message.slice(0, 200)}`)
        if (g.battle) { await m.tk.surrender(g) } if (m.defeat.defeatOf(g.state)) handleDefeat(jobId, 99)
        if (m.comm.readRun(g.state)) { try { g.commit(m.comm.retreat(g.k, g.state)) } catch (e2) { log('retreat err', (e2 as Error).message) } }
        clearPending('撤退後')
        break
      }
    }
    if (m.fixer.jobOf(g.state, jobId)?.status === 'active' && m.comm.readRun(g.state)) { try { g.commit(m.comm.retreat(g.k, g.state)) } catch { } }
    clearPending('委託後')
    const st = m.fixer.jobOf(g.state, jobId)?.status
    if (tmin() < peakT) { let n = 0; for (let fi = flowMark; fi < flows.length; fi++) if (!flows[fi].rewound && flows[fi].rid) { flows[fi].rewound = true; n++ } log(`${T()} 這一趟被整段回退（贖回）：${n} 筆錢的變動不算`) }
    const pend = m.fixer.readFixer(g.state).pending
    log(`${T()} 委託結束：${st}；待領 ${JSON.stringify(pend).slice(0, 200)}；錢 ${JSON.stringify(money())}`)
    return st
  }
  // ---- 主迴圈
  let lastDay = Number(process.env.FIRSTDAY ?? g.state.time.day)
  const dayEnd = (d: number) => { scan(); setTimeout(() => {}, 0); const row = { day: d, ...money(), ...bills(), hp: pcHp(), at: T() }; moneyRows.push(row); log('DAYEND', row); writeFileSync(OUT + TAG + '.json', JSON.stringify({ defeatStats, moneyRows, flows, errors, jobsDone }, null, 1)) }
  const checkpoints = new Set([5, 10, 15, 20, 25, 30].filter((c) => c >= g.state.time.day))
  const jobsDone: any[] = []
  for (let cycle = 0; cycle < 80 && g.state.time.day <= ENDDAY; cycle++) {
    const d0 = g.state.time.day
    try {
      clearPending('開始'); await battleCheck('開始')
      leaveHome()
      let job = m.fixer.latestJob(g.state)
      if (!job) job = acceptJob()
      if (job) { const st = await runJob(job); jobsDone.push({ day: d0, title: job.title ?? job.commission?.name, grade: job.commission?.grade, st }) }
      else log(`${T()} 沒有接得了的委託`)
      await goHomeSleep()
    } catch (e) {
      log(`${T()} 這一輪丟錯：${(e as Error).stack?.slice(0, 600)}`)
      errors.push(`${T()} 這一輪丟錯：${(e as Error).message.slice(0, 200)}`)
      try { await battleCheck('丟錯後'); m.tk.passTime(g, 60 * 8) } catch { }
    }
    while (lastDay < g.state.time.day) { dayEnd(lastDay); if (checkpoints.has(lastDay)) { /* 存在醒來的時候 */ } lastDay++ }
    for (const c of [...checkpoints]) if (g.state.time.day > c) { saveUi(g, ui, `${SAVES}${TAG}-day${String(c).padStart(2, '0')}.json`, `灰鷺・第 ${c} 天結束後`); checkpoints.delete(c); log('SAVED day', c) }
  }
  writeFileSync(OUT + TAG + '.json', JSON.stringify({ defeatStats, moneyRows, flows, errors, jobsDone }, null, 1))
  saveUi(g, ui, `${SAVES}${TAG}-end.json`, '灰鷺・結束')
})
