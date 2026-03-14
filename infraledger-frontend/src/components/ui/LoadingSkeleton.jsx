export default function LoadingSkeleton({ className = 'h-6 w-full' }) {
  return <div className={`animate-pulse rounded bg-slate-700/40 ${className}`} />
}
