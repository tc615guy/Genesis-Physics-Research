const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");

async function main() {
  const [url,out,...requested] = process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:"chrome",
    args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  const save=(file,data)=>fs.writeFileSync(path.join(out,file+".json"),JSON.stringify(data)+"\n",{flag:"wx"});
  try {
    const gestures=requested.length?requested:["ankle","ankle-fold","wrist-fold","torso","ui"];
    for(const gesture of gestures){
      const page=await browser.newPage({viewport:{width:1120,height:740}});
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      page.on("console",msg=>{
        if(msg.type()==="error"&&!msg.text().includes("favicon"))errors.push(msg.text());
      });
      const id="h6-passive-"+gesture;
      try{
        await page.goto(url+"?measure=1");
        await page.waitForFunction(()=>window.v1_stats&&window.h5_h6Startup,null,{timeout:90000});
        const startup=await page.evaluate(()=>window.h5_h6Startup);
        const device=await page.evaluate(()=>({gpu:window.v1Renderer,agent:navigator.userAgent}));
        if(!startup.passed)throw Error(startup.failure);
        if(!device.gpu?.renderer||/swiftshader|warp|llvmpipe/i.test(device.gpu.renderer))throw Error("No hardware WebGL");
        await page.evaluate(()=>{window.v1Frames.length=0});
        let outcomes=[];
        if(gesture!=="ui"){
          await page.evaluate(spec=>window.h5Command("BeginThrowProbe",spec),[id,120,gesture,"F"].join(","));
          await page.waitForFunction(name=>window.h5_throwDone?.id===name,id,{timeout:40000});
          const trace=await page.evaluate(()=>window.h5_throwTrace);
          save(id,trace);
          if(trace.failure)throw Error(trace.failure);
        }else{
          for(const joint of ["hand_L","foot_R","upper_trunk"]){
            await page.getByRole("button",{name:"Reset",exact:true}).click();
            await page.waitForTimeout(1200);
            const [u,v]=await page.evaluate(joint=>window.v1_stats.targets.find(x=>x.id===joint).uv,joint);
            const rect=await page.locator("canvas").boundingBox();
            const x=rect.x+u*rect.width,y=rect.y+(1-v)*rect.height;
            await page.mouse.move(x,y);
            const start=performance.now();
            await page.mouse.down();
            await page.waitForFunction(()=>!document.querySelector("#hold").hidden,null,{timeout:1800});
            const feedbackMs=performance.now()-start;
            await page.mouse.move(x,rect.y+.095*rect.height,{steps:16});
            await page.waitForTimeout(450);
            const held=await page.evaluate(()=>window.v1_stats.held);
            await page.screenshot({path:path.join(out,id+"-"+joint+".png")});
            await page.mouse.up();
            await page.waitForFunction(()=>!window.v1_stats.grabbed,null,{timeout:1800});
            outcomes.push({joint,held,feedbackMs});
          }
        }
        const stats=await page.evaluate(()=>({frames:window.v1Frames.filter(f=>f.draws>0),
          allocated:window.v1_stats.allocated,reserved:window.v1_stats.reserved,heap:performance.memory?.usedJSHeapSize}));
        save(id+"-browser",{startup,device,chrome:browser.version(),errors,outcomes,stats});
        console.log(id,"captured",errors.length,"browser errors");
      }catch(err){
        save(id+"-failed",{failure:err.message,errors});
        console.error(id,err.message);
        process.exitCode=1;
      }finally{await page.close()}
    }
  }finally{await browser.close()}
}

main().catch(error=>{console.error(error);process.exitCode=1});
