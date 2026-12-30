using System;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using UnityEngine;

// Local engineering controller; all actuation enters through finite articulation joint drives.
namespace RagdollsV1 {
public partial class BalanceController : MonoBehaviour
{
    [Header("Feedback (engineering tuning, not physiological calibration)")]
    public float positionGain=5f, velocityGain=3.4f, ankleSpring=1550f, ankleDamping=92f;
    public float hipSpring=500f, kneeSpring=700f, torsoSpring=700f;
    public float maxAnkleTorque=100f, maxLegTorque=220f, maximumStep=.24f, stepDuration=.4f;
    public bool autoRun=true;
    public string lastJson;
    public string scenario;
    public Vector3 center, velocity, capturePoint;
    public float supportMargin;
    public bool passive;
    [Serializable] public class Sample {public float t,height,margin,kineticJ,estimatedPositiveWorkJ,maxDriveTorqueNm;public Vector3 com,velocity;public bool leftContact,rightContact;public int landedSteps;}
    [Serializable] public class Trial {public string name,status;public bool recoverySuccess;public int attemptedSteps,landedSteps;public float maxSwingClearance;public float minimumPelvisHeight=10f,maxJointDegrees,positiveWorkJ,maxTorqueNm,contactFraction;public List<Sample> samples=new List<Sample>();}
    [Serializable] public class Result {public string platform,unityVersion;public string torqueMethod="Drive PD estimate clamped by configured force limit; not direct measured actuator torque. Work integrates estimated positive joint power; excludes metabolic cost.";public List<Trial> trials=new List<Trial>();}
    Result result;
    Trial trial;
    public ReconciledBody Rig { get; private set; }
    public Trial Current => trial;
    public float Elapsed => elapsed;
    public bool Finished => !ready;
    public bool CollectEvidence {get; private set;}
    Collider floor;
    GameObject human;
    ArticulationBody[] links;
    ArticulationBody pelvis,chest;
    readonly ArticulationBody[] feet=new ArticulationBody[2], thighs=new ArticulationBody[2], shanks=new ArticulationBody[2];
    readonly Human002DLegacySole[] soles=new Human002DLegacySole[2];
    readonly List<Vector2> support=new List<Vector2>();
    List<Vector2> hull=new List<Vector2>();
    float elapsed,nextSample,stepTime,cooldown,contactTime,standingTime;
    bool ready,impulseSent;
    int swing=-1;
    Vector3 stepOrigin,stepTarget;
    float stanceStartHeight;
    float neutralSagittal;

