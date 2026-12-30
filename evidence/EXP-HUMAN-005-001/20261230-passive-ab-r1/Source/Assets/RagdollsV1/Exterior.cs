using System;
using System.Collections.Generic;
using H3Lab;
using UnityEngine;
using UnityEngine.Rendering;

namespace RagdollsV1
{
    public sealed class Exterior : IDisposable
    {
        public Transform[] Bones {get;}
        public SkinnedMeshRenderer Renderer {get;}
        public Mesh Mesh {get;}
        public int TriangleCount {get;}
        public readonly float[] peak = new float[8], residual = new float[8];
        public static readonly string[] RegionNames = {
            "forearm_anterior_L","thigh_anterior_L","thigh_anterior_R","abdomen_anterior",
            "calf_posterior_L","calf_posterior_R","deltoid_L","deltoid_R"
        };
        static readonly string[] MountNames = {"forearm_L","thigh_L","thigh_R","middle_trunk","shank_L","shank_R","upper_arm_L","upper_arm_R"};
        static readonly float[] Springs = {20,12,12,12,30,30,20,20};
        const int NodeCount = SpringPatch.Columns*SpringPatch.Rows;
        readonly LinkMount[] mounts = new LinkMount[8];
        readonly SpringPatch[] patches = new SpringPatch[8];
        readonly Vector3[] nodes = new Vector3[8*NodeCount];
        readonly Color[] colors = new Color[8*NodeCount];
        readonly Mesh patchMesh;
        readonly MeshRenderer patchRenderer;
        readonly Transform root, patchRoot;
        readonly Material proxyMaterial, regionMaterial;
        public bool Enabled {get;set;} = true;
        public int activeRegion=-1;
        float pressure;
        public float MaxBindError {get;}
        public float RestVisualHeight => Mesh.bounds.size.y;

        public Exterior(ReconciledBody rig,Shader bodyShader,Shader patchShader,SkinnedMeshRenderer acceptedExterior)
        {
            root=new GameObject("Exterior").transform;
            root.SetParent(rig.root.transform,false);
            BoneNames=new List<string>(rig.links.Keys).ToArray();
            Bones=Array.ConvertAll(BoneNames,name=>rig.links[name].transform);
            proxyMaterial=new Material(bodyShader){color=new Color(.38f,.54f,.58f)};
            proxyMaterial.SetFloat("_Glossiness",.32f);
            Renderer=root.gameObject.AddComponent<SkinnedMeshRenderer>();
            Renderer.updateWhenOffscreen=true;
            Renderer.shadowCastingMode=ShadowCastingMode.Off;
            Renderer.receiveShadows=false;
            Renderer.bones=Bones;
            Renderer.rootBone=rig.links["pelvis"].transform;
            if(acceptedExterior!=null)
            {
                // An offline QA-approved mesh must use canonical bones and matching
                // bind matrices in metres. Rebind each stored index by name.
                var sourceBones=acceptedExterior.bones;
                Renderer.bones=Array.ConvertAll(sourceBones,bone=>rig.links[bone.name].transform);
                Mesh=UnityEngine.Object.Instantiate(acceptedExterior.sharedMesh);
                Renderer.sharedMaterials=acceptedExterior.sharedMaterials;
            }
            else
            {
                Mesh=BuildProxy(rig);
                Renderer.sharedMaterial=proxyMaterial;
            }
            Renderer.sharedMesh=Mesh;
            for(int i=0;i<Renderer.bones.Length;i++)
            {
                Vector3 renderedPivot=(Renderer.bones[i].localToWorldMatrix*Mesh.bindposes[i]).inverse.MultiplyPoint3x4(Renderer.bones[i].position);
                Vector3 declaredPivot=root.InverseTransformPoint(Renderer.bones[i].position);
                MaxBindError=Mathf.Max(MaxBindError,Vector3.Distance(renderedPivot,declaredPivot));
            }

            var overlay=new GameObject("Deformation regions",typeof(MeshFilter),typeof(MeshRenderer));
            overlay.layer=28;
            patchRoot=overlay.transform;
            patchRoot.SetParent(root,false);
            patchMesh=new Mesh{name="Regional deformation"};
            patchMesh.MarkDynamic();
            overlay.GetComponent<MeshFilter>().sharedMesh=patchMesh;
            patchRenderer=overlay.GetComponent<MeshRenderer>();
            patchRenderer.shadowCastingMode=ShadowCastingMode.Off;
            patchRenderer.receiveShadows=false;
            regionMaterial=new Material(patchShader);
            patchRenderer.sharedMaterial=regionMaterial;
            var uv=new Vector2[nodes.Length];
            var triangles=new List<int>();
            for(int region=0;region<8;region++)
            {
                string name=MountNames[region];
                var link=rig.links[name];
                var box=rig.boxes[name];
                float sign=region==4||region==5?-1f:1f;
                var frame=new Pose(box.center+Vector3.forward*(sign*(box.size.z*.5f+.0015f)),Quaternion.FromToRotation(Vector3.up,Vector3.forward*sign));
                mounts[region]=new LinkMount(link,frame);
                patches[region]=new SpringPatch(Springs[region],.032f,8);
                for(int j=0;j<NodeCount;j++)
                {
                    int i=region*NodeCount+j,w=SpringPatch.Columns;
                    uv[i]=new Vector2(j%w,j/w);
                    if(j%w<w-1&&j/w<SpringPatch.Rows-1) triangles.AddRange(new[]{i,i+w,i+1,i+1,i+w,i+w+1});
                }
            }
            patchMesh.vertices=nodes;
            patchMesh.uv=uv;
            patchMesh.SetTriangles(triangles,0);
            TriangleCount=Mesh.triangles.Length/3+triangles.Count/3;
            Render();
        }

