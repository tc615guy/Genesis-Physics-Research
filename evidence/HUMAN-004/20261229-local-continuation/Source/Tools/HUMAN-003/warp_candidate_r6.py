"""Independent H3-B0 execution candidate. Only CPU testing is enabled by default.
The original v0.1 script supplies the unchanged topology and analytical references.
This is exploratory engineering, not a replacement for a reviewed benchmark revision.
"""
import argparse, hashlib, json, math, os, sys, time, platform, threading
from pathlib import Path
from datetime import datetime, timezone
import numpy as np
import warp as wp

LEVELS = ((10,10,5),(16,16,8),(20,20,10))
SOLVERS = ("warp_xpbd_snh","warp_implicit_damped_fem_snh")

def sls_ramp_ratio(hold_time, ramp_time=.25, equilibrium=.70, tau=.12):
    relaxed = equilibrium * ramp_time
    transient = (1-equilibrium) * tau * -math.expm1(-ramp_time/tau)
    return (relaxed + transient * math.exp(-hold_time/tau)) / (relaxed + transient)

@wp.kernel
def predict(x:wp.array(dtype=wp.vec3), old:wp.array(dtype=wp.vec3), vel:wp.array(dtype=wp.vec3),
            free:wp.array(dtype=float), dt:float):
    i=wp.tid()
    old[i]=x[i]
    if free[i]>0.0:
        x[i]=x[i]+vel[i]*dt

