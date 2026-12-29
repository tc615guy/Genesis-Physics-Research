// Localhost only. Supply Playwright via NODE_PATH. Never posts results.
const fs = require("node:fs"), path = require("node:path");
const { chromium } = require("playwright");
(async()=>{
  const out = process.argv[2];
  fs.mkdirSync(out);
  const browser = await chromium.launch({channel:"chrome",headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page = await browser.newPage({viewport:{width:1180,height:850}});
  const meta={browser:browser.version(),start:new Date().toISOString(),renderer:"SwiftShader requested",errors:[],screens:[]};
  page.on("pageerror",e=>meta.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"&&!m.text().includes("favicon"))meta.errors.push(m.text())});
  try {
    await page.goto("http://127.0.0.1:8084/");
    for (const target of [154,377,650,880]){
      await page.waitForFunction(n=>window.h3Tick>=n,target,{timeout:180000});
      const tick = await page.evaluate(()=>window.h3Tick);
      meta.screens.push(tick);
      await page.screenshot({path:path.join(out,"tick-"+tick+".png")});
    }
    await page.waitForFunction(()=>window.h3Lab && window.h3Lab.firm,null,{timeout:60000});
    const records=await page.evaluate(()=>window.h3Lab);
    for (const key of ["soft","firm"]) {
      fs.writeFileSync(path.join(out,key+".csv"),records[key],{flag:"wx"});
      if (records[key].trim().split("\n").length!==481)throw new Error(key+" incomplete");
    }
    meta.complete=true;
  } finally {
    fs.writeFileSync(path.join(out,"chrome.json"),JSON.stringify(meta,null,2));
    console.log(meta);
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
