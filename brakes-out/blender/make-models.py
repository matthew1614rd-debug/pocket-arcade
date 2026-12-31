import bpy, bmesh, math, random
from mathutils import Vector
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
M={}
def mat(name,col,rough=.5,metal=0.):
    if name in M: return M[name]
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;M[name]=m;return m
PAINT=mat('Paint',(.8,.3,.05),.35,.1);GLASS=mat("Glass",(.12,.2,.26),.05,.3);TRIM=mat('Trim',(.04,.04,.045),.6)
CHROME=mat('Chrome',(.75,.76,.78),.2,1.);HEAD=mat('Head',(1,.95,.8),.1);TAIL=mat('Tail',(.8,.03,.02),.2);RUB=mat('Rubber',(.02,.02,.02),.9)
BARK=mat('Bark',(.25,.15,.08),.9);LEAF=mat('Leaf',(.03,.25,.12),.8);SNOW=mat('Snow',(.92,.95,1),.6);ROCK=mat('Rock',(.35,.33,.3),.95)
ORANGE=mat('Orange',(1,.35,.02),.5);WHITE=mat('White',(.95,.95,.95),.5);RED=mat('Red',(.7,.05,.03),.4,.2)
def obj_from_bm(bm,name,m):
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def profile(name,pts,width,m,bevel=.06,seg=2):
    # side outline in (y,z), extruded along x and rounded
    bm=bmesh.new();vs=[bm.verts.new((-width/2,y,z)) for y,z in pts];f=bm.faces.new(vs)
    r=bmesh.ops.extrude_face_region(bm,geom=[f]);ve=[e for e in r['geom'] if isinstance(e,bmesh.types.BMVert)]
    bmesh.ops.translate(bm,verts=ve,vec=(width,0,0));bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    o=obj_from_bm(bm,name,m)
    if bevel:
        md=o.modifiers.new('b','BEVEL');md.width=bevel;md.segments=seg;md.limit_method='ANGLE';md.angle_limit=math.radians(30)
    return o
def cube(name,sx,sy,sz,x,y,z,m,bevel=0):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts);bmesh.ops.translate(bm,vec=(x,y,z),verts=bm.verts)
    o=obj_from_bm(bm,name,m)
    if bevel:md=o.modifiers.new('b','BEVEL');md.width=bevel;md.segments=2
    return o
def join(name,objs,subdiv=0):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True);bpy.context.view_layer.objects.active=o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.active_object;o.name=name
    if subdiv:
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.subdivide(number_cuts=subdiv);bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()
    try:
        o.data.use_auto_smooth=True;o.data.auto_smooth_angle=math.radians(35)
    except AttributeError: pass
    return o
def lights(L,W,zf,zr,yf=None,yr=None):
    yf=L/2 if yf is None else yf;yr=-L/2 if yr is None else yr;out=[]
    for s in(-1,1):
        out.append(cube('h',.38,.06,.16,s*(W/2-.32),yf+.01,zf,HEAD,.02));out.append(cube('t',.34,.06,.18,s*(W/2-.28),yr-.01,zr,TAIL,.02))
    return out
# --- traffic: front of every vehicle points +Y (becomes -Z in three.js) ---
def sedan():
    L,W=4.3,2.0
    b=profile('b',[(-2.15,.3),(2.15,.3),(2.15,.72),(2.0,.88),(.95,.96),(.38,1.42),(-.85,1.42),(-1.55,1.0),(-2.1,.95),(-2.15,.72)],W,PAINT,.09,3)
    g=profile('g',[(.86,.98),(.34,1.37),(-.82,1.37),(-1.45,1.01)],W+.02,GLASS,.03,1)
    tr=[cube('bf',W+.04,.18,.24,0,2.12,.4,TRIM,.04),cube('br',W+.04,.18,.24,0,-2.12,.4,TRIM,.04),cube('sk',W+.03,3.0,.14,0,0,.36,TRIM,.03)]
    for s in(-1,1):tr.append(cube('m',.18,.12,.1,s*(W/2+.05),.55,1.05,TRIM,.02))
    return join('Sedan',[b,g]+tr+lights(L,W,.78,.82))
def van():
    L,W=5.2,2.2
    b=profile('b',[(-2.6,.3),(2.6,.3),(2.6,.85),(2.35,1.25),(1.85,2.25),(-2.55,2.25),(-2.6,2.1)],W,PAINT,.1,3)
    g=profile('g',[(2.3,1.3),(1.84,2.15),(.9,2.15),(.9,1.45),(2.0,1.35)],W+.02,GLASS,.03,1)
    sw=cube('sw',W+.02,2.6,.55,0,-.8,1.75,GLASS,.03)
    tr=[cube('bf',W+.04,.18,.3,0,2.62,.45,TRIM,.04),cube('br',W+.04,.18,.3,0,-2.62,.45,TRIM,.04),cube('st',W+.02,5.0,.16,0,0,1.05,RED,.02)]
    return join('Van',[b,g,sw]+tr+lights(L,W,.95,1.6))
def bus():
    L,W=11,2.6
    b=profile('b',[(-5.5,.35),(5.5,.35),(5.5,2.9),(5.3,3.05),(-5.4,3.05),(-5.5,2.9)],W,PAINT,.14,3)
    g=[cube('ws',W-.2,.05,1.2,0,5.52,2.1,GLASS,.02)]
    for i in range(6):
        for s in(-1,1):g.append(cube('w',.05,1.4,.8,s*(W/2+.01),-4+i*1.6,2.15,GLASS,.02))
    tr=[cube('st',W+.02,11.0,.2,0,0,1.25,TRIM,.02),cube('bf',W+.04,.18,.35,0,5.55,.5,TRIM,.04)]
    return join('Bus',[b]+g+tr+lights(L,W,.9,1.0))