@wp.kernel
def assemble(x:wp.array(dtype=wp.vec3), tet:wp.array(dtype=wp.vec4i), inv:wp.array(dtype=wp.mat33),
             mat:wp.array(dtype=wp.vec3), im:wp.array(dtype=float), q:wp.array(dtype=float),
             dual:wp.array(dtype=float), bulk_q:wp.array(dtype=float), bulk_dual:wp.array(dtype=float),
             dx:wp.array(dtype=wp.vec3), diag:wp.array(dtype=float),
             stats:wp.array(dtype=float), dt:float, xpbd:int, final:int, omega:float):
    t=wp.tid()
    ids=tet[t]
    a,b,c,d=ids[0],ids[1],ids[2],ids[3]
    ds=wp.matrix_from_cols(x[b]-x[a],x[c]-x[a],x[d]-x[a])
    f=ds*inv[t]
    j=wp.determinant(f)
    if not wp.isfinite(j) or j<=0.0:
        wp.atomic_add(stats,0,1.0)
        return
    vol,mu,lam=mat[t][0],mat[t][1],mat[t][2]
    g0=wp.vec3(f[0,0],f[1,0],f[2,0])
    g1=wp.vec3(f[0,1],f[1,1],f[2,1])
    g2=wp.vec3(f[0,2],f[1,2],f[2,2])
    cof=wp.matrix_from_cols(wp.cross(g1,g2),wp.cross(g2,g0),wp.cross(g0,g1))
    # SNH energy with exact rest zero. Use the quadratic expansion of det(I+H)
    # to avoid cancellation of first-order terms at small strain.
    h0=g0-wp.vec3(1.0,0.0,0.0)
    h1=g1-wp.vec3(0.0,1.0,0.0)
    h2=g2-wp.vec3(0.0,0.0,1.0)
    cross2=h0[0]*h1[1]-h0[1]*h1[0]+h0[0]*h2[2]-h0[2]*h2[0]+h1[1]*h2[2]-h1[2]*h2[1]
    shear=0.5*(wp.dot(h0,h0)+wp.dot(h1,h1)+wp.dot(h2,h2))-cross2-wp.dot(h0,wp.cross(h1,h2))
    # Split the SAME elastic energy into two compliant constraints. A separate
    # volumetric coordinate allows simultaneous volume and distortion corrections.
    u=vol*mu*(shear+0.5*(j-1.0)*(j-1.0))
    bulk_scale=wp.sqrt(vol*(lam-mu))
    bulk=bulk_scale*(j-1.0)
    if not wp.isfinite(u) or u < -1.0e-9:
        wp.atomic_add(stats,0,1.0)
        return
    # Maxwell branch on each energy coordinate, equilibrium fraction 0.7.
    # q is the relaxed coordinate. Frozen during a solve. No calibrated layer SLS data.
    s=wp.sqrt(wp.max(2.0*u,1.0e-19))
    if final==1:
        decay=wp.exp(-dt/0.12)
        diff=s-q[t]
        q[t]=s-decay*diff
        db=bulk-bulk_q[t]
        bulk_q[t]=bulk-decay*db
        wp.atomic_add(stats,1,0.35*(s*s+bulk*bulk)+0.15*decay*decay*(diff*diff+db*db))
        wp.atomic_add(stats,2,0.15*(1.0-decay*decay)*(diff*diff+db*db))
        wp.atomic_min(stats,3,j)
        wp.atomic_max(stats,4,j)
        wp.atomic_add(stats,5,j)
        return
    p=mu*f+(mu*(j-1.0)-mu)*cof
    bg=bulk_scale*(cof*wp.transpose(inv[t]))
    bb=wp.vec3(bg[0,0],bg[1,0],bg[2,0])
    bc=wp.vec3(bg[0,1],bg[1,1],bg[2,1])
    bd=wp.vec3(bg[0,2],bg[1,2],bg[2,2])
    ba=-(bb+bc+bd)
    br=bulk-0.30*bulk_q[t]
    grad=(vol/s)*(p*wp.transpose(inv[t]))
    gb=wp.vec3(grad[0,0],grad[1,0],grad[2,0])
    gc=wp.vec3(grad[0,1],grad[1,1],grad[2,1])
    gd=wp.vec3(grad[0,2],grad[1,2],grad[2,2])
    ga=-(gb+gc+gd)
    residual=s-0.30*q[t]
    if xpbd==1 and final==0:
        denom=im[a]*wp.dot(ga,ga)+im[b]*wp.dot(gb,gb)+im[c]*wp.dot(gc,gc)+im[d]*wp.dot(gd,gd)
        alpha=1.0/(dt*dt)
        dl=-omega*(residual+alpha*dual[t])/(denom+alpha)
        dual[t]=dual[t]+dl
        bdnom=im[a]*wp.dot(ba,ba)+im[b]*wp.dot(bb,bb)+im[c]*wp.dot(bc,bc)+im[d]*wp.dot(bd,bd)
        bl=-omega*(br+alpha*bulk_dual[t])/(bdnom+alpha)
        bulk_dual[t]=bulk_dual[t]+bl
        wp.atomic_add(dx,a,im[a]*(dl*ga+bl*ba))
        wp.atomic_add(dx,b,im[b]*(dl*gb+bl*bb))
        wp.atomic_add(dx,c,im[c]*(dl*gc+bl*bc))
        wp.atomic_add(dx,d,im[d]*(dl*gd+bl*bd))
    else:
        # Negative gradient at the current iterate of the implicit position objective.
        wp.atomic_add(dx,a,-residual*ga-br*ba)
        wp.atomic_add(dx,b,-residual*gb-br*bb)
        wp.atomic_add(dx,c,-residual*gc-br*bc)
        wp.atomic_add(dx,d,-residual*gd-br*bd)
        if final==2:
            return
        m=inv[t]
        nb=wp.vec3(m[0,0],m[0,1],m[0,2])
        nc=wp.vec3(m[1,0],m[1,1],m[1,2])
        nd=wp.vec3(m[2,0],m[2,1],m[2,2])
        na=-(nb+nc+nd)
        stiffness=vol*(lam+2.0*mu)
        wp.atomic_add(diag,a,stiffness*wp.dot(na,na))
        wp.atomic_add(diag,b,stiffness*wp.dot(nb,nb))
        wp.atomic_add(diag,c,stiffness*wp.dot(nc,nc))
        wp.atomic_add(diag,d,stiffness*wp.dot(nd,nd))

@wp.kernel
def update(x:wp.array(dtype=wp.vec3), old:wp.array(dtype=wp.vec3), vel:wp.array(dtype=wp.vec3),
           im:wp.array(dtype=float), dx:wp.array(dtype=wp.vec3), diag:wp.array(dtype=float),
           stats:wp.array(dtype=float), dt:float, xpbd:int, last:int, center:wp.vec3):
    i=wp.tid()
    if im[i]>0.0:
        mass=1.0/im[i]
        prev=x[i]
        # Projected Jacobi BDF1 residual, diagonal preconditioner and mass drag.
        scale=im[i]*dt*dt
        delta=dx[i]
        if xpbd==0:
            scale=0.44/(diag[i]+mass*(1.0+12.0*dt)/(dt*dt))
            delta=scale*(dx[i]-mass*((prev-old[i])*(1.0+12.0*dt)-dt*vel[i])/(dt*dt))
        candidate=prev+delta
        offset=candidate-center
        dist=wp.length(offset)
        if dist<0.008:
            corr=offset*((0.008-dist)/wp.max(1.0e-12,dist))
            candidate=candidate+corr
            if xpbd==1 or last==1:
                wp.atomic_add(stats,6,wp.max(0.0,-corr[2]/scale))
        if not wp.isfinite(wp.length(candidate)):
            wp.atomic_add(stats,0,1.0)
        x[i]=candidate
        if last==1:
            v=(candidate-old[i])/dt
            wp.atomic_max(stats,7,wp.length(candidate-prev))
            wp.atomic_add(stats,8,0.5*mass*wp.dot(v,v))
            if xpbd==0:
                wp.atomic_add(stats,9,12.0*mass*dt*wp.dot(v,v))
            vel[i]=v
    dx[i]=wp.vec3(0.0,0.0,0.0)
    diag[i]=0.0

