const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");

async function main(){
  const [url,out,...options]=process.argv.slice(2);
  const durations=options.length?options.map(Number):[10,30,60];
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:"chrome",
    args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  try{
    for(const duration of durations){
      const errors=[];
      const page=await browser.newPage({viewport:{width:1120,height:740}});
      page.on("pageerror",err=>errors.push(err.message));
      page.on("console",message=>{if(message.type()==="error"&&!message.text().includes("favicon"))errors.push(message.text())});
      try{
        await page.goto(url+"?measure=1");
        await page.waitForFunction(()=>window.h5_h6Startup?.passed&&window.h5_h6ModesReady,null,{timeout:90000});
        const device=await page.evaluate(()=>({gpu:window.v1Renderer,agent:navigator.userAgent,
          startup:window.h5_h6Startup}));
        if(!device.gpu?.renderer||/swiftshader|warp|llvmpipe/i.test(device.gpu.renderer))throw Error("No hardware WebGL");
        await page.evaluate(sec=>{
          window.v1Frames.length=0;
          window.h5Command("RunHuman006Quiet",String(sec));
        },duration);
        await page.waitForFunction(()=>window.h5_h6Quiet,null,{timeout:(duration+60)*1000});
        const data=await page.evaluate(()=>({trace:window.h5_h6Quiet,frames:window.v1Frames.filter(f=>f.draws>0),
          allocated:window.v1_stats?.allocated,reserved:window.v1_stats?.reserved,heap:performance.memory?.usedJSHeapSize}));
        fs.writeFileSync(path.join(out,"quiet-"+duration+".json"),JSON.stringify(data.trace)+"\n");
        delete data.trace;
        fs.writeFileSync(path.join(out,"quiet-"+duration+"-browser.json"),
          JSON.stringify({device,chrome:browser.version(),...data,errors},null,2)+"\n");
        await page.screenshot({path:path.join(out,"quiet-"+duration+".png")});
        const verdict=await page.evaluate(()=>window.h5_h6Quiet.passed);
        console.log(duration,"seconds",verdict?"passed":"failed");
        if(!verdict){process.exitCode=1;break;}
      }catch(error){
        fs.writeFileSync(path.join(out,"quiet-"+duration+"-failure.json"),JSON.stringify({failure:error.message,errors}));
        process.exitCode=1;
        break;
      }finally{await page.close()}
    }
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
