// Independent HUMAN-002E local CPU feasibility smoke. No learning or paid calls.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import load from './.mj-local/node_modules/@mujoco/mujoco/mujoco.js';
const [root,out]=process.argv.slice(2);
const spec=JSON.parse(fs.readFileSync(path.join(root,'research/HUMAN-001/HUMAN-001-SPEC.v0.2.json')));
const protocol=JSON.parse(fs.readFileSync(path.join(root,'research/HUMAN-002E/HUMAN-002E-SPEC.json')));
const reference=path.join(root,'evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/Runs/20261229-phase4-v5/summary.json');
const matrix=JSON.parse(fs.readFileSync(reference)).trials.map(({name,status,minimumPelvisHeight,attemptedSteps,landedSteps})=>({name,status,minimumPelvisHeight,attemptedSteps,landedSteps}));
const mj=await load();
fs.mkdirSync(out);
const params=Object.fromEntries(spec.skeleton.segments.map(s=>[s.id,s]));
const p=protocol.parity_constraints;
const controls=[];
const length=k=>params[k].length_m_ref_175;
// MuJoCo right handed x right, y forward, z up. Negate mapped axial vectors after swapping y,z.
function link(id,suffix,origin,center,size,children=''){
  const full=id+suffix;
  let joints='';
  if(id==='pelvis') joints='<freejoint/>';
  else {
    let [cap,k,d]=({thigh:[p.torque_caps_nm.leg,500,30],shank:[p.torque_caps_nm.leg,700,35],
      foot:[p.torque_caps_nm.ankle,180,12],upper_trunk:[p.torque_caps_nm.torso,700,35],
      middle_trunk:[p.torque_caps_nm.torso,700,35]})[id]||[35,120,8];
    const axes=['-1 0 0','0 0 -1','0 -1 0'];
    const ranges=id==='shank'?['0 135']:id==='forearm'?['-135 5']:['-55 55','-30 30','-45 45'];
    for(const [i,range] of ranges.entries()){
      const name=full+'_'+i;
      joints+='<joint name="'+name+'" type="hinge" axis="'+axes[i]+'" limited="true" range="'+range+'"/>';
      controls.push({name,cap,k,d});
    }
  }
  return '<body name="'+full+'" pos="'+origin.join(' ')+'">'+joints+'<geom type="box" size="'+size.map(s=>s/2).join(' ')+'" pos="'+center.join(' ')+'" mass="'+params[id].mass_kg+'"/>'+children+'</body>';
}
const up=(x,z)=>[x,0,z], a=length;
let arms='', legs='';
for (const s of [-1,1]){
  const suffix=s===-1?'_L':'_R';
  const seg=(id,origin,w,d,children)=>link(id,suffix,origin,up(0,-a(id)/2),[w,d,a(id)],children);
  arms+=seg('upper_arm',up(s*.215,a('upper_trunk')*.92),.09,.09,
        seg('forearm',up(0,-a('upper_arm')),.07,.07,seg('hand',up(0,-a('forearm')),.06,.04,'')));
  legs+=seg('thigh',up(.10*s,-a('pelvis')/2),.14,.14,
        seg('shank',up(0,-a('thigh')),.10,.10,
        link('foot',suffix,up(0,-a('shank')),[0,.055,-.035],[.1,a('foot'),.07])));
}
const torso=(id,z,w,d,children)=>link(id,'',up(0,z),up(0,a(id)/2),[w,d,a(id)],children);
const body=link('pelvis','',up(0,1.052),up(0,0),[.30,.20,a('pelvis')],
   torso('middle_trunk',a('pelvis')/2,.30,.20,torso('upper_trunk',a('middle_trunk'),.34,.22,
     torso('head_neck',a('upper_trunk'),.18,.20,'')+arms))+legs);
