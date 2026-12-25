import { featureStatus, protectFeatures, supportsFeatures } from '@/lib/featureLock'
import { useEffect, useRef, useState } from 'react'
import { refineGraph } from '@/lib/refineGraph'
import { Button } from '@/components/ui/button'
import { Section } from '@/components/common/FormSection'

type Asset={filename:string;subfolder:string;type:'input'|'output'}
type Frame={url:string;label:string;asset?:Asset}
type Props={
  protect:boolean;onBusy:(v:boolean)=>void;source?:string;stills?:Asset[];movie?:string;locked:boolean
  view:(asset:Asset)=>string;upload:(blob:Blob)=>Promise<Asset>
  call:(path:string,init?:RequestInit)=>Promise<Response>
}
const annotated=(a:Asset)=>(a.subfolder?a.subfolder+'/':'')+a.filename+(a.type==='output'?' [output]':'')
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))

async function capture(video:HTMLVideoElement,time:number) {
  if(Math.abs(video.currentTime-time)>0.0001 || video.readyState<2){
    await new Promise<void>((resolve,reject)=>{
      const finish=(ok:boolean)=>{
        clearTimeout(timer)
        video.onseeked=null
        if(ok) resolve()
        else reject(Error('视频解码失败，请使用浏览器可播放的 MP4 文件。'))
      }
      const timer=setTimeout(()=>finish(false),15000)
      video.onseeked=()=>finish(true)
      video.currentTime=time
    })
  }
  const canvas=document.createElement('canvas')
  canvas.width=video.videoWidth
  canvas.height=video.videoHeight
  canvas.getContext('2d')!.drawImage(video,0,0)
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('抽帧失败')),'image/png'))
}

