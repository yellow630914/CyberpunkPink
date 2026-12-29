import { useRouter } from 'vue-router'
import { useEditor } from '../stores/editor'

/** 從世界編輯器去 AI 工坊（v0.1.9 E4）：編輯器裡有沒存的一筆先問（ed.guard）；答「丟掉」就真的還原。起草的稿不用問，一直存著。cat 是要開的那一類，沒給就停在上次看的地方。 */
export function useToWorkshop(): (cat?: string) => void {
  const ed = useEditor()
  const router = useRouter()
  return (cat) => {
    ed.guard(() => {
      if (ed.unsaved) ed.discard()
      void router.push({ path: '/workshop', ...(cat ? { query: { cat } } : {}) })
    })
  }
}
