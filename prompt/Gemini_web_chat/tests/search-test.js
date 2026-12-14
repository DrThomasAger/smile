const {chromium}=require('playwright');
(async()=>{const headless=!process.env.DISPLAY;const b=await chromium.launch({headless});const p=await b.newPage({viewport:{width:430,height:900}});
await p.goto('file://'+require("path").resolve(process.argv[2]));
const cases=[["Hara",2],["hara",2],["char",4],["characters",1],["sangha",1],["unborn",1],["Hara stillness",1],["lotusblossom",0],["",144]];
for(const [q,exp] of cases){await p.fill('#q',q);await p.waitForTimeout(50);const n=await p.textContent('#n');const k=q?parseInt(n):144;
 const hdrs=await p.$$eval('article',as=>as.filter(a=>a.style.display!=='none').map(a=>a.querySelector('h3').textContent.trim()));
 console.log(JSON.stringify({q,count:k,expected:exp,pass:exp===null||exp===k,cards:hdrs.slice(0,6)}));}
console.log('headless',headless);await b.close()})()
