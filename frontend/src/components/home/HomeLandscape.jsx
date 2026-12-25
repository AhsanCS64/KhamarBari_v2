import panorama from '@/assets/farm-panorama.webp'
import './HomeLandscape.css'

// Wheel travel matches the distance covered by the tractor in one pass.
function Wheel({ x, radius }) {
  return <g transform={`translate(${x} ${687 - radius})`}>
    <circle r={radius} fill="#292e2a"/>
    <g className="farm-wheel" style={{ animationDuration: (2 * Math.PI * radius / 72) + 's' }}>
      <circle r={radius - 2} fill="none" stroke="#494b43" strokeWidth="4" strokeDasharray="5 4"/>
      <circle r={radius * .59} fill="#edac3c" stroke="#101f22" strokeWidth="2"/>
      <circle r={radius * .38} fill="#bd7024"/>
      <path stroke="#ffd774" strokeWidth="3" d="M-5 0H5M0-5V5"/>
    </g>
  </g>
}

function FeedTractor() {
  return <g className="farm-haul">
    <ellipse cx="120" cy="686" rx="122" ry="6" fill="#5a391d" opacity=".32"/>
    <path className="after-dark" d="M9 644L-135 675V688L11 653Z" fill="url(#headlight)"/>
    <g stroke="#25352e" strokeWidth="3" strokeLinejoin="round">
      <path fill="#414438" d="M32 652H218V663H32Z"/>
      <path fill="#b77626" d="M133 625Q139 606 160 609Q180 589 200 606Q228 602 233 623Z"/>
      <path fill="#ae4126" d="M121 617H244L236 655H137Z"/>
      <path fill="#db6034" d="M121 617H244V624H121Z"/>
      <path stroke="#f48b50" d="M145 626L151 651M172 626L175 651M200 626V651M228 626L225 651"/>
      <path fill="#96bec0" d="M49 636L58 599H98L103 644Z"/>
      <path fill="#234739" d="M53 602V596H102V602Z"/>
      <path d="M60 621V606M68 609L62 625" stroke="#fff8d4" opacity=".6"/>
      <path d="M89 643L84 626L79 619L76 614" stroke="#344237" strokeWidth="11"/>
      <path d="M79 624L69 632 59 628" fill="none" stroke="#35654e" strokeWidth="6"/>
      <path d="M34 634V611H30" fill="none" strokeWidth="5"/>
      <path fill="#357446" d="M10 657V637L20 630H63V652L85 650V665H18Z"/>
      <path d="M13 639H56" stroke="#efbd45"/>
      <path d="M18 644V654M24 644V654M30 644V654"/>
      <path d="M64 644Q91 620 116 648" stroke="#275539" strokeWidth="7" fill="none"/>
      <path d="M5 658H19V664H5Z" fill="#515044"/>
    </g>
    <rect x="9" y="643" width="6" height="10" rx="2" fill="#fff5b7"/>
    <Wheel x={32} radius={16}/><Wheel x={90} radius={26}/>
    <Wheel x={174} radius={15}/><Wheel x={206} radius={15}/>
  </g>
}

function MilkTanker() {
  return <g className="farm-haul farm-tanker">
    <ellipse cx="110" cy="686" rx="114" ry="6" fill="#5a391d" opacity=".32"/>
    <path className="after-dark" d="M9 651L-135 675V688L11 659Z" fill="url(#headlight)"/>
    <g stroke="#263b38" strokeWidth="3" strokeLinejoin="round">
      <path fill="#35464a" d="M10 657H217V670H10Z"/>
      <path fill="#b43825" d="M6 662V640L19 607H62V662Z"/>
      <path fill="#90bbc2" d="M12 639L22 613H53V639Z"/>
      <path fill="none" d="M26 612V638M39 645H49"/>
      <path fill="#f9d992" d="M5 652H17V660H5Z"/>
      <path fill="#827e6d" d="M117 609V602H141V609Z"/>
      <rect x="68" y="608" width="149" height="50" rx="23" fill="url(#tank-metal)"/>
      <path stroke="#506567" d="M93 609V657M192 609V657"/>
      <path fill="#1a6154" stroke="none" d="M143 617Q121 645 143 647Q165 645 143 617"/>
    </g>
    <Wheel x={35} radius={16}/><Wheel x={161} radius={15}/><Wheel x={194} radius={15}/>
  </g>
}

