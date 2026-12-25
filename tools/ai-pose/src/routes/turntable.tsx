import { readLocalComfyAddress } from '@/lib/localComfyConnection'
import { createFileRoute } from '@tanstack/react-router'
import { useStudio } from '@/store/studioStore'
import { H3Turntable } from '@/components/studio/H3Turntable'

function TurntablePage() {
  const { previewUrl, history, hydrated } = useStudio()
  if (!hydrated) return null
  return <H3Turntable history={history} image={previewUrl || undefined} address={readLocalComfyAddress() ?? 'http://127.0.0.1:8188'} />
}

export const Route = createFileRoute('/turntable')({ staticData: { title: '多视图与旋转视频' }, component: TurntablePage })
