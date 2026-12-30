using System;
using UnityEngine;

namespace H3Lab
{
    // Local SI coordinates. Rest surface lies at y=0, outward normal is +Y.
    // An adapter may bind a patch to any rigid, unit-scale articulation link.
    public interface ISurfaceMount
    {
        Pose Frame { get; }
        Vector3 Velocity { get; }
    }

    public sealed class LinkMount : ISurfaceMount
    {
        readonly ArticulationBody link;
        readonly Pose offset;
        public LinkMount(ArticulationBody body, Pose localFrame)
        {
            link = body;
            offset = localFrame;
        }
        public Pose Frame => offset.GetTransformedBy(link.transform);
        public Vector3 Velocity => link.linearVelocity + Vector3.Cross(link.angularVelocity, Frame.position - link.worldCenterOfMass);
    }

    public struct SurfaceSample
    {
        public float maxDepth, maxSpeed, contactN, mountN, elasticJ, dampingJ, kineticJ;
        public int contacts;
    }

    public interface IDeformableSurface
    {
        int Count { get; }
        Vector3 Position(int index);
        SurfaceSample Advance(ISurfaceMount mount, Vector3 sphereWorld, float radius, float dt);
    }

    // A normal-only mass/spring sheet on a damped elastic foundation. No tissue model.
    // Phase A only. No reaction forces. No tangential motion or rotational inertia terms.
    public sealed class SpringPatch : IDeformableSurface
    {
        public const int Columns = 19, Rows = 19;
        public const float Spacing = 0.060f / (Columns-1), Thickness = 0.025f;
        public const float Mass = 0.060f*0.060f*Thickness*1040f/N, Coupling = 7f, Contact = 140f;
        const int N = Columns * Rows;
        readonly float[] depth = new float[N], velocity = new float[N], force = new float[N];
        readonly float[] probe = new float[N], memory = new float[N];
        Vector3 previousVelocity;
        bool initialized;
        readonly Vector3[] rest = new Vector3[N];
        readonly float spring, damping, equilibrium, tau;
        readonly int substeps;
        public int Count => N;
        public Vector3 Position(int i) => rest[i] - Vector3.up * depth[i];

        public SpringPatch(float k, float c, int steps, float equilibriumFraction=0.70f, float relaxation=0.12f)
        {
            if (!(k > 0 && c >= 0 && steps > 0 && equilibriumFraction > 0 && equilibriumFraction <= 1 && relaxation > 0)) throw new ArgumentOutOfRangeException();
            equilibrium = equilibriumFraction;
            tau = relaxation;
            spring = k;
            damping = c;
            substeps = steps;
            for (int i = 0; i < N; i++)
                rest[i] = new Vector3(i % Columns - Columns / 2, 0, i / Columns - Rows / 2) * Spacing;
        }

        public SurfaceSample Advance(ISurfaceMount mount, Vector3 sphereWorld, float radius, float dt)
        {
            float h = dt / substeps;
            // Conservative semi-implicit Euler bound using the maximum grid eigenvalue.
            if (!(h > 0 && radius > 0 && h * h * (spring + 8 * Coupling + Contact) + 2 * damping * h < 4 * Mass))
                throw new InvalidOperationException("Unstable patch settings. Increase substeps.");
            Pose frame = mount.Frame;
            Vector3 velocityNow = mount.Velocity;
            float acceleration = initialized ? Vector3.Dot(velocityNow - previousVelocity, frame.rotation * Vector3.up) / dt : 0;
            initialized = true;
            previousVelocity = velocityNow;
            float decay = Mathf.Exp(-h / tau);
            Vector3 center = Quaternion.Inverse(frame.rotation) * (sphereWorld - frame.position);
            SurfaceSample result = default;
            for (int i = 0; i < N; i++)
            {
                float x = rest[i].x - center.x, z = rest[i].z - center.z;
                float r2 = radius * radius - x * x - z * z;
                probe[i] = r2 >= 0 ? Mathf.Sqrt(r2) - center.y : float.NegativeInfinity;
            }
            for (int step = 0; step < substeps; step++)
            {
                for (int i = 0; i < N; i++)
                {
                    float d = depth[i], v = velocity[i], lap = 0;
                    if (i % Columns > 0) lap += depth[i-1] - d;
                    if (i % Columns + 1 < Columns) lap += depth[i+1] - d;
                    if (i >= Columns) lap += depth[i-Columns] - d;
                    if (i + Columns < N) lap += depth[i+Columns] - d;
                    float load = Contact * Mathf.Max(0, probe[i] - d);
                    float baseForce = spring * (equilibrium*d + (1-equilibrium)*memory[i]) + damping * v;
                    force[i] = load - baseForce + Coupling * lap + Mass * acceleration;
                    result.mountN += baseForce / substeps;
                    result.contactN += load / substeps;
                    result.dampingJ += (damping * v * v + spring*(1-equilibrium)*Square(memory[i])/tau) * h;
                    if (step == substeps - 1 && load > 0) result.contacts++;
                }
                for (int i = 0; i < N; i++)
                {
                    velocity[i] += force[i] * (h / Mass);
                    depth[i] += velocity[i] * h;
                    // Exact Maxwell history for constant velocity over the substep.
                    memory[i] = decay*memory[i] + velocity[i]*tau*(1-decay);
                }
            }
            for (int i = 0; i < N; i++)
            {
                float d = depth[i], v = velocity[i];
                if (float.IsNaN(d) || float.IsInfinity(d) || d >= Thickness)
                    throw new InvalidOperationException("Patch outside the valid deformation range.");
                result.maxDepth = Mathf.Max(result.maxDepth, d);
                result.maxSpeed = Mathf.Max(result.maxSpeed, Mathf.Abs(v));
                result.elasticJ += 0.5f * spring * (equilibrium*d*d + (1-equilibrium)*Square(memory[i]));
                result.kineticJ += 0.5f * Mass * v * v;
                if (i % Columns > 0) result.elasticJ += 0.5f * Coupling * Square(d - depth[i-1]);
                if (i >= Columns) result.elasticJ += 0.5f * Coupling * Square(d - depth[i-Columns]);
            }
            return result;
        }
        static float Square(float value) => value * value;
    }
}
