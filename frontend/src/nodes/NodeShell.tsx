import type { PropsWithChildren } from 'react'

export function NodeShell(props: PropsWithChildren<{ title: string }>) {
  return (
    <div
      style={{
        padding: 12,
        borderRadius: 12,
        border: '1px solid rgba(255,255,255,0.12)',
        background: 'rgba(20, 20, 25, 0.9)',
        color: 'white',
        width: 280,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{props.title}</div>
      {props.children}
    </div>
  )
}

