import { useRef, useState } from "react";
import { practiceSets, remix } from "../lib/quickPractice";
import type { Quiz } from "../lib/studyAI";
import { Icon, type IconName } from "./Icon";
import { Axi } from "./Axi";

const symbols: Record<string, IconName> = {
  "Quadratics": "horizon", "Poetry & imagery": "book", "Logic & binary": "code",
  "Electric circuits": "sparkle", "Cell biology": "flask", "French in context": "atlas", "Evaluating evidence": "search",
};

export function PracticeStart({ set, onSelect, onStart }: {
  set?: Quiz; onSelect: (name: string) => void; onStart: (quiz: Quiz, together: boolean) => void;
}) {
  const topics = useRef<HTMLDialogElement>(null);
  function start(together: boolean) {
    if (set) onStart({ ...set, questions: remix(set.questions) }, together);
  }
  return <section className="quick-start" aria-label="Quick practice">
    <StudyDesk />
    <div className="quick-copy">
      <span className="quick-label"><Icon name="timer" size={16}/>3-minute practice</span>
      <h2>{set?.title ?? "Pick a practice set"}</h2>
      <p>{set?.note ?? "Choose a topic to try on your own or with a friend."}</p>
    </div>
    <div className="quick-actions">
      {set && <>
        <button className="btn btn-primary" onClick={() => start(false)}><Icon name="play" size={16}/>Start 3 questions</button>
        <button className="btn pair-btn" onClick={() => start(true)} title="Take turns answering on one device"><Icon name="pair" size={18}/>Play together</button>
      </>}
      <button className={set ? "text-btn topic-btn" : "btn btn-primary"} onClick={() => topics.current?.showModal()}>
        {set ? "Change topic" : "Choose topic"}<Icon name="chevron" size={16}/>
      </button>
    </div>
    <dialog className="study-pop practice-topics" ref={topics} aria-label="Practice topic">
      <div className="study-pop-title">
        <h2>Choose a topic</h2>
        <button className="icon-btn" aria-label="Close topics" onClick={() => topics.current?.close()}><Icon name="x" size={19}/></button>
      </div>
      <p>Three questions each. Try them solo or pass one device between two players.</p>
      {practiceSets.map(option => <button key={option.title} className="study-pop-row" aria-pressed={set?.title === option.title}
        onClick={() => { onSelect(option.title); topics.current?.close(); }}>
        <Icon name={symbols[option.title] ?? "book"} size={21}/>
        <span><b>{option.title}</b><small>{option.note}</small></span>
        <Icon name={set?.title === option.title ? "check" : "chevronRight"} size={18}/>
      </button>)}
    </dialog>
  </section>;
}

/** Axi's reading corner. All the art scales with the available space. */
function StudyDesk() {
  const [lit, setLit] = useState(true);
  return <div className="desk-art">
    <button className="desk-switch" aria-label="Study lamp" aria-pressed={lit}
      title="Study lamp" onClick={() => setLit(!lit)} />
    <svg aria-hidden="true" viewBox="0 0 340 236" fill="none">
      <defs>
        <linearGradient id="deskBeam" x1=".4" y1="0" x2=".7" y2="1">
          <stop stopColor="#fff1ad" stopOpacity=".77"/><stop offset="1" stopColor="#f6a769" stopOpacity=".06"/>
        </linearGradient>
        <linearGradient id="deskShade" x2=".24" y2="1"><stop stopColor="#ffda96"/><stop offset="1" stopColor="#ff9479"/></linearGradient>
        <linearGradient id="deskBook" x2=".8" y2=".2"><stop stopColor="#77d6bb"/><stop offset="1" stopColor="#c5fae3"/></linearGradient>
      </defs>
      <g stroke="#fce4ac" strokeLinecap="round">
        <path d="M20 74h14m-7-7v14M291 35h12m-6-6v12M146 19h10m-5-5v10" strokeWidth="2.4"/>
        <path d="M98 41h7m-3.5-3.5v7M313 119h8m-4-4v8"/>
        <path d="M42 133h6m-3-3v6M205 76h7m-3.5-3.5v7"/>
      </g>
      <path d="M45 197h273l-46 22H17z" fill="#211739" opacity=".6"/>
      <ellipse cx="178" cy="198" rx="133" ry="11" fill="#181033" opacity=".57"/>
      <g stroke="#c2b2ff" strokeWidth="8" strokeLinejoin="round">
        <path d="m255 190 38-95-54-54"/>
        <path d="m246 190 37-94-43-42" opacity=".55" strokeWidth="3"/>
      </g>
      <circle cx="290" cy="95" r="9" fill="#9680d4" stroke="#d9d0ff" strokeWidth="3"/>
      <path d="M222 195q1-16 34-16t34 16" fill="#b49af2"/><path d="M222 195h68" stroke="#8066bd" strokeWidth="6" strokeLinecap="round"/>
      <path opacity={lit ? 1 : 0} d="M243 95 187 52 42 191Q123 209 231 198Z" fill="url(#deskBeam)"/>
      <g transform="rotate(36 224 63)">
        <rect x="212" y="25" width="22" height="28" rx="8" fill="#ffa07d"/>
        <circle cx="223" cy="83" r="13" fill="#fff9bf"/>
        <path d="M186 82c2-63 71-63 74 0Z" fill="url(#deskShade)"/>
        <rect x="183" y="78" width="80" height="8" rx="4" fill="#ffe3a2"/>
      </g>
      <g transform="translate(31 158) rotate(-5)">
        <rect x="0" y="17" width="104" height="23" rx="7" fill="#856ad8"/>
        <path d="M103 22H14q-7 7 0 13h89" fill="#d6bcf1"/>
        <rect x="9" y="-2" width="105" height="21" rx="6" fill="#f5a18a"/>
        <path d="M113 2H24q-7 7 0 12h89" fill="#ffdfba"/>
        <path d="M32 7h57M24 29h52" stroke="#7d538b" opacity=".34" strokeWidth="2"/>
        <path d="M46 8h10v19l-5-5-5 5Z" fill="#77ddb5"/>
      </g>
      <g transform="translate(104 163)">
        <path d="M0 29 16 3l58 6L130 2l21 27-76 12Z" fill="#5aa89c" stroke="#5aa89c" strokeWidth="6" strokeLinejoin="round"/>
        <path d="M0 28 16 1Q41-1 74 9q25-11 57-8l19 27-76 11Z" fill="url(#deskBook)"/>
        <path d="M1 23 18-4q32-2 56 10 19-13 54-11l20 28q-37-1-74 11Q44 23 1 23Z" fill="#fff0c8"/>
        <path d="M74 6v27" stroke="#ebbe9c" strokeWidth="3"/>
        <path d="m21 5 39 4m-44 3 34 4m43-5 29-5m-26 11 35-6" stroke="#d2a08b" strokeWidth="2.6" strokeLinecap="round"/>
        <path d="m102 17 10-2 3 29-6-4-4 5z" fill="#eb867e"/>
      </g>
    </svg>
    <Axi mood="curious" size={90}/>
  </div>;
}
