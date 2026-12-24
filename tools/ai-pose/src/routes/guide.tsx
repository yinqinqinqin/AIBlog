import { createFileRoute, redirect } from '@tanstack/react-router'

// Keep old bookmarks working without exposing the retired guide page.
export const Route = createFileRoute('/guide')({
  beforeLoad: () => { throw redirect({ to: '/', replace: true }) },
})