export function VideoReferences({protect,onBusy,source,stills,movie,view,call,upload,locked}:Props) {
  const [videoUrl,setVideoUrl]=useState('')
  const [frames,setFrames]=useState<Frame[]>([])
  const [chosen,setChosen]=useState<number[]>([])
  const [results,setResults]=useState<Record<number,Asset>>({})
  const [count,setCount]=useState(8)
  const [mp,setMp]=useState(4)
  const [strength,setStrength]=useState(0.12)
  const [labels,setLabels]=useState<Record<number,string>>({})
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [rendering,setRendering]=useState(false)
  useEffect(()=>{onBusy(busy);return()=>onBusy(false)},[busy,onBusy])
  const [point,setPoint]=useState({x:0.5,y:0.15})
  const [size,setSize]=useState(0.26)
  const [dims,setDims]=useState({w:0,h:0})
  const video=useRef<HTMLVideoElement>(null)
  const stop=useRef(false)
  const alive=useRef(true)
  const blobs=useRef<string[]>([])
  const active=videoUrl||movie
  const disabled=locked||busy
  const side=Math.floor(Math.min(dims.w,dims.h)*size)
  const position=(v:number,d:number)=>Math.max(0,Math.min(d-side,Math.round(d*v-side/2)))
  const crop={x:position(point.x,dims.w),y:position(point.y,dims.h),size:side}
  function clear(){
    blobs.current.forEach(s=>URL.revokeObjectURL(s))
    blobs.current=[]
    setFrames([]);setChosen([]);setResults({});setStatus('')
  }
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;stop.current=true;blobs.current.forEach(s=>URL.revokeObjectURL(s))}},[])
  useEffect(()=>()=>{if(videoUrl)URL.revokeObjectURL(videoUrl)},[videoUrl])
  useEffect(()=>{setPoint({x:0.5,y:0.15});setResults({})},[source])

  async function sample(single=false){
    const v=video.current
    if(!v||v.duration<=0||!Number.isFinite(v.duration)||!v.videoWidth){setStatus('请等视频加载完成。');return}
    v.pause()
    if(!single)clear()
    setBusy(true)
    const next:Frame[]=single?[...frames]:[]
    try{
      const raw=!videoUrl&&stills?.length?stills:undefined
      const n=single?1:Math.min(count,raw?.length??count)
      const decoder=document.createElement('video')
      decoder.muted=true
      decoder.crossOrigin='anonymous'
      if(!raw){
        decoder.src=v.currentSrc
        await new Promise<void>((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('视频加载超时')),20000)
          decoder.onloadeddata=()=>{clearTimeout(timer);resolve()}
          decoder.onerror=()=>{clearTimeout(timer);reject(Error('无法读取视频'))}
        })
      }
      for(let i=0;i<n&&alive.current;i++){
        const t=single?Math.min(v.currentTime,Math.max(0,v.duration-.01)):i*v.duration/n
        setStatus('读取视频帧 '+(i+1)+' / '+n)
        if(raw){
          const j=Math.min(raw.length-1,Math.floor(t*raw.length/v.duration))
          next.push({label:'第 '+(j+1)+' 帧',asset:raw[j],url:view(raw[j])})
        }else{
          const url=URL.createObjectURL(await capture(decoder,t))
          if(!alive.current){URL.revokeObjectURL(url);return}
          blobs.current.push(url)
          next.push({url,label:t.toFixed(2)+' 秒'})
        }
      }
      decoder.removeAttribute('src');decoder.load()
      setFrames(next);setChosen(single?[...chosen,next.length-1]:[0]);setStatus('已选中'+(single?'追加帧':'第一张')+'，点击缩略图可多选。')
    }catch(e){setStatus(String(e))}
    finally{setBusy(false)}
  }

  async function render(){
    if(!source||!side)return
    stop.current=false;setBusy(true);setRendering(true)
    let done=0
    try{
      setStatus('正在读取原图…')
      const read=async(url:string)=>{
        const response=await fetch(url)
        if(!response.ok)throw Error('图片读取失败，请重新上传原图。')
        return upload(await response.blob())
      }
      const enabled=protect&&supportsFeatures(await (await call('/object_info')).json())
      const original=await read(source)
      for(const i of chosen){
        if(stop.current||!alive.current)break
        const f=frames[i]
        const input=f.asset||await read(f.url)
        const prompt=refineGraph(annotated(input),annotated(original),crop,mp,strength)
        if(enabled)protectFeatures(prompt,'refine',crop)
        setStatus('精修 '+(done+1)+' / '+chosen.length+' · '+f.label+'，请保持本页打开。')
        const id=(await (await call('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt})})).json()).prompt_id
        if(!id)throw Error('没有收到任务编号')
        const deadline=Date.now()+45*60*1000
        while(alive.current){
          if(Date.now()>deadline)throw Error('等待超时，请检查 ComfyUI 历史记录')
          await pause(2500)
          const h=(await (await call('/history/'+encodeURIComponent(id))).json())[id]
          if(!h)continue
          const result:Asset=h.outputs?.[17]?.images?.[0]
          if(!result?.filename)throw Error('精修失败，请检查本机日志或降低像素。')
          setResults(old=>({...old,[i]:result}))
          setLabels(old=>({...old,[i]:featureStatus(h.outputs?.[81]?.text?.[0])}))
          done++
          break
        }
      }
      setStatus('已完成 '+done+' 张，保存在 ComfyUI/output/turntable/refined。')
    }catch(e){setStatus(String(e))}
    finally{setBusy(false);setRendering(false)}
  }
  return <Section title="视频转高清参考图" desc="使用当前 H3 结果或导入本地视频。优先读取 H3 的无损帧。Qwen Edit 2511 在本机参考视频帧、原图人脸和原图全身精修。" className="!grid-cols-1">
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid content-start gap-3 text-sm">
        <label>导入视频 <input type="file" accept="video/*" disabled={disabled} className="max-w-full" onChange={e=>{const f=e.target.files?.[0];if(f){clear();setVideoUrl(URL.createObjectURL(f))}e.target.value=''}}/></label>
        {videoUrl&&movie&&<Button variant="outline" disabled={disabled} onClick={()=>{clear();setVideoUrl('')}}>切回本次 H3 视频</Button>}
        {active&&<video controls playsInline muted crossOrigin="anonymous" ref={video} src={active} className="mx-auto max-h-80 max-w-full" onError={()=>setStatus('视频无法读取，请确认格式和本地服务。')}/>}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="抽帧数量" className="rounded border bg-background p-2" value={count} disabled={disabled} onChange={e=>setCount(+e.target.value)}>{[8,16,27,36,54].map(n=><option key={n} value={n}>{n} 张</option>)}</select>
          <Button variant="outline" disabled={disabled||!active} onClick={()=>void sample()}>等间隔抽帧</Button>
          <Button variant="outline" disabled={disabled||!active} onClick={()=>void sample(true)}>追加当前帧</Button>
        </div>
      </div>
      <div className="grid content-start gap-2 text-sm">
        <strong>原图脸部参考</strong>
        {!source?'请在第 01 步上传原图或选择合成记录。':<>
          <p>点击原图的脸部中心，拖动滑块调整取景框。</p>
          <div className="flex items-start gap-3">
            <div className="relative w-fit max-w-[60%]">
              <img src={source} alt="点击定位脸部" className="max-h-72 max-w-full cursor-crosshair" onLoad={e=>setDims({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})} onClick={e=>{if(disabled)return;const r=e.currentTarget.getBoundingClientRect();setPoint({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height})}}/>
              {side>0&&<div className="pointer-events-none absolute border-2 border-teal-400" style={{left:100*crop.x/dims.w+'%',top:100*crop.y/dims.h+'%',width:100*side/dims.w+'%',aspectRatio:'1'}}/>}
            </div>
            {side>0&&<div className="relative aspect-square w-1/3 overflow-hidden rounded-xl"><img src={source} alt="脸部参考预览" className="absolute max-w-none" style={{width:100*dims.w/side+'%',left:-100*crop.x/side+'%',top:-100*crop.y/side+'%'}}/></div>}
          </div>
          <input aria-label="人脸范围" type="range" min=".1" max=".95" step=".01" value={size} disabled={disabled} onChange={e=>setSize(+e.target.value)}/>
        </>}
      </div>
    </div>
    {frames.length>0&&<>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={disabled} onClick={()=>setChosen(frames.map((_,i)=>i))}>全选</Button><Button variant="outline" disabled={disabled} onClick={()=>setChosen([])}>清空选择</Button></div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {frames.map((f,i)=><button key={i} disabled={disabled} className="rounded-lg border-2 border-transparent bg-background p-1 text-xs aria-pressed:border-primary" aria-pressed={chosen.includes(i)} onClick={()=>setChosen(chosen.includes(i)?chosen.filter(k=>k!==i):[...chosen,i])}>
          <img src={f.url} alt={f.label} className="aspect-[2/3] w-full object-contain"/>{chosen.includes(i)?'✓ ':''}{f.label}
        </button>)}
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <select aria-label="精修尺寸" disabled={disabled} className="rounded border bg-background p-2" value={mp} onChange={e=>setMp(+e.target.value)}>
          <option value={1}>100 万像素 · 试算</option><option value={2.3}>230 万像素 · 高清</option><option value={4}>400 万像素 · 超高清</option>
        </select>
        <select aria-label="重绘强度" disabled={disabled} className="rounded border bg-background p-2" value={strength} onChange={e=>setStrength(+e.target.value)}>
          <option value={0.12}>优先保留姿势</option><option value={0.2}>轻度精修</option><option value={0.32}>增强细节</option>
        </select>
        <Button disabled={disabled||!source||!side||!chosen.length} onClick={()=>void render()}>精修所选 {chosen.length} 张</Button>
        {rendering&&<Button variant="outline" onClick={()=>{stop.current=true;setStatus('本张完成后停止。')}}>本张完成后停止</Button>}
      </div>
      <p className="text-xs text-muted-foreground">本机实测 400 万像素约 2 分钟一张，批量任务请保持页面打开。精修会推测细节，可能改变五官和衣纹，请对比原帧后再用于训练。</p>
    </>}
    <p role="status" className="text-sm break-all">{status}</p>
    {Object.entries(results).map(([i,a])=><div className="grid gap-2 rounded-xl bg-background p-3" key={i}>
      <div className="grid grid-cols-2 gap-2"><a href={frames[+i].url} target="_blank" rel="noreferrer">{frames[+i].label} · 原帧<img src={frames[+i].url} alt="原帧"/></a>
      <a href={view(a)} target="_blank" rel="noreferrer">高清 PNG · {labels[+i]}<img src={view(a)} alt="精修结果"/></a></div>
      <Button variant="outline" onClick={async()=>{try{const r=await fetch(view(a));if(!r.ok)throw Error('下载失败');const link=document.createElement('a');link.href=URL.createObjectURL(await r.blob());link.download=a.filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}catch{setStatus('请在本机输出目录查看图片。')}}}>下载高清 PNG</Button>
    </div>)}
  </Section>
}

