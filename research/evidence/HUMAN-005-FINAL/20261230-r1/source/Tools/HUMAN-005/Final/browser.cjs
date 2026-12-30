const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const rates = [120, 240, 480];
const experiments = [
  ...["B", "C", "G", "F", "I"].flatMap(variant => rates.map(hz => [variant, "ankle", hz])),
  ...["B", "F", "I"].flatMap(variant => ["wrist-fold", "ankle-fold", "torso"].flatMap(gesture =>
    rates.map(hz => [variant, gesture, hz]))),
  ...["B-zero-elastic", "F-zero-elastic", "F-no-stops", "I-no-stops"].flatMap(variant =>
    rates.map(hz => [variant, "ankle", hz])),
  ...["F", "I"].flatMap(variant => ["wrist-repeat", "ankle-repeat", "torso-repeat"].flatMap(gesture =>
    rates.map(hz => [variant, gesture, hz]))),
];

const waitFor = { timeout: 90000 };
const precise = process.env.H5_PROBE_MODE === "visible";
const videos = process.env.H5_PROBE_VIDEO === "1";

async function interact(page, limb, rep, longLift = false) {
  // Use the actual pointer input, visible hold feedback and Reset button.
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.waitForTimeout(1100);
  const result = await page.evaluate(name => ({
    target: window.v1_stats.targets.find(t => t.id === name)?.uv,
    initial: window.v1_stats.minBodyY,
    generation: window.h5_mode.generation,
  }), limb);
  if (!result.target) throw Error("No rendered selection target for " + limb);
  const canvas = await page.locator("canvas").boundingBox();
  const x = canvas.x + result.target[0]*canvas.width;
  const y = canvas.y + (1-result.target[1])*canvas.height;
  const begin = Date.now();
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.waitForFunction(() => !document.querySelector("#hold").hidden, null, {timeout: 1500});
  const inputResponseMs = Date.now()-begin;
  const top = canvas.y + (longLift ? .018 : .082)*canvas.height;
  const pan = longLift ? 0 : rep%2===0 ? -.07 : .07;
  const moving = Date.now();
  for (let tick=1;tick<=10;tick++) {
    await page.waitForTimeout(Math.max(0,moving+tick*(longLift?52:28)-Date.now()));
    await page.mouse.move(x+pan*canvas.width*tick/10,y+(top-y)*tick/10);
  }
  let peakClearance = -Infinity;
  for(let sample=0;sample<(longLift?15:5);sample++) {
    await page.waitForTimeout(longLift?105:130);
    const height=await page.evaluate(()=>window.v1_stats.minBodyY);
    peakClearance=Math.max(peakClearance,height);
  }
  const hold = await page.evaluate(() => ({ id: window.v1_stats.held, clearance: window.v1_stats.minBodyY,
                                            feedback: document.querySelector("#hold").textContent }));
  await page.mouse.up();
  await page.waitForFunction(() => !window.v1_stats.grabbed,null,{timeout:1500});
  await page.waitForTimeout(1000);
  const release = await page.evaluate(() => ({ clearance: window.v1_stats.minBodyY, grabbed: window.v1_stats.grabbed }));
  const resetStart = Date.now();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.waitForFunction(generation => window.h5_mode.generation>generation && !window.v1_stats.grabbed,
    result.generation,{timeout:1500});
  return { limb, rep, inputResponseMs, resetMs:Date.now()-resetStart, hold, release, peakClearance, initialClearance:result.initial };
}

