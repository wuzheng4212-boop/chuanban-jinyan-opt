import * as T from 'three';

// Plan coordinates measured on the horizontal SKP section (one unit per inch).
const hall=[[9148,5598],[9148,5858],[9255,5968],[9551,5675],[9551,5614],[9368,5429],[9306,5429]];
const loop=[[9055,6024],[9129,6094],[9192,6028],[9256,6101],[9653,5699],[9751,5699],[9751,5600],[9603,5600],[9603,5343],[9445,5343],[9400,5385],[9379,5343],[9188,5343],[9188,5391],[9055,5391]];
const box=(l,r,b,t)=>[[l,b],[r,b],[r,t],[l,t]];
function area(name,point,outer,pages,note,palette,holes=[]){
  const x=outer.map(p=>p[0]),y=outer.map(p=>p[1]);
  const path=new Path2D();
  for(const ring of [outer,...holes]){
    ring.forEach(([a,b],i)=>i?path.lineTo(a,b):path.moveTo(a,b));path.closePath();
  }
  return {name,point,path,pages,note,palette,box:[Math.min(...x)-7,Math.max(...x)+7,Math.min(...y)-7,Math.max(...y)+7]};
}
const dining='wood cloth seat';
export const spaces=[
  area('电梯厅与迎宾',[10134,5320],box(10017,10241,5143,5474),[8,9],'拼花石材围合迎宾花台，前台沿墙布置。','wood stone gold'),
  area('迎宾茶厅',[10366,5150],box(10241,10481,5020,5270),[10],'长桌与靠墙座席形成独立的等候区。','wall wood stone'),
  area('中厅',[9330,5610],hall,[14],'六组四人桌沿斜向排布，木格栅分隔散座与环廊。','cloth seat stone'),
  area('疏竹',[9140,5236],[[9027,5134],[9261,5134],[9261,5346],[9191,5346],[9191,5393],[9057,5393],[9057,5346],[9027,5346]],[22,23,27],'独立圆桌包间，入口一侧连接包间卫生间。',dining),
  area('听月',[9500,6020],[[9320,6034],[9462,6177],[9652,5985],[9510,5843]],[24,25],'沿斜向外墙布置，圆桌面向窗侧。',dining),
  area('公共走廊',[9104,5840],loop,[13,15,16],'环绕中厅的连续通道，连接各包间与公共卫生间。','stone gold wood',[hall]),
  area('公共卫生间',[8950,5890],box(8845,9059,5725,6024),[17,18],'由公共走廊进入，分为女卫与男卫。','stone wood gold'),
  area('锦廊与酒吧台',[9910,5400],[[9800,5134],[10017,5134],[10017,5590],[10053,5590],[9845,5796],[9751,5699],[9751,5600],[9819,5600],[9819,5364],[9800,5346]],[11,12],'长吧台沿锦廊展开，转角连接中厅环廊。','stone gold wood'),
  area('清樽',[8920,5470],box(8845,9059,5373,5725),[20,21,26],'圆桌与窗边座席相邻，展示柜靠墙设置。',dining),
  area('VIP 2',[9341,5230],box(9261,9491,5134,5346),[],'方案中暂无该包间的独立效果图，可旋转模型查看布局。',dining),
  area('VIP 3 / 4',[9655,5238],box(9491,9800,5134,5364),[],'方案中暂无该包间的独立效果图，可旋转模型查看布局。',dining),
  area('VIP 5',[9690,5475],box(9603,9819,5364,5600),[],'方案中暂无该包间的独立效果图，可旋转模型查看布局。',dining),
  area('斜侧包间',[9702,5819],[[9510,5843],[9652,5985],[9845,5796],[9751,5699],[9653,5699]],[],'方案中暂无该包间的独立效果图，可旋转模型查看布局。',dining)
];

// Individual photo targets within a continuous room, in model coordinates.
const anchors=new Map([[11,[9880,5220]],[12,[9930,5460]],[13,[9430,5850]],
  [15,[9395,5405]],[16,[9100,5730]],[17,[8950,5965]],[18,[8950,5780]]]);
export function nearestPhoto(space,x,y){
  let best=Infinity,index=0;
  space.pages.forEach((page,i)=>{
    if(!anchors.has(page))return;
    const [u,v]=anchors.get(page),d=Math.hypot(x-u,y-v);
    if(d<best){best=d;index=i;}
  });
  return index;
}

export function createMask(){
  const canvas=document.createElement('canvas');
  canvas.width=3584;canvas.height=2560;
  const ctx=canvas.getContext('2d');
  const texture=new T.CanvasTexture(canvas);
  texture.flipY=false;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  const uniforms={areaMap:{value:texture},mode:{value:0},facing:{value:new T.Vector2()}};
  let current=null;
  function show(space,mode){
    uniforms.mode.value=mode;
    if(current===space)return;
    current=space;
    if(!space)return;
    ctx.setTransform(2,0,0,2,-17560,-10000);
    ctx.clearRect(8780,5000,1792,1280);
    ctx.fillStyle=ctx.strokeStyle='white';ctx.lineJoin='round';ctx.lineWidth=12;
    ctx.fill(space.path,'evenodd');ctx.stroke(space.path);
    texture.needsUpdate=true;
  }
  function contains(space,x,y){
    return ctx.isPointInPath(space.path,2*(x-8780),2*(y-5000),'evenodd');
  }
  ctx.setTransform(2,0,0,2,-17560,-10000);
  function bind(material,shade=true){
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='varying vec3 planWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nplanWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader=`varying vec3 planWorld;
        uniform sampler2D areaMap;
        uniform float mode;
        uniform vec2 facing;
        float inside(vec2 uv){return texture2D(areaMap,uv).r;}
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec2 dims=vec2(1792.,1280.);
          vec2 uvPlan=(vec2(planWorld.x+795.,600.-planWorld.z))/dims;
          if(mode==2.){
            if(inside(uvPlan)<.5) discard;
            // Screen-door transparency retains depth and does not sort overlapping walls.
            if(planWorld.y>9. && length(facing)>.1){
              vec2 delta=facing/dims;
              if(inside(uvPlan+delta)<.5 && inside(uvPlan-delta)>.5 &&
                 mod(floor(gl_FragCoord.x)+2.*floor(gl_FragCoord.y),4.)>0.) discard;
            }
          }
          ${shade?`if(mode==0. || (mode==1. && inside(uvPlan)<.5)){
            outgoingLight=vec3(.55+.4*abs(dot(normal,viewMatrix[1].xyz)));
          }`:''}
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=>shade?'room-surface':'room-edge';
  }
  return {show,bind,contains,uniforms};
}
