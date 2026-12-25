"""Preserve reference features in supported head poses. All processing is local."""
import numpy as np
import torch
from scipy.ndimage import map_coordinates, gaussian_filter


def locate(model, image, roi):
    h,w=image.shape[:2]
    x,y,size=roi
    x,y=max(0,x),max(0,y)
    patch=image[y:y+size,x:x+size]
    if min(patch.shape[:2])<32:
        return None
    found=model.detect_batch([(patch*255).clip(0,255).astype(np.uint8)],score_thresh=.62)[0]
    if not found or found[0]['presence']<0.8:
        return None
    p=found[0]['landmarks_xy'].copy()+np.array([x,y])
    eye=np.linalg.norm(p[263]-p[33])
    if eye<22 or not np.isfinite(p).all():
        return None
    return p


def yaw(p):
    line=p[263]-p[33]
    return np.dot(p[1]-p[33],line)/np.dot(line,line)-.5


def feature(out, src, a, b, pair, width, height, opacity, offset=0.):
    i,j=pair
    u,v=a[j]-a[i],b[j]-b[i]
    da,db=np.linalg.norm(u),np.linalg.norm(v)
    if min(da,db)<6:
        return
    ca,cb=(a[i]+a[j])/2,(b[i]+b[j])/2
    x0,y0=np.maximum(0,np.floor(cb-db*1.6).astype(int))
    x1,y1=np.minimum(out.shape[1::-1],np.ceil(cb+db*1.6).astype(int))
    if x1<=x0 or y1<=y0:return
    y,x=np.mgrid[y0:y1,x0:x1]
    x,y=x-cb[0],y-cb[1]
    s=(x*v[0]+y*v[1])/db**2
    t=(y*v[0]-x*v[1])/db**2
    radius=np.sqrt((s/width)**2+((t-offset)/height)**2)
    alpha=np.clip((1-radius)*3.2,0,1)
    alpha=(alpha**2*(3-2*alpha)*opacity)[...,None]
    sx=ca[0]+u[0]*s-u[1]*t
    sy=ca[1]+u[1]*s+u[0]*t
    ref=np.stack([map_coordinates(src[:,:,c],[sy,sx],order=1,mode='nearest') for c in range(3)],axis=-1)
    target=out[y0:y1,x0:x1]
    # Correct only broad changes in illumination, not iris position or contrast.
    base=gaussian_filter(target-ref,(db*.46,db*.46,0)).clip(-.10,.10)
    target[:]=target*(1-alpha)+(ref+base)*alpha


def protect(src, frame, refined, a, b):
    if a is None or b is None or abs(yaw(b))>.30 or abs(yaw(b)-yaw(a))>.31:
        return refined,False
    ratio=np.array(refined.shape[1::-1])/np.array(frame.shape[1::-1])
    b=b*ratio
    scale=np.linalg.norm(b[263]-b[33])/np.linalg.norm(a[263]-a[33])
    out=refined.copy()
    applied=False
    for pair in [(33,133),(362,263)]:
        i,j=pair
        foreshortening=np.linalg.norm(b[j]-b[i])/(scale*np.linalg.norm(a[j]-a[i]))
        if .68<foreshortening<1.55:
            feature(out,src,a,b,pair,.70,.36,1.0,-.04)
            applied=True
    if abs(yaw(a)-yaw(b))<.20:
        feature(out,src,a,b,(61,291),.76,.41,.88,.015)
        feature(out,src,a,b,(98,327),.76,.75,.68,-.25)
    return out.clip(0,1),applied


class ReferenceFeatures:
    @classmethod
    def INPUT_TYPES(cls):
        return {'required':{'source':('IMAGE',),'frames':('IMAGE',),'edited':('IMAGE',),
            'detector':('FACE_DETECTION_MODEL',),
            'x':('INT',{'default':0,'min':0,'max':16384}),
            'y':('INT',{'default':0,'min':0,'max':16384}),
            'size':('INT',{'default':0,'min':0,'max':16384})}}
    RETURN_TYPES=('IMAGE',)
    FUNCTION='apply'
    CATEGORY='AI Pose'
    OUTPUT_NODE=True

    @torch.inference_mode()
    def apply(self,source,frames,edited,detector,x=0,y=0,size=0):
        src=source[0].cpu().numpy()
        h,w=src.shape[:2]
        if not size:
            size=int(min(w*.46,h*.53))
            x=(w-size)//2
            y=0
        model=detector.models['short']
        a=locate(model,src,(x,y,size))
        if a is None:
            return {'ui':{'text':['no_reference']},'result':(edited,)}
        span=int(np.linalg.norm(a[33]-a[263])*5.7)
        center=a[1]/[w,h]
        if len(frames)!=len(edited):raise ValueError('Frame count mismatch')
        count=0
        batch=len(frames)>1
        outputs=[]
        old=None
        visibility=0.
        for f,e in zip(frames,edited):
            arr=f.cpu().numpy()
            fh,fw=arr.shape[:2]
            side=round(span*fw/w)
            roi=(round(center[0]*fw-side/2),round(center[1]*fh-side/2),side)
            b=locate(model,arr,roi)
            base=e.cpu().numpy()
            if batch and b is not None and old is not None:
                # Smooth only small registration errors, not motion across the frame.
                shift=b[1]-old[1]
                if np.linalg.norm(shift)<np.linalg.norm(b[263]-b[33])*.25:
                    b=.75*b+.25*(old+shift)
            old=b
            out,ok=protect(src,arr,base,a,b)
            if batch and ok:
                fade=np.clip((.3-abs(yaw(b)))/.1,0,1)
                visibility=min(1.,visibility+.4)
                out=base+(out-base)*float(fade*visibility)
            else:
                visibility=0.
            outputs.append(torch.from_numpy(out))
            count+=int(ok)
        return {'ui':{'text':[str(count)]},'result':(torch.stack(outputs),)}

NODE_CLASS_MAPPINGS={'AnHaoReferenceFeatures':ReferenceFeatures}
