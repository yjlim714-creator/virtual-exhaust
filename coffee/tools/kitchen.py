import bpy,math,random,sys
from mathutils import Vector
W,SPP,OUT=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
random.seed(4);R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
def mat(n,col,rough=.5,metal=0,trans=0,emit=0,coat=0,build=None):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];I=b.inputs
    I['Base Color'].default_value=(*col,1);I['Roughness'].default_value=rough;I['Metallic'].default_value=metal;I['Transmission Weight'].default_value=trans;I['Coat Weight'].default_value=coat
    if emit:I['Emission Color'].default_value=(*col,1);I['Emission Strength'].default_value=emit
    if build:build(t,b)
    return m
def node(t,k,**v):
    n=t.nodes.new(k)
    for a,x in v.items():
        if a in n.inputs:n.inputs[a].default_value=x
        else:setattr(n,a,x)
    return n
def wood(c1,c2,scale=(1.2,14,14),bump=.12):
    def f(t,b):
        co=node(t,'ShaderNodeTexCoord');mp=node(t,'ShaderNodeMapping');mp.inputs['Scale'].default_value=scale
        oi=node(t,'ShaderNodeObjectInfo');ad=node(t,'ShaderNodeVectorMath');sc=node(t,'ShaderNodeVectorMath',operation='SCALE');sc.inputs['Scale'].default_value=9;sc.inputs[0].default_value=(1,.7,.4)
        t.links.new(oi.outputs['Random'],sc.inputs['Scale']);t.links.new(co.outputs['Object'],mp.inputs['Vector']);t.links.new(mp.outputs[0],ad.inputs[0]);t.links.new(sc.outputs[0],ad.inputs[1])
        n=node(t,'ShaderNodeTexNoise',Scale=1.6,Detail=9,Roughness=.62,Distortion=1.1);t.links.new(ad.outputs[0],n.inputs['Vector'])
        r=node(t,'ShaderNodeValToRGB');r.color_ramp.elements[0].position=.32;r.color_ramp.elements[1].position=.70;r.color_ramp.elements[0].color=(*c1,1);r.color_ramp.elements[1].color=(*c2,1)
        t.links.new(n.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],b.inputs['Base Color'])
        bu=node(t,'ShaderNodeBump',Strength=bump,Distance=.002);t.links.new(n.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    return f
def plaster(sc,st):
    def f(t,b):
        n=node(t,'ShaderNodeTexNoise',Scale=sc,Detail=6);bu=node(t,'ShaderNodeBump',Strength=st,Distance=.004);co=node(t,'ShaderNodeTexCoord');t.links.new(co.outputs['Object'],n.inputs['Vector']);t.links.new(n.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    return f
M=dict(
 wall=mat('wall',(.80,.765,.71),.9,build=plaster(9,.25)),ceil=mat('ceil',(.86,.85,.83),.9),
 walnut=mat('walnut',(.2,.1,.05),.38,coat=.15,build=wood((.040,.019,.010),(.150,.080,.043),(14,14,1.1))),
 oak=mat('oak',(.5,.3,.15),.45,build=wood((.33,.19,.095),(.62,.42,.235))),
 oakv=mat('oakv',(.5,.3,.15),.45,build=wood((.40,.27,.16),(.60,.44,.28),(14,14,1.1),.06)),
 floor=mat('floor',(.5,.3,.15),.32,build=wood((.30,.185,.10),(.52,.35,.205),(1.0,9,9))),
 tile=[mat('tile%d'%i,(.78+.05*i/3,.75+.05*i/3,.69+.05*i/3),.10+.05*i,coat=.6,build=plaster(14,.35)) for i in range(4)],
 grout=mat('grout',(.55,.52,.48),.9),stone=mat('stone',(.62,.61,.59),.16,build=plaster(30,.02)),
 black=mat('black',(.012,.012,.012),.35,metal=.0),blackm=mat('blackm',(.03,.03,.032),.30,metal=.9),
 steel=mat('steel',(.62,.61,.59),.22,metal=1),chrome=mat('chrome',(.85,.85,.86),.05,metal=1),brass=mat('brass',(.80,.52,.22),.22,metal=1),
 white=mat('white',(.86,.85,.82),.18,coat=.5),cream=mat('cream',(.74,.66,.54),.3,coat=.3),terra=mat('terra',(.52,.22,.11),.75),sage=mat('sage',(.22,.28,.20),.45),
 glass=mat('glass',(1,1,1),.0,trans=1),bean=mat('bean',(.05,.021,.009),.38),leaf=mat('leaf',(.045,.15,.035),.42),leaf2=mat('leaf2',(.10,.22,.055),.45),soil=mat('soil',(.03,.02,.014),.95),
 linen=mat('linen',(.70,.66,.58),.95,build=plaster(160,.3)),bulb=mat('bulb',(1,.66,.34),.5,emit=60),led=mat('led',(1,.72,.44),.5,emit=14),
 book=[mat('b%d'%i,c,.7) for i,c in enumerate([(.6,.16,.07),(.12,.17,.16),(.75,.67,.52),(.07,.07,.08),(.55,.38,.15)])],paper=mat('paper',(.82,.79,.73),.8))
def add(o,m):
    C.objects.link(o)
    if m:o.data.materials.append(m)
    return o
def box(x,y,z,sx,sy,sz,m,bev=.004,rot=0):
    me=bpy.data.meshes.new('b');v=[(a*sx/2,b*sy/2,c*sz/2) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    me.from_pydata(v,[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]);o=add(bpy.data.objects.new('b',me),m);o.location=(x,y,z);o.rotation_euler[2]=rot
    if bev:
        q=o.modifiers.new('v','BEVEL');q.width=min(bev,min(sx,sy,sz)*.45);q.segments=2
    return o
def lathe(x,y,z,prof,m,seg=40,smooth=True):
    vs=[];fs=[];n=len(prof)
    for r,h in prof:
        for k in range(seg):a=k/seg*2*math.pi;vs.append((r*math.cos(a),r*math.sin(a),h))
    for i in range(n-1):
        for k in range(seg):fs.append((i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k))
    if prof[0][0]>.0005:fs.append(tuple(reversed(range(seg))))
    if prof[-1][0]>.0005:fs.append(tuple((n-1)*seg+k for k in range(seg)))
    me=bpy.data.meshes.new('l');me.from_pydata(vs,[],fs)
    if smooth:
        for p in me.polygons:p.use_smooth=len(p.vertices)==4
    o=add(bpy.data.objects.new('l',me),m);o.location=(x,y,z);return o
def cyl(x,y,z,r,h,m,axis='z'):
    b=min(r,h)*.12;o=lathe(x,y,z,[(r-b,0),(r,b),(r,h-b),(r-b,h)],m)
    if axis=='x':o.rotation_euler[1]=math.pi/2
    if axis=='y':o.rotation_euler[0]=-math.pi/2
    return o
def cup(x,y,z,s=1,m=None):
    m=m or M['white'];lathe(x,y,z,[(.026*s,0),(.036*s,.01*s),(.043*s,.045*s),(.045*s,.082*s),(.042*s,.082*s),(.039*s,.045*s),(.030*s,.013*s),(0.0001,.012*s)],m)
    bpy.ops.mesh.primitive_torus_add(major_radius=.021*s,minor_radius=.0048*s,location=(x+.052*s*math.cos(x*9),y+.052*s*math.sin(x*9),z+.045*s),rotation=(math.pi/2,0,x*9));bpy.context.object.data.materials.append(m)
def tumbler(x,y,z,s=1):lathe(x,y,z,[(.03*s,0),(.035*s,.01),(.04*s,.12*s),(.038*s,.12*s),(.033*s,.013),(.0001,.012)],M['glass'])
def jar(x,y,z,h,fill):
    lathe(x,y,z,[(.045,0),(.05,.008),(.05,h),(.047,h),(.047,.009),(.0001,.008)],M['glass']);lathe(x,y,z+.0095,[(.045,0),(.0455,h*.72),(.0001,h*.74)],fill);cyl(x,y,z+h,.051,.022,M['oak'])
def plant(x,y,z,r,n,trail=0,pot='white'):
    n=int(n*1.7)
    lathe(x,y,z,[(r*.36,0),(r*.46,r*.7),(r*.42,r*.7),(r*.40,r*.6),(.0001,r*.6)],M[pot]);cyl(x,y,z+r*.55,r*.40,r*.06,M['soil'])
    vs=[];fs=[]
    for i in range(n):
        a=R(0,6.283);el=R(.15,1.35);L=r*R(.5,1.35);d=Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el)));b=Vector((x,y,z+r*.62));p=b+d*L
        if trail and i%2:p=Vector((x+math.cos(a)*r*R(.4,.9),y-abs(math.sin(a))*r*R(.3,.8),z+r*.5-R(0,trail)))
        s=r*R(.16,.30);u=(d+Vector((0,0,-R(.3,1.2)))).normalized();w=u.cross(Vector((R(-.4,.4),R(-.4,.4),1))).normalized();nn=u.cross(w)
        k=len(vs);vs+=[p,p+u*s*.5+w*s*.36+nn*s*.10,p+u*s*1.35-nn*s*.12,p+u*s*.5-w*s*.36+nn*s*.10,p+u*s*.6];fs+=[(k,k+1,k+4),(k+1,k+2,k+4),(k+2,k+3,k+4),(k+3,k,k+4)]
    me=bpy.data.meshes.new('p');me.from_pydata([tuple(v) for v in vs],[],fs);add(bpy.data.objects.new('p',me),M['leaf' if R(0,1)<.6 else 'leaf2'])
