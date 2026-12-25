// L6 功能 fixer 的 AI 接縫（M7-ai-wiring-a；dev/adr/0027 第一、三、七節；AI_TASKS 3.17、4.3 節；PROMPTS 3.2、5.2、5.7 節）。
//   散文槽 commission_pitch（寫正文的 pitch 模式）：fixer.accept 宣告 texts [{ slot, ref: REPORT_SELF }]，回來之後只換那一份的 narration.text；結果那幾行不動。
//          委託放棄、做完之後才回來的不寫（context 回 null；外殼記 text.skip gone 或 text.drop）。AI 關著時那一份沒有正文。
//   讀表 commission_gen（只能讀，沒有 apply）：介面在簡報打開時 Game.readForm('commission_gen', { fixer, offer })，拿到的值在按「接」時傳 accept 的 opts.gen；
//          accept 自己再用 k.forms.check 驗一次，不合格照模板接（board.ts）。AI 只寫字：標題、簡報、每一階段的名字與一句說明；
//          報酬、付法、抽成、未知、詞條、階段與面都是程式生成，不動（暫定，dev/adr/0027 第九節題 J）。
//   資料種類 commission（注入配方）：手上進行中的委託，一件一行，最近接的在前。
// 暫定：commission_pitch 的 <report> 不帶勢力、地點；要的話之後加進 context。
// 只驗格式與範圍，不看字的內容、不比對詞表。表、散文槽、資料種類都是純函式。

import type { FormFields, GameState, Kernel } from '../../core'
import { isRecord, reportProse } from '../../core'
import type { BoardRow } from './board'
import { board, fixerEntry } from './board'
import type { Job } from './model'
import { GEN_FORM, OWNER, PITCH_SLOT, factionName, jobsOf, whoName } from './model'

/** 標題、簡報、每一段名字與說明的字數上限（AI_TASKS 4.3）。 */
export const GEN_TITLE_MAX = 24
export const GEN_BRIEF_MAX = 300
export const GEN_STAGE_NAME_MAX = 16
export const GEN_STAGE_LINE_MAX = 60

interface GenCtx {
  fixer: string
  offer: string
}

const asCtx = (ctx: unknown): GenCtx | null => (isRecord(ctx) && typeof ctx.fixer === 'string' && typeof ctx.offer === 'string' ? { fixer: ctx.fixer, offer: ctx.offer } : null)

/** 中間人叫什麼（和 board() 的 name 一樣）；查不到這位中間人時用 id。 */
function fixerName(k: Kernel, id: string): string {
  try {
    return fixerEntry(k, id).name ?? id
  } catch {
    return id
  }
}

/** 今天桌上的那一列。ctx 不對、查不到這位中間人、找不到這件委託都是 undefined（不丟錯）。 */
export function genRowOf(k: Kernel, state: GameState, ctx: unknown): BoardRow | undefined {
  const c = asCtx(ctx)
  if (!c) return undefined
  try {
    return board(k, state, c.fixer).offers.find((r) => r.id === c.offer)
  } catch {
    return undefined
  }
}

/** 這件委託的區給人看的名字；查不到照 id。 */
const districtName = (k: Kernel, id: string): string => {
  const name = k.content.hasKind('district') ? k.content.get<{ id: string; name?: unknown }>('district', id)?.name : undefined
  return typeof name === 'string' && name.trim() !== '' ? name : id
}

const stageNames = (job: Pick<Job, 'commission'>): string => job.commission.stages.map((s, i) => s.name ?? `第 ${i + 1} 段`).join('→')

