const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");

async function main(){
  const [url,out]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:"chrome",
    args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  const page=await browser.newPage({viewport:{width:1120,height:740},recordVideo:{dir:path.join(out,"video")}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",msg=>{if(msg.type()==="error"&&!msg.text().includes("favicon"))errors.push(msg.text())});
  const measured=[];
  let failure,startup,device,frames,snapshot;
  try{
    await page.goto(url+"?measure=1");
    await page.waitForFunction(()=>window.h5_h6Startup&&window.h5_h6ModesReady&&window.v1_stats,null,{timeout:90000});
    startup=await page.evaluate(()=>window.h5_h6Startup);
    device=await page.evaluate(()=>({gpu:window.v1Renderer,agent:navigator.userAgent}));
    if(!startup.passed)throw Error(startup.failure);
    if(!device.gpu?.renderer||/swiftshader|warp|llvmpipe/i.test(device.gpu.renderer))throw Error("Hardware WebGL unavailable");
    await page.getByRole("button",{name:"Options",exact:true}).click();
    await page.getByRole("button",{name:"Telemetry",exact:true}).click();
    await page.getByRole("button",{name:"Options",exact:true}).click();
    await page.evaluate(()=>{window.v1Frames.length=0});
    // The reset seeds a fresh physical stance. Every subsequent mode change
    // and grab in the observed sequence preserves the live body.
    await page.getByRole("button",{name:"Active",exact:true}).click();
    await page.waitForFunction(()=>window.h5_h6Mode?.mode==="Active");
    await page.getByRole("button",{name:"Reset",exact:true}).click();
    for(const mode of ["Active","Relaxed","Passive"]){
      const start=Date.now();
      if(mode!=="Active")await page.getByRole("button",{name:mode,exact:true}).click();
      await page.waitForFunction(mode=>window.h5_h6Mode?.mode===mode,mode);
      const entry={mode,modeFeedbackMs:Date.now()-start,grabs:[]};
      measured.push(entry);
      await page.waitForTimeout(600);
      for(const part of ["hand_L","foot_R","upper_trunk"]){
        try{
          const mark=await page.evaluate(id=>window.v1_stats.targets.find(t=>t.id===id)?.uv,part);
          if(!mark)throw Error("No visible "+part+" target");
          const canvas=await page.locator("canvas").boundingBox();
          const x=canvas.x+mark[0]*canvas.width,y=canvas.y+(1-mark[1])*canvas.height;
          const target=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName,[x,y]);
          if(target!=="CANVAS")throw Error("Target covered by "+target);
          await page.mouse.move(x,y);
          const pressed=Date.now();
          await page.mouse.down();
          await page.waitForFunction(()=>!document.querySelector("#hold").hidden,null,{timeout:1600});
          const latency=Date.now()-pressed;
          await page.mouse.move(x,Math.max(65,y-210),{steps:12});
          await page.waitForTimeout(280);
          const held=await page.evaluate(()=>({part:window.v1_stats.held,maximum:window.h5_h6Telemetry?.work}));
          await page.mouse.up();
          await page.waitForFunction(()=>!window.v1_stats.grabbed,null,{timeout:1200});
          await page.waitForTimeout(320);
          entry.grabs.push({target:part,held,latency,release:await page.evaluate(()=>window.h5_h6Telemetry)});
        }catch(error){
          entry.grabs.push({target:part,failure:error.message});
          await page.mouse.up();
        }
      }
    }
    await page.screenshot({path:path.join(out,"modes-after.png")});
    frames=await page.evaluate(()=>window.v1Frames.filter(f=>f.draws>0));
    snapshot=await page.evaluate(()=>({allocated:window.v1_stats.allocated,reserved:window.v1_stats.reserved,
      heap:performance.memory?.usedJSHeapSize}));
  }catch(error){failure=error.message;process.exitCode=1;}
  finally{
    fs.writeFileSync(path.join(out,"modes-browser.json"),JSON.stringify({startup,device,chrome:browser.version(),
      errors,measured,frames,snapshot,failure},null,2)+"\n");
    const clip=page.video();
    await page.close();
    if(clip)await clip.saveAs(path.join(out,"mode-interactions.webm"));
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
