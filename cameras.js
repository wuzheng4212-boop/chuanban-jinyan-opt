// PDF annotations are measured on 1536 × 864 page renders.
const toModel=(x,y)=>[8631+.124*x+2.193*y,4406+2.215*x+.028*y];
const camera=(name,x,y,direction,page)=>({name,x,y,direction,page,point:toModel(x,y)});
export const publicCameras=[
  camera('电梯厅与迎宾 · 花台',466,655,[-1,0],8),camera('电梯厅与迎宾 · 前台',412,685,[0,-1],9),
  camera('迎宾茶厅',338,723,[0,1],10),camera('酒吧台',388,593,[0,-1],11),
  camera('锦廊',415,570,[1,0],12),camera('大厅外侧走廊',584,397,[-1,-1],13),
  camera('散座大厅',522,323,[1,0],14),camera('环廊 · 端景',488,346,[1,1],15),
  camera('包间走廊',542,178,[1,1],16),camera('公共卫生间 · 女卫洗手台',680,139,[1,0],17),
  camera('公共卫生间 · 男卫',614,134,[0,-1],18)
];
export const privateCameras=[
  camera('清樽 · 座席',516,113,[-1,0],20),camera('清樽 · 窗侧',530,97,[1,0],21),
  camera('疏竹 · 座席',337,200,[1,0],22),camera('疏竹 · 另一视角',410,198,[-1,0],23),
  camera('听月 · 座席',700,381,[1,-1],24),camera('听月 · 另一视角',736,373,[-1,1],25),
  camera('清樽 · 入口',483,154,[0,1],26),camera('包间卫生间',446,187,[1,0],27)
];

