using System;
using System.Collections.Generic;
using System.Globalization;
using System.Xml.Linq;
using UnityEngine;

namespace RagdollsV1
{
    public sealed class ReconciledBody
    {
        public readonly GameObject root;
        public readonly Dictionary<string,ArticulationBody> links = new Dictionary<string,ArticulationBody>();
        public readonly Dictionary<string,BoxCollider> boxes = new Dictionary<string,BoxCollider>();
        public readonly Dictionary<string,Collider> contacts = new Dictionary<string,Collider>();
        public readonly Dictionary<string,float> caps = new Dictionary<string,float>();
        public readonly int coordinates;
        public readonly float mass, height, comHeight, maxAnchorError;
        readonly PhysicsMaterial surface;

        public ReconciledBody(TextAsset source, PhysicsMaterial material, bool gameplay = false,float? initialStandingLean=null)
        {
            surface = material;
            var xml = XDocument.Parse(source.text);
            root = new GameObject("V1 anatomical subject");
            root.SetActive(false);
            var spec = xml.Root.Element("worldbody").Element("body");
            BuildLink(spec,root.transform,true);
            foreach(var motor in xml.Root.Element("actuator").Elements("motor"))
            {
                string joint=(string)motor.Attribute("joint");
                string name=joint.Substring(0,joint.LastIndexOf('_'));
                float cap=Parse(motor,"ctrlrange")[1];
                if(caps.TryGetValue(name,out float previous) && previous!=cap) throw new FormatException(joint);
                caps[name]=cap;
                coordinates++;
            }
            float lower=float.PositiveInfinity, upper=float.NegativeInfinity, weightedY=0;
            foreach(var entry in links)
            {
                var link=entry.Value;
                BoxCollider box=boxes[entry.Key];
                float y=box.transform.TransformPoint(box.center).y;
                lower=Mathf.Min(lower,y-box.size.y*.5f);
                upper=Mathf.Max(upper,y+box.size.y*.5f);
                mass+=link.mass;
                weightedY+=y*link.mass;
                if(entry.Key!="pelvis")
                    maxAnchorError=Mathf.Max(maxAnchorError,Vector3.Distance(
                        link.transform.TransformPoint(link.anchorPosition),
                        link.transform.parent.TransformPoint(link.parentAnchorPosition)));
            }
            height=upper-lower;
            comHeight=weightedY/mass-lower;
            if(links.Count!=16 || coordinates!=37 || Mathf.Abs(mass-75f)>.0001f || Mathf.Abs(height-1.75f)>.00001f)
                throw new InvalidOperationException("Reconciled rig inputs failed the structural checks");
            if (gameplay)
            {
                lower = PreparePassivePose(initialStandingLean);
                root.transform.position = new Vector3(0,(initialStandingLean.HasValue ? .003f : .025f)-lower,.04f);
            }
            else root.transform.position=Vector3.up*(.002f-lower);
            root.SetActive(true);
            foreach(var entry in links)
                if(entry.Key!="pelvis")
                {
                    var parent=entry.Value.transform.parent.GetComponent<ArticulationBody>();
                    Physics.IgnoreCollision(contacts[entry.Key],contacts[parent.name]);
                }
            Physics.SyncTransforms();
        }

        float PreparePassivePose(float? initialStandingLean)
        {
            foreach (var entry in links)
            {
                string name = entry.Key;
                var link = entry.Value;
                var box = boxes[name];
                link.angularDamping = .09f;
                box.gameObject.layer = Sandbox.PickLayer;
                Vector3 spawnAngles=PassiveAngles(name);
                if(initialStandingLean.HasValue)
                {
                    // Establish a naturally supported ankle posture at creation.
                    // The sole starts level even when the shank has a test lean.
                    float lean=initialStandingLean.Value;
                    spawnAngles=new Vector3(name=="pelvis"?lean:name.StartsWith("foot_")?-lean:0,0,0);
                }
                link.transform.localRotation=Quaternion.Euler(spawnAngles);
                if (name.StartsWith("foot") || name.EndsWith("trunk") || name == "pelvis") continue;

                // Rounded limb ends roll off contact instead of catching a box corner.
                var capsule = box.gameObject.AddComponent<CapsuleCollider>();
                capsule.direction = 1;
                capsule.center = box.center;
                capsule.height = box.size.y;
                capsule.radius = Mathf.Min(box.size.x, box.size.z) * .5f;
                capsule.sharedMaterial = surface;
                capsule.contactOffset = .005f;
                box.enabled = false;
                contacts[name] = capsule;
            }

            float bottom = float.PositiveInfinity;
            foreach (var box in boxes.Values)
            for (int x=-1;x<=1;x+=2)
            for (int y=-1;y<=1;y+=2)
            for (int z=-1;z<=1;z+=2)
            {
                Vector3 corner = box.center + Vector3.Scale(box.size*.5f,new Vector3(x,y,z));
                bottom=Mathf.Min(bottom,box.transform.TransformPoint(corner).y);
            }
            return bottom;
        }