def books(x,y,z,n,ax=1):
    for i in range(n):
        w=R(.016,.034);h=R(.17,.24);box(x+w/2,y,z+h/2,w,R(.12,.16),h,random.choice(M['book']+[M['paper']]),.002);x+=w+.001
def stool(x,y):
    cyl(x,y,.64,.17,.035,M['oak'])
    for a in range(4):
        t=a*math.pi/2+.78;o=cyl(x+.17*math.cos(t),y+.17*math.sin(t),0,.011,.65,M['blackm']);o.rotation_euler=(-.10*math.sin(t)*-1,-.10*math.cos(t),0)
X0,X1,Y0,Y1,H=-2.7,3.1,-4.2,2.75,2.75
# shell
for i in range(int((X1-X0)/.145)+1):
    y=Y0-R(0,1)
    while y<Y1:
        L=R(1.1,1.9);o=box(X0+.0725+i*.145,y+L/2,-.01,L,.1435,.02,M['floor'],.0015,math.pi/2);y+=L+.001
box(0,0,H+.05,8,9,.1,M['ceil'],0);box(.2,Y1+.05,H/2,6.2,.1,H,M['wall'],0);box(X1+.05,-.7,H/2,.1,7.2,H,M['wall'],0);box(.2,Y0-.05,H/2,6.2,.1,H,M['wall'],0)
# left wall: black steel windows
wy0,wy1,wz0,wz1=-.75,2.15,.88,2.45
box(X0-.08,(Y0+wy0)/2,H/2,.16,wy0-Y0,H,M['wall'],0);box(X0-.08,(wy1+Y1)/2,H/2,.16,Y1-wy1,H,M['wall'],0);box(X0-.08,(wy0+wy1)/2,wz0/2,.16,wy1-wy0,wz0,M['wall'],0);box(X0-.08,(wy0+wy1)/2,(wz1+H)/2,.16,wy1-wy0,H-wz1,M['wall'],0)
for i in range(5):box(X0-.06,wy0+(wy1-wy0)*i/4,(wz0+wz1)/2,.05,.032,wz1-wz0,M['black'],.002)
for z in (wz0,wz1-.55,wz1):box(X0-.06,(wy0+wy1)/2,z,.05,wy1-wy0,.032,M['black'],.002)
box(X0+.07,(wy0+wy1)/2,wz0-.015,.26,wy1-wy0+.1,.035,M['oak'])
plant(X0+.08,1.75,wz0+.003,.17,130,0,'terra');plant(X0+.08,1.30,wz0+.003,.11,90,0,'white');plant(X0+.08,.1,wz0+.003,.13,90,0,'cream');cup(X0+.09,.72,wz0+.003,1.1,M['sage'])
# back run: base cabinets, stone top, tiles, shelves
yb=Y1-.31
for i in range(8):
    x=X0+.05+.6*i+.3
    if x>1.75:break
    box(x,yb,.48,.594,.60,.74,M['oakv'],.003);box(x,yb-.305,.80,.30,.012,.010,M['brass'],.002)
