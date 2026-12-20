import type { Mood } from "../lib/buddy";

/**
 * The landscape behind the greeting. Only the right side carries detail.
 * Pip floats over the whole app now, so the scene only takes on its mood.
 */
export function DayScene({ mood }: { mood: Mood }) {
  return (
    <div className="day-scene" data-mood={mood} aria-hidden="true">
      <svg viewBox="0 0 920 225" preserveAspectRatio="xMaxYMid slice">
        <defs>
          <linearGradient id="dusk" x2="0" y2="1">
            <stop stopColor="#353273"/><stop offset=".42" stopColor="#8765c7"/>
            <stop offset=".72" stopColor="#ffa9af"/><stop offset="1" stopColor="#efb696"/>
          </linearGradient>
          <linearGradient id="water" x2="0" y2="1">
            <stop stopColor="#b19cff"/><stop offset="1" stopColor="#55499f"/>
          </linearGradient>
          <radialGradient id="haze">
            <stop stopColor="#ffd6a1"/><stop offset=".5" stopColor="#ff9e94" stopOpacity=".58"/>
            <stop offset="1" stopColor="#ffaaa7" stopOpacity="0"/>
          </radialGradient>
          <path id="fir" d="M0 0 -6 17 -3 16 -10 29 -5 27 -14 44 -8 42 -17 60 -2 58 -2 66 2 66 2 58 17 60 8 42 14 44 5 27 10 29 3 16 6 17Z"/>
          <path id="glint" d="M0 -6Q0 0 5 0Q0 0 0 6Q0 0-5 0Q0 0 0-6" fill="#fff5cd"/>
        </defs>
        <path fill="url(#dusk)" d="M0 0H920V225H0Z" />
        <circle cx="632" cy="123" r="185" fill="url(#haze)" />
        <circle cx="632" cy="117" r="44" fill="#ffe7c4" />
        <g fill="#ffefdf">
          {Array.from({ length: 46 }, (_,i) => <circle key={i} cx={230+(i*127)%680} cy={7+(i*i*33)%76} r={i%4===1?1.1:.6} />)}
          <use href="#glint" x="411" y="42"/><use href="#glint" x="725" y="35"/><use href="#glint" x="543" y="70"/>
        </g>
        <path fill="#ffc5c7" opacity=".7" d="M491 89h120q-10-5-36-5c-5-7-29-10-45-2q-21 0-39 7M666 101h125q-14-9-54-6c-15-9-30-7-43 2Z" />
        <path fill="#a278bd" d="M340 163 446 116 458 118 515 84 566 122 588 118 632 148 696 114 729 130 832 66 920 111V215H340Z" />
        <path fill="#ffc4c1" d="M495 96 515 84 543 105 518 96 515 100 509 96 500 100ZM796 88 832 66 855 78 834 75 829 82 823 79Z"/>
        <path fill="#685aab" d="M255 171 387 76 424 102 451 95 506 136 525 130 600 166 695 141 773 97 826 123 920 66V225H255Z"/>
        <path fill="#4e478a" d="M375 125 526 165 583 174H707L849 102 920 126V225H315Z" />
        <path fill="url(#water)" d="M440 176H823V225H440Z"/>
        <path d="M593 178h91m-73 3h52m-32 4h53m-80 3h40m-17 4h37m-70 7h45m-21 6h66m-122-14h18" stroke="#ffccbc" strokeWidth="2" strokeLinecap="round"/>
        <path fill="#38336a" d="M140 160 387 126 466 164 560 173 597 184H380V225H140ZM920 83 833 140 737 164 701 184H920Z" />
        <g fill="#29264f">
          {Array.from({ length: 25 }, (_,i) => <use key={i} href="#fir" transform={`translate(${700+i*10} ${179-i*2.3}) scale(${.22+(i*7%11)/17}) translate(0 -60)`} />)}
        </g>
        <path fill="#211e41" d="M0 122 347 137 459 189 559 202 617 225H0ZM655 225 721 202 839 183 920 142V225Z" />
        <g fill="#211e41">
          <use href="#fir" transform="translate(875 70) scale(1.9)"/><use href="#fir" transform="translate(834 114) scale(1.3)"/>
          <use href="#fir" transform="translate(913 31) scale(2.6)"/><use href="#fir" transform="translate(415 85) scale(1.9)"/>
          <use href="#fir" transform="translate(471 128) scale(1.2)"/><use href="#fir" transform="translate(517 144) scale(1.1)"/>
        </g>
      </svg>
    </div>
  );
}
