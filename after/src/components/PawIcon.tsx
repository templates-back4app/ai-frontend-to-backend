export default function PawIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" width="1em" height="1em" fill="currentColor" aria-hidden="true">
      <ellipse cx="32" cy="43" rx="14" ry="11.5" />
      <ellipse cx="12.5" cy="29" rx="6" ry="7.5" transform="rotate(-20 12.5 29)" />
      <ellipse cx="24.5" cy="17" rx="6" ry="7.5" transform="rotate(-8 24.5 17)" />
      <ellipse cx="39.5" cy="17" rx="6" ry="7.5" transform="rotate(8 39.5 17)" />
      <ellipse cx="51.5" cy="29" rx="6" ry="7.5" transform="rotate(20 51.5 29)" />
    </svg>
  )
}