box((X0+1.85)/2,yb+.03,.05,1.85-X0,.52,.1,M['black'],0);box((X0+1.85)/2,yb-.01,.88,1.85-X0,.66,.045,M['stone'],.004)
box((X0+1.85)/2,Y1-.004,1.6,1.85-X0,.006,1.5,M['grout'],0)
tw,th=.066,.20
for r in range(8):
    for c in range(int((1.85-X0)/tw)+1):
        o=box(X0+tw*(c+.5),Y1-.012+R(-.001,.001),.905+th*(r+.5),tw-.003,.012,th-.003,random.choice(M['tile']),.003);o.rotation_euler=(R(-.012,.012),0,R(-.02,.02))
for z in (1.40,1.78):
    box(-.15,Y1-.14,z,3.3,.25,.036,M['oak'],.004);box(-.15,Y1-.035,z-.024,3.2,.016,.008,M['led'],0)
    for x in (-1.6,-.6,.4,1.3):box(x,Y1-.13,z-.035,.012,.24,.05,M['blackm'],.001)
x=-1.68
for k in range(9):cup(x,Y1-.15,1.418,R(.95,1.1),random.choice([M['white'],M['white'],M['cream'],M['sage'],M['terra']]));x+=.125
for k in range(4):jar(x+.05,Y1-.14,1.418,R(.14,.22),[M['bean'],M['cream'],M['bean'],M['terra']][k]);x+=.125
plant(x+.17,Y1-.14,1.418,.14,170,.42,'white');x+=.42
for k in range(5):tumbler(x+k*.095,Y1-.14,1.418,1.05)
books(-1.62,Y1-.14,1.798,9);plant(-1.05,Y1-.14,1.798,.13,170,.36,'terra')
for k in range(3):lathe(-.72+k*.17,Y1-.14,1.798,[(.03,0),(.055,.04),(.06,.10),(.03,.17),(.018,.22),(.022,.25),(.016,.25)],[M['cream'],M['sage'],M['white']][k])
for k in range(4):
    for j in range(3):lathe(-.05+k*.17,Y1-.14,1.798+j*.022,[(.03,0),(.075,.028),(.072,.028),(.0001,.006)],M['white'])
