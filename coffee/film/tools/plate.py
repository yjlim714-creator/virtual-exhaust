# 커피 없는 깨끗한 화면 한 장. 단위 cm(1cm=.01). plate.py 폭 높이 샘플 출력
import bpy,sys,math
from mathutils import Vector
W,Hh,SP,OUT=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
def mat(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;m.node_tree.nodes.clear();return m,m.node_tree
def glassmat(n,ior,col=(1,1,1,1)):
    m,t=mat(n);o=t.nodes.new('ShaderNodeOutputMaterial');g=t.nodes.new('ShaderNodeBsdfGlass');g.inputs['IOR'].default_value=ior;g.inputs['Roughness'].default_value=0;g.inputs['Color'].default_value=col;t.links.new(g.outputs[0],o.inputs[0]);return m
def lathe(prof,m,seg=256):
    vs=[];fs=[];n=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg;vs+=[(r*math.cos(a),r*math.sin(a),z) for r,z in prof]
    for i in range(seg):
        for j in range(n):fs.append((i*n+j,((i+1)%seg)*n+j,((i+1)%seg)*n+(j+1)%n,i*n+(j+1)%n))
    me=bpy.data.meshes.new('l');me.from_pydata(vs,[],fs);me.validate();o=bpy.data.objects.new('l',me);C.objects.link(o);o.data.materials.append(m)
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5);bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.shade_auto_smooth(angle=.7);o.select_set(False);return o
def arc(cx,cz,r,a0,a1,n=8):return [(cx+r*math.cos(a0+(a1-a0)*i/n),cz+r*math.sin(a0+(a1-a0)*i/n)) for i in range(n+1)]
p=math.pi;e=1e-4
# 컵: 바깥 반지름 3.94, 안쪽 3.6, 바닥 두께 .75, 테두리까지 9.0 (물 바닥이 z=0)
cup=[(e,-.75)]+arc(3.64,-.45,.30,-p/2,0)+[(3.94,2),(3.94,5)]+arc(3.77,8.55,.17,0,p,12)+[(3.6,5),(3.6,2)]+arc(3.45,.15,.15,0,-p/2)[1:]+[(e,0)]
lathe(cup,glassmat('glass',1.5,(.985,.995,.99,1)))
# 물: 유리와 아주 살짝 겹쳐 경계를 하나로 본다
w=[(e,-.012)]+[(x+.012,z-.012) for x,z in arc(3.45,.15,.15,-p/2,0)]+[(3.612,3),(3.612,6.98)]+[(3.6-.16*(1-math.exp(-i*.6))-.0,6.9+.075*math.exp(-i*.75)) for i in range(7)]+[(2.8,6.9),(1.5,6.9),(e,6.9)]
lathe(w,glassmat('water',1.333))
# 돌 상판
m,t=mat('stone');o=t.nodes.new('ShaderNodeOutputMaterial');b=t.nodes.new('ShaderNodeBsdfPrincipled');n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=2.2;n.inputs['Detail'].default_value=9;r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.3;r.color_ramp.elements[0].color=(.50,.485,.47,1);r.color_ramp.elements[1].position=.72;r.color_ramp.elements[1].color=(.60,.585,.565,1);c=t.nodes.new('ShaderNodeTexCoord')
for a,q in((c.outputs['Object'],n.inputs[0]),(n.outputs[0],r.inputs[0]),(r.outputs[0],b.inputs['Base Color']),(b.outputs[0],o.inputs[0])):t.links.new(a,q)
b.inputs['Roughness'].default_value=.32
me=bpy.data.meshes.new('t');me.from_pydata([(-60,-22,-.752),(60,-22,-.752),(60,14,-.752),(-60,14,-.752)],[],[(0,1,2,3)]);q=bpy.data.objects.new('t',me);C.objects.link(q);me.materials.append(m)
wd=bpy.data.worlds.new('w');S.world=wd;wd.use_nodes=True;t=wd.node_tree;bg=t.nodes['Background'] if 'Background' in t.nodes else t.nodes.new('ShaderNodeBackground');en=t.nodes.new('ShaderNodeTexEnvironment');en.image=bpy.data.images.load(sys.argv[5]);mp=t.nodes.new('ShaderNodeMapping');tc=t.nodes.new('ShaderNodeTexCoord');mp.inputs['Rotation'].default_value=(0,0,math.radians(float(sys.argv[6]) if len(sys.argv)>6 else 0))
ou=[x for x in t.nodes if x.type=='OUTPUT_WORLD'] or [t.nodes.new('ShaderNodeOutputWorld')];t.links.new(tc.outputs['Generated'],mp.inputs[0]);t.links.new(mp.outputs[0],en.inputs[0]);t.links.new(en.outputs[0],bg.inputs[0]);t.links.new(bg.outputs[0],ou[0].inputs[0]);bg.inputs[1].default_value=1.
MODE=sys.argv[7] if len(sys.argv)>7 else 'cap'
def pbr(n,col,ro,me,coat=0):
    m,t=mat(n);o=t.nodes.new('ShaderNodeOutputMaterial');b=t.nodes.new('ShaderNodeBsdfPrincipled');b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=me;b.inputs['Coat Weight'].default_value=coat;t.links.new(b.outputs[0],o.inputs[0]);return m
