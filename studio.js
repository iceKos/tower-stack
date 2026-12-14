'use strict';

// Shared artwork for WebGL, canvas fallback, scorecards and live previews.
const towerStudio = (() => {
  const palettes = {
    city: ['#124862','#208db4','#8ceaf4','#fff5db','#08b497','#ff7656'],
    harbor: ['#542f4c','#bb6275','#ffcea3','#ffe6ba','#f6804a','#27bcb5'],
    night: ['#191843','#46369d','#76ccff','#8587e9','#39f8ff','#ff56b5'],
  };
  const sheets = new Map();
  function facade(site, level) {
    const variant = level % 6;
    const key = site + variant;
    if (sheets.has(key)) return sheets.get(key);
    const surface = document.createElement('canvas');
    surface.width = 1044;
    surface.height = 132;
    const c = surface.getContext('2d');
    c.scale(3, 3);
    const [ink, glass, sky, slab, trim, accent] = palettes[site];
    const night = site === 'night';
    const rect = (color,x,y,w,h) => { c.fillStyle = color; c.fillRect(x,y,w,h); };
    const pane = c.createLinearGradient(0, 4, 0, 40);
    pane.addColorStop(0, ink);
    pane.addColorStop(0.35, glass);
    pane.addColorStop(1, sky);
    rect(ink,0,0,348,44);
    for (let i=0; i<8; i++) {
      const x = 4 + i * 43;
      const room = (i*5 + variant*3) % 8;
      const terrace = room === 0 || room === 3 || (variant === 5 && i%2);
      const warm = room === 1 || (night && room === 6);
      rect(warm ? '#ffb854' : pane, x,5,39,34);
      if (night && terrace) {
        rect('#171535',x,5,39,34);
        for(let j=0;j<5;j++) {
          const h = 5 + ((j*7 + variant*9) % 19);
          rect(j%2 ? trim : accent,x+4+j*7,35-h,3,h);
        }
        rect('#ccefff',x+3,8,32,1);
      } else if (terrace) {
        rect(ink,x,5,39,34);
        rect('#ffe8a1',x+6,7,27,2);
        rect('#ffffff26',x+3,11,19,22);
        rect(accent,x+21,26,15,7);
        rect(slab,x+20,30,17,3);
        for (let j=0;j<6;j++) {
          c.fillStyle = ['#158472','#49bc67','#a2db57'][j%3];
          c.beginPath();
          c.arc(x+5+j*2.25,28-Math.sin(j*1.8)*3,4+j%3,0,Math.PI*2);
          c.fill();
        }
        rect(slab,x+1,32,19,6);
        rect(trim,x,36,39,3);
        rect('#ffffffaa',x,30,39,1);
      } else {
        rect('#ffffff25',x,5,39,5);
        rect(ink,x+19,5,1.5,34);
        rect('#ffffff80',x,6,1,32);
        rect(ink+'77',x+3,31,13,7);
        rect(ink+'66',x+25,28,9,10);
        c.fillStyle = '#ffffff38';
        c.beginPath(); c.moveTo(x,30); c.lineTo(x+19,6); c.lineTo(x+28,6); c.lineTo(x,39); c.fill();
        if (warm) {
          rect('#fff3bd',x+4,9,29,2);
          rect('#fc9054',x+2,6,4,31);
        }
      }
      if (site === 'harbor') {
        if (terrace || variant === 4) {
          for (let j=0; j<7; j++) {
            rect(j%2 ? '#ffd993' : '#ff6041',x+j*5.6,5,5.7,9);
          }
          rect('#713e39',x,14,39,2);
          rect('#14c8d4',x,32,39,6);
          rect('#94ffed',x,32,39,2);
        } else {
          for(let n=1;n<6;n++) rect('#ffcf93',x+n*6,25,1,13);
          rect('#ffe3ae',x,24,39,2);
        }
      } else if (night) {
        rect(variant%2 ? accent : trim,x,6,2,32);
        rect(variant%2 ? trim : accent,x,36,39,1);
      } else if (room===4 || room===7) {
        rect('#234b55',x+6,25,27,3);
        rect('#214755',x+10,28,2,10);
        rect('#214755',x+27,28,2,10);
        rect('#153854',x+12,14,16,10);
        rect('#91faff',x+13,15,14,7);
      }
    }
    rect(slab,0,0,348,4);
    rect(night ? trim : '#ffffff',0,0,348,1.5);
    rect(slab,0,40,348,3);
    rect(variant%2 ? trim : accent,0,39,348,1.5);
    for (const x of [0,344]) rect(trim,x,4,4,35);
    sheets.set(key, surface);
    return surface;
  }

  function postcard(canvas, site, tower, lobby) {
    const c = canvas.getContext('2d');
    const [ink, glass, sky] = palettes[site.id];
    const skyPaint = c.createLinearGradient(0,0,0,200);
    skyPaint.addColorStop(0,glass); skyPaint.addColorStop(1,sky);
    c.fillStyle = skyPaint;
    c.fillRect(0,0,640,200);
    if (site.image.naturalWidth) {
      const image = site.image;
      c.drawImage(image,0,image.height*.36,image.width,image.height*.56,0,0,640,200);
    }
    c.fillStyle = ink+'45'; c.fillRect(0,0,640,200);
    const dy = Math.min(28,167/tower.length);
    const dx = Math.max(dy, 8);
    c.translate(320,184);
    if (lobby.naturalWidth) c.drawImage(lobby,-dx*5,-dy,dx*10,dy+4);
    tower.slice(1).forEach(({x,width,artLeft},i) => {
      c.drawImage(facade(site.id,i+1),artLeft*3,0,width*3,132,
        x*dx/44,-(i+2)*dy,width*dx/44,dy+0.5);
    });
    c.resetTransform();
  }

  function skyline(c, width, height, ground, scale, lift, site, time, levels) {
    const t = time / 1000;
    const night = site === 'night';
    const dusk = site === 'harbor';
    const altitude = Math.min(1, Math.max(0, (levels - 25)/16));
    const rect = (color,x,y,w,h) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
    const oval = (color,x,y,w,h) => {
      c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); c.fill();
    };
    c.save();
    if (altitude > 0) {
      const sky = c.createLinearGradient(0,0,0,height);
      sky.addColorStop(0,'#100d46'); sky.addColorStop(.6,'#423088'); sky.addColorStop(1,dusk?'#fd957c':'#507edf');
      c.globalAlpha = altitude;
      rect(sky,0,0,width,height);
      c.globalAlpha = 1;
    }
    if (night || altitude > 0) {
      for (let i=1;i<=85;i++) {
        c.globalAlpha=(night ? 1 : altitude)*(.64+.31*Math.sin(i+t*2));
        rect('#fff5cf', (i*0.618%1)*width, ((i*117.7+lift*.025)%(height*.8)), 1+i%2, 1+i%2);
      }
      c.globalAlpha=1;
    }
    // Distant and near clouds travel at different speeds above the skyline.
    for (let i=0;i<8;i++) {
      const near = i%2;
      const x = ((i*281 + t*(near ? 13 : 6))%(width+260))-130;
      const y = ((i*121 + lift*(near ? .32 : .16))*scale)%(height+100)-50;
      const r = (near?42:24)*scale;
      if (levels<11 && y>ground*.52) continue;
      c.globalAlpha=(night ? .12 : .34)*(1-altitude*.8);
      c.fillStyle=dusk?'#ffe1bf':'#fff';
      c.beginPath();
      for (const [a,b,s] of [[-1,0,.72],[0,-.29,1],[1,.02,.66]]) {
        c.moveTo(x+(a+s)*r,y+b*r);
        c.ellipse(x+a*r,y+b*r,r*s,r*s*.57,0,0,Math.PI*2);
      }
      c.fill(); c.globalAlpha=1;
    }
    if (levels < 11) {
      for (let i=0;i<5;i++) {
        const x = (t*23 + i*15 + width*.68)%(width+70)-35;
        const y = height*.25 + Math.cos(i*1.23)*12;
        c.strokeStyle=night?'#cdcfff':'#285376'; c.lineWidth=1.8;
        const flap = Math.sin(t*4+i)*4;
        c.beginPath(); c.moveTo(x-6,y-flap); c.lineTo(x,y+2); c.lineTo(x+6,y-flap); c.stroke();
      }
    } else if (levels < 21) {
      for (const dir of [-1,1]) {
        const x=width*(.5+dir*.365);
        const y=height*(dir === 1 ? .33 : .56)+Math.sin(t+dir)*12;
        oval('#e85850',x,y,27*scale,32*scale);
        oval('#fff0bf',x,y,16*scale,32*scale);
        oval('#ec6953',x,y,7*scale,32*scale);
        rect('#875234',x-7*scale,y+32*scale,14*scale,10*scale);
      }
    } else if (levels < 31) {
      c.save(); c.translate((t*105)%(width+200)-100,height*.32); c.scale(scale,scale);
      rect('#ffffff70',-160,-1,125,2);
      rect('#ec595d',-34,-15,9,16);
      oval('#fff',0,0,36,7);
      rect('#3b6b8f',19,-4,11,4);
      c.rotate(.53); rect('#c5dfed',-26,0,34,8); c.restore();
    } else if (levels>=41) {
      oval('#fff6ca',width*.81,height*.27,35*scale,35*scale);
      for (let i=0;i<4;i++) oval('#eed9a8',width*.81+Math.cos(i*2)*18*scale,height*.27+Math.sin(i*2)*15*scale,6*scale,5*scale);
    }
    // A far skyline keeps the lower edge alive as the photographic street falls away.
    if (levels >= 11 && levels < 31) {
      const offset = Math.max(0, levels - 18) * height * .026;
      c.globalAlpha = Math.min(1, (levels-10)/5) * Math.min(1,(31-levels)/5);
      for (let i=0; i<width/64; i++) {
        const h = (98 + (i*47)%122)*scale;
        const y = height-h+offset;
        const x = i*64;
        rect(night?'#242650':dusk?'#9c6586':'#588eb9',x,y,59,h);
        rect('#16386c44',x+43,y,16,h);
        for (let j=0;j<h-12;j+=18) {
          rect(night?'#ffc88a':'#badbff80',x+7,y+8+j,27,6);
        }
      }
      c.globalAlpha = 1;
    }
    const street = ground+lift*scale*.6;
    if (street<height+300 && levels<11) {
      if (site === 'city') {
        const y=ground - Math.max(height, width*941/1672)*.186 + lift*scale*.60;
        rect('#7ca4c7',0,y+1,width,3);
        for (let i=0; i<width; i+=186) rect('#789bb94d',i,y+4,7,20);
        for (let i=0;i<4;i++) {
          const x=(t*66)%(width+420)-i*90-80;
          rect('#fff9e9',x,y-13,88,15); rect('#e55847',x,y-1,88,3);
          for(let j=0;j<7;j++) rect('#2b657d',x+4+j*12,y-10,8,6);
        }
      }
      for(let i=0;i<3;i++) {
        const x = (t*(82+i*17)+i*width*.43)%(width+135)-85;
        const y = street + height*(.104+.015*i);
        c.save(); c.translate(x,y); c.scale(scale,scale);
        const color=['#f04838','#ffc434','#11acc4'][i];
        oval('#21213b56',0,0,39,5); rect(color,-34,-19,68,16);
        rect('#ffffff66',-34,-19,68,2);
        rect('#1f334855',-34,-7,68,4);
        rect(color,-21,-31,37,13); rect('#253e62',-18,-29,13,10); rect('#253e62',-2,-29,15,10);
        rect('#fffa9d',27,-16,7,6);
        rect('#fff8cb',-31,-15,5,5);
        rect('#9de3ff',-16,-29,7,3); rect('#9de3ff',0,-29,7,3);
        for(const a of [-20,20]) { oval('#24344e',a,-4,7,7); oval('#ccd4e1',a,-4,3,3); }
        c.restore();
      }
    }
    c.restore();
  }

  return { facade, skyline, postcard };
})();