export function registerFixerAi(k: Kernel): void {
  // ---- 中間人的開場 ----
  k.texts.define(reportProse({
    id: PITCH_SLOT, owner: OWNER, name: '委託的開場', mode: 'pitch', max: 400,
    describe: '中間人的開場：用中間人的口吻把這件委託交給主角。委託的內容照「委託」「簡報」寫，不加新的條件與數字。',
    context: (state, report) => {
      if (report.action !== 'fixer.accept') return null
      const take = (report.changes ?? []).find((c) => c.op === 'fixer.take') as { job?: { id?: unknown } } | undefined
      const id = take?.job?.id
      if (typeof id !== 'string') return null
      const job = jobsOf(state).find((j) => j.id === id)
      // 做完、失敗的委託照寫（這份報告是接案那一刻的開場，紀錄還在；0bz：副本失敗不該讓它被丟掉）；放棄的（job 不在了）不寫
      if (!job) return null
      // people：開口的是中間人，場景層才有他的外觀（寫正文不拿旁邊的路人補；scene.ts）
      return { 中間人: fixerName(k, job.fixer), 委託: job.title, 簡報: job.brief, ...(job.npc ? { people: [{ id: job.npc, name: whoName(k, state, job.npc) }] } : {}) }
    },
  }))

  // ---- 委託的內容（讀表） ----
  k.forms.define({
    id: GEN_FORM, owner: OWNER, name: '委託的內容', group: 'pr', size: 'M', submit: 'submit_commission',
    describe: '你替中間人把一件委託寫成玩家看得到的樣子：標題、簡報、每一段的名字與一句說明。委託的種類、階段、報酬與未知都已經定好，你只寫字。',
    rules: [
      '段數和順序照 <skeleton>。',
      '簡報只寫中間人知道、肯說的，未知的部分不寫破。',
      '照 <fixer> 的口吻。',
      '<template> 的標題與簡報已經寫了目標、地點或報酬時，照它的意思改寫，不換成別的。',
      '數字（報酬、人數、時間）不寫進字裡，由畫面顯示。',
    ],
    fields: (state, ctx): FormFields => {
      const n = genRowOf(k, state, ctx)?.offer.commission.stages.length ?? 1
      return {
        title: { type: 'text', name: '標題', max: GEN_TITLE_MAX },
        brief: { type: 'text', name: '簡報', max: GEN_BRIEF_MAX },
        stages: {
          type: 'rows', name: '各階段', min: n, max: n,
          of: {
            name: { type: 'text', name: '這一段的名字', max: GEN_STAGE_NAME_MAX },
            line: { type: 'text', name: '這一段的一句說明', max: GEN_STAGE_LINE_MAX },
          },
        },
      }
    },
    input: (state, ctx) => {
      const row = genRowOf(k, state, ctx)
      if (!row) return null
      const { offer } = row
      const c = offer.commission
      const fixer = fixerEntry(k, row.fixer)
      const skeleton = {
        階段數: c.stages.length,
        階段: c.stages.map((s) => ({ 名字: s.name ?? '', 面: Object.keys(s.faces) })),
        勢力: typeof c.target_faction === 'string' ? factionName(k, c.target_faction) : null,
        區: typeof c.district === 'string' ? districtName(k, c.district) : null,
        // 只給有幾項，不放內容：玩家還沒看到
        未知幾項: offer.unknowns.length,
      }
      const template = `標題：${offer.title}\n簡報：${offer.brief}\n階段：${c.stages.map((s, i) => s.name ?? `第 ${i + 1} 段`).join('→')}`
      return {
        sections: [
          ['skeleton', JSON.stringify(skeleton)],
          ['fixer', `中間人：${fixer.name ?? fixer.id}\n門路：${fixer.kinds.join('、')}`],
          ['template', template],
        ],
        who: state.actors[fixer.npc] ? [fixer.npc] : [],
      }
    },
    // AI 不可用時照模板接
    fallback: () => null,
  })

  // ---- 注入配方：手上的委託 ----
  k.prompts.data.define({
    id: 'commission', owner: OWNER, name: '手上的委託',
    rows: (state) => jobsOf(state)
      .filter((j) => j.status === 'active')
      .sort((a, b) => b.seq - a.seq)
      .map((j) => {
        const lines = j.stage_lines
        return `「${j.title}」 中間人：${fixerName(k, j.fixer)}；${j.commission.stages.length} 段：${stageNames(j)}${j.departed ? '；已經出發' : ''}${lines && lines.length > 0 ? `；${lines[0]}` : ''}`
      }),
  })
}