if MODE!='none':
    # 캡슐: 세로 골이 진 알루미늄 컵과 은박 뚜껑
    seg=240;prof=[(e,0),(.95,0),(1.12,.10),(1.18,.35),(1.42,2.35),(1.45,2.45),(1.84,2.47),(1.86,2.53),(1.80,2.58),(e,2.58)];vs=[];fs=[];n=len(prof)
    for i in range(seg):
        an=2*p*i/seg
        for j,(r,z) in enumerate(prof):
            r2=r*(1+(.016*math.copysign(abs(math.cos(an*30))**.5,math.cos(an*30)) if j in(3,4) else 0));vs.append((r2*math.cos(an),r2*math.sin(an),z))
    for i in range(seg):
        for j in range(n-1):fs.append((i*n+j,((i+1)%seg)*n+j,((i+1)%seg)*n+j+1,i*n+j+1))
    me=bpy.data.meshes.new('cap');me.from_pydata(vs,[],fs);k=bpy.data.objects.new('cap',me);C.objects.link(k);me.materials.append(pbr('alu',(.018,.016,.016),.34,.55,.3));me.materials.append(pbr('foil',(.62,.60,.57),.30,1))
    for i,f in enumerate(me.polygons):f.use_smooth=True;f.material_index=1 if i%(n-1)>=5 else 0
    k.rotation_euler=(0,math.radians(118),0);k.location=(-1.62,-.1,12.35)
if MODE=='pour':
    vs=[];fs=[];nz=60
    for q in range(nz+1):
        z=6.88+(11.02-6.88)*q/nz;r=.085+.05*(q/nz)**2+(.10*math.exp(-(z-6.88)/.07));ox=.15+.012*math.sin(q*.35);
        vs+=[(ox+r*math.cos(2*p*i/32),-.1+r*math.sin(2*p*i/32),z) for i in range(32)]
    for q in range(nz):fs+=[(q*32+i,q*32+(i+1)%32,(q+1)*32+(i+1)%32,(q+1)*32+i) for i in range(32)]
    me=bpy.data.meshes.new('st');me.from_pydata(vs,[],fs);k=bpy.data.objects.new('st',me);C.objects.link(k);me.materials.append(pbr('cof',(.018,.006,.002),.06,0));[setattr(f,'use_smooth',True) for f in me.polygons]
L=bpy.data.lights.new('sun','AREA');L.energy=60000;L.size=9;L.color=(1,.93,.84);l=bpy.data.objects.new('sun',L);C.objects.link(l);l.location=(-38,24,34);l.rotation_euler=(Vector((0,0,2))-l.location).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('c');cam.sensor_width=36;cam.sensor_fit='HORIZONTAL';cam.lens=98;co=bpy.data.objects.new('c',cam);C.objects.link(co);S.camera=co;co.location=(0,-42,9.2);co.rotation_euler=(Vector((0,0,6.0))-co.location).to_track_quat('-Z','Y').to_euler();cam.clip_end=1000
S.render.engine='CYCLES';S.cycles.samples=SP;S.cycles.use_denoising=True;S.cycles.max_bounces=16;S.cycles.transmission_bounces=16;S.cycles.caustics_refractive=True;S.cycles.sample_clamp_indirect=6;S.render.resolution_x=W;S.render.resolution_y=Hh;S.render.filepath=OUT;S.render.image_settings.file_format='OPEN_EXR';S.render.threads_mode='FIXED';S.render.threads=int(sys.argv[8]) if len(sys.argv)>8 else 2;bpy.ops.render.render(write_still=True)