    public void Initialize(ReconciledBody rig, Collider supportFloor, string name, bool evidence)
    {
        Rig=rig;floor=supportFloor;CollectEvidence=evidence;experimentalPhase=4;
        human=rig.root;links=human.GetComponentsInChildren<ArticulationBody>();
        foreach(var body in links)neutralSagittal+=body.worldCenterOfMass.z*body.mass/rig.mass;
        foreach(var body in links){if(body.isRoot){pelvis=body;continue;}
            if(body.name=="upper_trunk")chest=body;
            for(int side=0;side<2;side++){string suffix=side==0?"_L":"_R";if(body.name=="thigh"+suffix)thighs[side]=body;if(body.name=="shank"+suffix)shanks[side]=body;if(body.name=="foot"+suffix){feet[side]=body;soles[side]=body.gameObject.AddComponent<Human002DLegacySole>();soles[side].floor=floor;}}
        }
        foreach(var a in links)foreach(var b in links)if(a!=b&&(a.transform.parent==b.transform||b.transform.parent==a.transform))Physics.IgnoreCollision(a.GetComponentInChildren<Collider>(),b.GetComponentInChildren<Collider>());
        scenario=name;trial=new Trial{name=name,status="RUNNING"};elapsed=nextSample=contactTime=standingTime=0;cooldown=0;swing=-1;impulseSent=passive=false;ready=true; DReset();
    }
    public void SetPassive(){passive=true;}
    public Human002DTrial DetailedTrial => evidence;
    Vector3 FootCenter(int side) => feet[side].transform.TransformPoint(Rig.boxes[feet[side].name].center);
    Vector3 SwingAngles(int side)
    {
        float u=Mathf.Clamp01(stepTime/stepDuration);
        Vector3 goal=Vector3.Lerp(stepOrigin,stepTarget,u)+Vector3.up*(.09f*Mathf.Sin(u*Mathf.PI));
        var hip=thighs[side].transform;
        var ankle=feet[side].transform;
        Vector3 local=pelvis.transform.InverseTransformDirection(goal-Rig.boxes[feet[side].name].center-hip.position);
        float a=shanks[side].transform.localPosition.magnitude;
        float b=ankle.localPosition.magnitude;
        float reach=Mathf.Clamp(new Vector2(local.y,local.z).magnitude,.15f,a+b-.004f);
        float knee=Mathf.Acos(Mathf.Clamp((reach*reach-a*a-b*b)/(2*a*b),-1,1))*Mathf.Rad2Deg;
        float offset=Mathf.Acos(Mathf.Clamp((a*a+reach*reach-b*b)/(2*a*reach),-1,1))*Mathf.Rad2Deg;
        return new Vector3(Mathf.Clamp(Mathf.Atan2(-local.z,-local.y)*Mathf.Rad2Deg-offset,-55,55),knee,Mathf.Clamp(local.x*100,-35,35));
    }
    static ArticulationDrive Drive(float lo,float hi){return new ArticulationDrive{lowerLimit=lo,upperLimit=hi,forceLimit=0};}
    void FixedUpdate()
    {
        if(!ready)return; DRead();
        float dt=Time.fixedDeltaTime;elapsed+=dt;center=velocity=Vector3.zero;float mass=0,ke=0;
        foreach(var b in links){mass+=b.mass;center+=b.worldCenterOfMass*b.mass;velocity+=b.linearVelocity*b.mass;ke+=.5f*b.mass*b.linearVelocity.sqrMagnitude;Vector3 w=Quaternion.Inverse(b.transform.rotation*b.inertiaTensorRotation)*b.angularVelocity;ke+=.5f*Vector3.Dot(Vector3.Scale(b.inertiaTensor,w),w);}
        center/=mass;velocity/=mass;
        support.Clear();bool left=soles[0].Supported,right=soles[1].Supported;
        for(int i=0;i<2;i++)if(soles[i].Supported)support.AddRange(soles[i].points);
        hull=Hull(support);float h=Mathf.Max(.25f,center.y);capturePoint=center+new Vector3(velocity.x,0,velocity.z)/Mathf.Sqrt(9.80665f/h);supportMargin=Margin(hull,new Vector2(capturePoint.x,capturePoint.z));
        if(left||right)contactTime+=dt;
        if(pelvis.transform.position.y>.8f&&Vector3.Angle(pelvis.transform.up,Vector3.up)<30)standingTime+=dt;
        if(!impulseSent&&elapsed>=2f){float impulse=scenario=="Gentle push"?3:scenario=="Corrective step"?25:scenario=="Unrecoverable shove"?110:0;if(impulse>0)chest.AddForce(Vector3.forward*impulse,ForceMode.Impulse);impulseSent=true;}
        if(scenario=="Passive transition"&&elapsed>=3)passive=true;
        float shift=scenario=="Weight shift"?.025f*Mathf.Sin(elapsed*1.8f):0;
        Vector3 desired=DDesired(new Vector3(shift,0,neutralSagittal));
        Vector3 error=new Vector3(center.x-desired.x,0,center.z-desired.z);
        Vector3 corrective=new Vector3(positionGain*error.x+velocityGain*velocity.x,0,positionGain*error.z+velocityGain*velocity.z); DPreparationFeedback(error,ref corrective);
        float activation=passive?0:Mathf.Clamp01(.35f+corrective.magnitude*.5f);
        bool grounded=left||right;
        if(!passive&&grounded&&swing<0&&cooldown<=0&&elapsed>1&&DTrigger()&&pelvis.transform.position.y>.75f&&Vector3.Angle(pelvis.transform.up,Vector3.up)<45){swing=DSelectSwing();stepOrigin=FootCenter(swing);Vector3 delta=capturePoint-stepOrigin;delta.y=0;stepTarget=DPlan(stepOrigin+Vector3.ClampMagnitude(delta,maximumStep),swing);stepTime=0;stanceStartHeight=FootCenter(swing).y;trial.attemptedSteps++;}
        DUpdatePlan(); cooldown-=dt; if(swing>=0)trial.maxSwingClearance=Mathf.Max(trial.maxSwingClearance,FootCenter(swing).y-stanceStartHeight);
        if(swing>=0){stepTime+=dt; DLanding();if(DAcceptContact()){if(trial.maxSwingClearance>.025f&&Vector3.Distance(new Vector3(FootCenter(swing).x,0,FootCenter(swing).z),new Vector3(stepOrigin.x,0,stepOrigin.z))>.025f)trial.landedSteps++;swing=-1;cooldown=.4f;}else if(stepTime>stepDuration+.6f){swing=-1;cooldown=.4f;}}
        float torquePeak=0;
        foreach(var b in links){if(b.isRoot)continue;float k=120,damper=8,cap=35;Vector3 target=Vector3.zero;
            if(b.name.Contains("trunk")){k=torsoSpring;damper=35;cap=150;target.x=-Mathf.DeltaAngle(0,b.transform.parent.eulerAngles.x)*.65f;target.z=-Mathf.DeltaAngle(0,b.transform.parent.eulerAngles.z)*.65f;}
            if(b.name.StartsWith("thigh")){k=hipSpring;damper=30;cap=maxLegTorque;target.x=Mathf.Clamp(-corrective.z*2,-18,18);target.z=Mathf.Clamp(corrective.x*3,-15,15);}
            if(b.name.StartsWith("shank")){k=kneeSpring;damper=35;cap=maxLegTorque;}
            if(b.name.StartsWith("upper_arm")){target.x=Mathf.Clamp(-velocity.z*35,-50,50);target.z=Mathf.Clamp(velocity.x*35,-40,40);}
            if(b.name.StartsWith("foot")){k=ankleSpring;damper=ankleDamping;cap=Rig.caps[b.name];float load=(left&&right)?.5f:1f;Vector3 torque=new Vector3(mass*((-Physics.gravity.y)*error.z+h*(1.8f*corrective.z)),0,-mass*((-Physics.gravity.y)*error.x+h*corrective.x))*load;target.x=.35f*torque.x/Mathf.Max(k,1)*Mathf.Rad2Deg;target.z=torque.z/Mathf.Max(k,1)*Mathf.Rad2Deg;if(!grounded)activation*=.98f;} DAnkle(b,ref target,ref k,ref damper,ref cap);
            if(swing>=0){var angles=SwingAngles(swing);if(b==thighs[swing]){target.x=angles.x;target.z=angles.z;}if(b==shanks[swing])target.x=angles.y;}
            DAbsorb(b,ref target,ref damper); float gain=passive?0:Mathf.Lerp(.7f,1f,activation);SetAxis(b,0,target.x,k*gain,damper*gain,cap*gain,dt,ref torquePeak);if(b.jointType==ArticulationJointType.SphericalJoint){SetAxis(b,1,target.y,k*gain,damper*gain,cap*gain,dt,ref torquePeak);SetAxis(b,2,target.z,k*gain,damper*gain,cap*gain,dt,ref torquePeak);}trial.maxJointDegrees=Mathf.Max(trial.maxJointDegrees,Quaternion.Angle(Quaternion.identity,b.transform.localRotation));
        }
        trial.minimumPelvisHeight=Mathf.Min(trial.minimumPelvisHeight,pelvis.transform.position.y);trial.maxTorqueNm=Mathf.Max(trial.maxTorqueNm,torquePeak);trial.contactFraction=contactTime/elapsed;
        if(CollectEvidence&&elapsed>=nextSample){nextSample+=.05f;trial.samples.Add(new Sample{t=elapsed,height=pelvis.transform.position.y,com=center,velocity=velocity,margin=supportMargin,kineticJ=ke,estimatedPositiveWorkJ=trial.positiveWorkJ,maxDriveTorqueNm=torquePeak,leftContact=left,rightContact=right,landedSteps=trial.landedSteps});}
        if(CollectEvidence&&elapsed>=7){bool upright=pelvis.transform.position.y>.8f&&velocity.magnitude<.3f;trial.recoverySuccess=upright;trial.status=scenario=="Passive transition"?(passive?"PASS":"FAIL"):scenario=="Unrecoverable shove"?(!upright?"PASS":"FAIL"):scenario=="Corrective step"?(upright&&trial.landedSteps>0?"PASS":"FAIL"):(upright&&standingTime>5?"PASS":"FAIL");ready=false;} DObserve();
    }
    void SetAxis(ArticulationBody b,int axis,float target,float k,float damping,float cap,float dt,ref float peak){var d=axis==0?b.xDrive:axis==1?b.yDrive:b.zDrive;d.target=Mathf.Clamp(target,d.lowerLimit,d.upperLimit);d.stiffness=k;d.damping=damping;d.forceLimit=cap;float q=b.jointPosition.dofCount>axis?b.jointPosition[axis]:0,v=b.jointVelocity.dofCount>axis?b.jointVelocity[axis]:0;float tau=Mathf.Clamp(k*(d.target*Mathf.Deg2Rad-q)-damping*v,-cap,cap);peak=Mathf.Max(peak,Mathf.Abs(tau));trial.positiveWorkJ+=Mathf.Max(0,tau*v)*dt;if(axis==0)b.xDrive=d;else if(axis==1)b.yDrive=d;else b.zDrive=d;}
    static float Cross(Vector2 a,Vector2 b,Vector2 c){return(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);}
    static List<Vector2> Hull(List<Vector2> p){var sorted=new List<Vector2>(p);sorted.Sort((a,b)=>a.x==b.x?a.y.CompareTo(b.y):a.x.CompareTo(b.x));var h=new List<Vector2>();foreach(var v in sorted){while(h.Count>=2&&Cross(h[h.Count-2],h[h.Count-1],v)<=0)h.RemoveAt(h.Count-1);h.Add(v);}int n=h.Count;for(int i=sorted.Count-2;i>=0;i--){while(h.Count>n&&Cross(h[h.Count-2],h[h.Count-1],sorted[i])<=0)h.RemoveAt(h.Count-1);h.Add(sorted[i]);}if(h.Count>1)h.RemoveAt(h.Count-1);return h;}
    static float Margin(List<Vector2> h,Vector2 p){if(h.Count<3)return -1;float m=100;for(int i=0;i<h.Count;i++){Vector2 a=h[i],b=h[(i+1)%h.Count];m=Mathf.Min(m,Cross(a,b,p)/Mathf.Max(.001f,(b-a).magnitude));}return m;}
#if UNITY_WEBGL && !UNITY_EDITOR
    [System.Runtime.InteropServices.DllImport("__Internal")]static extern void Human001PublishTelemetry(string json);
#endif
}
public class Human002DLegacySole:MonoBehaviour
{
    public Collider floor;
    public readonly List<Vector2> points=new List<Vector2>();float time=-10;
    public bool Supported=>Time.fixedTime-time<Time.fixedDeltaTime*2.1f;
    void OnCollisionStay(Collision c){Record(c);}void OnCollisionEnter(Collision c){Record(c);}
    void Record(Collision c){if(c.collider!=floor)return;if(time!=Time.fixedTime)points.Clear();for(int i=0;i<c.contactCount;i++){var p=c.GetContact(i);if(p.normal.y>.65f){points.Add(new Vector2(p.point.x,p.point.z));time=Time.fixedTime;}}}
}

}
