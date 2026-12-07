// Camembert des séances faites, aux couleurs des séances, chaque part étiquetée sur place. Les
// pointillés marquent, à l'intérieur, où tomberaient des parts égales.
type Row = { id: string; name: string; color: string; count: number };

const CX = 170;
const CY = 120;
const R = 68;
const point = (turn: number, radius: number) => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return [CX + radius * Math.cos(a), CY + radius * Math.sin(a)];
};

// Deux lignes au plus de 15 caractères environ, coupées entre les mots.
const wrap = (name: string) => name.split(' ').reduce<string[]>((lines, word) => {
  const last = lines[lines.length - 1];
  if (last && `${last} ${word}`.length <= 15) lines[lines.length - 1] = `${last} ${word}`;
  else lines.push(word);
  return lines;
}, []);

const SplitPie = ({ rows, total }: { rows: Row[]; total: number }) => {
  let from = 0;
  const slices = rows.map(r => {
    const start = from;
    from += r.count / total;
    return { ...r, start, end: from };
  });
  const done = slices.filter(s => s.count > 0);
  const missing = slices.filter(s => s.count === 0);
  return (
    <>
      <svg viewBox="0 0 340 244" role="img" className="block w-full"
        aria-label={rows.map(r => `${r.name} : ${r.count}`).join(', ')}>
        {done.map(s => (
          s.count === total
            ? <circle key={s.id} cx={CX} cy={CY} r={R} fill={`hsl(${s.color})`} />
            : <path key={s.id} fill={`hsl(${s.color})`}
                d={`M${CX} ${CY} L${point(s.start, R)} A${R} ${R} 0 ${s.end - s.start > 0.5 ? 1 : 0} 1 ${point(s.end, R)} Z`} />
        ))}
        <g stroke="hsl(var(--foreground) / 0.8)" strokeWidth="1.25" strokeDasharray="3 3" fill="none">
          {rows.length > 1 && rows.map((r, i) => <path key={r.id} d={`M${CX} ${CY} L${point(i / rows.length, R)}`} />)}
        </g>
        {done.map(s => {
          const middle = (s.start + s.end) / 2;
          const [x, y] = point(middle, R + 12);
          const side = x - CX;
          const lines = wrap(s.name);
          // Au-dessus du camembert le texte monte, en dessous il descend.
          const shift = y < CY - R * 0.7 ? -lines.length * 12 : y > CY + R * 0.7 ? 6 : -(lines.length * 12) / 2 + 4;
          return (
            <text key={s.id} y={y + shift} textAnchor={Math.abs(side) < 20 ? 'middle' : side > 0 ? 'start' : 'end'} fontSize="12">
              {lines.map((line, i) => <tspan key={i} x={x} dy={i ? 12 : 0} fill="hsl(var(--foreground))">{line}</tspan>)}
              <tspan x={x} dy="13" fontWeight="700" fill={`hsl(${s.color})`}>{s.count} séance{s.count > 1 ? 's' : ''}</tspan>
            </text>
          );
        })}
      </svg>
      {missing.length > 0 && (
        <p className="text-[11px] text-muted-foreground">Aucune séance : {missing.map(s => s.name).join(', ')}</p>
      )}
    </>
  );
};

export default SplitPie;
