// L6 功能 work 的雇主：固定的（job.employer）與生成的（job.employer_role；M7-small-6，dev/adr/0062）。
// 規格：DOWNTIME 4.1a「生成的雇主」；dev/work/IMP-33.md 第三節與總指揮審定 (b)；EVENTS 2.1（cast 的 { trigger: employer }）。
//
// 生成的雇主：沒有固定雇主的工作寫 employer_role { title, gen? }。這份工作**第一次需要雇主**時（上班的那一班、事件 { trigger: employer } 登場）
// 經核心的掛點 npc.spawn 生一位（npcs 回答：存資料、放進 state.actors、進他那一區的名單，不掛臨時記號，事件結束不會被清掉），
// id 是 emp_<序號>（存檔的 uid），記在 state.ext.work.jobs[工作].employer。之後同一份工作每次都回到這一位：親密度照他算、升階事件由他問、事件登場也是他。
// 記下的那一位不在 state.actors 了（舊存檔沒有這一格、或那個人被拿掉）就在下一次需要時再生一位（新的 id，親密度從 0 起）。
//
// 純函式：回傳要接在報告上的變更，不改狀態。

import type { Change, Condition, GameState, Kernel } from '../../core'
import { clone, effectCtx, isRecord, spawnNpc } from '../../core'
import type { JobEntry, JobState } from './model'
import { EXT, OWNER, blankJob, jobStateOf, readWork } from './model'

/** 生成的雇主的 id 前綴（後面接存檔的 uid）。 */
export const EMPLOYER_PREFIX = 'emp_'
/** 生成的雇主沒寫身分類時：職員（staff；名單變動不會挑到職員，NPC_SYSTEM 3.2 節）。 */
export const EMPLOYER_KIND = 'staff'

/** 雇主：id，和這一次要先套的變更（生成的那一位第一次出現時，生他的變更；其餘是空的）。 */
export interface EmployerPick {
  id: string
  /** 固定的、或已經生過的是空的 */
  changes: Change[]
  /** 這一次才生的 */
  spawned: boolean
}

/** 生成雇主問 npc.spawn 的 gen：employer_role.gen，補上預設的身分類（staff）、職業（稱呼）、區（工作的 district）。 */
export function employerGen(job: Pick<JobEntry, 'employer_role' | 'district'>): Record<string, unknown> {
  const role = job.employer_role
  const gen = isRecord(role?.gen) ? clone(role.gen) : {}
  return {
    kind: EMPLOYER_KIND,
    ...(role ? { occupation: role.title } : {}),
    ...(job.district !== undefined ? { district: job.district } : {}),
    ...gen,
  }
}

/**
 * 現在記著的雇主（不生人）：固定的 job.employer；寫 employer_role 的是工作狀態記下的那一位（js 給了先看它，沒有再看狀態）；都沒有是 undefined。
 * 記下的那一位不在 state.actors 時照樣回他的 id（親密度照他讀；要不要重生由 employerFor 決定）。
 */
export function employerOf(state: Pick<GameState, 'ext'>, job: Pick<JobEntry, 'id' | 'employer' | 'employer_role'>, js?: Partial<Pick<JobState, 'employer'>>): string | undefined {
  if (job.employer !== undefined) return job.employer
  if (!job.employer_role) return undefined
  return js?.employer ?? jobStateOf(state, job.id).employer
}

/**
 * 這一次要用的雇主：固定的照舊（不管在不在 state.actors）；生成的已經有、而且還在 state.actors 就是他；
 * 還沒有（或不在了）就問 npc.spawn 生一位：id 是 emp_<uid>，變更前面先推進 uid。沒有 employer、employer_role，或沒有人生得出來是 null。
 */
export function employerFor(k: Kernel, state: GameState, job: JobEntry, js: Pick<JobState, 'employer'> = jobStateOf(state, job.id)): EmployerPick | null {
  if (job.employer !== undefined) return { id: job.employer, changes: [], spawned: false }
  if (!job.employer_role) return null
  if (js.employer !== undefined && Object.hasOwn(state.actors, js.employer)) return { id: js.employer, changes: [], spawned: false }
  const uid = state.seq.uid + 1
  const id = `${EMPLOYER_PREFIX}${uid}`
  const answer = spawnNpc(k, state, { id, gen: employerGen(job), seed: `work/${job.id}/${uid}`, by: OWNER })
  return answer ? { id, changes: [{ op: 'uid', advance: 1 }, ...answer.changes], spawned: true } : null
}

/**
 * 上這份工就認識了雇主：還不認識（條件 knows）的經效果 meet 記成認識，人脈與關係才有他；認識了、沒有人登記這兩樣、或 meet 不成立是空的。
 * 不 import npcs（和 actions、quest 的起手同一個做法）。state 要看得到那個人（同一班才生的傳套過生人變更的那一份）。
 */
export function meetEmployer(k: Kernel, state: GameState, id: string): { changes: Change[]; lines: string[] } {
  const none = { changes: [], lines: [] }
  if (!k.effects.has('meet') || !k.conditions.kinds().includes('knows')) return none
  if (k.conditions.test({ kind: 'knows', npc: id } as Condition, { state, stats: k.stats, timeRules: k.timeRules, ...(state.pc ? { actor: state.pc } : {}) })) return none
  const res = k.effects.resolve([{ kind: 'meet', npc: id }], effectCtx(k, state, { source: 'builtin' }))
  return res.errors.length > 0 ? none : { changes: res.changes, lines: res.lines }
}

/** 把生成的雇主記在那份工作的狀態上（一筆 ext 變更；其餘欄位照狀態的）。 */
export function recordEmployer(state: Pick<GameState, 'ext'>, jobId: string, id: string): Change {
  const w = readWork(state)
  w.jobs[jobId] = { ...(w.jobs[jobId] ?? blankJob()), employer: id }
  return { op: 'ext', key: EXT, value: clone(w) as unknown as Record<string, unknown> }
}

/**
 * 雇主給玩家看的叫法：固定的照內容的名字；生成的是「稱呼＋名字」（例：店長阿凜；名字照 state.actors，查不到只寫稱呼）；沒有雇主是「雇主」。
 * state 要是看得到那個人的狀態（同一班才生的，傳套過生人變更的那一份）。
 */
export function employerLabel(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'ext'>, job: JobEntry, id?: string): string {
  if (job.employer !== undefined) return k.content.get<{ id: string; name?: string }>('npc', job.employer)?.name ?? '雇主'
  const title = job.employer_role?.title
  if (!title) return '雇主'
  const who = id ?? employerOf(state, job)
  const name = who !== undefined && Object.hasOwn(state.actors, who) ? state.actors[who]!.name : undefined
  return name ? `${title}${name}` : title
}
