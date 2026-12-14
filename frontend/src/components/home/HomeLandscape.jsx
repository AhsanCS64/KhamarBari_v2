// A continuous foreground lets the illustration run beneath the headline.
export default function HomeLandscape() {
  return <svg className="home-land" viewBox="0 0 1440 680" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <radialGradient id="moonGlow">
        <stop stopColor="#fff4bc" stopOpacity=".42"/>
        <stop offset="1" stopColor="#a1c6ff" stopOpacity="0"/>
      </radialGradient>
      <filter id="blueHour" colorInterpolationFilters="sRGB">
        <feColorMatrix values=".27 0 0 0 .01  0 .4 0 0 .04  0 .17 .39 0 .14  0 0 0 1 0"/>
      </filter>
      <linearGradient id="hillLight" x2="0" y2="1">
        <stop stopColor="#c5d56c"/><stop offset="1" stopColor="#659342"/>
      </linearGradient>
      <linearGradient id="pondLight" x2="0.3" y2="1">
        <stop stopColor="#e9eda7"/><stop offset=".5" stopColor="#92cbb4"/><stop offset="1" stopColor="#489a8f"/>
      </linearGradient>
      <g id="orchard">
        <path fill="#366849" d="M-7-26C-80-30-42-155-9-160Q22-166 40-86T-7-26"/>
        <path fill="#679547" d="M-7-26C-80-30-42-155-9-160Q14-100-7-26"/>
        <path stroke="#224b37" strokeWidth="5" fill="none" d="M0 0-6-107M-4-48l23-33M-5-65l-21-22"/>
      </g>
      <g id="banana" fill="#296345">
        <path d="M0 0Q-7-95-25-124Q-6-106 3-38Q9-111 45-152Q7-74 10 0"/>
        <path d="M0-47Q-30-175-90-116L-68-112 -73-99Q-40-111 0-47M5-40Q40-168 93-108L66-100 59-108 57-98Q24-89 5-40"/>
        <path fill="#76a643" d="M0-49Q-16-160-42-170Q-76-135-36-110L-33-131Q-12-91 0-49M5-36Q8-161 53-169Q83-150 42-111L43-135Q8-87 5-36"/>
      </g>
      <g id="dairy">
        <path d="M35 28Q61 11 119 22Q136 25 133 50L132 91H123L116 57 108 88H99L100 61Q65 72 52 60L48 89H39L36 57 23 47Z" fill="#fff7df"/>
        <path fill="#293f32" d="M47 23Q82 13 88 19Q72 32 83 45Q70 61 51 40ZM101 20Q139 16 133 52L119 48Q104 44 101 20M64 64Q83 40 98 62Z"/>
        <path fill="none" stroke="#293f32" strokeWidth="3" d="M126 26q13 0 14 38"/>
        <path fill="#293f32" d="M137 58q10 7 1 16ZM22 23Q3 8 0 23L16 31Q10 61 25 59L38 53 41 31Q65 22 51 17L37 22Z"/>
        <path d="M23 22 33 22 28 43 21 44Z" fill="#fff9e4"/>
        <ellipse cx="25" cy="53" rx="13" ry="7" fill="#ecad88"/>
        <circle cx="18" cy="34" r="2" fill="white"/><circle cx="34" cy="34" r="2" fill="white"/>
      </g>
      <g id="paddy" fill="#eed26e">
        <path d="M0 0Q0-33-20-60Q0-47 2-23Q6-65 25-75Q8-46 5 0M5-10Q25-51 41-41Q19-35 5-10"/>
        <path d="M3 0Q-3-90-30-92" fill="none" stroke="#f2c453" strokeWidth="3"/>
        {Array.from({ length: 6 }, (_,i) => <ellipse key={i} cx={-31+i*4} cy={-92+i*i} rx="3" ry="6"/>)}
      </g>
    </defs>
    <g className="home-night" fill="#fff6cc">
      {Array.from({ length: 58 }, (_, i) => <circle key={i} cx={650 + i * 137 % 790}
        cy={24 + i * i * 7 % 250} r={1 + i % 4 * .45} opacity={.42 + i % 5 * .13}/>)}
      {[[809,105], [962,57], [1255,175], [1368,70], [730,236]].map(([x,y]) =>
        <path key={x} transform={'translate(' + x + ' ' + y + ')'} d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10"/>)}
      <circle cx="1090" cy="133" r="150" fill="url(#moonGlow)"/>
      <path d="M1106 68A67 67 0 1 0 1156 150A58 58 0 0 1 1106 68Z"/>
    </g>
    <g className="home-sun">
      <circle cx="1090" cy="209" r="139" fill="#ffce67" opacity=".19"/>
      <circle cx="1090" cy="209" r="109" fill="#ffce67" opacity=".29"/>
      <circle cx="1090" cy="209" r="84" fill="#ffc454"/>
    </g>
    <g fill="#fffef2" opacity=".88" className="home-cloud">
      <path d="M681 181q31-20 70-15c19-46 78-68 112-14q50-13 65 17l74 12Z"/>
      <path d="M1173 109q35-9 48-8 42-62 95-13 47-10 69 21Z"/>
      <path d="M962 254q59-18 111-10 52-34 88-7 43-4 71 17Z"/>
    </g>
    <g className="home-ground">
    <path fill="none" stroke="#435836" strokeWidth="4" strokeLinecap="round" d="M905 110q16-3 23 10 6-17 22-20m-73 38q11 0 16 8 4-11 15-14m48 18q9 0 14 7 3-10 13-12"/>
    <path fill="#a9c7a0" d="M520 540Q655 348 796 345T1113 308Q1330 191 1440 212V680H520Z"/>
    <path fill="#85af83" d="M610 515Q764 269 1045 359T1440 270V603Z"/>
    <path fill="#64925d" d="M595 523Q892 414 1050 373T1440 305V611Z"/>
    <path fill="#f3ca63" d="M405 590Q820 407 1070 393T1440 344V680H405Z"/>
    <g fill="none" stroke="#cd9536" strokeWidth="6">
      {Array.from({length:8},(_,i)=><path key={i} d={`M${675+i*87} 500Q${894+i*55} 415 1290 366`}/>)}
    </g>
    <g>
      <use href="#orchard" transform="translate(843 415) scale(.57)"/>
      <use href="#orchard" transform="translate(901 405) scale(.85)"/>
      <use href="#orchard" transform="translate(953 403) scale(.62)"/>
      <use href="#orchard" transform="translate(1340 410) scale(1.4)"/>
      <use href="#orchard" transform="translate(1400 440) scale(1.1)"/>
      <g transform="translate(886 221)">
        <path d="M-22 163-6 8H6L25 163M-15 110 17 143M17 110-18 143M-11 76 13 99M11 76-13 99" fill="none" stroke="#4d6242" strokeWidth="5"/>
        <g className="home-rotor">
          {Array.from({length:10},(_,i)=><path key={i} transform={`rotate(${i*36})`} fill="#fdf6d6" stroke="#936342" strokeWidth="1.5" d="M-2-9-10-61 11-61 3-9Z"/>)}
          <circle r="10" fill="#b6512d"/>
        </g>
      </g>
      <path fill="#ad4e2c" d="M1080 314H1290V423H1080Z"/>
      <path fill="#e47a42" d="M993 322 1073 236 1155 322V421H993Z"/>
      <path fill="#823b2e" d="M1066 233H1225L1310 328H1151Z"/>
      <path fill="#ad5338" d="M1075 235H1225L1302 316H1148Z"/>
      {Array.from({length:8},(_,i)=><path key={i} transform={`translate(${i*19})`} stroke="#853f2c" strokeWidth="3" d="M1088 237l72 79"/>)}
      <path d="M975 336 1073 233 1168 332M997 328V423H1152V328" fill="none" stroke="#fff2cb" strokeWidth="10"/>
      <path fill="#503528" stroke="#ffedc6" strokeWidth="6" d="M1034 423V341H1113V423ZM1057 315V286H1088V315Z"/>
      <path d="M1035 343 1111 419M1111 343 1035 419M1074 343V422" stroke="#ffedc6" strokeWidth="5"/>
      {[1180,1237].map(x=><rect key={x} x={x} y="350" width="33" height="38" fill="#41382b" stroke="#efc690" strokeWidth="5"/>)}
      <use href="#banana" transform="translate(1324 437) scale(.93)"/>
      <use href="#banana" transform="translate(978 435) scale(.56)"/>
    </g>
    <path fill="url(#hillLight)" d="M0 567Q362 636 713 479T1440 454V680H0Z"/>
    <path fill="#f4d795" d="M1043 416Q786 474 1009 486T1279 603L1133 600Q1204 532 918 504T1091 416Z"/>
    <path fill="#579047" d="M0 540Q480 562 995 680H0Z"/>
    <path fill="#a6bc47" d="M0 562Q360 567 664 680H0Z"/>
    {Array.from({length:9},(_,i)=><path key={i} fill="#628b39" d={`M-10 ${565+i*10}Q120 ${572+i*10} ${630-i*80} 680H${560-i*80}Q110 ${574+i*10}-10 ${568+i*10}`}/>)}
    <path fill="url(#pondLight)" d="M322 680Q610 564 889 547T1440 550V680Z"/>
    <path fill="none" stroke="#fffad1" strokeLinecap="round" strokeWidth="4" opacity=".8" d="M654 610h74m62-23h105m-56 15h33m91-19h70m-124 41h137m-310 17h45m-196-8h62"/>
    <path fill="#437a39" d="M1440 453Q1329 467 1213 536T853 680H1440Z"/>
    <path fill="none" stroke="#785836" strokeWidth="8" d="M1140 466 1442 486M1140 489 1442 515"/>
    {[1150,1220,1290,1360,1430].map((x,i)=><rect key={x} x={x} y={450+i*5} width="13" height="68" rx="3" fill="#96623d"/>)}
    <ellipse cx="810" cy="528" rx="83" ry="10" fill="#527f35" opacity=".46"/>
    <use href="#dairy" transform="translate(748 444) scale(.92)"/>
    <use href="#dairy" transform="translate(737 470) scale(-.52 .52)"/>
    <path fill="#235e3c" d="M0 592Q189 588 411 680H0ZM1440 537Q1216 574 1033 680H1440Z"/>
    {Array.from({length:16},(_,i)=><use key={i} href="#paddy" transform={`translate(${i<7?i*48:1440-(i-7)*43} ${i<7?638+i*10:603+(i-7)*12}) scale(${.7+i%3*.2})`}/>)}
    <path fill="#143f30" d="M0 633Q175 632 317 680H0ZM1440 599Q1277 601 1150 680H1440Z"/>
    </g>
    <g className="home-night">
      <g fill="#ffe295" style={{ filter: 'drop-shadow(0 0 9px #ffc35e)' }}>
        {[1180,1237].map(x => <rect key={x} x={x+3} y="353" width="27" height="32"/>)}
        <path d="M1060 289h25v23h-25Z"/>
      </g>
      <path stroke="#664838" strokeWidth="3" d="M1196 353v32m57-32v32m-70-17h27m30 0h27m-194-79v23"/>
      <path stroke="#e6f5fc" opacity=".65" strokeLinecap="round" strokeWidth="4"
        d="M1058 547h61m-41 9h59m-99 10h67m-61 15h58m-92 14h49m-94 16h64"/>
    </g>
  </svg>
}
