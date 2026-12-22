import { cn } from '@/lib/utils'

type AsElement = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div'

// Every title of the site, one size per level: 28px the page's name (22px on a
// phone), 18px a section, 14px what is inside it, 12px a detail.
interface TypographyProps {
  children: React.ReactNode
  className?: string
  as?: AsElement
}

export function PageTitle({ children, className, as: Tag = 'h1' }: TypographyProps) {
  return <Tag className={cn('text-[22px] font-semibold leading-[30px] tracking-[-0.02em] sm:text-[28px] sm:leading-9', className)}>{children}</Tag>
}

export function SectionL1Title({ children, className, as: Tag = 'h2' }: TypographyProps) {
  return <Tag className={cn('text-lg font-semibold leading-7 tracking-[-0.01em]', className)}>{children}</Tag>
}

export function SectionL2Title({ children, className, as: Tag = 'h3' }: TypographyProps) {
  return (
    <Tag className={cn('text-sm font-semibold leading-6 mb-2', className)}>
      {children}
    </Tag>
  )
}

export function SectionL3Title({ children, className, as: Tag = 'h4' }: TypographyProps) {
  return (
    <Tag
      className={cn(
        'text-xs text-muted-foreground mb-1',
        className
      )}
    >
      {children}
    </Tag>
  )
}

export function Lead({ children, className, as: Tag = 'p' }: TypographyProps) {
  return <Tag className={cn('text-sm leading-6 text-muted-foreground', className)}>{children}</Tag>
}

export function Muted({ children, className, as: Tag = 'p' }: TypographyProps) {
  return <Tag className={cn('text-sm text-muted-foreground', className)}>{children}</Tag>
}