jar(.72,Y1-.14,1.798,.2,M['bean']);jar(.86,Y1-.14,1.798,.16,M['cream']);books(1.0,Y1-.14,1.798,8)
# espresso machine
ex,ey,ez=-.20,yb+.02,.905
box(ex,ey+.06,ez+.21,.40,.28,.34,M['steel'],.014);box(ex,ey-.03,ez+.045,.40,.44,.07,M['steel'],.010);box(ex,ey-.09,ez+.082,.34,.26,.008,M['blackm'],.002);box(ex,ey-.07,ez+.345,.40,.16,.10,M['steel'],.012);box(ex,ey-.153,ez+.35,.30,.006,.05,M['black'],.002)
for dx in (-.09,.09):cyl(ex+dx,ey-.09,ez+.25,.034,.05,M['chrome']);cyl(ex+dx,ey-.09,ez+.225,.037,.025,M['chrome']);cyl(ex+dx,ey-.13,ez+.237,.012,.13,M['walnut'],'y').rotation_euler[0]=math.pi/2;cup(ex+dx,ey-.09,ez+.088,.75)
for dx in (-.165,.165):cyl(ex+dx,ey-.158,ez+.35,.016,.03,M['walnut'],'y').rotation_euler[0]=math.pi/2
o=cyl(ex+.215,ey-.13,ez+.11,.005,.22,M['chrome']);o.rotation_euler=(.25,.15,0)
# grinder, kettle, boards, sink tap
box(.24,yb+.05,ez+.12,.13,.20,.24,M['black'],.012);lathe(.24,yb+.05,ez+.24,[(.035,0),(.075,.12),(.075,.15),(.0001,.15)],M['glass']);lathe(.24,yb+.05,ez+.243,[(.032,0),(.066,.10),(.0001,.105)],M['bean']);cyl(.24,yb-.07,ez+.02,.03,.05,M['steel'])
lathe(-.80,yb,ez,[(.08,0),(.085,.01),(.062,.14),(.055,.16),(.02,.165),(.018,.19),(.0001,.195)],M['blackm']);o=cyl(-.72,yb,ez+.05,.006,.18,M['blackm']);o.rotation_euler=(0,.7,0)
for k,(w,h) in enumerate(((.26,.40),(.20,.32))):
    o=box(-1.42+k*.13,Y1-.06-k*.028,ez+h/2,w,.02,h,M['oak' if k else 'walnut'],.012);o.rotation_euler[0]=-.12
