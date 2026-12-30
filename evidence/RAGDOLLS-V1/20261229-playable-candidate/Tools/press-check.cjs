const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");
async function check(){
  const b=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]});
  const out=process.argv[2];
  fs.mkdirSync(out);
  const errors=[];
  try{
    const p=await b.newPage({viewport:{width:1360,height:880}});
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto("http://127.0.0.1:8086/?measure=1");
    await p.waitForFunction(()=>window.v1_stats&&window.v1_ready);
    await p.getByRole("button",{name:"Press",exact:true}).click();
    const before=await p.evaluate(()=>window.v1_stats);
    const bounds=await p.locator("canvas").boundingBox();
    await p.mouse.move(bounds.x+before.chest[0]*bounds.width,bounds.y+(1-before.chest[1])*bounds.height);
    const began=Date.now();
    await p.mouse.down();
    await p.waitForFunction(()=>window.v1_stats.depthMm>=2.5,null,{timeout:5000});
    const after=await p.evaluate(()=>window.v1_stats);
    const observedMs=Date.now()-began;
    await p.screenshot({path:path.join(out,"loaded.png")});
    await p.mouse.up();
    const releasedAt=Date.now();
    await p.waitForFunction(()=>window.v1_stats.depthMm<.1,null,{timeout:5000});
    const released=await p.evaluate(()=>window.v1_stats);
    if(before.nudges!==after.nudges||before.nudges!==released.nudges||errors.length)throw Error("Visual-only probe check failed");
    fs.writeFileSync(path.join(out,"probe.json"),JSON.stringify({
      renderer:await p.evaluate(()=>window.v1Renderer),before,after,released,observedMs,
      observedReleaseMs:Date.now()-releasedAt,telemetryPollingMs:250,errors
    },null,2),{flag:"wx"});
  }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
