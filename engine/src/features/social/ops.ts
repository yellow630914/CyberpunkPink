// L6 功能 social 的變更種類（model.ts 檔頭列了兩種；social.post 多帶 today：這一天已經算過的人、勢力、人氣、閒話）。只動 state.ext.social，疊在同一份報告裡也不會互相蓋掉（一份報告可以先發文、再清計數）。
// 編號（sp…）在套用時從 seq 發：同一個狀態、同一串變更一定得到同一個結果。

import type { Change, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt } from '../../core'
import type { Post, SocialState, Today } from './model'
import { EXT, OWNER, isText, isTone, readSocial, socialRules, socialValue } from './model'

const write = (state: GameState, fn: (s: SocialState) => void): void => {
  const s = readSocial(state)
  fn(s)
  state.ext[EXT] = socialValue(s)
}

export type PostInit = Omit<Post, 'id'>

const natural = (v: unknown): v is number => isSafeInt(v) && v >= 0

const postProblems = (p: unknown): string[] => {
  if (!isRecord(p)) return ['post 要是一篇貼文']
  const out: string[] = []
  if (!isSafeInt(p.at) || p.at < 0) out.push('post.at 要是總分鐘（非負整數）')
  if (!isText(p.ref)) out.push('post.ref 要是素材或片的 id')
  if (p.kind !== 'footage' && p.kind !== 'clip') out.push('post.kind 要是 footage 或 clip')
  if (typeof p.title !== 'string' || typeof p.text !== 'string') out.push('post.title 與 post.text 要是字串')
  for (const f of ['reach', 'likes', 'comments', 'gained'] as const) if (!natural(p[f])) out.push(`post.${f} 要是 0 以上的整數`)
  if (p.fame !== undefined && !isText(p.fame)) out.push('post.fame 要是區的 id')
  if (p.fame_pts !== undefined && (!isSafeInt(p.fame_pts) || p.fame_pts < 1 || p.fame === undefined)) out.push('post.fame_pts 要是 1 以上的整數，而且要和 post.fame 一起寫')
  if (p.tone !== undefined && !isTone(p.tone)) out.push('post.tone 要是 praise、share、slam 其中一個')
  if (p.blur !== undefined && p.blur !== true) out.push('post.blur 只能寫 true')
  return out
}

const todayProblems = (t: unknown): string[] => {
  if (t === undefined) return []
  if (!isRecord(t)) return ['today 要是 { day, people, factions, pop, buzz }']
  const out: string[] = []
  if (!natural(t.day)) out.push('today.day 要是 0 以上的整數')
  for (const f of ['people', 'factions'] as const) if (!Array.isArray(t[f]) || !(t[f] as unknown[]).every(isText)) out.push(`today.${f} 要是 id 的陣列`)
  if (typeof t.pop !== 'boolean') out.push('today.pop 要是布林')
  if (!natural(t.buzz)) out.push('today.buzz 要是 0 以上的整數')
  return out
}

export function installOps(k: Kernel): void {
  k.changes.register<Change & { post: PostInit; today?: Today }>({
    op: 'social.post', owner: OWNER,
    validate: (_s, c) => [...postProblems(c.post), ...todayProblems(c.today)],
    apply: (s, c) => write(s, (st) => {
      if (c.today !== undefined) st.today = { day: c.today.day, people: [...new Set(c.today.people)], factions: [...new Set(c.today.factions)], pop: c.today.pop, buzz: c.today.buzz }
      st.seq += 1
      st.posts.push({ ...c.post, id: `sp${st.seq}` })
      const keep = socialRules(k).posts_keep
      if (st.posts.length > keep) st.posts.splice(0, st.posts.length - keep)
      st.week.posts += 1
      if (c.post.fame !== undefined) st.week.fame += c.post.fame_pts ?? 1
    }),
    describe: (c) => `發了一篇貼文「${c.post.title}」。`,
  })

  k.changes.register<Change & { reset: true }>({
    op: 'social.week', owner: OWNER,
    validate: (_s, c) => (c.reset === true ? [] : ['reset 要是 true']),
    apply: (s) => write(s, (st) => { st.week = { posts: 0, fame: 0 } }),
  })
}
