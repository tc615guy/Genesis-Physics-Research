Shader "H3/Displacement" {
 SubShader {
  Tags {"RenderType"="Opaque"}
  Pass {
   Cull Off
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma target 3.0
   #include "UnityCG.cginc"
   struct Input {float4 vertex:POSITION; float3 normal:NORMAL; float2 uv:TEXCOORD0; fixed4 color:COLOR;};
   struct Varying {float4 vertex:SV_POSITION; float2 uv:TEXCOORD0; fixed4 color:COLOR;};
   Varying vert (Input v) {
     Varying o;
     o.vertex=UnityObjectToClipPos(v.vertex); o.uv=v.uv;
     o.color=v.color*(.73+.27*dot(normalize(v.normal),normalize(float3(-.6,1,-.3))));
     return o;
   }
   fixed4 frag (Varying i) : SV_Target {
     float2 dist=abs(frac(i.uv-.5)-.5)/max(fwidth(i.uv),.00001);
     return fixed4(i.color.rgb*(.68+.32*saturate(min(dist.x,dist.y))),1);
   }
   ENDCG
  }
 }
}
