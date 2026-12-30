"""CPU FEM continuation of r6. Projected quasi-Newton with a PCG inner solve."""
import argparse
import csv
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import time
import numpy as np
from scipy.sparse import coo_matrix, csr_matrix, diags
from scipy.sparse.linalg import LinearOperator, cg

RADIUS=.008
DT=1/480
TOL=1e-4
LAYERS={20:(6,2,2),24:(7,3,2),32:(9,4,3)}

def read_frozen(root):
    path=root/"research/HUMAN-003/runpod_h3_b0_deformable_bench.py"
    if hashlib.sha256(path.read_bytes()).hexdigest()!="b0c062c8a3b5c79d048fa4d9bdfe6785c4fd76b46083d026a4bf9131d30b8417":
        raise ValueError("Frozen mesh source hash mismatch")
    spec=importlib.util.spec_from_file_location("frozen",path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

class Block:
    def __init__(self,frozen,n,layered):
        nz=n//2
        nodes,tets,_=frozen.build_layered_hex_split_tets(n,n,nz,.060,.060,.025)
        self.x=nodes.astype(np.float64)
        self.tets=tets
        if layered:
            muscle,fat,skin=LAYERS[n]
            levels=np.r_[np.linspace(0,.016,muscle+1),np.linspace(.016,.0225,fat+1)[1:],np.linspace(.0225,.025,skin+1)[1:]]
            self.x[:,2]=levels[np.rint(self.x[:,2]*nz/.025).astype(int)]
        mids=self.x[tets,2].mean(axis=1)
        table=np.array([[40000,.45,1075],[4000,.48,920],[15000,.47,1050]])
        E,nu,rho=(table[np.where(mids<.016,2,np.where(mids<.0225,1,0))].T if layered
                  else np.broadcast_to([[30000],[.45],[1040]],(3,len(tets))))
        matrices=(self.x[tets[:,1:]]-self.x[tets[:,0,None]]).transpose(0,2,1)
        inv=np.linalg.inv(matrices)
        self.vol=abs(np.linalg.det(matrices))/6
        self.mu=E/(2*(1+nu))
        self.lam=E*nu/((1+nu)*(1-2*nu))
        grad=np.concatenate([-inv.sum(axis=1,keepdims=True),inv],axis=1)
        shape=(len(tets),3,3,4)
        elem=np.arange(len(tets))[:,None,None,None]
        row=np.broadcast_to(elem*9+np.arange(9).reshape(1,3,3,1),shape)
        col=np.broadcast_to((tets*3)[:,None,None,:]+np.arange(3)[None,:,None,None],shape)
        val=np.broadcast_to(grad.transpose(0,2,1)[:,None,:,:],shape)
        self.G=coo_matrix((val.ravel(),(row.ravel(),col.ravel())),shape=(9*len(tets),self.x.size)).tocsr()
        self.Gt=self.G.T.tocsr()
        self.mass=np.bincount(tets.ravel(),weights=np.repeat(self.vol*rho/4,4))
        self.fixed=self.x[:,2]==0
        self.mass_diag=np.repeat(self.mass*(1+12*DT)/DT**2,3)
        self.velocity=np.zeros_like(self.x)
        self.history=np.zeros((len(tets),2))
        self.decay=math.exp(-DT/.12)
        # Positive rest-state tangent used for the PCG direction. The actual
        # nonlinear energy and gradient govern backtracking and the stopping test.
        sym=np.eye(9).reshape(9,3,3)
        sym=(sym+sym.transpose(0,2,1))/2
        tr=np.eye(3).ravel()
        tangent=2*(self.vol*self.mu)[:,None,None]*(sym.reshape(9,9)@sym.reshape(9,9).T)
        tangent+=(self.vol*(self.lam-self.mu))[:,None,None]*np.outer(tr,tr)
        tile=9*np.arange(len(tets))[:,None,None]
        rows=np.broadcast_to(tile+np.arange(9)[None,:,None],tangent.shape)
        cols=np.broadcast_to(tile+np.arange(9)[None,None,:],tangent.shape)
        material=coo_matrix((tangent.ravel(),(rows.ravel(),cols.ravel())),shape=(9*len(tets),)*2).tocsr()
        self.H=(self.Gt@material@self.G+diags(self.mass_diag)).tocsr()
        self.diagonal=self.H.diagonal()

    def material(self,x,gradient):
        F=(self.G@x.ravel()).reshape(-1,3,3)
        a,b,c=F[:,:,0],F[:,:,1],F[:,:,2]
        cof=np.stack([np.cross(b,c),np.cross(c,a),np.cross(a,b)],axis=2)
        J=np.einsum("ij,ij->i",a,cof[:,:,0])
        if J.min()<=0 or not np.isfinite(J).all():return None
        I1=np.einsum("ijk,ijk->i",F,F)
        d=J-1
        shear=self.vol*self.mu*(.5*(I1-3)-d+.5*d*d)
        bulk_scale=np.sqrt(self.vol*(self.lam-self.mu))
        s=np.sqrt(np.maximum(2*shear,1e-22))
        b_coord=bulk_scale*d
        q=np.stack([s,b_coord],axis=1)
        energy=.35*np.sum(q*q)+.15*np.sum((q-self.history)**2)
        if not gradient:return energy,q,J
        ratio=np.divide(s-.3*self.history[:,0],s)
        P=(self.vol*self.mu*ratio)[:,None,None]*(F+(J-2)[:,None,None]*cof)
        P+=((b_coord-.3*self.history[:,1])*bulk_scale)[:,None,None]*cof
        return energy,q,J,(self.Gt@P.ravel()).reshape(-1,3)

    def feasible(self,x,center):
        offset=x-center
        distance=np.linalg.norm(offset,axis=1)
        penetrating=(distance<RADIUS)&~self.fixed
        x[penetrating]=center+offset[penetrating]*(RADIUS/distance[penetrating,None])
        x[self.fixed]=self.x[self.fixed]
        return x

    def step(self,depth,deadline):
        center=np.array([.03,.03,.033-depth])
        predicted=self.x+self.velocity*DT/(1+12*DT)
        x=self.feasible(predicted.copy(),center)
        outer=total_pcg=0
        for outer in range(1,61):
            if time.monotonic()>deadline: raise TimeoutError("Local diagnostic deadline")
            state=self.material(x,True)
            if state is None:raise FloatingPointError("Inverted/nonfinite predicted state")
            energy,q,J,internal=state
            diff=x-predicted
            gradient=internal+(self.mass_diag*diff.ravel()).reshape(-1,3)
            offset=x-center
            distance=np.linalg.norm(offset,axis=1)
            normal=offset/np.maximum(distance[:,None],1e-20)
            compression=np.einsum("ij,ij->i",gradient,normal)
            active=(distance<=RADIUS+5e-9)&(compression>0)&~self.fixed
            contact=normal[active]*compression[active,None]
            contact_norm=np.linalg.norm(contact)
            def tangent(flat):
                v=flat.reshape(-1,3).copy()
                v[active]-=normal[active]*np.einsum("ij,ij->i",v[active],normal[active])[:,None]
                v[self.fixed]=0
                return v.ravel()
            residual=tangent(gradient.ravel())
            norm=np.linalg.norm(residual)
            relative=norm/max(contact_norm,np.linalg.norm(internal[~self.fixed]),.001)
            if relative<TOL:break
            def matrix(flat):
                v=tangent(flat)
                return tangent(self.H@v)+self.diagonal*(flat-v)
            def precondition(flat):
                return tangent(tangent(flat)/self.diagonal)+(flat-tangent(flat))/self.diagonal
            count=[0]
            def increment(_):count[0]+=1
            step,status=cg(LinearOperator(self.H.shape,matvec=matrix,dtype=np.float64),-residual,
                M=LinearOperator(self.H.shape,matvec=precondition,dtype=np.float64),rtol=.03,atol=1e-10,
                maxiter=200,callback=increment)
            total_pcg+=count[0]
            if status<0:raise FloatingPointError("PCG breakdown")
            energy+=.5*np.dot(diff.ravel()*self.mass_diag,diff.ravel())
            accepted=False
            for scale in (1,.5,.25,.125,.0625,.03125,.015625,.0078125):
                trial=self.feasible(x+scale*tangent(step).reshape(-1,3),center)
                if (test:=self.material(trial,False)) is None:continue
                trial_diff=(trial-predicted).ravel()
                objective=test[0]+.5*np.dot(trial_diff*self.mass_diag,trial_diff)
                if objective<energy:
                    x=trial;accepted=True;break
            if not accepted:break
        else:
            # Refresh the final gradient on an iteration cap by failing the case.
            raise ArithmeticError("Nonlinear iteration limit reached")
        if not np.isfinite(relative) or np.min(J)<=0:raise FloatingPointError("Invalid deformation")
        velocity=(x-self.x)/DT
        self.x=x
        self.velocity=velocity
        qdiff=q-self.history
        self.history=q-self.decay*qdiff
        e=.35*np.sum(q*q)+.15*self.decay**2*np.sum(qdiff*qdiff)
        damp=.15*(1-self.decay**2)*np.sum(qdiff*qdiff)+12*DT*np.sum(self.mass[:,None]*velocity**2)
        kinetic=.5*np.sum(self.mass[:,None]*velocity**2)
        return float(-contact[:,2].sum()),float(e),float(kinetic),float(damp),float(J.min()),float(relative),float(norm),outer,total_pcg

def atomic(path,data):
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(data,indent=2,allow_nan=False))
    os.replace(temp,path)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("frozen",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("--grids",type=int,nargs="+",choices=LAYERS,default=[20,24,32])
    parser.add_argument("--steps",type=int,default=288)
    parser.add_argument("--wall",type=float,default=480)
    args=parser.parse_args()
    frozen=read_frozen(args.frozen)
    args.out.mkdir(parents=True,exist_ok=False)
    report={"scope":"CPU FEM candidate-r7","cases":[],"requested_steps":args.steps,
            "thresholds":{"min_j":0,"absolute_energy":.01,"work":.25,"ramp":.10,"mesh":.05,"residual":TOL},
            "source_sha256":hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
    deadline=time.monotonic()+args.wall
    for n in args.grids:
        for layered in (False,True):
            case={"grid":[n,n,n//2],"layered":layered,"status":"IN_PROGRESS","steps":0}
            report["cases"].append(case)
            path=args.out/"summary.json"
            atomic(path,report)
            block=Block(frozen,n,layered)
            start=time.monotonic()
            w=prev_d=prev_f=peak=max_balance=max_positive=max_res=peak_res=diss=0.
            det=1.
            hold=[]
            counts=[]
            try:
                with (args.out/f"fem-{n}-{int(layered)}.csv").open("x",newline="") as sink:
                    trace=csv.writer(sink)
                    trace.writerow("t_s depth_m load_N work_J elastic_J kinetic_J dissipated_J balance_J min_J relative_residual absolute_residual_N outer pcg_total".split())
                    for step in range(1,args.steps+1):
                        t=step*DT
                        depth=.005*min(t/.25,1)
                        f,e,k,d,j,r,a,i,p=block.step(depth,deadline)
                        counts.append(i)
                        diss+=d
                        w+=.5*(f+prev_f)*(depth-prev_d)
                        prev_f,prev_d=f,depth
                        balance=e+k+diss-w
                        max_balance=max(max_balance,abs(balance))
                        max_positive=max(max_positive,balance)
                        if depth>=.004:max_res=max(max_res,r)
                        if step==120:peak_res=r
                        det=min(det,j);peak=max(peak,f)
                        if step>=120:hold.append((t-.25,f))
                        trace.writerow([t,depth,f,w,e,k,diss,balance,j,r,a,i,p])
                        case["steps"]=step
            except (TimeoutError,ArithmeticError) as exc:
                case["error"]=str(exc)
            case.update(status="COMPLETE" if case["steps"]==288 else "PARTIAL",seconds=time.monotonic()-start,
                min_J=det,peak_N=peak,max_loaded_residual=max_res,peak_ramp_residual=peak_res,work_J=w,
                outer_iterations={"min":min(counts),"median":float(np.median(counts)),"max":max(counts)} if counts else None,
                max_abs_balance_fraction=max_balance/w if w>0 else None,
                max_positive_excess_fraction=max_positive/w if w>0 else None)
            if case["steps"]==288 and not layered:
                work=.4*frozen.hertz_force_n(.005,30000,.45,.008)*.005
                a=.7*.25;b=.3*.12*-math.expm1(-.25/.12)
                case.update(work_rel_error=abs(w/work-1),ramp_max_rel_error=max(abs(f/(hold[0][1]*(a+b*math.exp(-t/.12))/(a+b))-1) for t,f in hold))
            atomic(path,report)
            if time.monotonic()>=deadline:return
    complete={(c["grid"][0],c["layered"]):c for c in report["cases"] if c["status"]=="COMPLETE"}
    report["grid_deltas"]={f"{first}-{last}-{layered}":abs(complete[first,layered]["peak_N"]/complete[last,layered]["peak_N"]-1)
        for first,last in zip(args.grids,args.grids[1:]) for layered in (False,True)
        if (first,layered) in complete and (last,layered) in complete}
    atomic(path,report)

if __name__=="__main__":main()
