/**
 * 從標題讀檔（或「繼續」）回到遊戲時落在哪一頁（0il ①）。
 * App.vue 的「照進行中的活動換頁」只在活動出現的那一刻看（網內的一趟 id、牆外的事、地點），讀檔發生在標題頁（那幾個換頁規則在標題頁上不換），
 * 之後標題才推到主畫面，活動沒變，就沒有人再換：深海存檔讀完會落在主畫面。這裡在「從不在局裡的頁（標題、開新局、編輯器、工坊）進主畫面」這一步補一次：
 * 輿論戰還沒收掉 → 輿論戰；人在網內的一趟 → 子網頁；在牆外的事（過礁、海流三選一、群落）→ 牆外頁；在要地或任務區域 → 地點頁。
 * 從別的頁（例：子網頁按「← 主畫面」）進主畫面不看這裡：玩家自己要回主畫面看日誌時不彈回去。
 */
export const OUT_OF_GAME = new Set(['/title', '/newgame', '/editor', '/workshop'])

/** 戰鬥開著時留在原地的頁（戰鬥自己的兩頁、輿論戰、場景與不在局裡的頁）；走到這裡以外的頁，App 會馬上帶回戰鬥頁 */
export const BATTLE_ELSEWHERE = new Set(['/combat', '/netcombat', '/opinion', '/scene', ...OUT_OF_GAME])

export interface Activity { net: boolean; outside: boolean; site: boolean; /** 一場輿論戰還沒收掉 */ opinion?: boolean }
type ActivityPath = '/opinion' | '/subnet' | '/outside' | '/site'

/** to 是主畫面、from 是不在局裡的頁，而且有活動開著時回要換去的頁；否則 null（照原本的去處）。 */
export function landingPage(to: string, from: string, act: Activity): ActivityPath | null {
  if (to !== '/' || !OUT_OF_GAME.has(from)) return null
  const p = activityPage(act)
  return p === '/' ? null : p
}

/** 引擎現在開著哪幾件（store 的 opinion、net、outside、sites；只讀） */
export interface ActivitySource { net: { view(): unknown }; outside: { where(): unknown }; sites: { site(): unknown; area(): unknown }; opinion?: { view(): { active: unknown } } }
export const activityOf = (e: ActivitySource): Activity => ({ net: !!e.net.view(), outside: !!e.outside.where(), site: !!(e.sites.site() || e.sites.area()), opinion: !!e.opinion?.view().active })

/** 進行中的活動在哪一頁；都沒有是主畫面。全頁的那件事沒有了（戰鬥打輸收掉、讀進另一份存檔）要離開時，也照這個換 */
export function activityPage(act: Activity): ActivityPath | '/' {
  return act.opinion ? '/opinion' : act.net ? '/subnet' : act.outside ? '/outside' : act.site ? '/site' : '/'
}
