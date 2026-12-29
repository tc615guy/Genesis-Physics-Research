Shader "H3/Probe" {
 SubShader {
  Tags {"Queue"="Transparent" "RenderType"="Transparent"}
  Pass {
   ZWrite Off
   Blend SrcAlpha OneMinusSrcAlpha
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   struct Input {float4 vertex:POSITION; float3 normal:NORMAL;};
   struct Output {float4 vertex:SV_POSITION; float3 n:TEXCOORD0;};
   Output vert(Input v) {
     Output o; o.vertex=UnityObjectToClipPos(v.vertex);
     o.n=mul((float3x3)UNITY_MATRIX_IT_MV,v.normal); return o;
   }
   fixed4 frag(Output i):SV_Target {
     float3 n=normalize(i.n);
     float rim=pow(1-saturate(n.z),2);
     float lit=pow(saturate(dot(n,normalize(float3(-.4,.5,1)))),50);
     return float4(.69+lit,.89+lit,1,.09+rim*.86+lit*.65);
   }
   ENDCG
  }
 }
}
