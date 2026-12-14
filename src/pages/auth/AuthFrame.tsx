import type { ReactNode } from 'react'
import { ConfigNotice } from '@/components/ConfigNotice'
import { Pattern, SealArt } from '@/components/Art'

export function AuthFrame({ title, description, children, footer }: {
  title: string; description?: string; children: ReactNode; footer?: ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-8rem)] max-w-md flex-col justify-center px-4 py-10">
      <div className="animate-slide-up overflow-hidden rounded-xl border border-line bg-white shadow-soft">
        <div className="relative flex h-24 items-center justify-center bg-navy">
          <Pattern color="#93C5FD" opacity={0.14} />
          <SealArt className="relative size-16" />
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="text-xl font-bold text-navy">{title}</h1>
          {description && <p className="mt-2 text-sm text-muted">{description}</p>}
          <div className="mt-6"><ConfigNotice /></div>
          <div className="mt-2">{children}</div>
        </div>
      </div>
      {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </div>
  )
}