@wp.kernel
def measure_reaction(x:wp.array(dtype=wp.vec3), v:wp.array(dtype=wp.vec3),
                     prior_v:wp.array(dtype=wp.vec3), im:wp.array(dtype=float),
                     elastic:wp.array(dtype=wp.vec3), stats:wp.array(dtype=float),
                     dt:float, drag:float, center:wp.vec3):
    i=wp.tid()
    if im[i]>0.0:
        # The block has no gravity. Remove only the compressive contact normal
        # from the discrete momentum residual. Retain free/tangential imbalance.
        residual=((v[i]-prior_v[i])/dt+drag*v[i])/im[i]-elastic[i]
        radial=x[i]-center
        distance=wp.length(radial)
        if distance<=0.008000005 and distance>0.0:
            normal=radial/distance
            reaction=normal*wp.max(0.0,wp.dot(residual,normal))
            residual=residual-reaction
            wp.atomic_add(stats,10,-reaction[2])
            wp.atomic_add(stats,12,wp.dot(reaction,reaction))
        wp.atomic_add(stats,11,wp.dot(residual,residual))
    elastic[i]=wp.vec3(0.0,0.0,0.0)

def arrays(b,res,layered):
    pos,tets,ids=b.build_layered_hex_split_tets(*res,.060,.060,.025)
    # Conform all three material boundaries, retaining prescribed hex counts.
    if layered:
        nz=res[2]
        n1,n2={5:(3,1),8:(5,2),10:(6,3)}[nz]
        z=np.r_[np.linspace(0,.016,n1+1),np.linspace(.016,.0225,n2+1)[1:],.025]
        pos[:,2]=z[np.rint(pos[:,2]*nz/.025).astype(int)]
        mid=pos[tets,2].mean(axis=1)
        ids=np.where(mid<.016,2,np.where(mid<.0225,1,0))
    p=pos[tets].astype('float64')
    dm=(p[:,1:]-p[:,:1]).transpose(0,2,1)
    # The original split contains both orientations. Preserve its node sets.
    neg=np.linalg.det(dm)<0
    tets[neg,2],tets[neg,3]=tets[neg,3].copy(),tets[neg,2].copy()
    p=pos[tets].astype('float64')
    dm=(p[:,1:]-p[:,:1]).transpose(0,2,1)
    volume=np.linalg.det(dm)/6
    if min(volume)<=0: raise ValueError('Rest volume')
    E,nu,rho=(np.array([[40000,.45,1075],[4000,.48,920],[15000,.47,1050]])[ids].T if layered
             else (30000,.45,1040))
    mat=np.stack([volume,volume*0+E/(2*(1+nu)),volume*0+E*nu/((1+nu)*(1-2*nu))],axis=-1)
    masses=np.bincount(tets.ravel(),weights=np.repeat(volume*rho/4,4))
    inv_mass=np.where(pos[:,2]==0,0,1/masses)
    layers=[float(volume[ids==i].sum()/.06**2*1000) for i in (0,1,2)] if layered else []
    if layered and not np.allclose(layers,[2.5,6.5,16]): raise ValueError('Layer thickness')
    return pos,tets,np.linalg.inv(dm),mat,inv_mass,layers

