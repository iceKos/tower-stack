const sharp=require('../../../shopping-cart-chaos/node_modules/sharp')
const fs=require('fs'),w=400,h=235,files=['cover.jpg','portrait.jpg','logo.png'].map(n=>'media/nakalite/tower-stack-'+n).concat(fs.readdirSync('output/playwright').filter(n=>n.endsWith('.png')).map(n=>'output/playwright/'+n))
console.log(files)
Promise.all(files.map(async (f,i)=>({left:i%3*w,top:Math.floor(i/3)*h,input:await sharp(f).resize(w-4,h-4,{fit:'contain',background:'#213459'}).png().toBuffer()}))).then(l=>sharp({create:{width:w*3,height:h*Math.ceil(l.length/3),channels:3,background:'#213459'}}).composite(l).jpeg({quality:92}).toFile('output/naka-review/old.jpg'))
