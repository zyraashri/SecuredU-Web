export default function Card({ title, subtitle, className = '', children }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card__head">
          <div>
            <h2 className="card__title">{title}</h2>
            {subtitle && <p className="card__sub">{subtitle}</p>}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}