# --- trucks ---
def pickup():
    L,W=5.2,2.1
    b=profile('b',[(-2.6,.35),(2.6,.35),(2.6,.95),(2.45,1.1),(1.25,1.18),(.72,1.85),(-.32,1.85),(-.38,1.2),(-2.6,1.2)],W,PAINT,.08,3)
    g=profile('g',[(1.18,1.21),(.7,1.79),(-.26,1.79),(-.3,1.24)],W+.02,GLASS,.03,1)
    tr=[cube('gr',W*.6,.05,.3,0,2.61,.82,TRIM,.02)]
    return join('Pickup',[b,g]+tr+lights(L,W,.85,1.0),subdiv=1)
def cab():
    L,W=2.2,2.3  # cab-over cab, scaled to each truck in code
    b=profile('b',[(-1.1,.3),(1.1,.3),(1.1,1.2),(1.0,2.6),(.8,2.75),(-1.1,2.75)],W,PAINT,.1,3)
    g=profile('g',[(1.1,1.55),(1.02,2.5),(.5,2.55),(.5,1.55)],W+.02,GLASS,.03,1)
    tr=[cube('gr',W*.7,.05,.6,0,1.11,.85,CHROME,.02)]
    for s in(-1,1):tr.append(cube('m',.1,.15,.45,s*(W/2+.12),.9,2.0,TRIM,.02))
    return join('Cab',[b,g]+tr+lights(L,W,.8,.8,1.1,-1.1),subdiv=1)
def wheel():
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=1,depth=1,rotation=(0,math.pi/2,0));t=bpy.context.active_object;t.data.materials.append(RUB)
    md=t.modifiers.new('b','BEVEL');md.width=.18;md.segments=3
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.6,depth=1.06,rotation=(0,math.pi/2,0));r=bpy.context.active_object;r.data.materials.append(CHROME)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.2,depth=1.12,rotation=(0,math.pi/2,0));h=bpy.context.active_object;h.data.materials.append(TRIM)
    return join('Wheel',[t,r,h])
# --- scenery: pine tiers, rock, cone, barrel ---
def pine():
    parts=[];z=1.0
    for i,(r,hh) in enumerate([(1.15,1.3),(.9,1.15),(.62,1.0)]):
        bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=.05,depth=hh,location=(0,0,z+hh/2));c=bpy.context.active_object
        for v in c.data.vertices:
            if v.co.z<0: v.co.x*=1+random.uniform(-.12,.12);v.co.y*=1+random.uniform(-.12,.12);v.co.z+=random.uniform(-.06,.06)
        c.data.materials.append(LEAF);parts.append(c);z+=hh*.55
    l=join('PineLeaves',parts)
    bpy.ops.mesh.primitive_cylinder_add(vertices=7,radius=.16,depth=1.3,location=(0,0,.65));t=bpy.context.active_object;t.name='PineTrunk';t.data.materials.append(BARK)
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=.5,radius2=.04,depth=.55,location=(0,0,z+.18));s=bpy.context.active_object;s.name='PineSnow';s.data.materials.append(SNOW)
def rock():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1);o=bpy.context.active_object;o.name='Rock'
    for v in o.data.vertices:
        n=v.co.normalized();k=1+.22*math.sin(v.co.x*3.1+1)*math.cos(v.co.y*2.7)+random.uniform(-.08,.08);v.co=n*k;v.co.z*=.75
    o.data.materials.append(ROCK)
def cone():
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.27,radius2=.04,depth=.75,location=(0,0,.42));c=bpy.context.active_object;c.data.materials.append(ORANGE)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.2,depth=.12,location=(0,0,.5));w=bpy.context.active_object;w.data.materials.append(WHITE)
    b=cube('base',.55,.55,.05,0,0,.025,ORANGE,.01);join('Cone',[c,w,b])
def barrel():
    bpy.ops.mesh.primitive_cylinder_add(vertices=18,radius=.45,depth=1.2,location=(0,0,.6));c=bpy.context.active_object;c.data.materials.append(RED)
    md=c.modifiers.new('b','BEVEL');md.width=.04;md.segments=2;parts=[c]
    for z in(.3,.9):
        bpy.ops.mesh.primitive_torus_add(major_radius=.455,minor_radius=.025,major_segments=18,minor_segments=4,location=(0,0,z));t=bpy.context.active_object;t.data.materials.append(CHROME);parts.append(t)
    join('Barrel',parts)
for f in(sedan,van,bus,pickup,cab,wheel,pine,rock,cone,barrel):
    o=f()
for o in bpy.data.objects:o.location=o.location  # keep origins as modeled
# bake a simple ambient-occlusion into vertex colors so cars look grounded without a costly effect
for o in bpy.data.objects:
    if o.type!='MESH':continue
    me=o.data;ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT');verts=me.vertices
    zs=[v.co.z for v in verts];z0,z1=min(zs),max(zs)
    for i,v in enumerate(verts):
        k=.55+.45*((v.co.z-z0)/max(1e-3,z1-z0))**.6
        ca.data[i].color=(k,k,k,1)
bpy.ops.export_scene.gltf(filepath='/home/user/blend/brakes-assets.glb',export_format='GLB',export_apply=True,export_attributes=True,export_vertex_color='ACTIVE' if bpy.app.version>=(4,2,0) else None) if False else None
try:
    bpy.ops.export_scene.gltf(filepath='/home/user/blend/brakes-assets.glb',export_format='GLB',export_apply=True,export_colors=True)
except TypeError:
    bpy.ops.export_scene.gltf(filepath='/home/user/blend/brakes-assets.glb',export_format='GLB',export_apply=True)
for o in bpy.data.objects:print('OBJ',o.name,len(o.data.polygons))
