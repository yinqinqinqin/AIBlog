import type { LinkProps } from '@tanstack/react-router'
import {
  BookOpenIcon,
  IdCardIcon,
  KeyRoundIcon,
  PersonStandingIcon,
  Rotate3dIcon,
  ShirtIcon,
  SparklesIcon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  title: string
  to: NonNullable<LinkProps['to']>
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: '工作台',
    items: [
      { title: 'AI 角色合成台', to: '/studio', icon: SparklesIcon },
      { title: '多视图与旋转视频', to: '/turntable', icon: Rotate3dIcon },
    ],
  },
  {
    label: '参考',
    items: [
      { title: '原创角色卡', to: '/characters', icon: IdCardIcon },
      { title: '动作姿势库', to: '/poses', icon: PersonStandingIcon },
      { title: '服装穿搭库', to: '/costumes', icon: ShirtIcon },
      { title: '人像颜值库', to: '/portraits', icon: UserRoundIcon },
      { title: '提示词库', to: '/collection', icon: BookOpenIcon },
    ],
  },
  {
    label: '设置',
    items: [{ title: '浏览器配置', to: '/settings', icon: KeyRoundIcon }],
  },
]

const allItems = navGroups.flatMap((g) => g.items)

export function activeNavTo(pathname: string): string | undefined {
  let best: string | undefined
  for (const { to } of allItems) {
    const hit = to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)
    if (hit && (!best || to.length > best.length)) best = to
  }
  return best
}