def level(b,solver,res,hz,layered,device,deadline,trace,iterations):
    start=time.monotonic()
    pos,tets,inverse,material,im,layers=arrays(b,res,layered)
    n,nt=len(pos),len(tets)
    xp=int(solver==SOLVERS[0])
    sub=8 if xp else 4
    iters=iterations if xp else 24
    dt=1/(hz*sub)
    arr=lambda a,t: wp.array(a,dtype=t,device=device)
    zeros=lambda size,t: wp.zeros(size,dtype=t,device=device)
    x,old,v,dx=[arr(pos,wp.vec3)]+[zeros(n,wp.vec3) for _ in range(3)]
    prior_v=zeros(n,wp.vec3)
    tet,inv,mat,inv_m=arr(tets,wp.vec4i),arr(inverse,wp.mat33),arr(material,wp.vec3),arr(im,float)
    q,dual,diag=zeros(nt,float),zeros(nt,float),zeros(n,float)
    bulk_q,bulk_dual=zeros(nt,float),zeros(nt,float)
    stats=zeros(13,float)
    reset=np.zeros(13,np.float32)
    reset[3]=1.e9
    omega=4.0/np.bincount(tets.ravel()).max()
    row=dict(solver=solver,layered=layered,res=res,hz=hz,dt_s=1/hz,substeps=sub,iterations=iters,
             layer_mm=layers,nodes=n,tets=nt,trace=trace.name,invalid_count=0)
    diss=work=peak=peak_work=excess=last_d=last_f=increment=0.
    min_j=math.inf
    max_residual=0.0
    max_unloaded_residual=0.0
    hold=[]
    steps=round(.6/dt)
    args=[x,tet,inv,mat,inv_m,q,dual,bulk_q,bulk_dual,dx,diag,stats,dt,xp]
    def launch(k,count,params): wp.launch(k,dim=count,inputs=params,device=device)
    with trace.open('x',encoding='utf8') as out:
        out.write("time_s,depth_m,load_N,work_J,elastic_J,kinetic_J,diss_J,excess_J,minJ,meanJ,maxJ,last_update_m,projection_load_N,residual_L2_N,reaction_L2_N,relative_residual\n")
        for step in range(1,steps+1):
            if time.monotonic()>=deadline: raise TimeoutError('480s limit')
            t=step*dt
            depth=.005*min(1,t/.25)
            center=wp.vec3(.03,.03,.033-depth)
            stats.assign(reset)
            dual.zero_()
            bulk_dual.zero_()
            wp.copy(prior_v,v)
            launch(predict,n,[x,old,v,inv_m,dt])
            for i in range(iters):
                launch(assemble,nt,args+[0,float(omega)])
                launch(update,n,[x,old,v,inv_m,dx,diag,stats,dt,xp,int(i==iters-1),center])
            launch(assemble,nt,args+[2,float(omega)])
            launch(measure_reaction,n,[x,v,prior_v,inv_m,dx,stats,dt,0.0 if xp else 12.0,center])
            launch(assemble,nt,args+[1,float(omega)])
            data=stats.numpy().astype(float)
            invalid,u,dq,j0,j1,js,projection,update_m,kin,drag,f,residual_sq,reaction_sq=data.tolist()
            if invalid or j0<=0 or not np.isfinite(data).all():
                raise FloatingPointError(f'abort at substep {step}, invalid count {invalid}, Jmin {j0}')
            diss+=dq+drag
            work+=.5*(last_f+f)*(depth-last_d)
            last_d,last_f=depth,f
            balance=u+kin+diss-work
            excess=max(excess,balance)
            peak_work=max(peak_work,work)
            peak=max(peak,f)
            min_j=min(min_j,j0)
            increment=max(increment,update_m)
            residual_norm = math.sqrt(residual_sq)
            reaction_norm = math.sqrt(reaction_sq)
            ratio = residual_norm/reaction_norm if reaction_norm>1e-8 else None
            if ratio is None:
                max_unloaded_residual=max(max_unloaded_residual,residual_norm)
            else:
                max_residual=max(max_residual,ratio)
            if t>=.25: hold.append((t-.25,f))
            out.write(','.join('' if z is None else str(z) for z in [t,depth,f,work,u,kin,diss,balance,j0,js/nt,j1,update_m,projection,residual_norm,reaction_norm,ratio])+'\n')
    if not hold or hold[0][1]<=0 or peak_work<=0: raise ValueError('Missing reaction')
    elapsed=time.monotonic()-start
    row.update(wall_s=elapsed,outer_steps_per_s=(steps/sub)/elapsed,peak_force_N=peak,min_det_F=min_j,work_J=work,
               hold_start_N=hold[0][1],hold_end_N=hold[-1][1],max_final_increment_m=increment,
               energy_excess_fraction=excess/peak_work,steps=steps//sub,
               max_loaded_relative_residual=max_residual,max_unloaded_residual_N=max_unloaded_residual)
    if not layered:
        wh=.4*b.hertz_force_n(.005,30000,.45,.008)*.005
        row['work_rel_error']=abs(work/wh-1)
        row['relaxation_max_rel_error']=max(abs(f/(hold[0][1]*sls_ramp_ratio(t))-1) for t,f in hold)
    return row

