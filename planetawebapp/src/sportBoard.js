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


const CUT = { baloncesto: '<g filter="url(#gl)" fill="none" stroke-linecap="round">', hockey: 'M780 560', nfl: 'x="860" y="300"', tenis: 'M205 300', beisbol: 'M750 520 L750 735', mma: 'id="hit"' }
const court = sp => { const svg = SP[sp].svg(), m = CUT[sp], i = svg.indexOf(m); if (i < 0) return svg; return svg.slice(0, sp === 'baloncesto' ? i : svg.lastIndexOf('<', i)) }

const CSS=`.rf-sb{position:relative;width:100%;aspect-ratio:1500/800;overflow:hidden;background:#06122b;color:#fff;font-family:Inter,system-ui,sans-serif;line-height:normal;border-radius:6px}
.rf-sb .st{position:absolute;left:0;top:0;width:1500px;height:800px;transform-origin:0 0}
.rf-sb *{box-sizing:border-box;margin:0}
.rf-sb svg.fl,.rf-sb canvas{position:absolute;left:0;top:0;width:1500px;height:800px}
.rf-sb svg.fl.t3,.rf-sb canvas.fc.t3{transform:perspective(1600px) rotateX(42deg);transform-origin:50% 50%}
.rf-sb svg.fl.t3.sc,.rf-sb canvas.fc.t3.sc{transform:perspective(1600px) rotateX(42deg) scale(.86)}
.rf-sb .cr{position:absolute;left:0;top:0;width:1500px;height:430px;background:radial-gradient(circle at 12% 30%,#fff9 0 3px,#fff0 40px),radial-gradient(circle at 38% 22%,#fff9 0 3px,#fff0 40px),radial-gradient(circle at 64% 26%,#fff9 0 3px,#fff0 40px),radial-gradient(circle at 88% 22%,#fff9 0 3px,#fff0 40px),radial-gradient(circle,#ffd54acc 0 1.6px,#0000 2px) 0 0/17px 13px,radial-gradient(circle,#ff5d5db0 0 1.6px,#0000 2px) 6px 5px/23px 17px,radial-gradient(circle,#9db8e8a0 0 1.5px,#0000 2px) 11px 8px/19px 15px,linear-gradient(#040b1c,#183b80)}
.rf-sb .pill{position:absolute;background:rgba(5,12,32,.82);border:1px solid rgba(255,255,255,.14);border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.45)}
.rf-sb .evb{position:absolute;left:250px;right:250px;top:290px;padding:26px 0;background:radial-gradient(closest-side,rgba(0,0,0,.62),rgba(0,0,0,0));text-align:center;font-weight:800;font-size:92px;letter-spacing:3px;text-shadow:0 4px 0 #000c,0 8px 30px #000;-webkit-text-stroke:2px #0008;opacity:0;pointer-events:none;text-transform:uppercase}
.rf-sb .evb small{display:block;font-size:34px;letter-spacing:2px;margin-top:6px;font-weight:700}
.rf-sb .evb.on{animation:sbev 2.8s ease-out}
@keyframes sbev{0%{opacity:0;transform:scale(.7)}12%{opacity:1;transform:scale(1.08)}22%{transform:scale(1)}80%{opacity:1}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){.rf-sb .evb.on{animation:none;opacity:1}}`
const PLAY = { baloncesto: [[3, 'TRIPLE'], [2, 'CANASTA'], [1, 'TIRO LIBRE']], hockey: [[1, 'GOL']], nfl: [[6, 'TOUCHDOWN'], [7, 'TOUCHDOWN'], [8, 'TOUCHDOWN'], [3, 'GOL DE CAMPO'], [2, 'SEGURIDAD'], [1, 'PUNTO EXTRA']], beisbol: [[1, 'CARRERA']], tenis: [[1, 'SET']], mma: [] }
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const abbr = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map(x => x[0]).join('') : (w[0] || '').slice(0, 3)).slice(0, 3).toUpperCase() }
const R = Math.random, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const COL = ['#2f6bf0', '#ef3b3b'], COL2 = ['#8fb8ff', '#ffa0a0'], COL3 = ['#1535a8', '#a51616']
// ficha redonda (vista desde arriba)
const tok = (c, x, y, num, team, r = 22, hl = false) => {
  if (c.f3) { const w = c.f3.who(team); c.f3.q.push({ y, f: cb => disc3(cb, x, y, team, { num: w?.n ?? num, ph: w?.ph, ini: w?.ini, hl, rr: Math.max(20, Math.min(30, r * 1.1)) }) }); return }
  c.save(); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 3, y + r * .55, r * 1.05, r * .55, 0, 0, 7); c.fill()
  if (hl) { c.strokeStyle = '#ffd24a'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r + 8, 0, 7); c.stroke() }
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, COL2[team]); g.addColorStop(.55, COL[team]); g.addColorStop(1, COL3[team])
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke()
  if (num != null) { c.fillStyle = '#fff'; c.font = `800 ${Math.round(r * .95)}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(num), x, y + 1) }
  c.restore()
}
const BALL = { baloncesto: ['#ff8a1f', 12], hockey: ['#111', 9], nfl: ['#8b4a1f', 12], tenis: ['#d8f34a', 10], beisbol: ['#fff', 9], mma: ['#fff', 0] }
const ballDraw = (c, x, y, sp, z = 0) => {
  const [col, r] = BALL[sp]; if (!r) return
  if (c.f3) { c.f3.q.push({ y, f: cb => ball3(cb, x, y, sp, z, col) }); return }
  c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + 2, y + 10, r, r * .5, 0, 0, 7); c.fill()
  const g = c.createRadialGradient(x, y - z, 2, x, y - z, 38); g.addColorStop(0, 'rgba(255,210,74,.55)'); g.addColorStop(1, 'rgba(255,210,74,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y - z, 38, 0, 7); c.fill()
  c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath()
  if (sp === 'nfl') c.ellipse(x, y - z, r * 1.25, r * .8, .4, 0, 7); else c.arc(x, y - z, r, 0, 7)
  c.fill(); c.stroke(); c.restore()
}
const trailDraw = (c, tr) => { for (const t of tr) { c.save(); c.globalAlpha = Math.max(0, t.a); c.strokeStyle = '#ffd24a'; c.lineWidth = 5; c.setLineDash([4, 14]); c.lineCap = 'round'; c.beginPath(); c.moveTo(t.x0, t.y0); c.lineTo(t.x1, t.y1); c.stroke(); c.restore() } }
const NUMS = [[4, 15, 27, 3, 9], [7, 11, 44, 21, 2]]

// ---- vista 3D (hockey y baloncesto): el suelo se inclina con CSS y las figuras se proyectan con la MISMA matemática ----
const T3 = { A: 42 * Math.PI / 180, P: 1600, S: 1 }
const pj = (x, y, z = 0) => { const S = T3.S, dy = (y - 400) * S, k = 1 / (1 - dy * Math.sin(T3.A) / T3.P); return [750 + (x - 750) * S * k, 400 + dy * Math.cos(T3.A) * k - z * S * k, k * S] }
// ficha de jugador: foto real en círculo con aro del equipo, tallo y sombra sobre el hielo / la cancha
const IMG = new Map()
const photo = u => { if (!u) return null; let m = IMG.get(u); if (!m) { m = new Image(); m.referrerPolicy = 'no-referrer'; m.decoding = 'async'; m.src = u; IMG.set(u, m); if (IMG.size > 80) IMG.delete(IMG.keys().next().value) } return m.complete && m.naturalWidth ? m : null }
const initials = n => String(n || '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
const disc3 = (c, x, y, team, o = {}) => {
  const [sx, sy, k] = pj(x, y), r = (o.rr ?? (o.big ? 40 : 34)) * k, cy = sy - r - 10 * k, im = photo(o.ph)
  c.save(); c.lineCap = 'round'
  c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(sx + r * .12, sy, r * .95, r * .33, 0, 0, 7); c.fill()
  c.strokeStyle = COL[team]; c.lineWidth = 3 * k; c.beginPath(); c.ellipse(sx, sy, r * .7, r * .24, 0, 0, 7); c.stroke()
  if (o.hl) { c.strokeStyle = '#ffd24a'; c.lineWidth = 3.5 * k; c.beginPath(); c.ellipse(sx, sy, r * 1.05, r * .38, 0, 0, 7); c.stroke() }
  c.strokeStyle = COL[team]; c.lineWidth = 4 * k; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx, cy + r); c.stroke()
  c.fillStyle = '#fff'; c.beginPath(); c.arc(sx, cy, r + 4 * k, 0, 7); c.fill()
  c.save(); c.beginPath(); c.arc(sx, cy, r, 0, 7); c.clip()
  if (im) { const sc = Math.max(2 * r / im.naturalWidth, 2 * r / im.naturalHeight), w = im.naturalWidth * sc, h = im.naturalHeight * sc; c.fillStyle = '#d7dfec'; c.fillRect(sx - r, cy - r, 2 * r, 2 * r); c.drawImage(im, sx - w / 2, cy - r - (h - 2 * r) * .12, w, h) }
  else { const g = c.createLinearGradient(sx - r, cy - r, sx + r, cy + r); g.addColorStop(0, COL2[team]); g.addColorStop(1, COL3[team]); c.fillStyle = g; c.fillRect(sx - r, cy - r, 2 * r, 2 * r); c.fillStyle = '#fff'; c.font = `800 ${Math.round(r * .9)}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.ini || String(o.num ?? ''), sx, cy + 1) }
  c.restore()
  c.strokeStyle = COL[team]; c.lineWidth = 3.4 * k; c.beginPath(); c.arc(sx, cy, r + 1 * k, 0, 7); c.stroke()
  if (o.num != null && o.num !== '') { const t = String(o.num), bw = (9 + t.length * 8) * k, bh = 17 * k; c.fillStyle = COL3[team]; c.strokeStyle = '#fff'; c.lineWidth = 1.6 * k; c.beginPath(); c.roundRect(sx + r * .45, cy + r * .5, bw, bh, 4 * k); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = `800 ${Math.round(12 * k)}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, sx + r * .45 + bw / 2, cy + r * .5 + bh / 2 + 1) }
  c.restore()
}
const ball3 = (c, x, y, sp, z, col) => {
  const g0 = pj(x, y, 0), b0 = pj(x, y, z + 14), r = (sp === 'nfl' ? 15 : sp === 'tenis' ? 10 : 11) * b0[2]
  c.save(); c.fillStyle = 'rgba(0,0,0,.34)'; c.beginPath(); c.ellipse(g0[0], g0[1], r * 1.1, r * .45, 0, 0, 7); c.fill()
  const gl = c.createRadialGradient(b0[0], b0[1], 2, b0[0], b0[1], 40 * b0[2]); gl.addColorStop(0, 'rgba(255,210,74,.55)'); gl.addColorStop(1, 'rgba(255,210,74,0)'); c.fillStyle = gl; c.beginPath(); c.arc(b0[0], b0[1], 40 * b0[2], 0, 7); c.fill()
  c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); if (sp === 'nfl') c.ellipse(b0[0], b0[1], r * 1.3, r * .8, .4, 0, 7); else c.arc(b0[0], b0[1], r, 0, 7); c.fill(); c.stroke(); c.restore()
}
const poly3 = (c, pts, fill, stroke) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); if (fill) { c.fillStyle = fill; c.fill() } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke() } }

// ---- baloncesto y hockey: posesión, pases, desmarques y tiros; solo se anota cuando los datos reales dicen que hubo anotación ----
function teamSim(sp, api) {
  const hk = sp === 'hockey'
  const B = hk ? { x0: 170, x1: 1330, y0: 70, y1: 730, g: [[1350, 400], [150, 400]] } : { x0: 70, x1: 1430, y0: 70, y1: 730, g: [[1398, 400], [102, 400]] }
  const W = B.x1 - B.x0, H = B.y1 - B.y0, F = [[-.22, -.55], [-.16, .55], [-.02, 0], [.1, -.75], [.14, .75]]
  const P = [0, 1].map(t => Array.from({ length: 5 }, (_, i) => ({ x: t ? B.x1 - W * .3 : B.x0 + W * .3, y: B.y0 + H * (.15 + .17 * i), num: NUMS[t][i] })))
  const gk = hk ? [{ x: 175, y: 400 }, { x: 1325, y: 400 }] : null
  let poss = R() < .5 ? 0 : 1, hold = 2, passes = 0, need = 3, fl = null, trail = [], q = [], cool = 0, tt = 0, idle = false
  let mode = 'build', cut = null, nextCut = 2.5   // jugada en curso: build (pases), fast (contraataque), carry (conducción), long (tiro lejano), putback (rebote)
  const ball = { x: 750, y: 400 }
  const frac = t => { const f = clamp((ball.x - B.x0) / W, 0, 1); return t ? 1 - f : f }
  const goal = t => B.g[t]
  const targets = () => {
    for (const T of [0, 1]) {
      const D = 1 - T, line = .2 + .6 * frac(T)
      P[T].forEach((p, i) => {
        let tx, ty
        if (T === poss) {
          tx = T ? B.x1 - W * (line + F[i][0]) : B.x0 + W * (line + F[i][0]); ty = 400 + F[i][1] * H * .46 + Math.sin(tt * .9 + i * 1.7) * 26
          if (i === hold) { const run = mode === 'fast' || mode === 'carry' ? 150 : mode === 'putback' ? 10 : 70; tx = p.x + (T ? -1 : 1) * run; ty = lerp(p.y, 400 + (mode === 'carry' ? Math.sin(tt * 2.2) * 120 : 0), .12) }
          else if (cut && cut.T === T && cut.i === i && tt < cut.until) { tx = goal(T)[0] - (T ? -1 : 1) * 190; ty = cut.y }
        } else {
          const a = P[poss][i], og = goal(T ? 0 : 1)
          const own = T === 0 ? [B.x0 + 20, 400] : [B.x1 - 20, 400]
          void og; tx = a.x + (own[0] - a.x) * .24 + Math.sin(tt * 1.1 + i) * 12; ty = a.y + (own[1] - a.y) * .12 + Math.cos(tt * 1.3 + i) * 12
        }
        p.tx = clamp(tx, B.x0, B.x1); p.ty = clamp(ty, B.y0, B.y1)
      })
    }
  }
  const pass = () => {
    const opts = P[poss].map((p, i) => i).filter(i => i !== hold)
    const dir = poss ? -1 : 1, w = opts.map(i => 1 + Math.max(0, (P[poss][i].x - P[poss][hold].x) * dir) / 300)
    let r = R() * w.reduce((a, b) => a + b, 0), k = 0; for (; k < opts.length - 1; k++) { r -= w[k]; if (r <= 0) break }
    fl = { kind: 'pass', to: opts[k], k: 0, dur: .4 + R() * .25, from: { x: ball.x, y: ball.y } }; passes++
    if (R() < .1) { const tp = P[poss][opts[k]]; let bd = 1e9, bi = 0; P[1 - poss].forEach((d, di) => { const dd = Math.hypot(d.x - tp.x, d.y - tp.y); if (dd < bd) { bd = dd; bi = di } }); fl.steal = bi }   // balón robado
  }
  const shoot = () => { fl = { kind: 'shot', k: 0, dur: .55 + R() * .5, from: { x: ball.x, y: ball.y } } }
  const turnover = () => { poss = 1 - poss; hold = 2; let best = 0, bd = 1e9; P[poss].forEach((p, i) => { const d = Math.hypot(p.x - ball.x, p.y - ball.y); if (d < bd) { bd = d; best = i } }); hold = best; passes = 0; const m = R(); if (m < .4) { mode = 'fast'; need = 1 } else if (m < .55) { mode = 'carry'; need = 0 } else if (m < .67) { mode = 'long'; need = 0 } else { mode = 'build'; need = 2 + Math.floor(R() * 3) } }
  const resolveShot = () => {
    const g = goal(poss), sc = q.findIndex(s => s.team === poss)
    if (sc >= 0) { const s = q.splice(sc, 1)[0]; api.banner(s.label, s.team, true); cool = 1.9; ball.x = g[0]; ball.y = g[1]; trail.length = 0; fl = null; const nx = 1 - poss; poss = nx; hold = 2; passes = 0; need = 3; mode = 'build'; cut = null; return 'goal' }
    ball.x = g[0] - (poss ? -1 : 1) * 30; ball.y = g[1] + (R() - .5) * 80; fl = null
    if (R() < .5 || q.length) turnover(); else { let bd = 1e9; P[poss].forEach((p, i) => { const d = Math.hypot(p.x - ball.x, p.y - ball.y); if (d < bd) { bd = d; hold = i } }); passes = 0; if (R() < .6) { mode = 'putback'; need = 0 } else { mode = 'build'; need = 1 + Math.floor(R() * 2) } }   // rebote: el más cercano lo recoge
  }
  return {
    score(team, delta, label) { q.push({ team, label, delta }) },
    idle(v) { idle = v },
    step(dt) {
      tt += dt; for (const t of trail) t.a -= dt * 1.4; trail = trail.filter(t => t.a > 0)
      if (cool > 0) { cool -= dt; if (cool <= 0) { const o = P[poss]; ball.x = o[2].x; ball.y = o[2].y } }
      targets(); if (!cut && !idle && tt > nextCut) { const T = poss, i = [0, 1, 3, 4].filter(k => k !== hold)[Math.floor(R() * 3)]; cut = { T, i, until: tt + .9 + R() * .6, y: 400 + (R() - .5) * 340 }; nextCut = tt + 1.6 + R() * 2.2 } else if (cut && tt >= cut.until) cut = null
      const sp2 = idle ? .5 : mode === 'fast' ? 3.6 : 2.4
      for (const T of [0, 1]) for (const p of P[T]) { p.x += (p.tx - p.x) * Math.min(1, dt * sp2); p.y += (p.ty - p.y) * Math.min(1, dt * sp2) }
      if (gk) { gk[0].y = lerp(gk[0].y, clamp(ball.y, 340, 460), dt * 3); gk[1].y = lerp(gk[1].y, clamp(ball.y, 340, 460), dt * 3) }
      if (cool > 0) return
      if (fl) {
        fl.k += dt / fl.dur; const k = Math.min(1, fl.k)
        const tgt = fl.kind === 'pass' ? (fl.steal != null ? P[1 - poss][fl.steal] : P[poss][fl.to]) : { x: goal(poss)[0], y: goal(poss)[1] }
        const nx = lerp(fl.from.x, tgt.x, k), ny = lerp(fl.from.y, tgt.y, k)
        trail.push({ x0: ball.x, y0: ball.y, x1: nx, y1: ny, a: .8 }); ball.x = nx; ball.y = ny
        if (fl.k >= 1) { if (fl.kind === 'pass') { if (fl.steal != null) { fl = null; turnover(); mode = 'fast'; need = 1 } else { hold = fl.to; fl = null } } else resolveShot() }
      } else if (!idle) {
        const h = P[poss][hold]; ball.x = lerp(ball.x, h.x + (poss ? -14 : 14), .4); ball.y = lerp(ball.y, h.y, .4)
        fl = null; this.t = (this.t || 0) + dt
        const want = q.some(s => s.team === poss) ? Math.min(need, passes + 1) : need
        if (this.t > (mode === 'putback' ? .3 : mode === 'long' ? .45 : mode === 'carry' ? 1.15 : mode === 'fast' ? .55 : .75 + R() * .5)) { this.t = 0; if (q.length && !q.some(s => s.team === poss) && passes >= 1) { shoot(); fl.miss = true } else if (passes >= want) shoot(); else pass() }
      } else { const h = P[poss][hold]; ball.x = lerp(ball.x, h.x, .2); ball.y = lerp(ball.y, h.y, .2) }
    },
    draw3(c) {
      const X0 = hk ? 150 : 80, X1 = hk ? 1350 : 1420
      // pared del fondo (hockey: banda + vidrio) ; baloncesto: franja de pantalla LED
      if (hk) { poly3(c, [pj(X0, 64, 0), pj(X1, 64, 0), pj(X1, 64, 44), pj(X0, 64, 44)], '#1d3a73'); poly3(c, [pj(X0, 64, 44), pj(X1, 64, 44), pj(X1, 64, 50), pj(X0, 64, 50)], '#ffd24a'); poly3(c, [pj(X0, 64, 50), pj(X1, 64, 50), pj(X1, 64, 120), pj(X0, 64, 120)], 'rgba(190,225,255,.16)', 'rgba(255,255,255,.25)') }
      else poly3(c, [pj(X0, 30, 0), pj(X1, 30, 0), pj(X1, 30, 30), pj(X0, 30, 30)], '#122a5c')
      // porterías / aros del fondo
      B.g.forEach(g => { const d = g[0] > 750 ? 1 : -1
        if (hk) { const a = [pj(g[0], g[1] - 38, 0), pj(g[0] + d * 38, g[1] - 34, 0), pj(g[0] + d * 38, g[1] + 34, 0), pj(g[0], g[1] + 38, 0)]; poly3(c, a, 'rgba(120,170,230,.35)'); const top = [pj(g[0], g[1] - 38, 46), pj(g[0], g[1] + 38, 46)]; c.strokeStyle = '#d62b3a'; c.lineWidth = 4; c.beginPath(); c.moveTo(...pj(g[0], g[1] - 38, 0).slice(0, 2)); c.lineTo(...top[0].slice(0, 2)); c.lineTo(...top[1].slice(0, 2)); c.lineTo(...pj(g[0], g[1] + 38, 0).slice(0, 2)); c.stroke() }
        else { const gx = g[0] + d * 6; c.strokeStyle = '#8fa0b8'; c.lineWidth = 5; c.beginPath(); c.moveTo(...pj(gx + d * 40, g[1], 0).slice(0, 2)); c.lineTo(...pj(gx + d * 40, g[1], 150).slice(0, 2)); c.stroke(); poly3(c, [pj(gx + d * 20, g[1] - 44, 110), pj(gx + d * 20, g[1] + 44, 110), pj(gx + d * 20, g[1] + 44, 175), pj(gx + d * 20, g[1] - 44, 175)], 'rgba(255,255,255,.35)', '#fff'); const rg = pj(gx, g[1], 118); c.strokeStyle = '#ff7a2a'; c.lineWidth = 5; c.beginPath(); c.ellipse(rg[0], rg[1], 22 * rg[2], 9 * rg[2], 0, 0, 7); c.stroke() } })
      // estela del pase / tiro
      for (const t of trail) { const a = pj(t.x0, t.y0, 8), b = pj(t.x1, t.y1, 8); c.save(); c.globalAlpha = Math.max(0, t.a); c.strokeStyle = '#ffd24a'; c.lineWidth = 5 * a[2]; c.setLineDash([4, 14]); c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.restore() }
      // figuras de lejos a cerca
      const L = []
      for (const T of [0, 1]) P[T].forEach((p, i) => { const w = api.who?.(T, i, false) || {}; L.push({ y: p.y, f: () => disc3(c, p.x, p.y, T, { num: w.n ?? p.num, ph: w.ph, ini: w.ini, hl: T === poss && i === hold && !fl && !idle }) }) })
      if (gk) gk.forEach((g, i) => { const w = api.who?.(i, 0, true) || {}; L.push({ y: g.y, f: () => disc3(c, g.x, g.y, i, { num: w.n ?? 1, ph: w.ph, ini: w.ini, big: true }) }) })
      L.sort((a, b) => a.y - b.y).forEach(o => o.f())
      // balón / disco
      const z = fl ? Math.sin(Math.min(1, fl.k) * Math.PI) * (fl.kind === 'shot' ? 46 : 22) : 0, g0 = pj(ball.x, ball.y, 0), b0 = pj(ball.x, ball.y, z + (hk ? 3 : 20)), r = (hk ? 11 : 15) * b0[2]
      c.save(); c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(g0[0], g0[1], r * 1.1, r * .45, 0, 0, 7); c.fill()
      const gl = c.createRadialGradient(b0[0], b0[1], 2, b0[0], b0[1], 44 * b0[2]); gl.addColorStop(0, 'rgba(255,210,74,.55)'); gl.addColorStop(1, 'rgba(255,210,74,0)'); c.fillStyle = gl; c.beginPath(); c.arc(b0[0], b0[1], 44 * b0[2], 0, 7); c.fill()
      c.fillStyle = hk ? '#111' : '#ff8a1f'; c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); if (hk) c.ellipse(b0[0], b0[1], r, r * .45, 0, 0, 7); else c.arc(b0[0], b0[1], r, 0, 7); c.fill(); c.stroke()
      if (!hk) { c.strokeStyle = '#222'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(b0[0] - r, b0[1]); c.lineTo(b0[0] + r, b0[1]); c.moveTo(b0[0], b0[1] - r); c.lineTo(b0[0], b0[1] + r); c.stroke() }
      c.restore()
      // banda cercana con publicidad
      poly3(c, [pj(X0, 756, 0), pj(X1, 756, 0), pj(X1, 756, 34), pj(X0, 756, 34)], '#1d3a73'); poly3(c, [pj(X0, 756, 34), pj(X1, 756, 34), pj(X1, 756, 40), pj(X0, 756, 40)], '#ffd24a')
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 5; i++) { const q = pj(X0 + (X1 - X0) * (i + .5) / 5, 756, 17); c.font = `800 ${Math.round(18 * q[2])}px Inter,system-ui,sans-serif`; c.fillText('WORBITA', q[0], q[1]) }
    },
    draw(c) {
      if (api.t3) return this.draw3(c)
      trailDraw(c, trail)
      for (const T of [0, 1]) P[T].forEach((p, i) => tok(c, p.x, p.y, p.num, T, 22, T === poss && i === hold && !fl))
      if (gk) gk.forEach((g, i) => tok(c, g.x, g.y, 1, i, 18))
      ballDraw(c, ball.x, ball.y, sp, fl ? Math.sin(Math.min(1, fl.k) * Math.PI) * (fl.kind === 'shot' ? 38 : 20) : 0)
    }
  }
}

// ---- NFL: jugadas con línea de golpeo, pases, acarreos y placajes ----
function nflSim(api) {
  const X0 = 120, X1 = 1380, PY = 12.6
  let poss = R() < .5 ? 0 : 1, los = 400, phase = 0, t = 0, q = [], ball = { x: 700, y: 400 }, trail = [], idle = false, play = null, hold = null, td = false
  const dir = () => poss ? -1 : 1
  const mk = () => {
    const d = dir(), L = los, off = [], def = []
    for (let i = 0; i < 5; i++) off.push({ x: L - d * 22, y: 340 + i * 30, num: 60 + i, r: 'ol' })
    off.push({ x: L - d * 80, y: 400, num: 12, r: 'qb' }, { x: L - d * 120, y: 400, num: 22, r: 'rb' }, { x: L - d * 22, y: 250, num: 84, r: 'wr', ro: 0 }, { x: L - d * 22, y: 555, num: 11, r: 'wr', ro: 1 }, { x: L - d * 30, y: 300, num: 88, r: 'wr', ro: 2 }, { x: L - d * 22, y: 500, num: 85, r: 'te', ro: 3 })
    for (let i = 0; i < 4; i++) def.push({ x: L + d * 22, y: 345 + i * 36, num: 90 + i, r: 'dl' })
    for (let i = 0; i < 3; i++) def.push({ x: L + d * 85, y: 320 + i * 80, num: 50 + i, r: 'lb' })
    for (let i = 0; i < 4; i++) def.push({ x: L + d * 150, y: 210 + i * 125, num: 20 + i, r: 'db' })
    return { off, def }
  }
  let S = mk()
  const reset = () => { S = mk(); phase = 0; t = 0; play = null; hold = null; ball.x = S.off[5].x; ball.y = 400; trail.length = 0 }
  reset()
  const near = (arr, x, y) => arr.reduce((b, p) => Math.hypot(p.x - x, p.y - y) < Math.hypot(b.x - x, b.y - y) ? p : b, arr[0])
  const move = (p, tx, ty, v, dt) => { const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, v * dt); p.x += dx / d * s; p.y += dy / d * s }
  const next = (yds, over) => { if (over) { poss = 1 - poss; los = poss ? X1 - 25 * PY : X0 + 25 * PY } else los = clamp(los + dir() * yds * PY, X0 + 30, X1 - 30); reset() }
  return {
    score(team, delta, label) { q.push({ team, delta, label }) },
    idle(v) { idle = v },
    step(dt) {
      const d = dir(); t += dt; for (const k of trail) k.a -= dt * 1.4; trail = trail.filter(k => k.a > 0)
      if (idle) { S.off.concat(S.def).forEach(p => move(p, p.x + Math.sin(t + p.num) * 4, p.y + Math.cos(t + p.num) * 4, 8, dt)); return }
      const sc = q.findIndex(s => s.team === poss)
      if (phase === 0) { // antes del snap: se alinean
        S.def.forEach(p => { p.y += Math.sin(t * 2 + p.num) * .15 }); ball.x = S.off[5].x + d * 10; ball.y = 400
        if (t > 1.4) { phase = 1; t = 0; play = sc >= 0 ? (q[sc].delta === 3 ? 'fg' : 'td') : (R() < .62 ? 'pass' : 'run'); hold = S.off[5] }
        return
      }
      const wr = S.off.filter(p => p.ro != null), tgt = wr[play === 'td' ? 1 : Math.floor(R() * 0 + 0)] || wr[0]
      if (play === 'pass' || play === 'td') {
        S.off.filter(p => p.r === 'ol').forEach((p, i) => move(p, p.x - d * 6 * (t < 2 ? 1 : 0), p.y, 20, dt)); S.def.filter(p => p.r === 'dl').forEach(p => move(p, S.off[5].x, S.off[5].y + (p.y - 400) * .3, 55, dt))
        wr.forEach((p, i) => { const run = play === 'td' && p === tgt ? (d > 0 ? X1 - 30 : X0 + 30) : p.x + d * (260 + i * 40); move(p, run, p.y + (t > 1.1 ? (i % 2 ? -1 : 1) * 60 : 0), 150, dt) })
        const qb = S.off[5]; if (phase === 1) { move(qb, qb.x - d * 40, qb.y, 40, dt); hold = qb; ball.x = qb.x + d * 12; ball.y = qb.y }
        S.def.filter(p => p.r === 'db' || p.r === 'lb').forEach((p, i) => { const w = wr[i % wr.length]; move(p, w.x + d * (play === 'td' ? 60 : 24), w.y, 120, dt) })
        if (phase === 1 && t > (play === 'td' ? 1.1 : 1.5)) { phase = 2; t = 0; play = play; hold = { x: ball.x, y: ball.y }; hold.to = tgt; hold.from = { x: ball.x, y: ball.y } }
        if (phase === 2) {
          const k = Math.min(1, t / .75); const nx = lerp(hold.from.x, tgt.x, k), ny = lerp(hold.from.y, tgt.y, k); trail.push({ x0: ball.x, y0: ball.y, x1: nx, y1: ny, a: .8 }); ball.x = nx; ball.y = ny
          if (k >= 1) { phase = 3; t = 0 }
        }
        if (phase === 3) { move(tgt, tgt.x + d * 200, tgt.y, 130, dt); ball.x = tgt.x; ball.y = tgt.y; const dbn = near(S.def, tgt.x, tgt.y); move(dbn, tgt.x, tgt.y, 190, dt); S.def.forEach(p => move(p, tgt.x, tgt.y, 120, dt)); if (play === 'td' ? Math.abs(tgt.x - (d > 0 ? X1 : X0)) < 70 : Math.hypot(dbn.x - tgt.x, dbn.y - tgt.y) < 24 || t > 2) { phase = 4; t = 0 } }
      } else if (play === 'run') {
        const rb = S.off[6]; move(rb, rb.x + d * 260, rb.y + Math.sin(t * 3) * 40, 120, dt); S.off.slice(0, 5).forEach(p => move(p, p.x + d * 40, p.y, 25, dt)); S.def.forEach(p => move(p, rb.x + d * 10, rb.y, 95, dt)); ball.x = rb.x; ball.y = rb.y
        if (phase === 1 && t > 2.2) { phase = 4; t = 0 }
      } else if (play === 'fg') {
        const k = Math.min(1, t / 1.1); const gx = d > 0 ? X1 + 10 : X0 - 10; ball.x = lerp(S.off[6].x, gx, k); ball.y = 400 + Math.sin(k * Math.PI) * -90; if (t > 1.4) phase = 4
      }
      if (phase === 4) {
        if (play === 'td') { const s = q.splice(q.findIndex(s => s.team === poss), 1)[0]; api.banner(s.label, s.team, true); phase = 5; t = 0; return }
        if (play === 'fg') { const i = q.findIndex(s => s.team === poss); if (i >= 0) { const s = q.splice(i, 1)[0]; api.banner(s.label, s.team, true) } phase = 5; t = 0; return }
        const yds = 3 + Math.floor(R() * 11); const over = ((d > 0 ? los + yds * PY > X1 - 140 : los - yds * PY < X0 + 140)); next(yds, over)
      }
      if (phase === 5 && t > 2.4) next(0, true)
    },
    draw(c) {
      c.save(); c.strokeStyle = '#2563eb'; c.lineWidth = 6; c.beginPath(); c.moveTo(los, 0); c.lineTo(los, 800); c.stroke(); c.strokeStyle = '#ffd24a'; c.beginPath(); c.moveTo(clamp(los + dir() * 10 * PY, X0, X1), 0); c.lineTo(clamp(los + dir() * 10 * PY, X0, X1), 800); c.stroke(); c.restore()
      trailDraw(c, trail)
      S.off.forEach(p => tok(c, p.x, p.y, p.num, poss, 20, false)); S.def.forEach(p => tok(c, p.x, p.y, p.num, 1 - poss, 20))
      ballDraw(c, ball.x, ball.y, 'nfl')
    }
  }
}

// ---- tenis: peloteo entre dos jugadores ----
function tennisSim(api) {
  const P = [{ x: 185, y: 400 }, { x: 1315, y: 400 }]; let side = 0, ball = { x: 185, y: 400 }, fl = null, land = null, shots = 0, need = 4, pause = 0, trail = [], q = [], idle = false, rings = []
  const hit = () => {
    const to = 1 - side, lx = to ? lerp(850, 1250, R()) : lerp(250, 650, R()), ly = lerp(160, 640, R())
    fl = { from: { x: ball.x, y: ball.y }, to: { x: lx, y: ly }, k: 0, dur: .95 }; land = { x: lx, y: ly }; shots++
  }
  return {
    score(team, d, label) { q.push({ team, label }) }, idle(v) { idle = v },
    step(dt) {
      for (const k of trail) k.a -= dt * 1.2; trail = trail.filter(k => k.a > 0); rings.forEach(r => r.a -= dt * 1.1); rings = rings.filter(r => r.a > 0)
      if (idle) return
      if (pause > 0) { pause -= dt; P.forEach((p, i) => { p.x = lerp(p.x, i ? 1315 : 185, dt * 2); p.y = lerp(p.y, 400, dt * 2) }); if (pause <= 0) { ball.x = P[side].x; ball.y = P[side].y; shots = 0; need = 3 + Math.floor(R() * 5) } return }
      if (!fl) { hit(); return }
      fl.k += dt / fl.dur; const k = Math.min(1, fl.k); const nx = lerp(fl.from.x, fl.to.x, k), ny = lerp(fl.from.y, fl.to.y, k); trail.push({ x0: ball.x, y0: ball.y, x1: nx, y1: ny, a: .7 }); ball.x = nx; ball.y = ny
      const rc = P[1 - side], tx = fl.to.x + (1 - side ? -40 : 40), ty = fl.to.y
      rc.x = lerp(rc.x, tx, dt * 3.2); rc.y = lerp(rc.y, ty, dt * 3.2)
      P[side].x = lerp(P[side].x, side ? 1315 : 185, dt * 2); P[side].y = lerp(P[side].y, 400, dt * 1.5)
      if (fl.k >= 1) { rings.push({ x: fl.to.x, y: fl.to.y, a: 1 }); side = 1 - side; fl = null; if (shots >= need) { const i = q.length ? 0 : -1; if (i >= 0) { const s = q.shift(); api.banner(s.label, s.team, true) } pause = 1.4 } }
    },
    draw(c) { trailDraw(c, trail); rings.forEach(r => { c.save(); c.globalAlpha = r.a; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(r.x, r.y, 14 + (1 - r.a) * 34, 0, 7); c.stroke(); c.restore() }); P.forEach((p, i) => tok(c, p.x, p.y, null, i, 30)); ballDraw(c, ball.x, ball.y, 'tenis', fl ? Math.sin(Math.min(1, fl.k) * Math.PI) * 44 : 0) }
  }
}

// ---- MMA: dos peleadores se rodean y se golpean en el octágono ----
function mmaSim(api, nm) {
  let t = 0, ang = R() * 6, strike = 1.4, lunge = 0, who = 0, flash = 0, idle = false, fx = { x: 750, y: 400 }
  return {
    score() { }, idle(v) { idle = v },
    step(dt) {
      t += dt; ang += dt * (idle ? .12 : .55); strike -= dt; flash -= dt
      if (!idle && strike <= 0) { lunge = .45; who = 1 - who; strike = 1.3 + R() * 1.6; flash = .5 }
      lunge = Math.max(0, lunge - dt)
    },
    draw(c) {
      const gap = Math.max(125, (idle ? 260 : 250 + Math.sin(t * .9) * 70) - (lunge > 0 ? Math.sin(lunge / .45 * Math.PI) * 120 : 0))
      const cx = 750 + Math.cos(t * .3) * 40, cy = 400 + Math.sin(t * .4) * 30, dx = Math.cos(ang), dy = Math.sin(ang) * .8
      const a = { x: cx - dx * gap / 2, y: cy - dy * gap / 2 }, b = { x: cx + dx * gap / 2, y: cy + dy * gap / 2 }
      if (flash > 0) { const m = who ? a : b, hx = (a.x + b.x) / 2, hy = (a.y + b.y) / 2; void m; c.save(); c.globalAlpha = flash * 2; c.strokeStyle = '#ffd24a'; c.lineWidth = 5; c.beginPath(); c.arc(hx, hy, 30 + (1 - flash * 2) * 40, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { const an = i * .785; c.beginPath(); c.moveTo(hx + Math.cos(an) * 34, hy + Math.sin(an) * 34); c.lineTo(hx + Math.cos(an) * (52 + (1 - flash * 2) * 20), hy + Math.sin(an) * (52 + (1 - flash * 2) * 20)); c.stroke() } c.restore() }
      tok(c, a.x, a.y, nm[0], 0, 42); tok(c, b.x, b.y, nm[1], 1, 42)
    }
  }
}

// ---- béisbol: lanzamiento, bateo, jugadas en el cuadro y carreras ----
function baseSim(api) {
  const home = [750, 770], bases = [[1010, 510], [750, 250], [490, 510]], mound = [750, 520]
  const FD = [[750, 520, 1], [750, 800, 2], [1030, 470, 3], [880, 330, 4], [620, 330, 6], [470, 470, 5], [1130, 250, 8], [750, 140, 9], [370, 250, 7]]
  let t = 0, ph = 0, ball = { x: 750, y: 520 }, tr = [], q = [], run = null, idle = false, fly = null, flash = 0, bat = { x: 700, y: 762 }, outT = 0
  const mkFly = (to, dur) => ({ from: { x: ball.x, y: ball.y }, to: { x: to[0], y: to[1] }, k: 0, dur })
  return {
    score(team, d, label) { q.push({ team, label }) }, idle(v) { idle = v },
    step(dt) {
      for (const k of tr) k.a -= dt * 1.3; tr = tr.filter(k => k.a > 0); t += dt; flash -= dt
      if (idle) return
      if (run) { run.k += dt / 4.2; if (run.k >= 1) { run = null; ph = 4; t = 0 } }
      if (fly) { fly.k += dt / fly.dur; const k = Math.min(1, fly.k); const nx = lerp(fly.from.x, fly.to.x, k), ny = lerp(fly.from.y, fly.to.y, k); tr.push({ x0: ball.x, y0: ball.y, x1: nx, y1: ny, a: .8 }); ball.x = nx; ball.y = ny; if (fly.k >= 1) { fly = null; t = 0; if (ph === 1) { ph = q.length ? 2 : (R() < .45 ? 2 : 4) } else if (ph === 3) { ph = 4 } } return }
      if (ph === 0 && t > 1.2) { ball.x = mound[0]; ball.y = mound[1]; fly = mkFly(home, .55); ph = 1; if (!q.length && R() < .55) fly.to = { x: home[0] + (R() - .5) * 24, y: home[1] }; return }
      if (ph === 2) { // bateo
        flash = .35; const hr = q.length > 0; const dest = hr ? [1130 + (R() - .5) * 200, 120 + R() * 60] : [[880, 330], [620, 330], [1030, 470], [470, 470]][Math.floor(R() * 4)]
        ball.x = home[0]; ball.y = home[1]; fly = mkFly(dest, hr ? 1.3 : .8); ph = 3
        if (hr) { run = { k: 0 }; const s = q.shift(); api.banner(s.label, s.team, true) } else fly.out = true; return
      }
      if (ph === 4 && t > 1.1) { ph = 0; t = 0; ball.x = mound[0]; ball.y = mound[1] }
    },
    draw(c) {
      trailDraw(c, tr)
      FD.forEach(f => tok(c, f[0], f[1], f[2], 1, 20)); tok(c, bat.x, bat.y, 7, 0, 22)
      if (run) { const k = run.k * 4, seg = Math.min(3, Math.floor(k)), f = k - seg, pts = [home, bases[0], bases[1], bases[2], home], a = pts[seg], b = pts[seg + 1]; tok(c, lerp(a[0], b[0], f), lerp(a[1], b[1], f), 7, 0, 22, true) }
      if (flash > 0) { c.save(); c.globalAlpha = flash * 2.5; c.strokeStyle = '#ffd24a'; c.lineWidth = 6; c.beginPath(); c.arc(home[0], home[1], 30 + (1 - flash * 2.8) * 50, 0, 7); c.stroke(); c.restore() }
      ballDraw(c, ball.x, ball.y, 'beisbol', fly ? Math.sin(Math.min(1, fly.k) * Math.PI) * 50 : 0)
    }
  }
}

export function mountBoard(host) {
  if (host._sb) return host._sb
  if (!document.getElementById('rf-sb-css')) { const s = document.createElement('style'); s.id = 'rf-sb-css'; s.textContent = CSS; document.head.append(s) }
  let d = null, st, cv, cx, cxF, sim, raf = 0, lastT = 0, vis = true, last = null, ban
  const fit = () => { if (st) st.style.transform = `scale(${host.clientWidth / 1500})` }
  new ResizeObserver(fit).observe(host)
  new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop) }).observe(host)
  const who = (T, i, gkp) => { const L = d?.pl?.[T] || []; if (!L.length) return null; const g = L.filter(q => /^G/i.test(q.p)), sk = L.filter(q => !/^G/i.test(q.p)); const q = gkp ? (g[0] || null) : sk.length ? sk[Math.min(sk.length - 1, i * Math.max(1, Math.floor(sk.length / 5)))] : null; return q ? { n: q.n, ph: q.ph, ini: initials(q.nm) } : null }
  const api = { who, banner: (txt, team, big) => { if (!ban) return; ban.innerHTML = esc(txt) + '<small>' + esc(team === 0 ? d.h : d.a) + '</small>'; ban.style.color = '#fff'; ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on') } }
  const notice = (txt, sub) => { if (!ban) return; ban.innerHTML = esc(txt) + (sub ? '<small>' + esc(sub) + '</small>' : ''); ban.style.color = '#fff'; ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on') }
  const loop = ts => {
    raf = 0; if (!vis || document.hidden) return
    const dt = Math.min(.05, (ts - lastT) / 1000 || .016); lastT = ts
    cx.clearRect(0, 0, 1500, 800); sim.step(dt)
    if (cxF) { cxF.clearRect(0, 0, 1500, 800); const f = cxF.f3; f.q.length = 0; f.cnt[0] = f.cnt[1] = 0; sim.draw(cxF); f.q.sort((a, b) => a.y - b.y).forEach(o => o.f(cx)) } else sim.draw(cx)
    raf = requestAnimationFrame(loop)
  }
  const build = () => {
    const sp = SP[d.sp] ? d.sp : 'baloncesto', two = d.gh == null || d.ga == null
    const t3 = true, own3 = sp === 'hockey' || sp === 'baloncesto'; api.t3 = own3; T3.S = own3 ? 1 : .86
    host.innerHTML = `<div class="st">${t3 ? '<div class="cr"></div>' : ''}<svg class="fl${t3 ? ' t3' : ''}${own3 ? '' : ' sc'}" viewBox="0 0 1500 800">${defs}${court(sp)}</svg>${own3 ? '' : '<canvas class="fc t3 sc"></canvas>'}<canvas></canvas>
<div class="pill" style="left:24px;top:20px;padding:10px 16px;font-weight:700;font-size:21px;max-width:520px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:#ff5252">●</span>&nbsp; EN VIVO &nbsp;<span style="color:#9fb9ea;font-weight:500">${esc(d.venue || d.lg)}</span></div>
<div class="pill" style="left:50%;top:18px;transform:translateX(-50%);white-space:nowrap;height:58px;display:flex;overflow:hidden;font-weight:800;font-size:28px;align-items:center"><div style="background:${COL[0]};padding:0 18px;height:100%;display:grid;place-items:center">${esc(abbr(d.h))}</div>${two ? '' : '<div style="padding:0 16px" data-s="h"></div>'}<div style="background:#fff;color:#0a1d4a;padding:0 18px;height:100%;display:grid;place-items:center;font-size:23px" data-k="clk"></div>${two ? '' : '<div style="padding:0 16px" data-s="a"></div>'}<div style="background:${COL[1]};padding:0 18px;height:100%;display:grid;place-items:center">${esc(abbr(d.a))}</div></div>
<div class="evb"></div></div>`
    st = host.firstChild; const cvs = st.querySelectorAll('canvas'); cv = cvs[cvs.length - 1]; ban = st.querySelector('.evb'); cv.width = 2250; cv.height = 1200; cx = cv.getContext('2d'); cx.scale(1.5, 1.5)
    cxF = null; if (cvs.length > 1) { cvs[0].width = 2250; cvs[0].height = 1200; cxF = cvs[0].getContext('2d'); cxF.scale(1.5, 1.5); cxF.f3 = { q: [], cnt: [0, 0], who: T => { const L = d?.pl?.[T]; if (!L?.length) return null; const q = L[cxF.f3.cnt[T]++ % L.length]; return { n: q.n, ph: q.ph, ini: initials(q.nm) } } } }
    sim = sp === 'nfl' ? nflSim(api) : sp === 'tenis' ? tennisSim(api) : sp === 'mma' ? mmaSim(api, [abbr(d.h), abbr(d.a)]) : sp === 'beisbol' ? baseSim(api) : teamSim(sp, api)
    host.style.aspectRatio = '1500/800'; fit(); if (!raf) raf = requestAnimationFrame(loop)
  }
  const update = nd => {
    const re = !d || d.h !== nd.h || d.a !== nd.a || d.sp !== nd.sp || (d.gh == null) !== (nd.gh == null)
    d = nd; if (re) { build(); last = null }
    sim.idle(nd.st === 'HT')
    if (nd.gh != null && nd.ga != null && last) {
      for (const [side, v, p] of [[0, nd.gh, last[0]], [1, nd.ga, last[1]]]) if (v > p) { const dl = v - p; sim.score(side, dl, (PLAY[nd.sp] || []).find(x => x[0] === dl)?.[1] || 'PUNTOS +' + dl) }
    }
    last = [nd.gh, nd.ga]
    host.querySelectorAll('[data-s="h"]').forEach(x => { x.textContent = nd.gh }); host.querySelectorAll('[data-s="a"]').forEach(x => { x.textContent = nd.ga })
    const lab = nd.st === 'HT' ? 'ENTRETIEMPO' : (nd.info || 'EN VIVO'); host.querySelectorAll('[data-k="clk"]').forEach(x => { x.textContent = lab.slice(0, 16) })
  }
  // avisos reales del partido: inicio, entretiempo, final, tarjetas, faltas…
  const KINDS = { start: ['INICIO DEL PARTIDO', 0], ht: ['ENTRETIEMPO', 1], resume: ['SEGUNDO TIEMPO', 0], end: ['FINAL DEL PARTIDO', 1], yellow: ['TARJETA AMARILLA', 0], red: ['TARJETA ROJA', 0], foul: ['FALTA', 0], penmiss: ['PENAL FALLADO', 0] }
  update.ev = e => {
    if (!d || !sim || !e || !KINDS[e.kind]) return
    const n = x => String(x || '').toLowerCase(); if (!(n(e.h) === n(d.h) || n(e.h).includes(n(d.h)) || n(d.h).includes(n(e.h)))) return
    notice(KINDS[e.kind][0], e.player ? e.player + (e.team ? ' · ' + e.team : '') : ''); sim.idle(KINDS[e.kind][1] === 1 && e.kind !== 'resume')
  }
  host._sb = update; host._ev = update.ev; return update
}