        static Vector3 PassiveAngles(string name)
        {
            switch (name)
            {
                case "pelvis":return new Vector3(-81,-36,-4);
                case "middle_trunk":return new Vector3(6,1,-4);
                case "upper_trunk":return new Vector3(-6,3,1);
                case "head_neck":return new Vector3(-7,8,1);
                case "upper_arm_L":return new Vector3(-14,0,-39);
                case "upper_arm_R":return new Vector3(-17,0,35);
                case "forearm_L":return new Vector3(-19,0,0);
                case "forearm_R":return new Vector3(-28,0,0);
                case "thigh_L":return new Vector3(-14,-3,-6);
                case "thigh_R":return new Vector3(-8,4,7);
                case "shank_L":return new Vector3(21,0,0);
                case "shank_R":return new Vector3(14,0,0);
                case "foot_L":return new Vector3(-10,0,0);
                case "foot_R":return new Vector3(-8,0,0);
                default:return Vector3.zero;
            }
        }

        void BuildLink(XElement spec,Transform parent,bool pelvis)
        {
            string name=(string)spec.Attribute("name");
            var go=new GameObject(name);
            go.transform.SetParent(parent,false);
            go.transform.localPosition=Position(spec,"pos");
            var geometry=spec.Element("geom");
            var boxObject=new GameObject(name+"_Geom");
            boxObject.transform.SetParent(go.transform,false);
            var box=boxObject.AddComponent<BoxCollider>();
            box.size=2*Position(geometry,"size");
            box.center=Position(geometry,"pos");
            box.sharedMaterial=surface;
            var link=go.AddComponent<ArticulationBody>();
            link.matchAnchors=false;
            link.anchorPosition=Vector3.zero;
            link.parentAnchorPosition=go.transform.localPosition;
            link.mass=(float)geometry.Attribute("mass");
            link.automaticCenterOfMass=false;
            link.centerOfMass=box.center;
            link.automaticInertiaTensor=false;
            var square=Vector3.Scale(box.size,box.size);
            link.inertiaTensor=(link.mass/12f)*new Vector3(square.y+square.z,square.x+square.z,square.x+square.y);
            link.inertiaTensorRotation=Quaternion.identity;
            link.solverIterations=24;
            link.solverVelocityIterations=12;
            link.linearDamping=0;
            link.angularDamping=.02f;
            if(!pelvis)
            {
                var joints=new List<XElement>(spec.Elements("joint"));
                bool hinge=joints.Count==1;
                link.jointType=hinge?ArticulationJointType.RevoluteJoint:ArticulationJointType.SphericalJoint;
                link.twistLock=ArticulationDofLock.LimitedMotion;
                link.swingYLock=link.swingZLock=hinge?ArticulationDofLock.LockedMotion:ArticulationDofLock.LimitedMotion;
                link.xDrive=Drive(joints[0]);
                if(!hinge){link.yDrive=Drive(joints[1]);link.zDrive=Drive(joints[2]);}
            }
            links.Add(name,link);
            boxes.Add(name,box);
            contacts.Add(name,box);
            foreach(var child in spec.Elements("body")) BuildLink(child,go.transform,false);
        }
        static ArticulationDrive Drive(XElement joint)
        {
            var limits=Parse(joint,"range");
            return new ArticulationDrive {lowerLimit=limits[0],upperLimit=limits[1]};
        }
        static float[] Parse(XElement e,string key) =>
            Array.ConvertAll(((string)e.Attribute(key)).Split(new[]{' '},StringSplitOptions.RemoveEmptyEntries),
                x=>float.Parse(x,CultureInfo.InvariantCulture));
        // Reflect the Z-up MJCF into Unity Y-up. Positive X/Y/Z angular coordinates
        // then correspond to the XML's negative X/Z/Y hinge axes.
        static Vector3 Position(XElement e,string key)
        {
            var value=Parse(e,key);
            return new Vector3(value[0],value[2],value[1]);
        }
    }
}
