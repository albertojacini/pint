// The lab-wide frame: every question can render its variants in it, so a
// variant that doesn't opt out looks like a Pint page. A question may wrap it
// (or replace it) with its own shared frame.
import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A page of the app: its width (the `container`), padding, font and tokens. */
export function LabFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground" style={{ fontFamily: '"Noto Sans", sans-serif' }}>
      <main className="container pt-8 pb-16 md:pb-8">{children}</main>
    </div>
  )
}

export const PHONE = { width: 390, height: 844 }

/**
 * Renders its children in an iframe the size of a phone, so Tailwind's
 * breakpoints (media queries) see a phone-sized viewport even when the
 * Storybook window is wide. The page's stylesheets are copied in, and kept in
 * sync as Storybook adds new ones.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const [iframe, setIframe] = useState<HTMLIFrameElement | null>(null)
  const [body, setBody] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!iframe) return
    const doc = iframe.contentDocument!
    const copy = (node: Node) => {
      if (node instanceof HTMLStyleElement || (node instanceof HTMLLinkElement && node.rel === 'stylesheet')) {
        doc.head.appendChild(node.cloneNode(true))
      }
    }
    document.head.childNodes.forEach(copy)
    const observer = new MutationObserver((mutations) => mutations.forEach((m) => m.addedNodes.forEach(copy)))
    observer.observe(document.head, { childList: true })
    setBody(doc.body)
    return () => observer.disconnect()
  }, [iframe])

  return (
    <>
      <iframe
        ref={setIframe}
        title="phone"
        width={PHONE.width}
        height={PHONE.height}
        className="shrink-0 rounded-xl border bg-background shadow-sm"
      />
      {body && createPortal(children, body)}
    </>
  )
}

export type LabVariant = {
  /** The permanent letter ID: A, B, … */
  id: string
  name: string
  render: () => ReactNode
}

type CompareProps = {
  variants: LabVariant[]
  /** The question's shared frame. Defaults to the lab-wide one. */
  Frame?: ComponentType<{ children: ReactNode }>
}

function VariantLabel({ variant }: { variant: LabVariant }) {
  return (
    <div className="px-4 py-2 font-mono text-xs uppercase tracking-wide text-muted-foreground">
      {variant.id} · {variant.name}
    </div>
  )
}

/** `Compare · Desktop`: every variant at full page width, one below the other. */
export function CompareDesktop({ variants, Frame = LabFrame }: CompareProps) {
  return (
    <div className="divide-y-4 divide-muted">
      {variants.map((variant) => (
        <section key={variant.id}>
          <VariantLabel variant={variant} />
          <Frame>{variant.render()}</Frame>
        </section>
      ))}
    </div>
  )
}

/** `Compare · Phone`: every variant in a phone-sized viewport, side by side. */
export function ComparePhone({ variants, Frame = LabFrame }: CompareProps) {
  return (
    <div className="flex gap-6 overflow-x-auto p-6">
      {variants.map((variant) => (
        <section key={variant.id}>
          <VariantLabel variant={variant} />
          <PhoneFrame>
            <Frame>{variant.render()}</Frame>
          </PhoneFrame>
        </section>
      ))}
    </div>
  )
}
