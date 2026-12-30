// Run the same fixed-step gesture for A and B and measure actual Chrome interactions.
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");

async function main(){
  const [url,out,hz]=process.argv.slice(2);
  fs.mkdirSync(out);
  const browser=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  const page=await browser.newPage({viewport:{width:1120,height:740}});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  page.on("console",msg=>{
    if(msg.type()==="error"&&!msg.text().includes("favicon"))errors.push(msg.text());
  });
  const save=(name,obj)=>fs.writeFileSync(path.join(out,name+".json"),JSON.stringify(obj,null,2)+"\n",{flag:"wx"});
  try{
    await page.goto(url+"?measure=1");
    await page.waitForFunction(()=>window.v1_stats&&window.h5_mode,null,{timeout:90000});
    if(hz)await page.evaluate(value=>window.h5Command("SetRate",value),hz);
    const device=await page.evaluate(()=>({gpu:window.v1Renderer,agent:navigator.userAgent,deviceMemory:navigator.deviceMemory}));
    if(!device.gpu?.renderer||/swiftshader|warp|llvmpipe/i.test(device.gpu.renderer))throw Error("Hardware WebGL unavailable");
    const deviceVersion=browser.version();
    const command=(name)=>page.evaluate(name=>window.h5Command(name),name);
    const button=(text)=>page.getByRole("button",{name:text,exact:true});
    await page.evaluate(()=>{
      const canvas=document.querySelector("canvas"), hold=document.querySelector("#hold");
      window.h5Feedback=[];
      let began;
      canvas.addEventListener("pointerdown",()=>{began=performance.now()},true);
      new MutationObserver(()=>{
        if(began===undefined||hold.hidden)return;
        window.h5Feedback.push({ms:performance.now()-began,label:hold.textContent});
        began=undefined;
      }).observe(hold,{attributes:true,childList:true,subtree:true});
    });
    const captures={};
    for(const [name,caption,experimental] of [["A","A · Original",false],["B","B · Calibrated",true]]){
      await button(caption).click();
      await page.waitForFunction(expected=>window.h5_mode.experimental===expected,experimental);
      await command("CaptureBody");
      await page.waitForFunction(expected=>window.h5_anatomy?.experimental===expected,experimental);
      save(name+"-anatomy",await page.evaluate(()=>window.h5_anatomy));
      await page.waitForTimeout(1450);
      await page.screenshot({path:path.join(out,name+"-rest.png")});

      const manual=[];
      for(let i=0;i<3;i++){
        await button("Reset").click();
        await page.waitForTimeout(1450);
        const pose=await page.evaluate(()=>window.v1_stats);
        const hit=pose.targets.find(t=>t.id==="hand_L").uv;
        const box=await page.locator("canvas").boundingBox();
        const x=box.x+hit[0]*box.width,y=box.y+(1-hit[1])*box.height;
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x,box.y+70,{steps:12});
        await page.waitForTimeout(360);
        const held=await page.evaluate(()=>window.v1_stats);
        if(i===0)await page.screenshot({path:path.join(out,name+"-mouse.png")});
        await page.mouse.up();
        await page.waitForTimeout(320);
        const released=await page.evaluate(()=>window.v1_stats);
        manual.push({held:held.held,clearance:held.minBodyY,released:!released.grabbed,
          feedback:await page.evaluate(()=>window.h5Feedback.at(-1))});
      }
      await page.evaluate(()=>{window.h5_demo=null;window.v1Frames.length=0});
      await button("Repeat lift").click();
      await page.waitForTimeout(1550);
      await page.screenshot({path:path.join(out,name+"-fixture-gesture.png")});
      await page.waitForFunction(()=>window.h5_demo,null,{timeout:8000});
      const run=await page.evaluate(()=>({
        demo:window.h5_demo,frames:window.v1Frames.filter(frame=>frame.draws>0),
        allocated:window.v1_stats.allocated,reserved:window.v1_stats.reserved,
        jsHeap:performance.memory?.usedJSHeapSize??null
      }));
      save(name+"-gesture",run.demo);
      captures[name]={manual,drawnFrames:run.frames,allocated:run.allocated,reserved:run.reserved,jsHeap:run.jsHeap};
    }
    for(const [body,key,file] of [["original","followupA","live-A"],
      ["historical","followupHistorical","live-PR14-B"],["experimental","followupB","live-B"]]){
      await page.evaluate(body=>window.h5Command("MeasureLiveHip",body),body);
      await page.waitForFunction(key=>window["h5_"+key],key,{timeout:10000});
      save(file,await page.evaluate(key=>window["h5_"+key],key));
    }
    await command("RunFollowup");
    await page.waitForFunction(()=>window.h5_followup,null,{timeout:60000});
    save("fixtures",await page.evaluate(()=>window.h5_followup));
    await button("A · Original").click();
    await page.waitForFunction(()=>!window.h5_mode.experimental);
    await command("CaptureBody");
    await page.waitForFunction(()=>!window.h5_anatomy.experimental);
    const returned=await page.evaluate(()=>window.h5_anatomy);
    const original=JSON.parse(fs.readFileSync(path.join(out,"A-anatomy.json"),"utf8"));
    const originalRestored=JSON.stringify(returned)===JSON.stringify(original);
    save("browser",{device,deviceVersion,captures,errors,originalRestored});
    if(!originalRestored)throw Error("A anatomy differed after switching back from B");
    if(errors.length)throw Error(errors.join("\n"));
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
