using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

public partial class Human002DBalance
{
    [Range(1,5)] public int experimentalPhase=1;
    public string outputId="manual";
    Human002DFoot[] measuredFeet;
    Human002DTrial evidence;
    readonly List<Human002DTrial> experiments=new List<Human002DTrial>();
    int requested=-1,previousSwing=-1,lastSelected=-1;
    float prepareSince=-1,acceptSince=-1;
    bool lifted,landed;
    bool observedStepLift,observedStepTouch;
    Vector3 acceptanceOrigin;
    Vector3 standingReference;
    bool hasLandingReference;
    float previousClearance;
    bool DynamicDisturbance=>scenario=="Corrective step"||scenario=="Unrecoverable shove";
    void DPreparationFeedback(Vector3 error,ref Vector3 correction){if(experimentalPhase>=4&&requested>=0&&swing<0&&DynamicDisturbance){correction.x=positionGain*3f*error.x+velocityGain*1.7f*velocity.x;correction.z=positionGain*2f*error.z+velocityGain*2f*velocity.z;}}
    public static float FloorMargin(List<Vector2> points,Vector2 point){return Margin(Hull(points),point);}
    void DInitialize(){var args=Environment.GetCommandLineArgs();for(int i=0;i<args.Length-1;i++){if(args[i]=="-h2dPhase")experimentalPhase=int.Parse(args[i+1]);if(args[i]=="-h2dRun")outputId=args[i+1];}}
    string[] DScenarios(){return experimentalPhase==1?new[]{"Level stance","Weight shift","Gentle push","Corrective step","Unrecoverable shove","Passive transition"}:new[]{"Level stance","Weight shift","Gentle push","Corrective step","Voluntary left","Voluntary right","Unrecoverable shove","Passive transition"};}
    void DReset(){measuredFeet=new Human002DFoot[2];for(int i=0;i<2;i++){measuredFeet[i]=feet[i].gameObject.AddComponent<Human002DFoot>();measuredFeet[i].floor=GameObject.Find("HUMAN001_Floor").GetComponent<Collider>();}evidence=new Human002DTrial{name=scenario,phase=experimentalPhase};experiments.Add(evidence);requested=previousSwing=lastSelected=-1;prepareSince=acceptSince=-1;lifted=landed=false;previousClearance=0;hasLandingReference=false;standingReference=new Vector3(0,0,.01f);}
    void DRead(){if(measuredFeet!=null){measuredFeet[0].Snapshot();measuredFeet[1].Snapshot();}}
    bool DAcceptContact(){return experimentalPhase<5?stepTime>stepDuration&&soles[swing].Supported&&feet[swing].transform.position.y<stanceStartHeight+.04f:landed&&measuredFeet[swing].support;}
    bool Voluntary=>scenario.StartsWith("Voluntary");
    int DSelectSwing(){
        if(experimentalPhase<2)return capturePoint.x<0?0:1;
        if(experimentalPhase>=4&&requested>=0)return requested;
        if(Voluntary)return scenario.EndsWith("left")?0:1;
        float l=measuredFeet[0].impulse.y,r=measuredFeet[1].impulse.y;
        if(Mathf.Abs(l-r)>.15f)return l<r?0:1;
        if(Mathf.Abs(velocity.x)>.05f)return velocity.x<0?0:1;
        return evidence.attempts%2; // deterministic tie-break; not capture-point numerical noise
    }
    bool DTrigger(){
        if(experimentalPhase>=5&&acceptSince>=0&&elapsed-acceptSince<.5f)return false;
        bool needed=(supportMargin<.035f&&velocity.magnitude>.15f)||(experimentalPhase>=2&&Voluntary&&elapsed>2&&trial.attemptedSteps==0);
        if(experimentalPhase<4)return needed;
        if(!needed&&requested<0)return false;
        if(requested<0){requested=DSelectSwing();prepareSince=elapsed;if(experimentalPhase>=5)acceptSince=-1;evidence.events.Add(new Human002DEvent{t=elapsed,type="PREPARE",detail="swing="+requested});}
        int stance=1-requested;var sf=measuredFeet[stance];float total=Mathf.Max(.0001f,measuredFeet[0].impulse.y+measuredFeet[1].impulse.y);
        float singleMargin=sf.Margin(Voluntary?new Vector2(capturePoint.x,capturePoint.z):new Vector2(center.x,center.z));
        bool readyGeometry=DynamicDisturbance?Mathf.Abs(center.x-feet[stance].transform.position.x)<.065f:singleMargin>=-.005f;
        bool loaded=sf.support&&sf.impulse.y/total>.65f&&readyGeometry;
        if(loaded&&elapsed-prepareSince>.15f)return true;
        if(elapsed-prepareSince>1.2f){evidence.events.Add(new Human002DEvent{t=elapsed,type="PREPARE_TIMEOUT",detail="load or single-foot margin criterion unmet"});requested=-1;prepareSince=-1;}
        return false;
    }
    Vector3 DDesired(Vector3 desired){
        if(experimentalPhase<4)return desired;
        if(experimentalPhase>=5&&hasLandingReference)desired=standingReference;
        if(requested>=0||swing>=0){int stance=1-(swing>=0?swing:requested);Vector3 stancePoint=feet[stance].transform.position;float u=Mathf.Clamp01((elapsed-prepareSince)/(DynamicDisturbance?.12f:.3f));return Vector3.Lerp(desired,new Vector3(stancePoint.x,0,stancePoint.z),u);}
        if(experimentalPhase>=5&&acceptSince>=0){Vector3 mid=(feet[0].transform.position+feet[1].transform.position)*.5f;return Vector3.Lerp(acceptanceOrigin,new Vector3(mid.x,0,mid.z),Mathf.Clamp01((elapsed-acceptSince)/.5f));}
        return desired;
    }
    Vector3 DPlan(Vector3 target,int side){
        if(experimentalPhase<2)return target;
        int other=1-side;Vector3 otherPos=feet[other].transform.position;
        target.x=side==0?Mathf.Min(target.x,otherPos.x-.16f):Mathf.Max(target.x,otherPos.x+.16f);
        Vector3 from=swing==side?stepOrigin:feet[side].transform.position;Vector3 delta=target-from;delta.y=0;target=from+Vector3.ClampMagnitude(delta,maximumStep);
        // Reject a target footprint overlapping the other physical foot; do not disable collisions.
        var stanceBounds=feet[other].GetComponentInChildren<Collider>().bounds;
        var footprint=new Bounds(new Vector3(target.x,.035f,target.z),new Vector3(.12f,.07f,.27f));
        if(footprint.Intersects(stanceBounds)){target.x=otherPos.x+(side==0?-.18f:.18f);}
        float lateral=target.x-from.x;
        if(Mathf.Abs(lateral)>maximumStep)return from;
        float forwardReach=Mathf.Sqrt(Mathf.Max(0,maximumStep*maximumStep-lateral*lateral));
        target.z=Mathf.Clamp(target.z,from.z-forwardReach,from.z+forwardReach);
        RaycastHit[] hits=Physics.RaycastAll(new Vector3(target.x,1.5f,target.z),Vector3.down,2f);
        bool found=false;foreach(var hit in hits)if(hit.collider==measuredFeet[side].floor){target.y=hit.point.y+.035f;found=true;break;}
        Collider[] obstacles=Physics.OverlapBox(new Vector3(target.x,target.y+.04f,target.z),new Vector3(.055f,.025f,.12f),Quaternion.identity);
        foreach(var collider in obstacles)if(collider!=measuredFeet[side].floor&&collider.transform.root!=human.transform)found=false;
        if(!found){evidence.events.Add(new Human002DEvent{t=elapsed,type="TARGET_REJECTED",detail="No reachable unobstructed floor footprint"});return feet[side].transform.position;}
        return target;
    }
    void DUpdatePlan(){if(experimentalPhase>=4&&swing>=0){Vector3 candidate=DPlan(new Vector3(capturePoint.x,stepTarget.y,capturePoint.z),swing);stepTarget=Vector3.MoveTowards(stepTarget,candidate,.35f*Time.fixedDeltaTime);}}
    void DAnkle(ArticulationBody b,ref Vector3 target,ref float k,ref float damping,ref float cap){
        if(experimentalPhase>=5&&acceptSince>=0&&b.name.StartsWith("foot")&&(swing<0||b!=feet[swing])){
            int side=b==feet[0]?0:1;float total=Mathf.Max(1e-5f,measuredFeet[0].impulse.y+measuredFeet[1].impulse.y);
            float share=measuredFeet[side].support?Mathf.Clamp01(measuredFeet[side].impulse.y/total):0;
            Vector3 goal=DDesired(new Vector3(scenario=="Weight shift"?.025f*Mathf.Sin(elapsed*1.8f):0,0,.01f));
            Vector3 error=new Vector3(center.x-goal.x,0,center.z-goal.z);float mass=0;foreach(var link in links)mass+=link.mass;
            float h=Mathf.Max(.25f,center.y);Vector3 correction=positionGain*error+velocityGain*new Vector3(velocity.x,0,velocity.z);
            target.x=b.jointPosition[0]*Mathf.Rad2Deg+mass*(9.80665f*error.z+h*correction.z)*share/ankleSpring*Mathf.Rad2Deg;
            target.z=-mass*(9.80665f*error.x+h*correction.x)*share/ankleSpring*Mathf.Rad2Deg;
        }
        if(experimentalPhase<3||swing<0||b!=feet[swing])return;
        // Swing ankle follows a world-level foot orientation rather than stance COM reaction torque.
        Quaternion relative=Quaternion.Inverse(b.transform.parent.rotation);
        target=new Vector3(Mathf.DeltaAngle(0,relative.eulerAngles.x),Mathf.DeltaAngle(0,relative.eulerAngles.y),Mathf.DeltaAngle(0,relative.eulerAngles.z));
        k=ankleSpring;damping=ankleDamping;cap=maxAnkleTorque;
    }
    void DLanding(){
        if(experimentalPhase<5||swing<0)return;
        var foot=measuredFeet[swing];if(!foot.support&&foot.minimumSoleY>.005f)lifted=true;
        if(lifted&&!landed&&foot.support){landed=true;acceptSince=elapsed;Vector3 stance=feet[1-swing].transform.position;acceptanceOrigin=new Vector3(stance.x,0,stance.z);standingReference=(feet[0].transform.position+feet[1].transform.position)*.5f;standingReference.y=0;hasLandingReference=true;evidence.events.Add(new Human002DEvent{t=elapsed,type="WEIGHT_ACCEPTANCE",detail="ordered genuine floor support after verified liftoff"});}
    }
    void DAbsorb(ArticulationBody b,ref Vector3 target,ref float damping){
        if(experimentalPhase<5)return;
        // Finite, symmetric stance flexion lowers the hip enough for the landing leg to reach
        // the floor without demanding its clamped fully-extended IK singularity.
        if(swing>=0&&!landed&&stepTime>stepDuration*.5f){float flex=12f*Mathf.Clamp01((stepTime-stepDuration*.5f)/.15f);if(b==shanks[1-swing])target.x=flex;if(b==thighs[1-swing])target.x=-flex*.5f;}
        if(acceptSince<0||elapsed-acceptSince>.5f)return;
        if(b.name.StartsWith("shank")){target.x=12f*(1-Mathf.Clamp01((elapsed-acceptSince)/.5f));damping=35;}
    }
    void DObserve(){
        if(evidence==null)return;
        var leftSnapshot=measuredFeet[0].Snapshot();var rightSnapshot=measuredFeet[1].Snapshot();
        if(swing>=0&&previousSwing<0){evidence.attempts++;evidence.events.Add(new Human002DEvent{t=elapsed,type="STEP_TRIGGER",detail="side="+swing});lifted=landed=observedStepLift=observedStepTouch=false;}
        if(swing>=0)lastSelected=swing;
        int selected=swing>=0?swing:lastSelected;
        if(selected>=0){var foot=measuredFeet[selected];if(!foot.support&&foot.minimumSoleY>.005f&&!observedStepLift){observedStepLift=evidence.liftoff=true;evidence.events.Add(new Human002DEvent{t=elapsed,type="LIFTOFF",detail="floor support absent and entire bottom sole above 5mm"});}if(observedStepLift&&foot.support&&!observedStepTouch){observedStepTouch=evidence.touchdown=true;evidence.events.Add(new Human002DEvent{t=elapsed,type="TOUCHDOWN",detail="floor-only contact after ordered liftoff"});}}
        if(previousSwing>=0&&swing<0){requested=-1;prepareSince=-1;}
        previousSwing=swing;
        var jointSamples=new List<Human002DJoint>();foreach(var b in links){if(b.isRoot)continue;for(int axis=0;axis<b.jointPosition.dofCount;axis++){var d=axis==0?b.xDrive:axis==1?b.yDrive:b.zDrive;float q=b.jointPosition[axis],v=b.jointVelocity[axis];jointSamples.Add(new Human002DJoint{name=b.name+":"+axis,angle=q,target=d.target,stiffness=d.stiffness,damping=d.damping,limit=d.forceLimit,estimatedTorque=Mathf.Clamp(d.stiffness*(d.target*Mathf.Deg2Rad-q)-d.damping*v,-d.forceLimit,d.forceLimit)});}}
        evidence.frames.Add(new Human002DFrame{t=elapsed,com=center,velocity=velocity,xcom=capturePoint,margin=supportMargin,polygon=new List<Vector2>(hull),pelvis=pelvis.transform.position,pelvisRotation=pelvis.transform.rotation,selectedSwing=selected,target=stepTarget,origin=stepOrigin,left=leftSnapshot,right=rightSnapshot,state=passive?"PASSIVE":swing>=0?"SWING":requested>=0?"PREPARE":acceptSince>=0&&elapsed-acceptSince<.5f?"ACCEPT":"STAND",positiveWork=trial.positiveWorkJ,joints=jointSamples});
        for(int i=0;i<2;i++)measuredFeet[i].Clear();
        if(!ready){evidence.controllerSummary=JsonUtility.ToJson(trial);evidence.status=trial.status;DWriteTrial();}
    }
    void DWriteTrial(){string json=JsonUtility.ToJson(evidence,true);
#if UNITY_WEBGL && !UNITY_EDITOR
        Human002DPublishTrial(json);
#else
        string directory="Tools/HUMAN-002D/Runs/"+outputId;Directory.CreateDirectory(directory);File.WriteAllText(Path.Combine(directory,scenario.Replace(' ','_')+".json"),json);
#endif
    }
    void DFinish(){
#if UNITY_WEBGL && !UNITY_EDITOR
        Human002DComplete(lastJson);
#else
        string directory="Tools/HUMAN-002D/Runs/"+outputId;File.WriteAllText(Path.Combine(directory,"summary.json"),lastJson);
#endif
    }
#if UNITY_WEBGL && !UNITY_EDITOR
    [System.Runtime.InteropServices.DllImport("__Internal")]static extern void Human002DPublishTrial(string json);
    [System.Runtime.InteropServices.DllImport("__Internal")]static extern void Human002DComplete(string json);
#endif
}
[Serializable]public class Human002DJoint{public string name;public float angle,target,stiffness,damping,limit,estimatedTorque;}
[Serializable]public class Human002DEvent{public float t;public string type,detail;}
[Serializable]public class Human002DContact{public string collider,body;public bool floor;public float separation;public Vector3 point,normal,impulse;}
[Serializable]public class Human002DFootFrame{public Vector3 position,velocity,impulse;public Quaternion rotation;public bool support,anyContact;public float minimumSoleY,toeY,heelY;public List<Human002DContact> contacts;}
[Serializable]public class Human002DFrame{public float t,margin,positiveWork;public Vector3 com,velocity,xcom,pelvis,origin,target;public Quaternion pelvisRotation;public int selectedSwing;public string state;public List<Vector2> polygon;public Human002DFootFrame left,right;public List<Human002DJoint> joints;}
[Serializable]public class Human002DTrial{public string name,status,controllerSummary;public int phase,attempts;public bool liftoff,touchdown;public List<Human002DEvent> events=new List<Human002DEvent>();public List<Human002DFrame> frames=new List<Human002DFrame>();}
public class Human002DFoot:MonoBehaviour
{
    public Collider floor;public bool support,anyContact;public Vector3 impulse;public readonly List<Human002DContact> contacts=new List<Human002DContact>();public readonly List<Vector2> points=new List<Vector2>();
    public float minimumSoleY,toeY,heelY;
    void OnCollisionEnter(Collision collision){Record(collision);}void OnCollisionStay(Collision collision){Record(collision);}
    void Record(Collision c){anyContact=true;bool ground=c.collider==floor;bool supports=false;for(int i=0;i<c.contactCount;i++){var p=c.GetContact(i);contacts.Add(new Human002DContact{collider=c.collider.name,body=c.articulationBody==null?"none":c.articulationBody.name,floor=ground,point=p.point,normal=p.normal,impulse=p.impulse,separation=p.separation});if(ground&&p.normal.y>.65f&&(p.separation<=0||p.impulse.y>1e-5f)){support=true;supports=true;points.Add(new Vector2(p.point.x,p.point.z));}}if(supports){for(int j=0;j<c.contactCount;j++){var contact=c.GetContact(j);if(contact.normal.y>.65f&&(contact.separation<=0||contact.impulse.y>1e-5f))impulse+=contact.impulse;}}}
    public Human002DFootFrame Snapshot(){var collider=GetComponentInChildren<BoxCollider>();minimumSoleY=float.PositiveInfinity;toeY=heelY=float.PositiveInfinity;for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2){Vector3 local=collider.center+Vector3.Scale(collider.size*.5f,new Vector3(x,-1,z));float y=collider.transform.TransformPoint(local).y-floor.bounds.max.y;minimumSoleY=Mathf.Min(minimumSoleY,y);if(z>0)toeY=Mathf.Min(toeY,y);else heelY=Mathf.Min(heelY,y);}var b=GetComponent<ArticulationBody>();return new Human002DFootFrame{position=transform.position,rotation=transform.rotation,velocity=b.linearVelocity,support=support,anyContact=anyContact,impulse=impulse,minimumSoleY=minimumSoleY,toeY=toeY,heelY=heelY,contacts=new List<Human002DContact>(contacts)};}
    public float Margin(Vector2 p){return Human002DBalance.FloorMargin(points,p);}
    public void Clear(){support=anyContact=false;impulse=Vector3.zero;points.Clear();contacts.Clear();}
}