bpy.ops.curve.primitive_bezier_circle_add(radius=.09,location=(-2.0,yb+.17,ez+.30),rotation=(math.pi/2,0,math.pi/2));o=bpy.context.object;o.data.bevel_depth=.011;o.data.materials.append(M['brass']);cyl(-2.0,yb+.26,ez,.013,.30,M['brass'])
box(-2.0,yb-.02,ez+.001,.52,.36,.004,M['blackm'],0);plant(-2.35,yb+.05,ez,.17,190,0,'cream');jar(.78,yb+.12,ez,.20,M['bean']);jar(.91,yb+.10,ez,.15,M['cream']);lathe(1.25,yb,ez,[(.05,0),(.13,.06),(.15,.09),(.145,.09),(.05,.01),(.0001,.01)],M['cream'])
for k in range(6):
    o=lathe(1.25+R(-.06,.06),yb+R(-.06,.06),ez+.055+R(0,.02),[(.0001,-.036),(.025,-.027),(.037,0),(.026,.028),(.0001,.034)],mat('fr%d'%k,random.choice([(.75,.30,.03),(.62,.06,.03),(.72,.52,.05)]),.35))
# right: tall walnut units with built-in oven, then arch niche
for i in range(3):
    y=Y1-.33-.62*i;box(X1-.33,y,1.2,.64,.612,2.38,M['walnut'],.003);box(X1-.66,y-.24,1.2,.014,.014,.9,M['brass'],.002)
box(X1-.655,Y1-.33-.62,1.35,.012,.55,.46,M['black'],.004);box(X1-.67,Y1-.33-.62,1.53,.02,.44,.016,M['steel'],.004)
box((1.85+X1-.65)/2+.1,Y1-.33,1.2,.55,.64,2.38,M['walnut'],.003)
# behind the camera: dining corner
box(.4,-2.9,.74,1.9,.9,.04,M['oak'],.01)
for sx in(-.8,.8):
    for sy in(-.35,.35):box(.4+sx,-2.9+sy,.36,.05,.05,.72,M['oak'],.01)
for i,(cx,cy) in enumerate(((-.1,-2.25),(.9,-2.25),(-.1,-3.55),(.9,-3.55))):
    s=1 if cy>-2.9 else -1;box(cx,cy,.45,.44,.44,.05,M['linen'],.02);o=box(cx,cy+.21*s,.70,.44,.04,.42,M['oak'],.015)
    for a in(-1,1):
        for b in(-1,1):box(cx+.19*a,cy+.19*b,.22,.03,.03,.44,M['oak'],.004)
plant(.4,-2.9,.76,.16,160,0,'terra');plant(X0+.35,-1.6,0,.42,260,0,'cream');plant(X1-.4,-3.7,0,.5,260,0,'white')
for i,(px,pz,w,h) in enumerate(((-.9,1.65,.6,.8),(-.1,1.65,.6,.8),(.75,1.7,.8,.6))):
    box(px,Y0+.015,pz,w,.025,h,M['black'],.003);box(px,Y0+.03,pz,w-.03,.004,h-.03,M['paper'],0)
    for k in range(3):o=cyl(px+R(-.12,.12),Y0+.034+k*.001,pz+R(-.16,.16),R(.07,.16),.001,[M['terra'],M['sage'],M['cream'],M['walnut']][(i+k)%4],'y')
for x in (X1-.12,):
    for z in (1.2,1.6,2.0):box(x,-1.8,z,.24,1.5,.03,M['oak'],.004)
    for z in (1.215,1.615):
        for k in range(8):lathe(x,-2.4+k*.17,z,[(.03,0),(.05,.05),(.03,.15),(.015,.2),(.0001,.2)],random.choice([M['cream'],M['terra'],M['sage'],M['white']]))
