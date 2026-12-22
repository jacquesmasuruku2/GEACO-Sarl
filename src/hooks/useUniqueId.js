import { useRef } from 'react'

let nextId = 0

export function useUniqueId() {
  const id = useRef(null)
  if (id.current === null) id.current = `geaco-id-${++nextId}`
  return id.current
}