        public string[] BoneNames {get;}
        Mesh BuildProxy(ReconciledBody rig)
        {
            var source=GameObject.CreatePrimitive(PrimitiveType.Capsule);
            source.SetActive(false);
            var capsule=source.GetComponent<MeshFilter>().sharedMesh;
            var template=capsule.vertices;
            var texture=capsule.uv;
            var indices=capsule.triangles;
            var geometry=new List<Vector3>();
            var uv=new List<Vector2>();
            var colors=new List<Color>();
            var triangles=new List<int>();
            var weights=new List<BoneWeight>();
            var bind=new Matrix4x4[Bones.Length];
            for(int i=0;i<Bones.Length;i++)
            {
                string name=BoneNames[i];
                var box=rig.boxes[name];
                var bone=Bones[i];
                bind[i]=bone.worldToLocalMatrix*root.localToWorldMatrix;
                Color tint=name.Contains("trunk")||name=="pelvis"?new Color(.20f,.47f,.54f):new Color(.52f,.65f,.67f);
                int start=geometry.Count;
                Vector3 scale=box.size;
                scale.y*=.5f;
                for(int j=0;j<template.Length;j++)
                {
                    geometry.Add(root.InverseTransformPoint(bone.TransformPoint(box.center+Vector3.Scale(template[j],scale))));
                    uv.Add((texture[j]+new Vector2(i%4,i/4))*.25f);
                    weights.Add(new BoneWeight{boneIndex0=i,weight0=1});
                }
                foreach(var index in indices) triangles.Add(start+index);
            }
            UnityEngine.Object.Destroy(source);
            var mesh=new Mesh{name="V1 fitted capsule proxy"};
            mesh.SetVertices(geometry);
            mesh.SetUVs(0,uv);
            mesh.SetTriangles(triangles,0);
            mesh.bindposes=bind;
            mesh.boneWeights=weights.ToArray();
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        public int NearestRegion(Vector3 point)
        {
            int result=0;float best=float.PositiveInfinity;
            for(int i=0;i<8;i++)
            {
                float distance=(mounts[i].Frame.position-point).sqrMagnitude;
                if(distance<best){result=i;best=distance;}
            }
            return result;
        }

        public void Tick(int selected, float requested, Rigidbody[] props,float dt)
        {
            if(!Enabled)return;
            pressure=Mathf.MoveTowards(pressure,requested,dt*.025f);
            activeRegion=selected;
            for(int i=0;i<8;i++)
            {
                var frame=mounts[i].Frame;
                float depth=i==selected?pressure:0;
                foreach(var prop in props)
                {
                    var collider=prop.GetComponent<Collider>();
                    var closest=collider.ClosestPoint(frame.position);
                    if((closest-frame.position).sqrMagnitude<.000036f)
                        depth=Mathf.Max(depth,.003f*(1-Mathf.Clamp01(Vector3.Distance(closest,frame.position)/.006f)));
                }
                Vector3 probe=frame.position+frame.rotation*Vector3.up*(.008f+(depth>0?-depth:.003f));
                var sample=patches[i].Advance(mounts[i],probe,.008f,dt);
                peak[i]=Mathf.Max(peak[i],sample.maxDepth);
                residual[i]=sample.maxDepth;
            }
        }

        public void Render(bool replay=false)
        {
            patchRenderer.enabled=Enabled&&!replay;
            if(!patchRenderer.enabled)return;
            for(int i=0;i<8;i++)
            {
                Pose frame=mounts[i].Frame;
                for(int j=0;j<NodeCount;j++)
                {
                    var p=patches[i].Position(j);
                    int index=i*NodeCount+j;
                    // Amplify the displayed displacement only, while retaining a visible
                    // surface panel just outside the rigid proxy.
                    Vector3 display=p;
                    display.y=.005f+Mathf.Clamp(p.y*2,-.005f,.005f);
                    nodes[index]=patchRoot.InverseTransformPoint(frame.position+frame.rotation*display);
                    colors[index]=Color.Lerp(new Color(.17f,.52f,.51f),new Color(1,.64f,.23f),-p.y/.005f);
                }
            }
            patchMesh.vertices=nodes;
            patchMesh.colors=colors;
            patchMesh.RecalculateNormals();
            patchMesh.RecalculateBounds();
        }

        public void Dispose()
        {
            UnityEngine.Object.Destroy(Mesh);
            UnityEngine.Object.Destroy(patchMesh);
            UnityEngine.Object.Destroy(proxyMaterial);
            UnityEngine.Object.Destroy(regionMaterial);
        }
    }
}