export default function HomeLandscape() {
  return <div className="farm-panorama" aria-hidden="true">
    <img src={panorama} width="1840" height="855" alt="" fetchpriority="high"/>
    <svg viewBox="0 0 1840 855" fill="none">
      <defs>
        {/* The foreground banana leaves sit in front of the service road. */}
        <clipPath id="farm-road">
          <path d="M0 540H1840V637L1798 591Q1742 633 1734 708H1723Q1615 615 1499 695L1520 715H104L193 667Q148 643 66 661L90 563L0 618Z"/>
        </clipPath>
        <linearGradient id="tank-metal" x2="0" y2="1">
          <stop stopColor="#96aaab"/><stop offset=".3" stopColor="#fff8dd"/>
          <stop offset=".68" stopColor="#b3c8c5"/><stop offset="1" stopColor="#536968"/>
        </linearGradient>
        <linearGradient id="headlight"><stop stopColor="#fff4ac" stopOpacity="0"/><stop offset="1" stopColor="#fff8b8"/></linearGradient>
        <radialGradient id="farm-glow">
          <stop stopColor="#ffef9b" stopOpacity=".85"/><stop offset="1" stopColor="#ffd470" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <g className="farm-sun">
        <circle r="135" fill="url(#farm-glow)"/>
        <circle r="60" fill="#fff6c7"/>
      </g>
      <g className="after-dark" fill="#fff7c8">
        <path d="M1040 72a54 54 0 1 0 70 67 49 49 0 0 1-70-67"/>
        {Array.from({ length: 58 }, (_, i) =>
          <circle key={i} cx={630 + (i * 467 + i * i * 19) % 1200}
            cy={12 + (i * 83 + i * i * 7) % 150} r={.85 + i % 4 * .4}/>)}
        {[684, 718, 802, 831, 852, 950, 970, 994, 1068, 1126, 1193, 1260, 1358, 1424, 1526, 1580, 1631, 1681, 1724].map(x => {
          const y = x < 1000 ? 472 : x < 1500 ? 519 - (x - 1068) * .06 : 511 - (x - 1500) * .11
          return <g key={x} transform={`translate(${x} ${y})`}>
            <ellipse rx="27" ry="35" fill="url(#farm-glow)"/>
            <rect width="9" height="4" rx="2" x="-5" y="-2"/>
          </g>
        })}
      </g>
      <g className="farm-clouds" fill="#fffcdf">
        <path d="M654 209Q700 202 739 202Q761 175 798 190Q835 150 884 192Q921 191 950 201L1017 209Z"/>
        <path d="M1290 103Q1320 96 1354 95Q1399 63 1434 80Q1494 9 1560 78Q1608 76 1627 90L1730 103Z"/>
      </g>
      <g className="farm-birds">
        {[[896,120],[942,93],[973,132],[862,144],[1016,105]].map(([x,y], i) =>
          <g key={x} transform={`translate(${x} ${y}) scale(${.65 + i % 3 * .2})`}>
            <path className="farm-wing" style={{ animationDelay: -i * .23 + 's' }} fill="#344d48"
              d="M-20-9Q-5-9 0-2Q8-14 21-11Q6-7 0 3Q-8-6-20-9"/>
          </g>)}
      </g>
      <g transform="translate(674 565)" stroke="#fbffe4">
        <ellipse className="pond-ripple" rx="57" ry="7" strokeWidth="2"/>
        <path className="pond-spray" strokeWidth="2.5" strokeLinecap="round"
          d="M0 0Q-14-42-34-1M-2 1Q-23-31-47 0M3 0Q13-33 39-1M1 1Q29-31 50 0M0 0Q5-49 19-1"/>
        <ellipse rx="19" ry="3" fill="#32655c"/>
      </g>
      <g clipPath="url(#farm-road)">
        <FeedTractor/>
        <MilkTanker/>
      </g>
    </svg>
  </div>
}
