export function ContentSkeleton({ label, count = 3, variant = 'cards' }) {
  const items = Array.from({ length: count }, (_, index) => index)

  return (
    <div
      className={`content-skeleton content-skeleton--${variant}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <span className="visually-hidden">{label}</span>
      {items.map((item) => (
        <article className="content-skeleton__item" key={item} aria-hidden="true">
          <span className="content-skeleton__line content-skeleton__line--title" />
          <span className="content-skeleton__line content-skeleton__line--long" />
          <span className="content-skeleton__line content-skeleton__line--medium" />
          <span className="content-skeleton__line content-skeleton__line--short" />
        </article>
      ))}
    </div>
  )
}
