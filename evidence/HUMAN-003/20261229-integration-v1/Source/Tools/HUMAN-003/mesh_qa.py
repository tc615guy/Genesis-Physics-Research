"""Blender 4.5 background QA. Z-up scene in metres, rest pose, transforms applied.
Usage: blender --background --factory-startup --disable-autoexec character.blend
  --python-exit-code 2 --python mesh_qa.py -- SOURCE_ROOT OUTPUT_DIRECTORY
Spherical proxies are Blender empties in CoreProxies. Set h3_region and radius_m
in world metres. Inspect anatomical coverage separately before releasing a mesh.
"""
import sys, math, json, hashlib, importlib.util
from pathlib import Path
from collections import Counter
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

REGIONS={'shin_L':.004,'shin_R':.004,'skull':.004,'knuckles_L':.004,'knuckles_R':.004,
         'thigh_L':.010,'thigh_R':.010,'abdomen':.010}
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def legacy_module(root):
    path=root/'research/HUMAN-001/human001_blender_qa.py'
    spec=importlib.util.spec_from_file_location('qa001',path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

def inside(bvh,p):
    # Majority parity with three non-axis-aligned rays in the world frame.
    votes=0
    for d in [(1,.121,.03),(-.17,1,.319),(.263,.01,1)]:
        v=Vector(d).normalized()
        orig=p.copy()
        count=0
        while count<256:
            hit=bvh.ray_cast(orig,v)
            if hit[0] is None: break
            orig=hit[0]+v*1e-6
            count+=1
        if count>=256:return False
        votes+=count%2
    return votes>=2

def manifold(verts,faces,bvh):
    edges=Counter()
    graph={i:set() for i in range(len(verts))}
    volume=0.0
    for f in faces:
        a,b,c=[verts[i] for i in f]
        volume+=a.dot(b.cross(c))/6
        for i,j in zip(f,f[1:]+f[:1]):
            edges[i,j]+=1
            graph[i].add(j)
            graph[j].add(i)
    unpaired=sum(n!=1 or edges[j,i]!=1 for (i,j),n in edges.items())
    seen=set()
    components=0
    for i in graph:
        if i in seen: continue
        components+=1
        stack=[i]
        while stack:
            j=stack.pop()
            if j in seen: continue
            seen.add(j)
            stack.extend(graph[j]-seen)
    # A second BVH with inset faces distinguishes adjacent edge contact from overlap.
    inset=[]
    for f in faces:
        a,b,c=[verts[i] for i in f]
        center=(a+b+c)/3
        inset.extend(v.lerp(center,1e-5) for v in (a,b,c))
    small=BVHTree.FromPolygons(inset,[(i,i+1,i+2) for i in range(0,len(inset),3)],all_triangles=True)
    bad={(i,j) for i,j in bvh.overlap(bvh) if i<j and not set(faces[i]).intersection(faces[j])}
    bad.update((i,j) for i,j in small.overlap(small) if i<j)
    return dict(signed_volume_m3=volume,unpaired_or_inconsistent_half_edges=unpaired,
                connected_components=components,self_intersections=len(bad))

def run(root,dest,fixture=False):
    dest.mkdir(parents=True,exist_ok=False)
    legacy=legacy_module(root)
    requested=json.loads((root/'research/queue/requests/EXP-HUMAN-003-MESH-001.json').read_bytes())
    ids=requested['mandatory_gates']
    original=dest/'qa001.json'
    legacy.run_qa('ExteriorBody','HumanRig','OrganGroup',str(original))
    old={c['check_id']:c for c in json.loads(original.read_bytes())['checks']}
    report={}
    def add(i,ok,**values):
        key=ids[i-1]
        base=old.get(key,{}).get('status')
        report[key]=dict(status='PASS' if ok and (i>6 or base=='PASS') else 'FAIL',legacy=base,values=values)
    obj=bpy.data.objects.get('ExteriorBody')
    rig=bpy.data.objects.get('HumanRig')
    bpy.context.view_layer.update()
    if obj and obj.type=='MESH':
        verts=[obj.matrix_world@v.co for v in obj.data.vertices]
        obj.data.calc_loop_triangles()
        faces=[tuple(t.vertices) for t in obj.data.loop_triangles]
        finite=all(math.isfinite(c) for v in verts for c in v)
        z=[v.z for v in verts] if finite else []
        height=max(z)-min(z) if z else None
        add(1, bool(z) and abs(height-1.75)<=.02 and abs(bpy.context.scene.unit_settings.scale_length-1)<1e-6
            and all(abs(s-1)<.001 for s in obj.matrix_world.to_scale()),height_m=height)
        add(2,finite and 0<len(faces)<=35000 and not any(m.show_viewport and m.type!='ARMATURE' for m in obj.modifiers),
            triangles=len(faces),finite=finite,requires_applied_geometry=True)
        if rig and rig.type=='ARMATURE':
            bones=rig.data.bones
            bound=any(m.type=='ARMATURE' and m.object==rig and m.show_viewport for m in obj.modifiers)
            add(3,bound and all(s>0 for s in rig.matrix_world.to_scale()) and
                all(b.name in bones and bones[b.name].use_deform for b in [bones[k] for k in legacy.REQUIRED_BONES if k in bones])
                and all(k in bones for k in legacy.REQUIRED_BONES),armature_modifier=bound)
            errors={}
            for prefix in ['thigh','foot']:
                if all(prefix+s in bones for s in ['_L','_R']):
                    a,b=[rig.matrix_world@bones[prefix+s].head_local for s in ['_L','_R']]
                    errors[prefix]=max(abs(a.x+b.x),abs(a.y-b.y),abs(a.z-b.z))*1000
            add(4,len(errors)==2 and max(errors.values())<=15.,symmetry_mm=errors)
            groups={g.index for g in obj.vertex_groups if g.name in bones and bones[g.name].use_deform}
            invalid=0
            for v in obj.data.vertices:
                w=[g.weight for g in v.groups if g.group in groups and g.weight>0]
                invalid+=not(0<len(w)<=4 and abs(sum(w)-1)<=1e-4)
            add(5,len(verts)>0 and invalid==0,invalid_bone_bindings=invalid)
        if faces and finite:
            tree=BVHTree.FromPolygons(verts,faces,all_triangles=True)
            topo=manifold(verts,faces,tree)
            add(7,topo['connected_components']==1 and topo['unpaired_or_inconsistent_half_edges']==0
                and topo['self_intersections']==0 and .060<topo['signed_volume_m3']<.090,**topo)
            group=bpy.data.collections.get('OrganGroup')
            organs=[o for o in group.all_objects if o.type=='MESH'] if group else []
            outside=sum(not inside(tree,o.matrix_world@Vector(c)) for o in organs for c in o.bound_box)
            tris=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in organs)
            add(6,0<tris<=10000 and outside==0 and all(len(o.data.polygons)>0 for o in organs),
                organ_count=len(organs),triangles=tris,outside_corners=outside)
            cores=bpy.data.collections.get('CoreProxies')
            gaps={}
            invalid=[]
            for o in (cores.all_objects if cores else []):
                region=o.get('h3_region')
                radius=o.get('radius_m')
                p=o.matrix_world.translation
                if (o.type!='EMPTY' or o.empty_display_type!='SPHERE' or region not in REGIONS or
                    not isinstance(radius,(int,float)) or not math.isfinite(radius) or radius<=0 or
                    not inside(tree,p) or not all(abs(s-1)<.001 for s in o.matrix_world.to_scale())):
                    invalid.append(o.name)
                    continue
                distance=tree.find_nearest(p)[3]-radius
                gaps[region]=min(gaps.get(region,math.inf),distance)
            add(8,not invalid and all(r in gaps and gaps[r]>=minimum for r,minimum in REGIONS.items()),
                measured_min_gap_m=gaps,required_gap_m=REGIONS,invalid_proxies=invalid,
                missing_regions=sorted(set(REGIONS)-set(gaps)))
    for key in ids:
        report.setdefault(key,{'status':'FAIL','reason':'required geometry or rig absent'})
    ok=len(report)==8 and all(report[k]['status']=='PASS' for k in ids)
    result={'blender':bpy.app.version_string,'fixture':fixture,'checks':report,'all_eight_pass':ok,
        'qa001_sha256':sha(original),'blend_sha256':sha(Path(bpy.data.filepath)) if bpy.data.filepath and not fixture else None,
        'generated_asset_accepted':False,'pending_manual_review':['coverage of cores, rig and organs','pose, edge loops, proportions and flexion','UV atlas, PBR maps, embedded GLB, licenses and invoice']}
    (dest/'qa003.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    return result
if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    if not run(Path(args[0]),Path(args[1]))['all_eight_pass']: raise RuntimeError('HUMAN-003 QA blocked')
