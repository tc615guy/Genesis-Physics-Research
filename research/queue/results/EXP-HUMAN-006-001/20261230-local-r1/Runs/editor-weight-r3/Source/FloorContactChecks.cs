#if UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Human006
{
    public sealed class FloorContactChecks : MonoBehaviour
    {
        public Human006Bootstrap lab;
        const float Dt=Human006Bootstrap.Step;

        [Serializable] sealed class ContactEvidence
        {
            public string id="H6-005",scope="Native isolated collider and known bilateral load fixtures";
            public bool passed,selfFootFootPassed,selfFootShinPassed,loadFixturePassed;
            public float measuredForceY,expectedForceY;
            public Vector3 meanCop;
            public List<Frame> footFoot=new List<Frame>(),footShin=new List<Frame>(),staticLoad=new List<Frame>();
        }
        [Serializable] struct Frame
        {
            public int tick,selfL,selfR,pointsL,pointsR;
            public bool left,right,hasCop;
            public Vector3 forceL,forceR,cop;
            public Vector4 clearancesL,clearancesR;
        }

        IEnumerator Start()
        {
            yield return new WaitForFixedUpdate();
            string output=Environment.GetEnvironmentVariable("H6_RUN_DIR");
            try
            {
                var evidence=new ContactEvidence();
                var anatomicalFoot=lab.Links.Single(link=>link.name=="foot_L").GetComponentInChildren<BoxCollider>();
                evidence.selfFootFootPassed=SelfTrial(anatomicalFoot.size,anatomicalFoot.size,evidence.footFoot);
                var shank=lab.Links.Single(link=>link.name=="shank_R").GetComponentInChildren<CapsuleCollider>();
                evidence.selfFootShinPassed=SelfTrial(anatomicalFoot.size,new Vector3(shank.radius*2,shank.height,shank.radius*2),evidence.footShin);
                StaticLoad(anatomicalFoot.size,evidence);
                evidence.passed=evidence.selfFootFootPassed&&evidence.selfFootShinPassed&&evidence.loadFixturePassed;
                File.WriteAllText(Path.Combine(output,"H6-005-editor.json"),JsonUtility.ToJson(evidence,true));
                File.WriteAllText(Path.Combine(output,"gate.json"),evidence.passed?"passed":"H6-005 failed");
            }
            catch(Exception exception)
            {
                File.WriteAllText(Path.Combine(output,"gate.json"),exception.ToString());
                Debug.LogException(exception);
            }
        }

        static bool SelfTrial(Vector3 footSize,Vector3 otherSize,List<Frame> evidence)
        {
            var scene=SceneManager.CreateScene("H6-005 Collider Filter "+Guid.NewGuid(),new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var physics=scene.GetPhysicsScene();
            var floor=Floor(scene);
            var left=Proxy(scene,"Foot A",footSize,new Vector3(-.1f,1,0),.8f,false);
            var right=Proxy(scene,"Self geometry",otherSize,new Vector3(.1f,1,0),.8f,false);
            var ids=new HashSet<Collider>{left,right};
            var l=Sensor(left,floor,ids);
            var r=Sensor(right,floor,ids);
            left.attachedRigidbody.linearVelocity=Vector3.right;
            right.attachedRigidbody.linearVelocity=Vector3.left;
            Physics.SyncTransforms();
            for(int i=0;i<60;i++)
            {
                physics.Simulate(Dt);
                evidence.Add(Read(i,l,r));
            }
            SceneManager.UnloadSceneAsync(scene);
            return evidence.Any(f=>f.selfL+f.selfR>0)&&evidence.All(f=>!f.left&&!f.right&&!f.hasCop&&
                    f.forceL==Vector3.zero&&f.forceR==Vector3.zero&&f.cop==Vector3.zero);
        }

        static void StaticLoad(Vector3 size,ContactEvidence evidence)
        {
            var scene=SceneManager.CreateScene("H6-005 Bilateral load",new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            var physics=scene.GetPhysicsScene();
            var floor=Floor(scene);
            float height=size.y*.5f+.004f;
            var left=Proxy(scene,"Left known mass",size,new Vector3(-.15f,height,0),37.5f,true);
            var right=Proxy(scene,"Right known mass",size,new Vector3(.15f,height,0),37.5f,true);
            var ids=new HashSet<Collider>{left,right};
            var l=Sensor(left,floor,ids);
            var r=Sensor(right,floor,ids);
            Physics.SyncTransforms();
            for(int i=0;i<240;i++)
            {
                physics.Simulate(Dt);
                evidence.staticLoad.Add(Read(i,l,r));
            }
            var settled=evidence.staticLoad.Skip(120).ToArray();
            evidence.measuredForceY=(float)settled.Average(f=>f.forceL.y+f.forceR.y);
            evidence.expectedForceY=75*9.80665f;
            evidence.meanCop=settled.Aggregate(Vector3.zero,(sum,f)=>sum+f.cop)/settled.Length;
            evidence.loadFixturePassed=settled.All(f=>f.left&&f.right&&f.hasCop)&&
                Mathf.Abs(evidence.measuredForceY/evidence.expectedForceY-1)<=.02f;
            SceneManager.UnloadSceneAsync(scene);
        }

        static BoxCollider Floor(Scene scene)
        {
            var body=new GameObject("Exact floor");
            body.transform.position=new Vector3(0,-.1f,0);
            SceneManager.MoveGameObjectToScene(body,scene);
            var box=body.AddComponent<BoxCollider>();
            box.size=new Vector3(4,.2f,4);
            return box;
        }

        static BoxCollider Proxy(Scene scene,string name,Vector3 size,Vector3 position,float mass,bool gravity)
        {
            var body=new GameObject(name);
            SceneManager.MoveGameObjectToScene(body,scene);
            body.transform.position=position;
            var box=body.AddComponent<BoxCollider>();
            box.size=size;
            var rigid=body.AddComponent<Rigidbody>();
            rigid.mass=mass;
            rigid.useGravity=gravity;
            rigid.sleepThreshold=0; // Known-load fixture requires continued reaction samples.
            return box;
        }

        static FloorContactSensor Sensor(BoxCollider sole,BoxCollider floor,HashSet<Collider> self)
        {
            var sensor=sole.gameObject.AddComponent<FloorContactSensor>();
            sensor.Setup(sole,floor,self);
            return sensor;
        }

        static Frame Read(int tick,FloorContactSensor l,FloorContactSensor r)
        {
            var a=l.Consume(Dt);var b=r.Consume(Dt);
            bool hasCop=FloorContactSensor.Center(a,b,out Vector3 cop);
            return new Frame{tick=tick,selfL=a.SelfContacts,selfR=b.SelfContacts,pointsL=a.FloorPoints,pointsR=b.FloorPoints,
                left=a.Grounded,right=b.Grounded,hasCop=hasCop,forceL=a.Force,forceR=b.Force,cop=cop,
                clearancesL=a.SoleClearance,clearancesR=b.SoleClearance};
        }
    }
}
#endif
