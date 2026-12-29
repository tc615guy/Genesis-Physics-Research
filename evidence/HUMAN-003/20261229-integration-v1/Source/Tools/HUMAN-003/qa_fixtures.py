"""Synthetic test shapes only. No generated human or anatomical claim."""
import bpy, sys, json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import mesh_qa as qa

def cube(name,center,dimensions):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=dimensions
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return obj

def setup(case,bones):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shell=cube('ExteriorBody',(0,0,.875),(.25,.17,1.75))
    if case=='height': shell.scale.z=1.1
    if case=='open':
        import bmesh
        bm=bmesh.new()
        bm.from_mesh(shell.data)
        bm.faces.ensure_lookup_table()
        bm.faces.remove(bm.faces[0])
        bm.to_mesh(shell.data)
        bm.free()
    if case=='volume':
        for v in shell.data.vertices:v.co.y*=.55
    if case=='inverted':
        for p in shell.data.polygons:p.flip()
    if case=='intersection':
        inner=cube('intersect',(.124,0,.85),(.01,.08,.25))
        shell.select_set(True)
        bpy.context.view_layer.objects.active=shell
        bpy.ops.object.join()
    arm=bpy.data.armatures.new('CanonicalNames')
    rig=bpy.data.objects.new('HumanRig',arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    for i,name in enumerate(bones):
        if case=='missing_bone' and name=='forearm_R':continue
        x=-.05 if name.endswith('_L') else .05 if name.endswith('_R') else 0
        if case=='ankle' and name=='foot_R':x=.07
        b=arm.edit_bones.new(name)
        b.head=(x,0,.85)
        b.tail=(x,0,1)
    bpy.ops.object.mode_set(mode='OBJECT')
    shell.modifiers.new('Bind','ARMATURE').object=rig
    if case!='unbound':
        names=bones[:5] if case=='weights' else ['pelvis']
        for name in names:
            group=shell.vertex_groups.new(name=name)
            group.add(list(range(len(shell.data.vertices))),1/len(names),'REPLACE')
    organs=bpy.data.collections.new('OrganGroup')
    bpy.context.scene.collection.children.link(organs)
    if case!='empty_organs':
        obj=cube('Proxy',(.16 if case=='outside' else 0,0,1),(.02,.02,.04))
        organs.objects.link(obj)
    cores=bpy.data.collections.new('CoreProxies')
    bpy.context.scene.collection.children.link(cores)
    for i,name in enumerate(qa.REGIONS):
        if case=='missing_region' and name=='skull':continue
        o=bpy.data.objects.new('Proxy_'+name,None)
        cores.objects.link(o)
        o.empty_display_type='SPHERE'
        o['h3_region']=name
        o['radius_m']=.01
        o.location=(0,.071 if case=='gap10' and name=='abdomen' else .073 if case=='gap4' and name=='skull' else 0,.18+i*.185)
    bpy.context.view_layer.update()

args=sys.argv[sys.argv.index('--')+1:]
root,dest=map(Path,args)
dest.mkdir(parents=True,exist_ok=False)
cases={'closed_box':None,'height':1,'open':2,'missing_bone':3,'ankle':4,'unbound':5,'weights':5,'outside':6,
       'empty_organs':6,'inverted':7,'volume':7,'intersection':7,'gap4':8,'gap10':8,'missing_region':8}
results=[]
for case,expected in cases.items():
    setup(case,qa.legacy_module(root).REQUIRED_BONES)
    r=qa.run(root,dest/case,fixture=True)
    failures=[k for k,v in r['checks'].items() if v['status']=='FAIL']
    good=(r['all_eight_pass'] if expected is None else any(k.startswith(f'QA-{expected:02}-') for k in failures))
    if case=='intersection':good=good and r['checks']['QA-07-WATERTIGHT-TET']['values']['self_intersections']>0
    results.append(dict(case=case,expected_failure=expected,observed_failed=failures,as_expected=good))
    (dest/'tests.json').write_text(json.dumps(results,indent=2))
print('H3 FIXTURES',sum(r['as_expected'] for r in results),'of',len(cases))
if any(not r['as_expected'] for r in results):raise RuntimeError('Unexpected fixture outcome')
