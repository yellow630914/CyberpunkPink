/**
 * 感官擂台的示意對手（M7-deferred-entry）：引擎的 features/arena 沒有「今天的對手」的名單（arenaView 要呼叫的人給對手），
 * 所以示意包自己給一份：五個有感載的敵人，從感載上限低到高（賠率跟著變）。名單與誰上場是示意資料，不是規則；
 * 能不能報名、賠率、押多少都是引擎的 arenaView。擂台的設施種類 fac_arena 在 world.ts（欄位 arena），指向它的是倉庫區的「黑拳的報名處」。
 */
export const ARENA_FOES: readonly string[] = ['en_rouge_thug', 'en_hz_hk_maid', 'en_sb_mustang', 'en_kl_senior', 'en_honey_head']
