import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Moon, Pause, Play, Sun, Sunset } from 'lucide-react'
import './RiverLandscape.css'

const lighting = {
  daylight: { next: 'sunset', icon: Sunset },
  sunset: { next: 'night', icon: Moon },
  night: { next: 'daylight', icon: Sun },
}

function RiverScene({ light }) {
  const night = light === 'night'
  return (
    <svg viewBox="0 0 900 300" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <defs>
        <filter id="delta-twilight" colorInterpolationFilters="sRGB">
          <feColorMatrix values=".38 0 0 0 .01  0 .45 0 0 .04  0 .18 .48 0 .14  0 0 0 1 0" />
        </filter>
        <linearGradient id="delta-water" x2="0" y2="1">
          <stop stopColor="var(--river-top)" /><stop offset="1" stopColor="var(--river-bottom)" />
        </linearGradient>
        <linearGradient id="delta-rice" x2=".2" y2="1">
          <stop stopColor="#ffdf74" /><stop offset="1" stopColor="#8eb544" />
        </linearGradient>
        <g id="delta-palm">
          <path fill="#664833" d="M-7 1Q9-70-4-139Q16-96 6 1Z" />
          <path fill="#245b43" d="M0-128Q-48-138-64-94Q-67-142-14-136Q-55-149-72-130Q-45-171-1-139Q32-178 63-144Q40-150 8-133Q54-149 69-106Q33-135 0-128" />
          <path fill="#478244" d="M1-133Q-14-178-43-166Q-4-170 2-132Q24-190 46-173Q22-170 1-133M0-133Q-40-132-33-82L-21-110L-23-115L-17-114ZM0-133Q27-144 39-93L26-108L25-118L21-113Z" />
          <circle cy="-127" r="5" fill="#a38339" /><circle cx="8" cy="-130" r="4" fill="#d39f3c" />
        </g>
        <g id="delta-house">
          <path fill="#f6cd80" d="M0 0v-27l21-19 20 19V0Z" />
          <path fill="#cb7740" d="M41 0v-27h47V0Z" />
          <path fill="#a6432c" d="M-7-25l26-24h54l24 24H39L20-43 1-25Z" />
          <path fill="#e86538" d="M23-47h49l18 18H42Z" />
          <path fill="#473d31" d="M14 0v-21h13V0Z" />
          <path fill={night ? '#ffde79' : '#563e30'} d="M48-20h11v12H48ZM69-20h11v12H69Z" />
        </g>
        <g id="delta-grass">
          <path fill="#2b7646" d="M0 0Q-10-39-31-52Q-7-45 1-19Q-4-65 14-82Q4-50 6-15Q22-53 38-51Q21-37 11 0Z" />
          <path fill="none" stroke="#9fbe4e" strokeWidth="3" d="M4 0Q4-56-19-74" />
          <path stroke="#f2b645" strokeWidth="7" strokeLinecap="round" d="M-16-71l-7-13" />
        </g>
      </defs>

      {night ? <g fill="#fff4ce">
        {Array.from({ length: 35 }, (_, i) => <circle key={i} cx={210 + i * 137 % 690} cy={8 + (i * i * 7 + i * 31) % 99} r={.9 + i % 3 * .5} />)}
        <circle cx="540" cy="69" r="60" opacity=".09" />
        <path d="M550 31a39 39 0 1 0 28 59 38 38 0 0 1-28-59" />
      </g> : <g className="river-sun">
        <circle cx="540" cy="70" r="67" fill="#ffd371" opacity=".21" />
        <circle cx="540" cy="70" r="52" fill="#ffd371" opacity=".39" />
        <circle cx="540" cy="70" r="38" fill="var(--sun)" />
      </g>}
      <g className="river-clouds" fill="#fffcee" opacity={night ? .1 : .87}>
        <path d="M235 62q36-13 66-9 39-54 81-8 31-6 65 17ZM587 91q41-9 61-8 26-33 61-7 31-6 74 15ZM705 34q27-9 41-7 25-30 50-6 30-2 47 13Z" />
      </g>
      <path fill="none" stroke={night ? '#abc3d5' : '#355c50'} strokeWidth="3" strokeLinecap="round" d="M417 69q12-3 19 7 2-11 14-14m-63 23q9-2 14 5 2-8 11-10m28-35q8 0 12 5 2-7 10-9" />
      <g className="river-banks">
        <path fill="#9bc4a3" d="M0 134Q181 41 356 103T670 111Q792 69 900 93V180H0Z" />
        <path fill="#629869" d="M0 105Q138 163 341 122T644 126Q764 153 900 97V179H0Z" />
        <path fill="#38765a" d="M0 151Q286 104 492 146Q690 110 900 135V174H0Z" />
        <use href="#delta-palm" transform="translate(458 149) scale(.38)" />
        <use href="#delta-house" transform="translate(379 152) scale(.73)" />
        <use href="#delta-house" transform="translate(443 152) scale(.48)" />
        <path fill="url(#delta-rice)" d="M0 117Q250 155 568 149L900 137V193H0Z" />
      </g>
      <path fill="url(#delta-water)" d="M0 156H900V300H0Z" />
      <g fill="none" stroke="var(--reflection)" strokeLinecap="round" strokeWidth="3">
        <path d="M500 160h81m-63 6h43m-68 7h65m-43 9h69m-75 9h41m-65 11h84m-42 13h28m-61 14h63m-46 17h23" />
        <path opacity=".65" d="M368 175h68m-16 14h39m-80 12h23m301-28h65m-28 9h46m-35 38h71m-112 14h38m-148 33h87m-38 11h32" />
      </g>
      <g className="river-banks">
        <path fill="#386843" d="M899 156Q793 146 688 160Q742 128 900 108Z" />
        <use href="#delta-palm" transform="translate(814 161) scale(.83)" />
        <use href="#delta-palm" transform="translate(866 162) scale(-.59 .59)" />
        <path fill="url(#delta-rice)" d="M900 143Q815 139 686 164Q765 163 900 192Z" />
        <path fill="#5c923d" d="M900 155Q808 150 706 164Q808 155 900 166ZM900 174Q836 164 784 167L900 190Z" />
      </g>
      <ellipse cx="637" cy="217" rx="86" ry="5" fill="#133831" opacity=".28" />
      <g className="river-boat">
        <path stroke="#473937" strokeWidth="4" d="M646 201V76" />
        <path fill="#e66135" d="M641 84Q596 113 571 188Q604 177 641 186Z" />
        <path fill="#ff9550" d="M641 84Q616 129 616 182L641 186Z" />
        <path fill="#fff0c2" d="M652 99Q698 145 709 188L652 179Z" />
        <path fill="#e9bb77" d="M652 99Q669 142 668 181L652 179Z" />
        <path fill="#df472d" d="M646 76l-35-3 9 7-9 7 35-3Z" />
        <path fill="#493129" d="M549 185Q625 216 725 188L703 210Q649 222 575 211Z" />
        <path fill="none" stroke="#dc914d" strokeWidth="4" d="M561 194Q628 217 715 196" />
      </g>
      <g className="river-banks">
        <path fill="#96be4e" d="M0 158Q271 137 478 206Q298 211 136 300H0Z" />
        <path fill="#4a883f" d="M0 177Q267 146 446 201Q253 165 0 202ZM0 222Q197 172 392 200Q180 194 0 266Z" />
        <path fill="#205c41" d="M0 192Q318 174 542 300H0ZM900 187Q825 246 752 255T630 300H900Z" />
        {[716, 763, 816, 868, 899].map((x, i) => <use key={x} href="#delta-grass" transform={`translate(${x} ${296-i*14}) scale(${.65 + i*.12})`} />)}
        <path fill="#123e34" d="M900 228Q838 268 765 277T704 300H900Z" />
      </g>
    </svg>
  )
}

export default function RiverLandscape() {
  const { t } = useTranslation()
  const [light, setLight] = useState('daylight')
  const [paused, setPaused] = useState(false)
  const { next, icon: Light } = lighting[light]
  const Motion = paused ? Play : Pause
  const lightLabel = t('publicSite.' + next)
  const motionLabel = t(paused ? 'publicSite.resume' : 'publicSite.pause')
  return (
    <div className="river-scene" data-light={light} data-paused={paused}>
      <RiverScene light={light} />
      <div className="river-controls">
        <button type="button" onClick={() => setLight(next)} aria-label={lightLabel} title={lightLabel}><Light size={17} /></button>
        <button type="button" onClick={() => setPaused(!paused)} aria-label={motionLabel} title={motionLabel}><Motion size={13} fill="currentColor" /></button>
      </div>
    </div>
  )
}
