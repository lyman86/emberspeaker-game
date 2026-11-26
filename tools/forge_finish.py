"""Blender surface library for the black-iron foundry."""
import hashlib
from pathlib import Path

import bpy
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
TEXTURES=ROOT/'raw'/'forge'/'surface-textures'
SIZE=256

def noise(rng, nx, ny=None):
    ny=ny or nx
    field=rng.random((ny,nx),dtype=np.float32)
    x=np.arange(SIZE)*nx/SIZE
    y=np.arange(SIZE)*ny/SIZE
    ax=x.astype(int);ay=y.astype(int)
    fx=x-ax;fy=y-ay
    fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
    mix=lambda a,b,f:a+(b-a)*f
    v0=mix(field[np.ix_(ay,ax)],field[np.ix_(ay,(ax+1)%nx)],fx)
    v1=mix(field[np.ix_((ay+1)%ny,ax)],field[np.ix_((ay+1)%ny,(ax+1)%nx)],fx)
    return mix(v0,v1,fy[:,None])

def surface_data(kind):
    rng=np.random.default_rng({'iron':100,'rock':200,'cloth':300,'wood':400,'brass':700,'paper':760}[kind])
    lo=noise(rng,5)
    mid=noise(rng,19)
    salt=noise(rng,63)
    fine=rng.random((SIZE,SIZE),dtype=np.float32)
    pits=np.maximum(0,.29-salt)*1.6
    if kind in ('iron','brass'):
        scratch=noise(rng,156,9)
        scratch=np.maximum(0,(scratch-.77)*1.6) * np.maximum(0,mid-.28)
        stain=np.clip((.62*lo+.38*mid-.5)*3.1,0,1)
        height=.48+.14*mid+.087*salt-.34*pits-.22*scratch
        shade=.63+.39*lo+.25*mid+.10*fine-.31*pits+.46*scratch
    elif kind=='rock':
        ledge=np.abs(.60*lo+.28*mid+.12*salt-.49)
        seam=np.clip((.09-ledge)/.09,0,1)
        height=.36+.54*lo+.35*mid+.24*salt-.21*seam-.43*pits
        shade=.42+.67*lo+.39*mid+.10*fine-.25*seam
        stain=np.clip((mid+lo-1)*1.7,0,1)
    elif kind=='wood':
        grain=noise(rng,93,7)
        split=np.maximum(0,.22-grain)*2.8
        height=.22+.37*grain+.22*lo+.09*mid-.30*split
        shade=.59+.44*grain+.19*lo-.38*split+.062*fine
        stain=np.clip((lo-.58)*1.8,0,1)
    elif kind=='cloth':
        i,j=np.indices((SIZE,SIZE))
        yarn=(np.cos(i*np.pi/2)*.55+np.cos(j*np.pi/2)*.45)*.5+.5
        height=.32+.26*yarn+.17*mid+.12*salt
        shade=.64+.28*lo+.135*mid+.086*yarn+.071*fine
        stain=np.clip((lo-.66)*1.6,0,1)
    else:
        height=lo*.19+mid*.12+fine*.08
        shade=.69+.23*lo+.24*mid+.11*fine
        stain=np.clip((lo-.61)*1.25,0,1)
    return height,shade,stain

def image(name, values, color):
    cached=bpy.data.images.get(name)
    if cached:return cached
    TEXTURES.mkdir(exist_ok=True,parents=True)
    path=TEXTURES/(name+'.jpg')
    if not path.exists():
        tmp=bpy.data.images.new(name+' bake',SIZE,SIZE,alpha=False,float_buffer=False)
        tmp.colorspace_settings.name='sRGB' if color else 'Non-Color'
        rgba=np.concatenate([np.clip(values,0,1).astype(np.float32),np.ones((SIZE,SIZE,1),dtype=np.float32)],axis=-1)
        tmp.pixels.foreach_set(rgba.flatten())
        tmp.filepath_raw=str(path);tmp.file_format='JPEG';tmp.save()
        bpy.data.images.remove(tmp)
    tex=bpy.data.images.load(str(path),check_existing=True)
    tex.name=name;tex.colorspace_settings.name='sRGB' if color else 'Non-Color'
    return tex

def weather(material,kind,rgb):
    """Bake seamless color and tangent normals. Blender and GLB use the same image nodes."""
    key=hashlib.sha1(str(rgb).encode()).hexdigest()[:8]
    height,shade,stain=surface_data(kind)
    base=np.array(rgb)**(1/2.2)
    tint=np.array({'iron': [.065,.032,-.008],'brass':[.008,.057,.054],'rock':[.040,.021,.014],
                  'wood':[.021,.009,-.012],'cloth':[.021,.011,-.002],'paper':[.035,.017,-.011]}[kind])
    albedo=shade[:,:,None]*base+stain[:,:,None]*tint
    s={'iron':2.7,'rock':3.1,'brass':2.35,'cloth':1.25,'wood':2.0,'paper':.75}[kind]
    xy=[(np.roll(height,1,axis=i)-np.roll(height,-1,axis=i))*s for i in (1,0)]
    vec=np.stack([xy[0],xy[1],np.ones_like(height)],axis=-1)
    norm=vec/np.linalg.norm(vec,axis=-1,keepdims=True)*.5+.5
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    shader=nodes.get('Principled BSDF')
    color=nodes.new('ShaderNodeTexImage')
    color.image=image('forge-'+kind+'-'+key,albedo,True)
    color.label='Worked surface and oxidation'
    bump=nodes.new('ShaderNodeTexImage')
    bump.image=image('forge-'+kind+'-normal',norm,False)
    normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.81
    links.new(color.outputs['Color'],shader.inputs['Base Color'])
    links.new(bump.outputs['Color'],normal.inputs['Color'])
    links.new(normal.outputs['Normal'],shader.inputs['Normal'])

def planar_uv(obj, scale):
    """Project from the dominant surface axis; use world-sized texels across assembled pieces."""
    mesh=obj.data
    uv=(mesh.uv_layers.active or mesh.uv_layers.new(name='UVMap')).data
    verts=mesh.vertices
    mx=obj.matrix_world
    xyz=[mx@v.co for v in verts]
    for p in mesh.polygons:
        n=mx.to_3x3()@p.normal
        ax=max(range(3),key=lambda i:abs(n[i]))
        x,y=((1,2),(0,2),(0,1))[ax]
        for li in p.loop_indices:
            v=xyz[mesh.loops[li].vertex_index]
            uv[li].uv=(v[x]*scale,v[y]*scale)
