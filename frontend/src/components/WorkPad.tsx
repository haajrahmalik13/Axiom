import { useRef, useState, type PointerEvent } from "react";
import { Icon } from "./Icon";

const inks = ["Lavender", "Mint", "Peach"] as const;
type Ink = typeof inks[number];
type Stroke = { ink: Ink; points: string };

/** In-memory work on one question. The viewBox keeps ink aligned after rotation. */
export function WorkPad() {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [ink, setInk] = useState<Ink>("Lavender");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const drawing = useRef<number | null>(null);
  function point(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return [Math.round(800 * (e.clientX - rect.left) / rect.width), Math.round(360 * (e.clientY - rect.top) / rect.height)].join(",");
  }
  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || drawing.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = e.pointerId;
    const xy = point(e);
    setStrokes(prev => [...prev, {ink, points: xy + " " + xy}]);
  }
  function draw(e: PointerEvent<SVGSVGElement>) {
    if (drawing.current !== e.pointerId) return;
    const xy = point(e);
    setStrokes(prev => {
      const last = prev.at(-1);
      if (!last || last.points.endsWith(" " + xy)) return prev;
      return [...prev.slice(0, -1), {...last, points: last.points + " " + xy}];
    });
  }
  return <details className="workpad">
    <summary><Icon name="pencil"/>Work it out<Icon name="chevron"/></summary>
    <div className="pad-tools">
      <button aria-pressed={!typing} onClick={() => setTyping(false)}>Draw</button>
      <button aria-pressed={typing} onClick={() => setTyping(true)}>Type</button>
      {!typing && <>
        {inks.map(c => <button className="pad-color" key={c} data-ink={c} aria-label={c + " pen"} aria-pressed={ink === c} onClick={() => setInk(c)} />)}
        <button disabled={!strokes.length} aria-label="Undo stroke" title="Undo stroke" onClick={() => setStrokes(prev => prev.slice(0, -1))}><Icon name="undo"/></button>
      </>}
      <button disabled={typing ? !text : !strokes.length} onClick={() => typing ? setText("") : setStrokes([])}>Clear</button>
    </div>
    {typing ? <textarea aria-label="Scratch notes" rows={4} maxLength={4000} value={text} onChange={e => setText(e.target.value)} placeholder="Try your first step here…" />
      : <svg viewBox="0 0 800 360" preserveAspectRatio="none" aria-label="Drawing area" role="img"
          onPointerDown={start} onPointerMove={draw} onLostPointerCapture={e => { if (e.pointerId === drawing.current) drawing.current = null; }}>
        {strokes.map((s,i) => <polyline key={i} data-ink={s.ink} fill="none" stroke="var(--ink)" strokeWidth={2.7}
          strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={s.points}/>)}
      </svg>}
    <small>Private scratch space. Clears on the next turn or when you leave.</small>
  </details>;
}
