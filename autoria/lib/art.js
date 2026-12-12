// Ilustraciones originales en SVG (bloques encadenados y escudo con candado). Se generan una sola vez.
// ---- ilustración original: cadena de bloques con candado, verde translúcido ----
function art(){
  const G='30,215,96', k=.866;
  const cube=(cx,cy,sz,a=1,glow=0)=>{
    const t=`${cx},${cy-sz} ${cx+k*sz},${cy-sz/2} ${cx},${cy} ${cx-k*sz},${cy-sz/2}`;
    const l=`${cx-k*sz},${cy-sz/2} ${cx},${cy} ${cx},${cy+sz} ${cx-k*sz},${cy+sz/2}`;
    const r=`${cx+k*sz},${cy-sz/2} ${cx},${cy} ${cx},${cy+sz} ${cx+k*sz},${cy+sz/2}`;
    return `<g ${glow?'filter="url(#gl)"':''}><polygon points="${l}" fill="rgba(${G},${.10*a})" stroke="rgba(${G},${.75*a})" stroke-width="1.5"/><polygon points="${r}" fill="rgba(${G},${.20*a})" stroke="rgba(${G},${.75*a})" stroke-width="1.5"/><polygon points="${t}" fill="rgba(${G},${.34*a})" stroke="rgba(${G},${1*a})" stroke-width="1.8"/></g>`;
  };
  const cx0=690, cy0=352, W=84, H=48;
  const P=(i,j,z=0)=>[cx0+(i-j)*W, cy0+(i+j)*H-z];
  // [i, j, elevación, tamaño, intensidad]
  const cells=[[-2,1,0,44,.55],[-1,2,-14,50,.7],[0,3,6,46,.75],[1,3,-10,52,.9],[2,2,14,46,.9],[3,1,0,54,.85],[3,-1,-12,44,.7],[2,-2,20,40,.65],[0,-2,10,50,.8],[1,-1,-6,58,1],[-1,-1,18,38,.6],[0,0,0,64,1],[1,1,12,48,.9],[2,0,-14,40,.75],[-3,0,0,32,.4],[4,0,8,36,.55],[1,4,0,34,.5],[-2,3,10,30,.4],[4,2,-6,30,.5],[3,3,12,28,.45]];
  const lockCell=[-1,-3,34,64,1];
  const all=[...cells,lockCell];
  const pts=all.map(c=>({p:P(c[0],c[1],c[2]),sz:c[3],a:c[4]}));
  let lines='';
  const links=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,11],[11,12],[12,13],[10,11],[9,13],[3,12],[5,15],[2,16],[1,17],[6,18],[5,19],[8,20],[10,20],[7,9],[0,10]];
  links.forEach(([a,b])=>{ const A=pts[a].p,B=pts[b].p; lines+=`<line x1="${A[0]}" y1="${A[1]-pts[a].sz/2}" x2="${B[0]}" y2="${B[1]-pts[b].sz/2}" stroke="rgba(${G},.5)" stroke-width="1.4" stroke-dasharray="5 6"/><circle cx="${(A[0]+B[0])/2}" cy="${(A[1]+B[1])/2-(pts[a].sz+pts[b].sz)/4}" r="3" fill="rgb(${G})"/>`; });
  const order=pts.map((p,i)=>i).sort((a,b)=>pts[a].p[1]-pts[b].p[1]);
  const lockI=pts.length-1;
  const cubes=order.map(i=>cube(pts[i].p[0],pts[i].p[1],pts[i].sz,pts[i].a, i===lockI||i===11)).join('');
  const [lx,ly]=pts[lockI].p;
  const lock=`<g transform="translate(${lx-19},${ly-pts[lockI].sz-34}) scale(1.1)"><rect x="0" y="16" width="34" height="26" rx="2" fill="rgba(0,0,0,.65)" stroke="rgb(30,215,96)" stroke-width="2.4"/><path d="M7 16V10a10 10 0 0 1 20 0v6" fill="none" stroke="rgb(30,215,96)" stroke-width="2.4"/><circle cx="17" cy="28" r="3.4" fill="rgb(30,215,96)"/><path d="M17 30v7" stroke="rgb(30,215,96)" stroke-width="2.4"/></g>`;
  const c=[pts[lockI].p[0]+190,pts[lockI].p[1]-pts[lockI].sz+20];
  const sh=`<g transform="translate(${c[0]-20},${c[1]-40}) scale(1.9)"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" fill="rgba(0,0,0,.6)" stroke="rgb(30,215,96)" stroke-width="1.5"/><path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="rgb(30,215,96)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const dots=Array.from({length:46},(_,n)=>{const x=(n*137)%960,y=(n*71)%590;return `<circle cx="${x}" cy="${y}" r="${n%3?1.2:2}" fill="rgba(${G},.55)"/>`}).join('');
  return `<svg viewBox="0 0 960 590" width="100%" height="100%" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><filter id="gl" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><radialGradient id="rg" cx="68%" cy="52%" r="46%"><stop offset="0" stop-color="rgba(${G},.40)"/><stop offset="1" stop-color="rgba(${G},0)"/></radialGradient></defs><rect width="960" height="590" fill="url(#rg)"/>${dots}${lines}${cubes}</svg>`;
}

// ---- emblema escudo + candado (original) ----
function emblem(){
  const sh='M60 5 L109 23 V69 C109 101 89 123 60 136 C31 123 11 101 11 69 V23 Z';
  const sh2='M60 15 L99 29.5 V68 C99 94 83 112 60 123 C37 112 21 94 21 68 V29.5 Z';
  return `<svg viewBox="0 0 120 142" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs>
  <linearGradient id="eg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5dff9a"/><stop offset=".55" stop-color="#1ed760"/><stop offset="1" stop-color="#0c6b33"/></linearGradient>
  <linearGradient id="eg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f3a22"/><stop offset="1" stop-color="#06180d"/></linearGradient>
  <linearGradient id="eg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9f5d0"/></linearGradient>
  <radialGradient id="eg4" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="rgba(30,215,96,.55)"/><stop offset="1" stop-color="rgba(30,215,96,0)"/></radialGradient>
  <clipPath id="ec"><path d="${sh}"/></clipPath></defs>
  <ellipse cx="60" cy="72" rx="62" ry="66" fill="url(#eg4)"/>
  <path d="${sh}" fill="url(#eg1)" stroke="#a6ffc7" stroke-width="1.6" stroke-linejoin="round"/>
  <g clip-path="url(#ec)"><polygon points="60,5 11,23 11,136 60,136" fill="#fff" opacity=".10"/><path d="M11 23 L60 5 L109 23" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/></g>
  <path d="${sh2}" fill="url(#eg2)" stroke="#1ed760" stroke-opacity=".8" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M46 62 V52 a14 14 0 0 1 28 0 V62" fill="none" stroke="url(#eg3)" stroke-width="6.5" stroke-linecap="round"/>
  <rect x="37" y="60" width="46" height="36" rx="5" fill="url(#eg3)"/>
  <rect x="37" y="60" width="46" height="36" rx="5" fill="none" stroke="#fff" stroke-opacity=".6"/>
  <circle cx="60" cy="75.5" r="5.2" fill="#08331a"/><rect x="57.7" y="77" width="4.6" height="11" rx="2.3" fill="#08331a"/>
  <path d="M43 66 H77" stroke="#fff" stroke-opacity=".7" stroke-width="1.4" stroke-linecap="round"/>
  <g fill="#b6ffd0"><circle cx="16" cy="16" r="1.8"/><circle cx="106" cy="44" r="1.4"/><circle cx="102" cy="108" r="1.6"/><circle cx="10" cy="92" r="1.3"/></g></svg>`;
}


module.exports = { art: art(), emblem: emblem() };
