const sharp=require('../../../shopping-cart-chaos/node_modules/sharp'),fs=require('fs')
const work='output/naka-review/',out='media/nakalite-2026/',gallery=out+'gallery/'
const jpg={quality:94,chromaSubsampling:'4:4:4',optimiseCoding:true}
const navy='#0a1c42',gold='#ffd334',paper='#fffaeb',aqua='#5affe3',ink='#142849'
const svg=(w,h,s)=>Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`)
const rect=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const txt=(x,y,m,size,c=paper,weight=800,a='middle')=>`<text x="${x}" y="${y}" text-anchor="${a}" font-family="Avenir Next,Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${c}">${m}</text>`
const image=(input,left,top)=>({input,left,top})
const plate=s=>image(svg(1600,900,s),0,0)
const rounded=async(src,x,y,w,h,r)=>image(await src.resize(w,h).composite([{input:svg(w,h,rect(0,0,w,h,r,'white')),blend:'dest-in'}]).png().toBuffer(),x,y)
const floor=(x,y,w=310,from=0)=>sharp('assets/floor.webp').resize(310,62,{fit:'fill'}).png().toBuffer().then(b=>sharp(b).extract({left:from,width:w,height:62,top:0}).png().toBuffer()).then(b=>image(b,x,y))
const star=(x,y,r)=>`<path transform="translate(${x} ${y}) scale(${r/20})" d="M0 -22 Q2 -2 19 0 Q2 2 0 22 Q-2 2 -19 0 Q-2 -2 0 -22" fill="#fff7a0" stroke="#ffc117" stroke-width="2"/>`
const how=[['Watch the crane','The floor slides side to side.','Wait until the edges line up.'],['Time your drop','Tap DROP or press Space','or Enter to place the floor.'],['Keep stacking','A Perfect landing keeps','the entire floor intact.']]
const score=[['Partial landing','The overhang falls away.','Your next floor is narrower.'],['First Perfect','Match the edges to keep','the full width and start a streak.'],['Perfect streak','Get 1 extra point for every','consecutive Perfect after the first.']]
async function run(){
const logo=await sharp('media/nakalite/tower-stack-logo.png').trim().png().toBuffer()
const brand=w=>sharp(logo).resize(w).png().toBuffer()
fs.writeFileSync(out+'tower-city-logo.png',await brand(740))
await sharp(work+'tsWide.png').jpeg(jpg).toFile(out+'tower-garden-cover.jpg')
await sharp(work+'tsPortrait.png').composite([image(await brand(565),229,33)]).jpeg(jpg).toFile(out+'tower-marina-portrait.jpg')
for(let intro of [true,false]){
let bg=`<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#112451"/><stop offset=".59" stop-color="#285498"/><stop offset="1" stop-color="#0a1b41"/></linearGradient><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" stroke="white" fill="none" opacity=".10" stroke-width="2"/></pattern><pattern id="bar" width="60" height="25" patternUnits="userSpaceOnUse" patternTransform="skewX(-30)"><path fill="#ffd12c" d="M0 0H30V25H0z"/></pattern></defs>`+rect(0,0,1600,900,0,'url(#sky)')+rect(0,0,1600,900,0,'url(#grid)')+rect(0,0,1600,12,0,'url(#bar)')
let fg='', layers=[image(await brand(205),64,22)]
let title=intro?'HOW TO PLAY':'SCORING GUIDE'
bg+=txt(800,121,title,74,navy,900)+txt(800,114,title,74,paper,900)+txt(1537,80,'2–6 PLAYERS',27,gold,900,'end')+txt(1537,118,'3 ROUNDS',27,paper,850,'end')
for(let [i,[label,a,b]] of (intro?how:score).entries()){
let x=49+508*i,c=x+243
bg+=rect(x-4,172,494,557,32,navy)+rect(x,169,486,547,29,paper)
if(intro){
layers.push(await rounded(sharp(work+'tsStory.png').extract({left:8+724*i,top:28,width:708,height:655}),x+8,177,470,385,21))
fg+=`<circle cx="${x+58}" cy="519" r="44" fill="${paper}"/><circle cx="${x+58}" cy="519" r="37" fill="${gold}"/>`+txt(x+58,536,i+1,48,navy,900)
}else{
let shades=['#1866a8','#5a509e','#21316c']
bg+=rect(x+8,177,470,363,21,shades[i])+rect(x+8,177,470,363,21,'url(#grid)')
let left=c-155
for(let j of [0,1])layers.push(await floor(left,461-j*62))
if(i===0){
layers.push(await floor(left+87,337,223))
const scrap=await floor(0,0,87,223)
const cut=await sharp(scrap.input).rotate(21,{background:'#00000000'}).resize(74).png().toBuffer()
layers.push(image(cut,left+157+160,370))
fg+=`<path d="M${left+310} 316v87" stroke="#ffed9d" stroke-dasharray="7 5" stroke-width="4"/><path d="M${left+352} 434v38m-11-11 11 11 11-11" stroke="#ffd334" stroke-width="6" fill="none" stroke-linecap="round"/>`
}else{
layers.push(await floor(left,337))
if(i===2)layers.push(await floor(left,275))
let y=i===1?399:337
fg+=rect(left,y-4,310,8,3,gold)+star(left,y,24)+star(left+310,y,24)+star(left-29,y-30,12)+star(left+337,y-33,13)
}
fg+=rect(c-110,202,220,59,29,i===2?gold:aqua)+txt(c,244,i===2?'+2 POINTS':'+1 POINT',32,navy,900)
}
fg+=txt(c,605,label,39,navy,900)+txt(c,649,a,26,ink,600)+txt(c,683,b,26,ink,600)
}
if(intro)fg+=txt(800,796,'You have 90 seconds per round. A complete miss ends your round early.',32,paper,700)+txt(800,857,'Highest total score across all 3 rounds wins!',40,gold,900)
else fg+=txt(800,795,'A partial landing or a new round resets your streak. You keep your points.',31,paper,700)+txt(800,859,'3 Perfect drops in a row = 3 floors + 2 bonus points = 5 points',37,gold,900)
await sharp({create:{width:1600,height:900,channels:3,background:navy}}).composite([plate(bg),...layers,plate(fg)]).jpeg(jpg).toFile(gallery+(intro?'tower-play-en.jpg':'tower-score-en.jpg'))
}
let shots=['high14','theme2','theme3','high40'],names=['garden','sunset','neon','moon']
for(let [i,s] of shots.entries())await sharp('output/playwright/'+s+'.png').jpeg(jpg).toFile(gallery+'tower-'+names[i]+'.jpg')
let pics=await Promise.all(['play','score'].map(async(n,i)=>image(await sharp(gallery+'tower-'+n+'-en.jpg').resize(960).png().toBuffer(),0,i*547)))
await sharp({create:{width:960,height:1087,channels:3,background:navy}}).composite(pics).jpeg(jpg).toFile(work+'guides.jpg')
const posters=[image(await sharp(out+'tower-garden-cover.jpg').resize(1080).png().toBuffer(),0,0),image(await sharp(out+'tower-marina-portrait.jpg').resize(360).png().toBuffer(),1088,0)]
for(let [i,n] of names.entries())posters.push(image(await sharp(gallery+'tower-'+n+'.jpg').resize(264,165).png().toBuffer(),272*i,368))
await sharp({create:{width:1448,height:540,channels:3,background:navy}}).composite(posters).jpeg(jpg).toFile(work+'catalog.jpg')
}
run()