stool(-.75,-.75);stool(.0,-.85);stool(.75,-.75)
# pendant lamps over the counter and dining table; ceiling spots
for px,py,pz in ((-1.30,1.85,1.43),(-.32,1.85,1.43),(.66,1.85,1.43),(.4,-2.9,1.65)):
    k=1 if py>0 else 1.8
    lathe(px,py,pz,[(.115*k,0),(.108*k,.05*k),(.07*k,.115*k),(.02*k,.14*k),(.018*k,.18*k),(.014*k,.18*k),(.016*k,.135*k),(.064*k,.108*k),(.102*k,.048*k),(.110*k,0)],M['brass'] if k==1 else M['linen']);cyl(px,py,pz+.17*k,.0035,H-pz-.17*k,M['black'])
    lathe(px,py,pz+.012,[(.0001,-.035),(.022,-.028),(.032,0),(.022,.03),(.012,.05)],M['bulb'])
box(.1,.55,H-.02,3.2,.03,.03,M['black'],.002)
for k in range(5):
    x=-1.3+k*.7;o=cyl(x,.55,H-.17,.03,.11,M['black']);o.rotation_euler=(-.5,0,0);d=bpy.data.lights.new('s','SPOT');d.energy=26;d.spot_size=1.0;d.spot_blend=.8;d.color=(1,.80,.60);d.shadow_soft_size=.03;l=bpy.data.objects.new('s',d);C.objects.link(l);l.location=(x,.60,H-.2);l.rotation_euler=(.72,0,0)
# daylight
def garden(t,b):
    b.inputs['Base Color'].default_value=(0,0,0,1);co=node(t,'ShaderNodeTexCoord');n=node(t,'ShaderNodeTexNoise',Scale=1.7,Detail=8,Roughness=.7);t.links.new(co.outputs['Object'],n.inputs['Vector']);sp=node(t,'ShaderNodeSeparateXYZ');t.links.new(co.outputs['Object'],sp.inputs[0])
    a=node(t,'ShaderNodeMath',operation='MULTIPLY_ADD');a.inputs[1].default_value=.30;a.inputs[2].default_value=.0;t.links.new(sp.outputs['Z'],a.inputs[0]);s=node(t,'ShaderNodeMath',operation='ADD');t.links.new(a.outputs[0],s.inputs[0]);t.links.new(n.outputs[0],s.inputs[1])
    r=node(t,'ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=.36;e[0].color=(.05,.09,.03,1);e[1].position=.62;e[1].color=(.93,.97,1,1);q=e.new(.50);q.color=(.28,.40,.16,1);t.links.new(s.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=9
g=box(X0-3.2,.8,1.9,.02,12,6,mat('garden',(0,0,0),1,build=garden),0);g.visible_shadow=False
d=bpy.data.lights.new('win','AREA');d.shape='RECTANGLE';d.size=wz1-wz0;d.size_y=wy1-wy0;d.energy=300;d.color=(.93,.97,1);l=bpy.data.objects.new('win',d);C.objects.link(l);l.location=(X0-.2,(wy0+wy1)/2,(wz0+wz1)/2);l.rotation_euler=(0,-math.pi/2,0);l.visible_camera=False;l.visible_glossy=False
d=bpy.data.lights.new('sun','SUN');d.energy=7;d.angle=.012;d.color=(1,.90,.76);l=bpy.data.objects.new('sun',d);C.objects.link(l);l.rotation_euler=Vector((1,-.60,-.47)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.87,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=1.2
c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);C.objects.link(co);S.camera=co;co.location=(0,0,1.06);co.rotation_euler=(math.pi/2,0,0);c.type='PANO';c.clip_start=.01
try:c.panorama_type='EQUIRECTANGULAR'
except Exception:c.cycles.panorama_type='EQUIRECTANGULAR'
S.render.engine='CYCLES';y=S.cycles;y.device='CPU';y.samples=SPP;y.use_denoising=True;y.max_bounces=9;y.diffuse_bounces=5;y.glossy_bounces=4;y.transmission_bounces=8;y.sample_clamp_indirect=6;y.caustics_reflective=False;y.caustics_refractive=False
S.render.resolution_x=W;S.render.resolution_y=W//2;S.render.image_settings.file_format='OPEN_EXR';S.render.filepath=OUT;bpy.ops.render.render(write_still=True)
