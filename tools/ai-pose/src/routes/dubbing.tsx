import { createFileRoute, redirect } from '@tanstack/react-router'

// Existing bookmarks go straight to the dedicated workbench.
export const Route = createFileRoute('/dubbing')({
  beforeLoad: () => { throw redirect({ href: '/ai-voice/index.html', reloadDocument: true, replace: true }) },
})