const xml='<mujoco model="HUMAN-002E-E0"><compiler angle="degree"/><option integrator="implicitfast" timestep="'+1/p.physics_hz+'" gravity="0 0 -9.80665" iterations="24"/><default><geom friction=".8 .005 .0001"/></default><worldbody><geom name="floor" type="plane" size="3 3 .1"/>'+body+'</worldbody><actuator>'+
   controls.map(c=>'<position kp="'+c.k+'" kv="'+c.d+'" joint="'+c.name+'" forcelimited="true" forcerange="-'+c.cap+' '+c.cap+'"/>').join('')+'</actuator></mujoco>';
fs.writeFileSync(path.join(out,'human001.xml'),xml);
const model=mj.MjModel.from_xml_string(xml);
const mass=mj.mj_getTotalmass(model);
const summary={runtime:mj.mj_versionString(),node:process.version,started:new Date().toISOString(),model_sha256:crypto.createHash('sha256').update(xml).digest('hex'),
  mass_kg:mass,links:model.nbody-1,physics_hz:p.physics_hz,policy_dofs:model.nu,controls,baseline:matrix,trials:[]};
if(Math.abs(mass-75)>1e-6||model.nbody!==17||model.nu!==37)throw new Error('Parity error');
const slots=controls.map((c,i)=>{
  const j=model.actuator_trnid[2*i];
  if(model.actuator_forcerange[2*i]!==-c.cap||model.actuator_forcerange[2*i+1]!==c.cap)throw new Error(c.name);
  return [model.jnt_qposadr[j],model.jnt_dofadr[j]];
});
for (const trial of ['quiet_pd','passive_0.5deg']){
  const passive=trial.startsWith('passive');
  const sim=passive?mj.MjModel.from_xml_string(xml.replace('iterations="24"/>','iterations="24"><flag actuation="disable"/></option>')):model;
  const d=new mj.MjData(sim);
  mj.mj_forward(sim,d);
  let top=-Infinity,base=Infinity;
  for(let i=1;i<model.ngeom;i++){
    top=Math.max(top,d.geom_xpos[3*i+2]+model.geom_size[3*i+2]);
    base=Math.min(base,d.geom_xpos[3*i+2]-model.geom_size[3*i+2]);
  }
  summary.measured_rest_extent_m=top-base;
  summary.target_stature_m=p.stature_m;
  if(passive){const q=.5*Math.PI/360;d.qpos[3]=Math.cos(q);d.qpos[4]=Math.sin(q);}
  let min=1e9,peak=0,over=0;
  let csv='t_s,pelvis_m,contacts,peak_abs_motor_Nm\n';
  const start=performance.now();
  for(let i=0;i<840;i++){
    mj.mj_step(sim,d);
    if(Math.abs(d.time-(i+1)/120)>1e-7)throw new Error('Solver reset detected at '+i);
    let torque=0;
    for(let j=0;j<model.nu;j++){
      torque=Math.max(torque,Math.abs(d.actuator_force[j]));
      if(Math.abs(d.actuator_force[j])>controls[j].cap+1e-6)over++;
    }
    if(!Number.isFinite(d.qpos[2])||!Number.isFinite(torque))throw new Error('invalid state');
    peak=Math.max(peak,torque);min=Math.min(min,d.qpos[2]);
    csv+=[d.time,d.qpos[2],d.ncon,torque].join(',')+'\n';
  }
  summary.trials.push({trial,steps:840,min_pelvis_m:min,final_pelvis_m:d.qpos[2],peak_Nm:peak,cap_violations:over,elapsed_ms:performance.now()-start});
  fs.writeFileSync(path.join(out,trial+'.csv'),csv);
  d.delete();
  if(passive)sim.delete();
}
model.delete();
summary.limits='No training, no transfer. Primitive extents measured, no height normalization. Joint limits approximated by serial hinge coordinates. PD smoke only, no baseline controller.';
fs.writeFileSync(path.join(out,'feasibility.json'),JSON.stringify(summary,null,2));
console.log(mass,summary.measured_rest_extent_m,summary.trials);
