/** Accessible SVG progress ring showing completed/total lessons. */
export function ProgressRing({ completed, total, size = 76 }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total === 0 ? 0 : completed / total;
  const offset = c * (1 - pct);

  return (
    <svg
      className="ring"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${completed} of ${total} lessons completed`}
    >
      <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle
        className="ring-fill"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        className="ring-label"
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        fontSize="0.95rem"
      >
        {Math.round(pct * 100)}%
      </text>
    </svg>
  );
}
