// Exercise the visible workshop through real Chrome mouse events.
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
  try{
    await page.goto(url+"?measure=1");
    await page.waitForFunction(()=>window.v1_stats&&window.h5_mode,null,{timeout:90000});
    if(hz)await page.evaluate(value=>window.h5Command("SetRate",value),hz);
    const get=()=>page.evaluate(()=>window.v1_stats);
    const button=name=>page.getByRole("button",{name,exact:true});
    const bounds=await page.locator("canvas").boundingBox();
    const result={requestedHz:hz?Number(hz):null,gpu:await page.evaluate(()=>window.v1Renderer),errors,modes:{}};
    for(const [label,title] of [["A","A · Original"],["B","B · Calibrated"]]){
      await button(title).click();
      await page.waitForFunction(b=>window.h5_mode.experimental===b,label==="B");
      const rows=[];
      for(const [target,center,accepted] of [
        ["wrist","hand_L",["hand_L"]],
        ["ankle","foot_R",["foot_R"]],
        ["torso","middle_trunk",["middle_trunk","upper_trunk","pelvis"]],
        ["prop","Foam block",["Foam block"]]
      ]){
        await button("Reset").click();
        await page.waitForTimeout(1400);
        const before=await get();
        const uv=before.targets.find(x=>x.id===center).uv;
        const x=bounds.x+bounds.width*uv[0];
        const y=bounds.y+bounds.height*(1-uv[1]);
        await page.mouse.move(x,y);
        await page.mouse.down();
        const endY=target==="prop"?y-120:bounds.y+46;
        await page.mouse.move(x,endY,{steps:14});
        await page.waitForTimeout(520);
        const held=await get();
        await page.screenshot({path:path.join(out,label+"-"+target+"-held.png")});
        await page.mouse.up();
        await page.waitForTimeout(550);
        const released=await get();
        await page.screenshot({path:path.join(out,label+"-"+target+"-released.png")});
        rows.push({target,hit:held.held,contactMatches:accepted.includes(held.held),
          heldFloorClearanceM:held.minBodyY,propLiftM:held.propY-before.propY,
          released:!released.grabbed,releasedFloorClearanceM:released.minBodyY});
      }
      // A keyboard reset at mid-grab exercises the UI cancellation path.
      await button("Reset").click();
      await page.waitForTimeout(650);
      let uv=(await get()).prop;
      await page.mouse.move(bounds.x+bounds.width*uv[0],bounds.y+bounds.height*(1-uv[1]));
      await page.mouse.down();
      await page.waitForTimeout(270);
      const beforeReset=await get();
      await page.keyboard.press("r");
      await page.waitForTimeout(270);
      const afterReset=await get();
      await page.mouse.up();
      result.modes[label]={rows,resetClearedGrab:beforeReset.grabbed&&!afterReset.grabbed&&!afterReset.paused,resetMs:afterReset.resetMs};
    }
    fs.writeFileSync(path.join(out,"interactions.json"),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
    const unsuccessful=Object.entries(result.modes).flatMap(([mode,report])=>[
      ...report.rows.filter(row=>!row.contactMatches||!row.released).map(row=>mode+" "+row.target),
      ...(!report.resetClearedGrab?[mode+" reset while held"]:[])
    ]);
    if(unsuccessful.length)throw Error("Interaction checks to review: "+unsuccessful.join(", "));
    if(errors.length)throw Error(errors.join("\n"));
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1});
