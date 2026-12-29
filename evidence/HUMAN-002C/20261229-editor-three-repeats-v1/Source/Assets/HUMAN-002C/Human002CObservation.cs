using System.Collections.Generic;
using UnityEngine;

// Observational partial extension. No drive, physics, controller-state or transform writes.
public partial class Human002Balance
{
    Human002CTraceRecorder h2c;
    Human002CFootProbe[] probes;
    int observedSwing=-1,observedAttempts,observedLandings;
    bool observedAirborne,observedFall;
    void H2CReset()
    {
        h2c=null;if(scenario!="Corrective step")return;
        h2c=gameObject.AddComponent<Human002CTraceRecorder>();h2c.BeginTrial(25);
        probes=new Human002CFootProbe[2];for(int i=0;i<2;i++)probes[i]=feet[i].gameObject.AddComponent<Human002CFootProbe>();
        observedSwing=-1;observedAttempts=observedLandings=0;observedAirborne=observedFall=false;
    }
    H2CFootSnapshot Foot(int i){var b=feet[i];return new H2CFootSnapshot{position=b.transform.position,rotation=b.transform.rotation,eulerDeg=b.transform.eulerAngles,linearVelocity=b.linearVelocity,angularVelocity=b.angularVelocity,rawContact=probes[i].rawContactThisStep,contactImpulseNs=probes[i].impulseSumNs,contactPointCount=probes[i].contactCount};}
    void H2CObserve()
    {
        if(h2c==null)return;
        if(trial.attemptedSteps>observedAttempts){observedSwing=swing;observedAirborne=false;h2c.RecordEvent(elapsed,"STEP_TRIGGER","side="+swing);observedAttempts=trial.attemptedSteps;}
        if(observedSwing>=0){bool contact=probes[observedSwing].rawContactThisStep;if(!contact&&!observedAirborne){observedAirborne=true;h2c.RecordEvent(elapsed,"LIFTOFF","raw contact opened; previous physics callback window");}else if(contact&&observedAirborne&&swing>=0){h2c.RecordEvent(elapsed,"TOUCHDOWN","raw contact present; previous physics callback window");observedAirborne=false;}}
        if(trial.landedSteps>observedLandings){h2c.RecordEvent(elapsed,"LANDING_ACCEPTED","controller landing count increased");observedLandings=trial.landedSteps;}
        if(observedSwing>=0&&swing<0){h2c.RecordEvent(elapsed,"STEP_ENDED","controller ended step; contact completion or timeout; disambiguate from recorded foot/contact state");}
        bool falling=pelvis.transform.position.y<.8f||Vector3.Angle(pelvis.transform.up,Vector3.up)>25;
        if(falling&&!observedFall){h2c.RecordEvent(elapsed,"FALL","pelvis height <0.8 or world-up tilt >25 deg; observational label only");observedFall=true;}
        var joints=new List<H2CJointSample>();foreach(var b in links){if(b.isRoot)continue;for(int axis=0;axis<b.jointPosition.dofCount;axis++){var d=axis==0?b.xDrive:axis==1?b.yDrive:b.zDrive;joints.Add(Human002CTraceRecorder.EstimateJointPD(b.name+":"+axis,b.jointPosition[axis],b.jointVelocity[axis],d.target,d.stiffness,d.damping,d.forceLimit));}}
        float kinetic=0;foreach(var b in links){kinetic+=.5f*b.mass*b.linearVelocity.sqrMagnitude;var w=Quaternion.Inverse(b.transform.rotation*b.inertiaTensorRotation)*b.angularVelocity;kinetic+=.5f*Vector3.Dot(Vector3.Scale(b.inertiaTensor,w),w);}
        int selected=swing>=0?swing:observedSwing;
        h2c.RecordFrame(new H2CStepFrame{simTimeSec=elapsed,controllerState=falling?"FALL":swing>=0?"SWING":"STAND",comPos=center,comVel=velocity,runtimeCapturePointXZ=new Vector2(capturePoint.x,capturePoint.z),supportHullValid=hull.Count>=3,captureMarginM=supportMargin,supportPolygonXZ=new List<Vector2>(hull),leftFoot=Foot(0),rightFoot=Foot(1),pelvisPos=pelvis.transform.position,pelvisRot=pelvis.transform.rotation,pelvisEulerDeg=pelvis.transform.eulerAngles,pelvisAngularVel=pelvis.angularVelocity,selectedSwingSide=selected<0?"NONE":selected==0?"LEFT":"RIGHT",hasStepPlan=swing>=0,stepOrigin=stepOrigin,stepTarget=stepTarget,swingClearanceM=selected<0?0:feet[selected].transform.position.y-stanceStartHeight,joints=joints,kineticEnergyJ=kinetic,cumulativePosWorkJ=trial.positiveWorkJ},trial.attemptedSteps,trial.landedSteps);
        probes[0].BeginFixedStep();probes[1].BeginFixedStep();
        if(!ready){h2c.FinalizeAndWrite(Human002COutput.Directory);System.IO.File.WriteAllText(System.IO.Path.Combine(Human002COutput.Directory,"controller-summary.json"),JsonUtility.ToJson(trial,true));h2c=null;}
    }
}
public static class Human002COutput
{
    public static string Directory {get {var args=System.Environment.GetCommandLineArgs();for(int i=0;i<args.Length-1;i++)if(args[i]=="-h2cRunId")return "Tools/HUMAN-002C/Runs/"+args[i+1];return "Tools/HUMAN-002C/Runs/manual";}}
}
