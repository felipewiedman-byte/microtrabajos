// Tablero táctico en vivo para los deportes que no son fútbol (baloncesto, hockey, NFL, tenis, béisbol, MMA).
// Marcador, reloj, equipos y jugada anunciada son datos reales; la posición de las fichas es ilustrativa.
const defs=`<defs>
<radialGradient id="mb" cx="35%" cy="30%"><stop offset="0" stop-color="#8fb8ff"/><stop offset=".55" stop-color="#2f6bf0"/><stop offset="1" stop-color="#1535a8"/></radialGradient>
<radialGradient id="mr" cx="35%" cy="30%"><stop offset="0" stop-color="#ffa0a0"/><stop offset=".55" stop-color="#ef3b3b"/><stop offset="1" stop-color="#a51616"/></radialGradient>
<radialGradient id="bl" cx="50%" cy="50%"><stop offset="0" stop-color="#ffd24a" stop-opacity=".95"/><stop offset="1" stop-color="#ffd24a" stop-opacity="0"/></radialGradient>
<linearGradient id="lt" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
<filter id="gl"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
const mk=(x,y,n,t,r=22)=>`<g class="pc"><ellipse cx="${x}" cy="${y+r+2}" rx="${r+4}" ry="${r*.5}" fill="#000" opacity=".4"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${t=='a'?'mb':'mr'})" stroke="#fff" stroke-width="3.2"/><text x="${x}" y="${y+r*.38}" text-anchor="middle" font-weight="800" font-size="${r}" fill="#fff">${n}</text></g>`;
const pth=(d,col,w=7,dash='',gl=1)=>`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" ${dash?`stroke-dasharray="${dash}"`:''} ${gl?'filter="url(#gl)"':''}/>`;
const tri=(x,y,a,col='#ffd24a')=>`<polygon transform="translate(${x} ${y}) rotate(${a})" points="0,0 -26,-14 -26,14" fill="${col}" filter="url(#gl)"/>`;
const ballg=(x,y)=>`<circle cx="${x}" cy="${y}" r="52" fill="url(#bl)"/>`;
const SP={
baloncesto:{acc:'#38bdf8',svg:()=>`<defs><pattern id="wood" width="60" height="800" patternUnits="userSpaceOnUse"><rect width="60" height="800" fill="#c98b4e"/><rect width="30" height="800" fill="#bd7f43"/><rect x="29" width="1.5" height="800" fill="#7a4a22" opacity=".35"/><rect x="59" width="1.5" height="800" fill="#7a4a22" opacity=".35"/></pattern></defs><rect x="0" y="0" width="1500" height="800" rx="14" fill="url(#wood)"/><rect width="1500" height="800" rx="14" fill="url(#lt)"/>
<g stroke="#fff" stroke-width="7" fill="none" opacity=".92"><rect x="40" y="40" width="1420" height="720" rx="6"/><line x1="750" y1="40" x2="750" y2="760"/><circle cx="750" cy="400" r="92"/></g>
<g fill="#2457d6" opacity=".55"><rect x="40" y="250" width="300" height="300"/><rect x="1160" y="250" width="300" height="300"/><circle cx="750" cy="400" r="88" fill="#e23b3b" opacity=".35"/></g>
<g stroke="#fff" stroke-width="7" fill="none" opacity=".92"><rect x="40" y="250" width="300" height="300"/><rect x="1160" y="250" width="300" height="300"/><path d="M340 308 A92 92 0 0 1 340 492"/><path d="M1160 308 A92 92 0 0 0 1160 492"/><path d="M40 90 L240 90 A340 340 0 0 1 240 710 L40 710"/><path d="M1460 90 L1260 90 A340 340 0 0 0 1260 710 L1460 710"/><circle cx="102" cy="400" r="16"/><circle cx="1398" cy="400" r="16"/><line x1="78" y1="365" x2="78" y2="435"/><line x1="1422" y1="365" x2="1422" y2="435"/></g>

<g filter="url(#gl)" fill="none" stroke-linecap="round"><path d="M980 520 C1010 420 1040 330 1085 262" stroke="#ffd24a" stroke-width="7" stroke-dasharray="4 16"/><path d="M1085 262 C1190 120 1360 250 1398 392" stroke="#ff9a3c" stroke-width="8"/><path d="M1000 640 C1080 700 1250 700 1330 610" stroke="#ffd24a" stroke-width="7" stroke-dasharray="4 16"/></g>
<polygon points="1074,284 1100,250 1108,290" fill="#ffd24a" filter="url(#gl)"/><polygon points="1316,632 1342,596 1356,640" fill="#ffd24a" filter="url(#gl)"/>
<g stroke="#ffd24a" stroke-width="10" filter="url(#gl)"><line x1="1235" y1="392" x2="1235" y2="470" stroke-linecap="round"/></g>
<circle cx="1085" cy="262" r="54" fill="url(#bl)"/>
<g class="pc"><ellipse cx="900" cy="338" rx="26" ry="11" fill="#000" opacity=".4"/><circle cx="900" cy="322" r="22" fill="url(#mr)" stroke="#fff" stroke-width="3"/><text x="900" y="330" text-anchor="middle" font-weight="800" font-size="22" fill="#fff">4</text></g>
<g class="pc"><ellipse cx="1060" cy="378" rx="26" ry="11" fill="#000" opacity=".4"/><circle cx="1060" cy="362" r="22" fill="url(#mr)" stroke="#fff" stroke-width="3"/><text x="1060" y="370" text-anchor="middle" font-weight="800" font-size="22" fill="#fff">7</text></g>
<g class="pc"><ellipse cx="1205" cy="318" rx="26" ry="11" fill="#000" opacity=".4"/><circle cx="1205" cy="302" r="22" fill="url(#mr)" stroke="#fff" stroke-width="3"/><text x="1205" y="310" text-anchor="middle" font-weight="800" font-size="22" fill="#fff">11</text></g>
<g class="pc"><ellipse cx="1130" cy="538" rx="26" ry="11" fill="#000" opacity=".4"/><circle cx="1130" cy="522" r="22" fill="url(#mr)" stroke="#fff" stroke-width="3"/><text x="1130" y="530" text-anchor="middle" font-weight="800" font-size="22" fill="#fff">9</text></g>
<g class="pc"><ellipse cx="1290" cy="470" rx="26" ry="11" fill="#000" opacity=".4"/><circle cx="1290" cy="454" r="22" fill="url(#mr)" stroke="#fff" stroke-width="3"/><text x="1290" y="462" text-anchor="middle" font-weight="800" font-size="22" fill="#fff">3</text></g>

<g class="pc"><ellipse cx="980" cy="538" rx="28" ry="12" fill="#000" opacity=".45"/><circle cx="980" cy="520" r="24" fill="url(#mb)" stroke="#fff" stroke-width="3.5"/><text x="980" y="529" text-anchor="middle" font-weight="800" font-size="24" fill="#fff">15</text></g>
<g class="pc"><ellipse cx="1085" cy="280" rx="28" ry="12" fill="#000" opacity=".45"/><circle cx="1085" cy="262" r="24" fill="url(#mb)" stroke="#fff" stroke-width="3.5"/><text x="1085" y="271" text-anchor="middle" font-weight="800" font-size="24" fill="#fff">27</text></g>
<g class="pc"><ellipse cx="1000" cy="658" rx="28" ry="12" fill="#000" opacity=".45"/><circle cx="1000" cy="640" r="24" fill="url(#mb)" stroke="#fff" stroke-width="3.5"/><text x="1000" y="649" text-anchor="middle" font-weight="800" font-size="24" fill="#fff">3</text></g>
<g class="pc"><ellipse cx="1330" cy="628" rx="28" ry="12" fill="#000" opacity=".45"/><circle cx="1330" cy="610" r="24" fill="url(#mb)" stroke="#fff" stroke-width="3.5"/><text x="1330" y="619" text-anchor="middle" font-weight="800" font-size="24" fill="#fff">8</text></g>

<g class="pc"><ellipse cx="1235" cy="548" rx="28" ry="12" fill="#000" opacity=".45"/><circle cx="1235" cy="530" r="24" fill="url(#mb)" stroke="#fff" stroke-width="3.5"/><text x="1235" y="539" text-anchor="middle" font-weight="800" font-size="24" fill="#fff">9</text></g>

<circle cx="1114" cy="250" r="17" fill="#ff8a1f" stroke="#fff" stroke-width="3"/><path d="M1097 250 H1131 M1114 233 V267" stroke="#5b2c06" stroke-width="2"/>
<circle cx="1398" cy="392" r="30" fill="none" stroke="#ff9a3c" stroke-width="4" opacity=".75"/><circle cx="1398" cy="392" r="48" fill="none" stroke="#ff9a3c" stroke-width="2" opacity=".35"/>
`},
hockey:{acc:'#38bdf8',ha:['NYR','NY Rangers','NHL · 24-9','radial-gradient(circle at 35% 30%,#5b93ff,#1e4fbf)'],hb:['BOS','Boston Bruins','NHL · 22-11','radial-gradient(circle at 35% 30%,#f5d44a,#a8841a)'],sc:[3,2],clk:'ALTA 6.º · 12:40',left:'Madison Square Garden · 18.006 espectadores',pill:['GOL · ALTA 6.º 12:40','Panarin — NY Rangers 3-2'],bug:['NYR','BOS','#1d4ed8','#b8860b'],
 svg:()=>`<defs><linearGradient id="ice" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4faff"/><stop offset=".5" stop-color="#d7e9f8"/><stop offset="1" stop-color="#bcd6ee"/></linearGradient></defs>
<rect x="0" y="0" width="1500" height="800" rx="190" fill="#3b4a63"/><rect x="14" y="14" width="1472" height="772" rx="178" fill="url(#ice)"/>
<g opacity=".25" stroke="#fff" stroke-width="2"><path d="M100 200 L700 260 M300 600 L900 540 M800 120 L1300 180 M200 450 L760 420 M900 650 L1400 600"/></g>
<rect x="14" y="14" width="1472" height="772" rx="178" fill="url(#lt)" opacity=".5"/>
<g fill="none"><rect x="1010" y="14" width="476" height="772" fill="#38bdf8" opacity=".10"/>
<line x1="750" y1="14" x2="750" y2="786" stroke="#d63a3a" stroke-width="16"/><circle cx="750" cy="400" r="92" stroke="#2b5fd6" stroke-width="7"/>
<line x1="500" y1="14" x2="500" y2="786" stroke="#2b5fd6" stroke-width="18"/><line x1="1000" y1="14" x2="1000" y2="786" stroke="#2b5fd6" stroke-width="18"/>
<line x1="150" y1="40" x2="150" y2="760" stroke="#d63a3a" stroke-width="5"/><line x1="1350" y1="40" x2="1350" y2="760" stroke="#d63a3a" stroke-width="5"/>
<path d="M150 340 A60 60 0 0 1 150 460" stroke="#2b5fd6" stroke-width="5" fill="#38bdf8" fill-opacity=".35"/><path d="M1350 340 A60 60 0 0 0 1350 460" stroke="#2b5fd6" stroke-width="5" fill="#38bdf8" fill-opacity=".35"/>
<g stroke="#d63a3a" stroke-width="5"><circle cx="270" cy="210" r="76"/><circle cx="270" cy="590" r="76"/><circle cx="1230" cy="210" r="76"/><circle cx="1230" cy="590" r="76"/></g><g fill="#d63a3a"><circle cx="270" cy="210" r="10"/><circle cx="270" cy="590" r="10"/><circle cx="1230" cy="210" r="10"/><circle cx="1230" cy="590" r="10"/></g>
<rect x="128" y="372" width="26" height="56" fill="#fff" stroke="#d63a3a" stroke-width="4"/><rect x="1346" y="372" width="26" height="56" fill="#fff" stroke="#d63a3a" stroke-width="4"/></g>
${pth('M780 560 C860 520 930 440 1010 340','#0a9bff',7,'4 16')}${pth('M1030 330 C1080 250 1130 220 1200 232','#0a9bff',7,'4 16')}${pth('M1210 244 C1290 260 1330 330 1352 400','#ff8a1f',8)}
${tri(1010,340,-50,'#0a9bff')}${tri(1204,232,10,'#0a9bff')}${ballg(1210,244)}
${mk(1090,520,'4','b')}${mk(1180,430,'27','b')}${mk(1290,300,'55','b')}${mk(1060,300,'8','b')}${mk(900,360,'44','b')}
${mk(780,560,'9','a',24)}${mk(1020,340,'17','a',24)}${mk(1210,244,'88','a',24)}${mk(900,620,'4','a',24)}${mk(1280,520,'93','a',24)}
<circle cx="1230" cy="256" r="11" fill="#111" stroke="#fff" stroke-width="2.5"/><circle cx="1352" cy="400" r="30" fill="none" stroke="#ff8a1f" stroke-width="4" opacity=".8"/><circle cx="1352" cy="400" r="48" fill="none" stroke="#ff8a1f" stroke-width="2" opacity=".4"/>`},
nfl:{acc:'#4ade80',ha:['DAL','Dallas','NFL · 9-4','radial-gradient(circle at 35% 30%,#5b93ff,#1e4fbf)'],hb:['PHI','Philadelphia','NFL · 10-3','radial-gradient(circle at 35% 30%,#3fcf8f,#14805a)'],sc:[14,10],clk:'2.º CUARTO · 6:05',left:'AT&T Stadium · 78.420 espectadores',pill:['PASE · 1.º Y 10','Prescott → Lamb — Dallas 14-10'],bug:['DAL','PHI','#1d4ed8','#0f9b7e'],
 svg:()=>`<defs><pattern id="tf" width="150" height="800" patternUnits="userSpaceOnUse"><rect width="75" height="800" fill="#1f8a45"/><rect x="75" width="75" height="800" fill="#1a7a3c"/></pattern></defs>
<rect width="1500" height="800" rx="10" fill="url(#tf)"/><rect width="1500" height="800" rx="10" fill="url(#lt)"/><rect x="0" width="120" height="800" fill="#1d4ed8" opacity=".85"/><rect x="1380" width="120" height="800" fill="#0f9b7e" opacity=".85"/>
<text x="60" y="420" transform="rotate(-90 60 420)" text-anchor="middle" font-weight="800" font-size="54" fill="#fff" opacity=".85" letter-spacing="10">DALLAS</text><text x="1440" y="420" transform="rotate(90 1440 420)" text-anchor="middle" font-weight="800" font-size="54" fill="#fff" opacity=".85" letter-spacing="10">PHILADELPHIA</text>
<g stroke="#fff" stroke-width="6" opacity=".9">${Array.from({length:17},(_,i)=>`<line x1="${120+i*82.5}" y1="0" x2="${120+i*82.5}" y2="800"/>`).join('')}</g>
<g stroke="#fff" stroke-width="5" opacity=".75">${Array.from({length:68},(_,i)=>`<line x1="${120+i*20.6}" y1="300" x2="${120+i*20.6}" y2="318"/><line x1="${120+i*20.6}" y1="482" x2="${120+i*20.6}" y2="500"/>`).join('')}</g>
<g font-weight="800" font-size="46" fill="#fff" opacity=".6" text-anchor="middle">${[1,2,3,4,5,4,3,2,1].map((n,i)=>`<text x="${285+i*165}" y="150">${n}0</text><text x="${285+i*165}" y="690" transform="rotate(180 ${285+i*165} 670)">${n}0</text>`).join('')}</g>
<rect x="880" y="0" width="14" height="800" fill="#2563eb" filter="url(#gl)"/><rect x="1130" y="0" width="14" height="800" fill="#ffd24a" filter="url(#gl)"/>
<rect x="894" y="0" width="600" height="800" fill="#4ade80" opacity=".07"/>
${[0,1,2,3,4].map(i=>`<rect x="${860}" y="${300+i*50}" width="24" height="30" rx="5" fill="#2f6bf0" stroke="#fff" stroke-width="3"/>`).join('')}
${[0,1,2,3].map(i=>mk(930,300+i*66,'','b',17)).join('')}${mk(1000,430,'','b',17)}${mk(1070,330,'','b',17)}${mk(1070,540,'','b',17)}
${pth('M800 160 L1010 160 C1130 160 1190 220 1250 300','#ffd24a',8)}${tri(1250,300,60)}
${pth('M800 650 L960 650 C1080 650 1150 560 1180 480','#ffd24a',8)}${tri(1180,480,-70)}
${pth('M850 280 L1040 420','#ffd24a',8,'4 16')}${tri(1040,420,35)}${pth('M770 440 C790 520 830 600 900 640','#ffd24a',7,'4 16')}
${ballg(1250,300)}<ellipse cx="1262" cy="296" rx="22" ry="14" fill="#8b4a1f" stroke="#fff" stroke-width="3"/>
${mk(760,400,'4','a',24)}${mk(760,470,'21','a',24)}${mk(800,160,'88','a',24)}${mk(800,650,'11','a',24)}${mk(850,280,'84','a',24)}`},
tenis:{acc:'#fbbf24',ha:['ALC','Carlos Alcaraz','ATP · #2','radial-gradient(circle at 35% 30%,#f5c542,#b27b00)'],hb:['SIN','Jannik Sinner','ATP · #1','radial-gradient(circle at 35% 30%,#ff8a4a,#c2410c)'],sc:['6-4','3-2'],clk:'SET 2 · JUEGO 6',left:'Pala Alpitour · 12.400 espectadores',pill:['BREAK POINT','Alcaraz — Sinner · 30-40'],bug:['ALC','SIN','#b27b00','#c2410c'],
 svg:()=>`<defs><linearGradient id="hc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a86f0"/><stop offset="1" stop-color="#2d62c8"/></linearGradient></defs>
<rect width="1500" height="800" rx="14" fill="#1f6b4a"/><rect width="1500" height="800" rx="14" fill="url(#lt)" opacity=".6"/>
<rect x="150" y="110" width="1200" height="580" fill="url(#hc)"/><rect x="150" y="110" width="1200" height="580" fill="url(#lt)" opacity=".5"/>
<g stroke="#fff" stroke-width="7" fill="none"><rect x="150" y="110" width="1200" height="580"/><rect x="150" y="205" width="1200" height="390"/><line x1="450" y1="205" x2="450" y2="595"/><line x1="1050" y1="205" x2="1050" y2="595"/><line x1="450" y1="400" x2="1050" y2="400"/></g>
<rect x="1050" y="205" width="300" height="195" fill="#fbbf24" opacity=".16"/>
<line x1="750" y1="90" x2="750" y2="710" stroke="#0b1b3b" stroke-width="12" filter="url(#gl)"/><line x1="750" y1="90" x2="750" y2="710" stroke="#fff" stroke-width="3" stroke-dasharray="3 6"/>
${pth('M205 300 C500 330 800 360 1130 250','#ffd24a',7,'4 16')}${pth('M1130 250 C1000 330 700 470 520 600','#ffd24a',7,'4 16')}${pth('M520 600 C700 450 900 330 1110 470','#ffd24a',7,'4 16')}
<g fill="none" stroke="#fff" stroke-width="4"><circle cx="1130" cy="250" r="20"/><circle cx="1130" cy="250" r="34" opacity=".5"/><circle cx="520" cy="600" r="20"/><circle cx="520" cy="600" r="34" opacity=".5"/><circle cx="1110" cy="470" r="20"/><circle cx="1110" cy="470" r="34" opacity=".5"/></g>
${ballg(790,400)}<circle cx="790" cy="400" r="15" fill="#d8f34a" stroke="#fff" stroke-width="3"/>
${mk(185,300,'AL','a',30)}${mk(1320,470,'SI','b',30)}
<text x="1130" y="206" text-anchor="middle" font-weight="800" font-size="30" fill="#fff" filter="url(#gl)">ACE</text>`},
beisbol:{acc:'#fb923c',ha:['NYY','New York Yankees','MLB · 78-52','radial-gradient(circle at 35% 30%,#4a6bb0,#1f3a6e)'],hb:['BOS','Boston Red Sox','MLB · 70-60','radial-gradient(circle at 35% 30%,#f06a5a,#b3261e)'],sc:[3,2],clk:'ALTA 6.ª',left:'Yankee Stadium · 41.200 espectadores',pill:['HIT SENCILLO · ALTA 6.ª','Judge — Yankees 3-2'],bug:['NYY','BOS','#1f3a6e','#b3261e'],
 svg:()=>`<defs><pattern id="gr" width="1500" height="100" patternUnits="userSpaceOnUse"><rect width="1500" height="50" fill="#2a8f48"/><rect y="50" width="1500" height="50" fill="#237f3e"/></pattern></defs>
<rect width="1500" height="800" rx="12" fill="#14502a"/><path d="M750 760 L60 70 A980 980 0 0 1 1440 70 Z" fill="url(#gr)"/><path d="M750 760 L60 70 A980 980 0 0 1 1440 70 Z" fill="url(#lt)" opacity=".5"/>
<path d="M60 70 A980 980 0 0 1 1440 70" fill="none" stroke="#0e3a1d" stroke-width="22"/><path d="M750 760 L60 70 M750 760 L1440 70" stroke="#fff" stroke-width="7" fill="none" opacity=".85"/>
<path d="M750 770 L1010 510 L750 250 L490 510 Z" fill="#b98a4f"/><path d="M750 770 L1010 510 L750 250 L490 510 Z" fill="url(#lt)" opacity=".35"/><path d="M750 690 L930 510 L750 330 L570 510 Z" fill="#2a8f48"/><circle cx="750" cy="520" r="30" fill="#c79a5e"/><rect x="738" y="515" width="24" height="10" fill="#fff"/>
<g fill="#fff" stroke="#999" stroke-width="3"><rect x="990" y="490" width="34" height="34" transform="rotate(45 1007 507)"/><rect x="733" y="233" width="34" height="34" transform="rotate(45 750 250)"/><rect x="476" y="490" width="34" height="34" transform="rotate(45 493 507)"/><polygon points="750,742 772,758 762,780 738,780 728,758"/></g>
${pth('M750 520 L750 735','#ffd24a',7,'4 14')}${pth('M770 738 C1000 560 1180 330 1230 200','#ff8a1f',8)}${tri(1004,512,-40)}
<circle cx="1230" cy="200" r="30" fill="none" stroke="#ffd24a" stroke-width="4"/><circle cx="1230" cy="200" r="50" fill="none" stroke="#ffd24a" stroke-width="2" opacity=".5"/>${ballg(1040,430)}<circle cx="1040" cy="430" r="14" fill="#fff" stroke="#c0392b" stroke-width="3"/>
${mk(750,520,'P','b',24)}${mk(1005,505,'3','b',22)}${mk(750,255,'2','b',22)}${mk(495,505,'6','b',22)}${mk(1130,300,'8','b',22)}${mk(750,120,'9','b',22)}${mk(370,300,'7','b',22)}${mk(880,420,'4','b',22)}${mk(620,420,'5','b',22)}
${mk(750,785,'22','a',24)}${mk(1015,515,'11','a',22)}`},
mma:{acc:'#f87171',ha:['POI','Dustin Poirier','UFC · 30-9','radial-gradient(circle at 35% 30%,#f06a5a,#b3261e)'],hb:['GAE','Justin Gaethje','UFC · 25-5','radial-gradient(circle at 35% 30%,#5b93ff,#1e4fbf)'],sc:['R2',''],clk:'ASALTO 2 · 3:12',left:'UFC Apex · 1.200 espectadores',pill:['GOLPE · ASALTO 2 3:12','Poirier conecta a la cabeza'],bug:['POI','GAE','#b3261e','#1d4ed8'],
 svg:()=>`<defs><radialGradient id="mat" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#555d70"/><stop offset="1" stop-color="#2a303d"/></radialGradient></defs>
<rect width="1500" height="800" fill="#0b0d14"/><polygon points="430,40 1070,40 1460,230 1460,570 1070,760 430,760 40,570 40,230" fill="#1a1f2b" stroke="#9aa4b8" stroke-width="16"/>
<polygon points="450,70 1050,70 1420,245 1420,555 1050,730 450,730 80,555 80,245" fill="url(#mat)"/><polygon points="450,70 1050,70 1420,245 1420,555 1050,730 450,730 80,555 80,245" fill="url(#lt)" opacity=".45"/>
<polygon points="450,70 1050,70 1420,245 1420,555 1050,730 450,730 80,555 80,245" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5"/>
<circle cx="750" cy="400" r="190" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="6"/><text x="750" y="425" text-anchor="middle" font-weight="800" font-size="84" fill="#fff" opacity=".16" letter-spacing="10">WORBITA</text>
<polygon points="450,70 560,70 450,130" fill="#b3261e" opacity=".8"/><polygon points="1050,730 940,730 1050,670" fill="#1d4ed8" opacity=".8"/>
<g stroke="#9aa4b8" stroke-width="3" opacity=".5">${Array.from({length:14},(_,i)=>`<line x1="${450+i*46}" y1="40" x2="${450+i*46}" y2="70"/>`).join('')}</g>
<radialGradient id="hit"><stop offset="0" stop-color="#ff5a5a" stop-opacity=".6"/><stop offset="1" stop-color="#ff5a5a" stop-opacity="0"/></radialGradient><circle cx="860" cy="360" r="120" fill="url(#hit)"/>
${pth('M650 420 L800 372','#ff5a5a',9)}${tri(806,370,-17,'#ff5a5a')}${pth('M900 470 C960 520 950 590 890 640','#fff',6,'4 14')}${tri(890,640,125,'#fff')}
<circle cx="860" cy="360" r="42" fill="none" stroke="#ffd24a" stroke-width="5"/><circle cx="860" cy="360" r="66" fill="none" stroke="#ffd24a" stroke-width="2.5" opacity=".5"/>
${mk(620,430,'POI','b',50).replace('font-size="50"','font-size="34"')}${mk(860,360,'GAE','a',50).replace('font-size="50"','font-size="34"')}`}
};

