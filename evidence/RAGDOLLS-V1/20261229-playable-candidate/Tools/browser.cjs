const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");
const target=process.argv[2];
const base="http://127.0.0.1:8086";
const args=["--enable-gpu","--use-angle=d3d11","--disable-software-rasterizer"];
function save(name,data){fs.writeFileSync(path.join(target,name),JSON.stringify(data,null,2),{flag:"wx"})}
function quantile(values,p){
    const sorted=[...values].sort((a,b)=>a-b);
    return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];
}
async function performance(page,seconds){
    const begin=await page.evaluate(()=>window.v1Frames.length);
    await page.waitForTimeout(seconds*1000);
    const frames=await page.evaluate(start=>window.v1Frames.slice(start),begin);
    const table=frames.filter(frame=>frame.draws>0);
    if(table.length<10)throw Error("Missing actual WebGL draw calls");
    return {recorded:frames.length,drawn:table.length,
        frameMs:{median:quantile(table.map(row=>row.ms),.5),p95:quantile(table.map(row=>row.ms),.95)},
        draws:{median:quantile(table.map(row=>row.draws),.5),max:Math.max(...table.map(row=>row.draws))}};
}
async function point(page,key){
    const p=await page.evaluate(key=>window.v1_stats[key],key);
    const rect=await page.locator("canvas").boundingBox();
    return {x:rect.x+p[0]*rect.width,y:rect.y+(1-p[1])*rect.height};
}
async function main(){
    fs.mkdirSync(target);
    const browser=await chromium.launch({channel:"chrome",headless:true,args});
    const errors=[];
    function observe(page,mode){
        page.on("pageerror",e=>errors.push(mode+" "+e.message));
        page.on("console",m=>{
            if(m.type()==="error"&&!/favicon/i.test(m.text()+" "+m.location().url))errors.push(mode+" "+m.text());
        });
    }
    try{
        const session=await browser.newBrowserCDPSession();
        const info=await session.send("SystemInfo.getInfo");
        const page=await browser.newPage({viewport:{width:1360,height:880}});
        observe(page,"desktop");
        await page.goto(base+"/?measure=1");
        await page.waitForFunction(()=>window.v1_ready&&window.v1_stats,null,{timeout:120000});
        const renderer=await page.evaluate(()=>window.v1Renderer);
        const hardware=!!renderer?.renderer&&!/swiftshader|software|llvmpipe|basic render/i.test(renderer.renderer);
        const scene=await page.evaluate(()=>window.v1_ready);
        save("device.json",{browser:browser.version(),renderer,hardware,gpu:{devices:info.gpu.devices,featureStatus:info.gpu.featureStatus}});
        const idle=await performance(page,3);
        await page.screenshot({path:path.join(target,"workshop.png")});
        const prop=await point(page,"prop");
        const originalHeight=await page.evaluate(()=>window.v1_stats.propY);
        await page.mouse.move(prop.x,prop.y);
        await page.mouse.down();
        await page.mouse.move(prop.x,prop.y-135,{steps:14});
        await page.waitForFunction(y=>window.v1_stats.grabbed&&window.v1_stats.propY>y+.06,originalHeight,{timeout:6500});
        const liftHeight=await page.evaluate(()=>window.v1_stats.propY);
        await page.mouse.up();
        await page.waitForFunction(()=>!window.v1_stats.grabbed);
        const chest=await point(page,"chest");
        await page.mouse.click(chest.x,chest.y);
        await page.waitForFunction(()=>window.v1_stats.nudges>=1,null,{timeout:6000});
        await page.getByRole("button",{name:"Press",exact:true}).click();
        const press=await point(page,"chest");
        const began=Date.now();
        await page.mouse.move(press.x,press.y);await page.mouse.down();
        await page.waitForFunction(()=>window.v1_stats.depthMm>=1,null,{timeout:6000});
        const probe={observationLatencyMs:Date.now()-began,statsPollMs:250,depthMm:await page.evaluate(()=>window.v1_stats.depthMm)};
        const underLoad=await performance(page,3);
        await page.screenshot({path:path.join(target,"compression.png")});
        await page.mouse.up();
        await page.waitForFunction(()=>window.v1_stats.depthMm<.15,null,{timeout:6000});
        await page.getByRole("button",{name:"Pause",exact:true}).click();await page.waitForFunction(()=>window.v1_stats.paused);
        await page.getByRole("button",{name:"Resume",exact:true}).click();
        await page.getByRole("button",{name:"Slow",exact:true}).click();await page.waitForFunction(()=>Math.abs(window.v1_stats.rate-.3)<.001);
        await page.getByRole("button",{name:"Replay",exact:true}).click();await page.waitForFunction(()=>window.v1_stats.replay);
        await page.getByRole("button",{name:"Reset",exact:true}).click();await page.waitForFunction(()=>!window.v1_stats.replay);
        await page.getByRole("button",{name:"Orbit",exact:true}).click();
        const beforeOrbit=await point(page,"chest");
        await page.mouse.move(1100,450);await page.mouse.down();
        await page.mouse.move(1000,515,{steps:10});await page.mouse.up();
        await page.waitForTimeout(350);
        const afterOrbit=await point(page,"chest");
        if(Math.hypot(afterOrbit.x-beforeOrbit.x,afterOrbit.y-beforeOrbit.y)<1)throw Error("Camera orbit had no visible effect");
        await page.getByRole("button",{name:"Options"}).click();
        await page.getByRole("button",{name:"Recenter"}).click();
        await page.getByRole("button",{name:"Zoom in"}).click();
        await page.locator("#gravity").fill("0.45");await page.waitForFunction(()=>Math.abs(window.v1_stats.gravity-.45)<.001);
        await page.locator("#friction").fill("0.42");await page.waitForFunction(()=>Math.abs(window.v1_stats.friction-.42)<.02);
        await page.evaluate(()=>window.v1Command("character"));
        await page.waitForTimeout(500);
        const character=await performance(page,2);
        await page.evaluate(()=>window.v1Command("character"));
        const memory=await page.evaluate(()=>({jsHeap:performance.memory?.usedJSHeapSize??null,unityAllocated:window.v1_stats.allocated,unityReserved:window.v1_stats.reserved}));
        save("desktop.json",{scene,liftHeight,originalHeight,probe,idle,underLoad,character,memory,beforeOrbit,afterOrbit,commands:["grab","lift","release","push","press","recovery","pause","resume","slow","replay","reset","gravity","friction","orbit","recenter","zoom"]});
        await page.close();

        const phone=await browser.newContext({viewport:{width:402,height:874},deviceScaleFactor:2,isMobile:true,hasTouch:true});
        const mobile=await phone.newPage();
        observe(mobile,"touch emulation");
        await mobile.goto(base+"/?measure=1");
        await mobile.waitForFunction(()=>window.v1_ready&&window.v1_stats,null,{timeout:120000});
        const touch=await point(mobile,"chest");
        await mobile.touchscreen.tap(touch.x,touch.y);
        await mobile.waitForFunction(()=>window.v1_stats.nudges>=1,null,{timeout:6500});
        await mobile.getByRole("button",{name:"Press",exact:true}).tap();
        const cd=await phone.newCDPSession(mobile);
        const finger=await point(mobile,"chest");
        await cd.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[finger]});
        await mobile.waitForFunction(()=>window.v1_stats.depthMm>=.8,null,{timeout:6000});
        await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await mobile.waitForFunction(()=>window.v1_stats.depthMm<.15,null,{timeout:7000});
        await mobile.getByRole("button",{name:"Grab",exact:true}).tap();
        await mobile.getByRole("button",{name:"Options",exact:true}).tap();
        for(let i=0;i<4;i++)await mobile.getByRole("button",{name:"Zoom out",exact:true}).tap();
        await mobile.getByRole("button",{name:"Options",exact:true}).tap();
        await mobile.waitForTimeout(350);
        const touchProp=await point(mobile,"prop");
        const startY=await mobile.evaluate(()=>window.v1_stats.propY);
        await cd.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[touchProp]});
        await cd.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:touchProp.x,y:touchProp.y-92}]});
        await mobile.waitForFunction(y=>window.v1_stats.grabbed&&window.v1_stats.propY>y+.04,startY,{timeout:6500});
        const touchLiftY=await mobile.evaluate(()=>window.v1_stats.propY);
        await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        const p=await performance(mobile,2);
        await mobile.screenshot({path:path.join(target,"touch-emulation.png")});
        save("mobile.json",{platform:"touch emulation on the laptop",tests:["tap nudge","hold press","release recovery","drag and lift prop"],touchLiftY,startY,render:p});
        await phone.close();
        for(const mode of ["on","off"]){
            const test=await browser.newPage({viewport:{width:800,height:600}});
            observe(test,"regression "+mode);
            await test.goto(base+"/?measure=1&regression="+mode);
            await test.waitForFunction(()=>!!window.v1_regression,null,{timeout:180000});
            save("web-"+mode+".json",await test.evaluate(()=>window.v1_regression));
            await test.close();
        }
    }finally{
        save("errors.json",errors);
        await browser.close();
    }
    if(errors.length)throw Error(errors.join("\n"));
}
main().catch(error=>{console.error(error);process.exitCode=1});