def evaluate(runs):
    # Never translate a numerical check alone to a scientific or billing PASS.
    by={(r['solver'],r['layered'],tuple(r['res']),r['hz']):r for r in runs}
    deltas={}
    for s in SOLVERS:
        for layered in [False,True]:
            a=by.get((s,layered,LEVELS[1],120))
            b=by.get((s,layered,LEVELS[2],120))
            if a and b:
                deltas[s+('-layered' if layered else '-homogeneous')]=abs(a['peak_force_N']/b['peak_force_N']-1)
    complete=len(by)==18 and len(deltas)==4
    primary=[r for r in runs if r['solver']==SOLVERS[1]]
    return dict(matrix_complete=complete,mesh_peak_relative_delta=deltas,
        every_medium_fine_delta_lt_005=all(d<.05 for d in deltas.values()) if complete else None,
        min_J_positive_and_finite=all(r['min_det_F']>0 and r['invalid_count']==0 for r in runs) if runs else None,
        energy_excess_at_most_001=all(r['energy_excess_fraction']<=.01 for r in runs) if runs else None,
        homogeneous_work_lt_025=all(r['work_rel_error']<.25 for r in runs if not r['layered']) if runs else None,
        homogeneous_relaxation_lt_010=all(r['relaxation_max_rel_error']<.10 for r in runs if not r['layered']) if runs else None,
        primary_gates=dict(
            energy=all(r['energy_excess_fraction']<=.01 for r in primary),
            work=all(r['work_rel_error']<.25 for r in primary if not r['layered']),
            relaxation=all(r['relaxation_max_rel_error']<.10 for r in primary if not r['layered']),
            mesh={k:v<.05 for k,v in deltas.items() if k.startswith(SOLVERS[1])},
            residual_target_met=all(r['max_loaded_relative_residual']<1e-4 for r in primary)) if primary else None,
        billed_cost_gate=None,independent_acceptance='NOT_EVALUATED')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('source_root',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    started=time.monotonic()
    args.output.mkdir(parents=True,exist_ok=False)
    src=args.source_root/'research/HUMAN-003/runpod_h3_b0_deformable_bench.py'
    if hashlib.sha256(src.read_bytes()).hexdigest()!='b0c062c8a3b5c79d048fa4d9bdfe6785c4fd76b46083d026a4bf9131d30b8417':
        raise ValueError('Incorrect input revision or line ending conversion')
    sys.path.insert(0,str(src.parent.resolve()))
    import runpod_h3_b0_deformable_bench as b
    runs=[]
    summary=dict(started=datetime.now(timezone.utc).isoformat(),platform=platform.platform(),python=sys.version,
        device='cpu',warp=wp.__version__,numpy=np.__version__,runs=runs,revision='candidate-r6',
        script_sha256=b.sha256_file(__file__),frozen_sha256=b.sha256_file(src),status='INITIALIZING')
    def save():
        summary['elapsed_s']=time.monotonic()-started
        summary['diagnostics']=evaluate(runs)
        if summary.get('status')=='ABORTED':
            summary['diagnostics']['min_J_positive_and_finite']=False if 'invalid count' in summary['error'] else None
        b.atomic_write_json(str(args.output/'h3_b0_report.json'),summary)
    save()
    watchdog=threading.Timer(480,lambda:os._exit(124))
    watchdog.daemon=True
    watchdog.start()
    try:
        wp.init()
        for solver in reversed(SOLVERS):
            for hz in ([120,240] if solver==SOLVERS[1] else [120]):
                for res in LEVELS:
                    for layered in [False,True]:
                        name=f'{solver}-{res[0]}-{hz}-{int(layered)}.csv'
                        summary.update(status='IN_PROGRESS',active=name)
                        save()
                        r=level(b,solver,res,hz,layered,'cpu',started+480,args.output/name,40)
                        runs.append(r)
                        save()
        summary.update(status='COMPLETED_DIAGNOSTICS_ONLY',active=None)
    except BaseException as exc:
        summary.update(status='ABORTED',error=str(exc))
        raise
    finally:
        save()
        watchdog.cancel()
if __name__=='__main__': main()