async function capture(url, out, cases) {
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({
    channel:"chrome",
    headless:!precise,
    args:["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"]
  });
  const save=(name,obj)=>fs.writeFileSync(path.join(out,name+".json"),JSON.stringify(obj)+"\n",{flag:"wx"});
  try {
    for (const [variant, gesture, hz] of cases) {
      const id=[variant,gesture,hz].join("-");
      const recordVideo=videos?{dir:path.join(out,"video")}:undefined;
      const page=await browser.newPage({viewport:{width:1120,height:740},recordVideo});
      const errors=new Map();
      const log=message=>errors.set(message,(errors.get(message)||0)+1);
      page.on("pageerror",error=>log(error.message));
      page.on("console",event=>{
        if(event.type()==="error"&&!event.text().includes("favicon"))log(event.text());
      });
      let device, failure, result, perf, trace;
      const startedUTC=new Date().toISOString();
      try {
        await page.goto(url+"?measure=1");
        await page.waitForFunction(()=>window.v1_stats&&window.h5_stability,null,waitFor);
        device=await page.evaluate(()=>({gpu:window.v1Renderer,agent:navigator.userAgent}));
        if(!device.gpu?.renderer||/swiftshader|warp|llvmpipe/i.test(device.gpu.renderer))throw Error("Hardware WebGL unavailable");
        await page.evaluate(()=>{window.v1Frames.length=0});
        if(gesture==="ui"||gesture==="lift-ui") {
          await page.evaluate(rate=>window.h5Command("SetRate",String(rate)),hz);
          const configuredVariant=await page.evaluate(()=>window.passiveStabilityConfig.variant);
          if(variant==="B"||variant===configuredVariant)
            await page.locator(`[data-body="${variant==="B"?"B":"F"}"]`).click();
          else await page.evaluate(value=>window.h5Command("SelectStableBody",value),variant);
          await page.waitForFunction(expected=>window.h5_stability?.variant===expected,variant,waitFor);
          const interactions=[];
          const longLift=gesture==="lift-ui";
          if(longLift) {
            await page.mouse.move(560,340);
            for(let i=0;i<3;i++) {
              await page.mouse.wheel(0,220);
              await page.waitForTimeout(80);
            }
          }
          for(let rep=0;rep<2;rep++) {
            for(const limb of ["hand_L","foot_R","upper_trunk"]){
              try {
                interactions.push(await interact(page,limb,rep,longLift));
              } catch(error) {
                interactions.push({limb,rep,failure:error.message});
                await page.mouse.up();
              }
            }
          }
          await page.screenshot({path:path.join(out,id+".png")});
          result={interactions};
        } else {
          await page.evaluate(spec=>window.h5Command("BeginThrowProbe",spec),[id,hz,gesture,variant].join(","));
          await page.waitForFunction(name=>window.h5_throwDone?.id===name,id,waitFor);
          perf=await page.evaluate(()=>({
            frames:window.v1Frames.filter(f=>f.draws>0),
            allocated:window.v1_stats.allocated,reserved:window.v1_stats.reserved,jsHeap:performance.memory?.usedJSHeapSize??null
          }));
          trace=await page.evaluate(()=>window.h5_throwTrace);
          if(!trace?.frames?.length)throw Error("No completed runtime trace");
          save(id,trace);
          result={frames:trace.frames.length,failure:trace.failure,grip:trace.grip};
        }
      } catch(error) {
        failure=error.message;
        process.exitCode=1;
      } finally {
        perf??=await page.evaluate(()=>({
          frames:window.v1Frames?.filter(f=>f.draws>0),
          allocated:window.v1_stats?.allocated,reserved:window.v1_stats?.reserved,jsHeap:performance.memory?.usedJSHeapSize??null
        })).catch(()=>null);
        save(id+"-browser",{startedUTC,device,chrome:browser.version(),errors:[...errors],failure,result,perf});
        console.log(id,failure||JSON.stringify(result));
        const clip=page.video();
        await page.close();
        if(clip)await clip.saveAs(path.join(out,id+".webm"));
      }
    }
  } finally {
    await browser.close();
  }
}

const [url,out,...selected]=process.argv.slice(2);
const cases=selected.length?selected.map(tag=>{
  const [,variant,gesture,rate]=tag.match(/^([BCFGIJDS](?:-zero-elastic|-no-stops|-no-self)?)-(.+)-(120|240|480)$/)||[];
  if(!variant)throw Error("Unrecognized case "+tag);
  return [variant,gesture,Number(rate)];
}):experiments;
capture(url,out,cases).catch(error=>{console.error(error);process.exitCode=1});