const CSS=`.rf-sb{position:relative;width:100%;aspect-ratio:1920/900;overflow:hidden;background:radial-gradient(1200px 700px at 50% 0,#17408f 0,#0a1d4a 55%,#061330 100%);color:#fff;font-family:Inter,system-ui,sans-serif;line-height:normal}
.rf-sb .st{position:absolute;left:0;top:0;width:1920px;height:900px;transform-origin:0 0}
.rf-sb *{box-sizing:border-box;margin:0}
.rf-sb .card{position:absolute;border-radius:26px;background:linear-gradient(180deg,rgba(18,44,104,.78),rgba(8,22,58,.86));border:1.5px solid rgba(88,142,255,.45);box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12)}
.rf-sb .hd{left:40px;top:28px;width:1840px;height:124px}
.rf-sb .bdg{position:absolute;top:22px;width:80px;height:80px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:28px;box-shadow:0 8px 20px rgba(0,0,0,.5),inset 0 -6px 12px rgba(0,0,0,.25);overflow:hidden}
.rf-sb .bdg img{width:78%;height:78%;object-fit:contain}
.rf-sb .tn{position:absolute;top:30px;max-width:640px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:800;font-size:44px;letter-spacing:.5px;text-transform:uppercase}
.rf-sb .ts{position:absolute;top:82px;font-size:23px;color:#9fb9ea;letter-spacing:1.5px;font-weight:500;white-space:nowrap}
.rf-sb .sc{position:absolute;top:6px;font-size:98px;font-weight:800;text-shadow:0 6px 24px rgba(0,0,0,.5);width:160px;text-align:center}
.rf-sb .clk{position:absolute;left:0;right:0;text-align:center;top:24px;font-weight:700;font-size:30px;letter-spacing:1px}
.rf-sb .live{position:absolute;left:50%;top:72px;transform:translateX(-50%);background:linear-gradient(#ff5252,#d92b2b);padding:6px 18px;border-radius:20px;font-weight:800;font-size:18px;box-shadow:0 0 22px #ff3b3b88;animation:sbl 1.6s ease-in-out infinite}
@keyframes sbl{50%{box-shadow:0 0 6px #ff3b3b55}}
.rf-sb .card{background:none;border:0;box-shadow:none;border-radius:0}.rf-sb .ct{left:40px;top:20px;width:1840px;height:640px;overflow:hidden}
.rf-sb .pill{position:absolute;background:rgba(5,12,32,.78);border:1px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
.rf-sb .plane{position:absolute;left:50%;top:92px;width:1500px;height:800px;margin-left:-750px;transform:perspective(1900px) rotateX(34deg) scale(.76);transform-origin:50% 0}
.rf-sb .plane svg{width:100%;height:100%;display:block;filter:drop-shadow(0 40px 40px rgba(0,0,0,.6))}
.rf-sb .bt{left:40px;top:680px;width:1840px;height:200px;border-top:1.5px solid rgba(255,255,255,.14)}
.rf-sb .lbl{position:absolute;font-size:21px;letter-spacing:2px;color:#9fb9ea;font-weight:700}
.rf-sb .pc{transform-box:fill-box;transform-origin:50% 88%;transform:scaleY(1.3);animation:sbb 3.2s ease-in-out infinite}
.rf-sb .pc:nth-of-type(2n){animation-delay:-1.1s}.rf-sb .pc:nth-of-type(3n){animation-delay:-2.1s;animation-duration:3.8s}
@keyframes sbb{0%,100%{transform:scaleY(1.3)}50%{transform:scaleY(1.3) translate(5px,-4px)}}
.rf-sb svg path[stroke-dasharray]{animation:sbd 1.1s linear infinite}
@keyframes sbd{to{stroke-dashoffset:-40}}
.rf-sb svg circle[fill="url(#bl)"]{transform-box:fill-box;transform-origin:center;animation:sbp 1.6s ease-in-out infinite}
@keyframes sbp{50%{transform:scale(1.35);opacity:.6}}
.rf-sb .pop{animation:sbpop .9s ease-out}
@keyframes sbpop{0%{transform:scale(1.25);filter:brightness(1.8)}100%{transform:none}}
@media(prefers-reduced-motion:reduce){.rf-sb *{animation:none!important}}`
const PLAY = { baloncesto: [[3, 'TRIPLE'], [2, 'CANASTA'], [1, 'TIRO LIBRE']], hockey: [[1, 'GOL']], nfl: [[6, 'TOUCHDOWN'], [3, 'GOL DE CAMPO'], [2, 'SEGURIDAD / 2 PTS'], [1, 'PUNTO EXTRA']], beisbol: [[1, 'CARRERA']], tenis: [[1, 'SET']], mma: [] }
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const abbr = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map(x => x[0]).join('') : (w[0] || '').slice(0, 3)).slice(0, 3).toUpperCase() }
const hue = n => { let h = 0; for (const c of String(n || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h }
const col = n => `hsl(${hue(n)} 62% 44%)`
const badge = (img, n) => img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ''
const up = x => String(x || '').toUpperCase()
export function mountBoard(host) {
  if (host._sb) return host._sb
  if (!document.getElementById('rf-sb-css')) { const s = document.createElement('style'); s.id = 'rf-sb-css'; s.textContent = CSS; document.head.append(s) }
  let d = null, hist = [], last = null, play = null, st
  const teamTxt = (svg, sp) => sp === 'nfl' ? svg.replace('>DALLAS<', '>' + esc(up(d.h).slice(0, 14)) + '<').replace('>PHILADELPHIA<', '>' + esc(up(d.a).slice(0, 14)) + '<') : sp === 'mma' ? svg.replace(/>POI</g, '>' + esc(abbr(d.h)) + '<').replace(/>GAE</g, '>' + esc(abbr(d.a)) + '<') : svg
  const fit = () => { if (st) st.style.transform = `scale(${host.clientWidth / 1920})` }
  const ro = new ResizeObserver(fit); ro.observe(host)
  const build = () => {
    const sp = SP[d.sp] ? d.sp : 'baloncesto', two = d.gh == null || d.ga == null
    host.innerHTML = `<div class="st"><div class="card ct"><div class="pill" style="left:24px;top:22px;padding:11px 18px;font-weight:700;font-size:22px;max-width:560px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:#ff5252">●</span>&nbsp; EN VIVO &nbsp;<span style="color:#9fb9ea;font-weight:500">${esc(d.venue || d.lg)}</span></div>
<div class="pill" style="left:50%;top:20px;transform:translateX(-50%);white-space:nowrap;height:62px;display:flex;overflow:hidden;font-weight:800;font-size:30px;align-items:center"><div style="background:${col(d.h)};padding:0 20px;height:100%;display:grid;place-items:center">${esc(abbr(d.h))}</div>${two ? '' : '<div style="padding:0 18px" data-s="h"></div>'}<div style="background:#fff;color:#0a1d4a;padding:0 20px;height:100%;display:grid;place-items:center;font-size:26px" data-k="clk2"></div>${two ? '' : '<div style="padding:0 18px" data-s="a"></div>'}<div style="background:${col(d.a)};padding:0 20px;height:100%;display:grid;place-items:center">${esc(abbr(d.a))}</div></div>
<div class="pill" data-k="pill" style="right:24px;top:20px;padding:12px 20px;border-left:5px solid #ffd24a;max-width:620px"><div data-k="pt" style="font-size:17px;letter-spacing:2px;color:#ffd24a;font-weight:800;white-space:nowrap"></div><div data-k="pd" style="font-size:25px;font-weight:700;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div></div>
<div class="plane"><svg viewBox="0 0 1500 800">${defs}${teamTxt(SP[sp].svg(), sp)}</svg></div></div>
<div class="card bt"><div class="lbl" style="left:28px;top:20px">VENTAJA EN VIVO · QUIÉN DOMINA</div><div class="lbl" data-k="who" style="right:28px;top:20px;color:#ffd24a"></div>
<svg style="position:absolute;left:28px;top:56px" width="1784" height="138" viewBox="0 0 1784 138"><defs><linearGradient id="sbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SP[sp].acc}" stop-opacity=".5"/><stop offset="1" stop-color="${SP[sp].acc}" stop-opacity="0"/></linearGradient></defs><line x1="0" y1="69" x2="1784" y2="69" stroke="#fff" stroke-opacity=".22" stroke-dasharray="6 8"/><path data-k="ar" fill="url(#sbar)"/><path data-k="ln" fill="none" stroke="${SP[sp].acc}" stroke-width="5" style="filter:drop-shadow(0 0 8px ${SP[sp].acc})"/><g data-k="mk"></g></svg></div></div>`
    st = host.firstChild; if (two) { host.style.aspectRatio = '1920/680'; st.style.height = '680px'; st.querySelector('.bt')?.remove() } else host.style.aspectRatio = ''; fit()
  }
  const set = (k, v) => host.querySelectorAll(`[data-k="${k}"]`).forEach(x => { if (x.textContent !== v) x.textContent = v })
  const chart = () => {
    const n = hist.length, mx = Math.max(10, ...hist.map(x => Math.abs(x)))
    const pts = hist.map((v, i) => [n === 1 ? 0 : i * 1784 / (n - 1), 69 - v / mx * 52])
    if (n === 1) pts.push([1784, pts[0][1]])
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
    host.querySelector('[data-k="ln"]')?.setAttribute('d', line); host.querySelector('[data-k="ar"]')?.setAttribute('d', n > 1 ? line + ' L1784 138 L0 138 Z' : '')
    const m = host.querySelector('[data-k="mk"]'); if (m) m.innerHTML = hist.map((v, i) => i && v !== hist[i - 1] ? `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="10" fill="#ffd24a" stroke="#fff" stroke-width="2.5"/>` : '').join('')
  }
  const update = nd => {
    const re = !d || d.h !== nd.h || d.a !== nd.a || d.sp !== nd.sp || (d.gh == null) !== (nd.gh == null)
    const prev = d; d = nd; if (re) { build(); hist = []; last = null }
    if (nd.gh != null && nd.ga != null) {
      if (last && (nd.gh !== last[0] || nd.ga !== last[1])) {
        const side = nd.gh > last[0] ? 'h' : nd.ga > last[1] ? 'a' : null
        if (side) { const dl = side === 'h' ? nd.gh - last[0] : nd.ga - last[1], nm = side === 'h' ? nd.h : nd.a, lab = (PLAY[nd.sp] || []).find(x => x[0] === dl)?.[1] || 'PUNTOS +' + dl; play = [lab + ' · ' + nm.toUpperCase(), nd.h + ' ' + nd.gh + '-' + nd.ga + ' ' + nd.a + (nd.info ? ' · ' + nd.info : '')]; host.querySelectorAll('[data-s]').forEach(x => { x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop') }) }
      }
      if (!last || nd.gh !== last[0] || nd.ga !== last[1] || !hist.length) { hist.push(nd.gh - nd.ga); if (hist.length > 80) hist.shift() }
      last = [nd.gh, nd.ga]
      set('who', nd.gh === nd.ga ? 'IGUALADOS' : (nd.gh > nd.ga ? nd.h : nd.a).toUpperCase() + ' ▲ AHORA')
      host.querySelectorAll('[data-s="h"]').forEach(x => { x.textContent = nd.gh }); host.querySelectorAll('[data-s="a"]').forEach(x => { x.textContent = nd.ga })
      chart()
    } else set('who', '')
    const lab = nd.st === 'HT' ? 'ENTRETIEMPO' : (nd.info || 'EN VIVO')
    set('clk', lab); set('clk2', lab.length > 14 ? lab.slice(0, 14) : lab)
    set('pt', play ? play[0] : 'EN JUEGO'); set('pd', play ? play[1] : nd.h + ' vs ' + nd.a)
    void prev
  }
  host._sb = update; return update
}
