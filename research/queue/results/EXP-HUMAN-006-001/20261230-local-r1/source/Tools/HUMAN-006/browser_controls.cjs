const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");

async function main(){
  const [url,out]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:"chrome",
    args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  const page=await browser.newPage({viewport:{width:1120,height:740}});
  const errors=[];
  const evidence={slider:[],speed:[]};
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",msg=>{if(msg.type()==="error"&&!msg.text().includes("favicon"))errors.push(msg.text())});
  try{
    await page.goto(url+"?measure=1");
    await page.waitForFunction(()=>window.h5_h6Startup?.passed&&window.h5_h6ModesReady,null,{timeout:90000});
    const choose=async name=>page.getByRole("button",{name,exact:true}).click();
    await choose("Active");
    await choose("Reset");
    await choose("Options");
    await choose("Telemetry");
    await page.waitForFunction(()=>window.h5_h6Telemetry?.activations?.length===37);
    for(const scale of [1,.5,.25,0]){
      await page.locator("#activation").evaluate((slider,value)=>{
        slider.value=String(value);
        slider.dispatchEvent(new Event("input",{bubbles:true}));
      },scale);
      await page.waitForTimeout(230);
      evidence.slider.push(await page.evaluate(scale=>{
        const reading=window.h5_h6Telemetry;
        const average=values=>values.reduce((a,b)=>a+b,0)/values.length;
        return {scale,averageAgonist:average(reading.activations),averageAntagonist:average(reading.opposingActivations),
          peakTorque:Math.max(...reading.activeTorques.map(Math.abs)),floorForce:reading.grfLeft+reading.grfRight};
      },scale));
    }
    await page.screenshot({path:path.join(out,"activation-and-telemetry.png")});
    for(const selected of [.5,.25,1]){
      await page.locator('[data-action="slow"]').click();
      await page.waitForFunction(rate=>window.v1_stats?.rate===rate,selected);
      evidence.speed.push(selected);
    }
    await choose("Pause");
    await page.waitForFunction(()=>window.v1_stats.paused);
    const before=await page.evaluate(()=>window.v1_stats.targets.find(x=>x.id==="head_neck").uv);
    await page.mouse.move(175,360);
    await page.mouse.down({button:"right"});
    await page.mouse.move(250,400,{steps:10});
    await page.mouse.up({button:"right"});
    await page.mouse.wheel(0,260);
    await page.waitForTimeout(250);
    const after=await page.evaluate(()=>window.v1_stats.targets.find(x=>x.id==="head_neck").uv);
    evidence.camera={before,after};
    await choose("Resume");
    await page.waitForFunction(()=>!window.v1_stats.paused);
    await choose("Replay");
    await page.waitForFunction(()=>window.v1_stats.replay);
    await choose("Replay");
    await page.waitForFunction(()=>!window.v1_stats.replay);
    evidence.replayToggled=true;
    const generation=await page.evaluate(()=>window.h5_mode.generation);
    const start=Date.now();
    await choose("Reset");
    await page.waitForFunction(prior=>window.h5_mode.generation>prior&&!window.v1_stats.grabbed,generation);
    evidence.resetMs=Date.now()-start;
  }catch(error){evidence.failure=error.message;process.exitCode=1;}
  finally{
    evidence.errors=errors;
    fs.writeFileSync(path.join(out,"controls.json"),JSON.stringify(evidence,null,2)+"\n");
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
