import { useCallback, useEffect, useRef, useState } from 'react'

export function usePolling(fetchFn, intervalMs = 30000, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const timerRef = useRef(null)

  const run = useCallback(async () => {
    try {
      setError(null)
      const result = await fetchFn()
      setData(result)
      setLastUpdated(new Date())
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [fetchFn])

  useEffect(() => {
    setLoading(true)
    run()
    timerRef.current = setInterval(run, intervalMs)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error, lastUpdated, refetch: run }
}
