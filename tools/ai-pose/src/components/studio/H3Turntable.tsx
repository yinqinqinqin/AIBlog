import { featureStatus, protectFeatures, supportsFeatures } from '@/lib/featureLock'
import { VideoReferences } from './VideoReferences'
import type { GenerationHistoryItem } from '@/types/gallery'
import { FrameExport } from './FrameExport'
import { multi2511, horizontal, outputId, shotLabel } from '@/lib/multi2511'
import viewGraph from '@/lib/turnViews.json'
import videoGraph from '@/lib/turnVideo.json'
import { useEffect, useState } from 'react'
import { Section } from '@/components/common/FormSection'
import { Button } from '@/components/ui/button'

const weights = {
  UNETLoader: ['unet_name', 'minimax_h3_fl2va_pruned_int8_convrot.safetensors'],
  CLIPLoader: ['clip_name', 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors'],
  VAELoader: ['vae_name', 'minimax_h3_video_vae_int8_convrot.safetensors'],
}

export function turnGraph(image: string, ratio: number, seed: number, area = 1038336) {
  const scale = Math.min(1,1280 / Math.sqrt(area * Math.max(ratio,1/ratio)))
  const size = (n: number) => Math.max(192, Math.round(n * scale / 32) * 32)
  const node = (class_type: string, inputs: Record<string,unknown>) => ({ class_type, inputs })
  return {
    1: node('LoadImage', {image}),
    2: node('UNETLoader', {unet_name: weights.UNETLoader[1], weight_dtype: 'default'}),
    3: node('CLIPLoader', {clip_name: weights.CLIPLoader[1], type: 'minimax', device: 'default'}),
    4: node('VAELoader', {vae_name: weights.VAELoader[1]}),
    5: node('MiniMaxH3ImageToVideo', {
      clip: ['3',0], vae: ['4',0], first_frame: ['1',0], last_frame: ['1',0],
      width: size(Math.sqrt(area * ratio)), height: size(Math.sqrt(area / ratio)), length: 124,
      prompt: "An uninterrupted photorealistic 360-degree turntable product scan. A single completely immobile figure exactly matching the input photograph, rotating as a rigid whole on a hidden motorized base. Already turning at frame one, constant speed through the last frame. One revolution only: front, profile facing screen right, back, profile facing screen left, front. Locked camera, same framing and grey studio background. Preserve exact facial identity, eye shape, nose, lips, expression, skin texture, hairstyle, outfit cut, embroidery placement, fine fabric textures and shoes. The eyes are painted onto the face, maintaining the exact original pupil position relative to the eyelids. The gaze turns with the head, never tracking the camera. No blinking or eye motion. Head, gaze, hands, fingers, knees, ankles and shoes remain rigidly fixed relative to torso. No walking, bending, posing, gestures, hair movement or motion blur. Sharp focus, even soft lighting. Silent."
    }),
    6: node('BasicGuider', {model:['2',0], conditioning:['5',0]}),
    7: node('KSamplerSelect', {sampler_name:'res_multistep'}),
    8: node('BasicScheduler', {model:['2',0], scheduler:'simple', steps:20, denoise:1}),
    9: node('RandomNoise', {noise_seed:seed}),
    10: node('SamplerCustomAdvanced', {noise:['9',0], guider:['6',0], sampler:['7',0], sigmas:['8',0], latent_image:['5',1]}),
    11: node('VAEDecode', {samples:['10',0], vae:['4',0]}),
    12: node('CreateVideo', {images:['11',0], fps:24.8}),
    13: node('SaveVideo', {"video":["12",0],"filename_prefix":"turntable/stage0/HQ","format":"mp4","format.codec":"h264","format.codec.encoding":"re-encode","format.codec.encoding.crf":12}),
    14: node('SaveImage', {images:['11',0],filename_prefix:'turntable/stage0/'+seed+'/frame'}),
  }
}

type Graph = Record<string,{class_type:string;inputs:Record<string,unknown>}>
type Asset = {filename:string;subfolder:string;type:'input'|'output'}
type Job = {id:string;mode:'views'|'video'|'single';source:Asset;shots?:number[]}
type Session = {original?:Asset;job?:Job;views?:Asset[];movie?:Asset;stills?:Asset[];frames?:Record<number,Asset>}
const keys=['116','216','316','416','516','616','16']
const order=['316','116','416','16','516','216','616']
const slots=['164','184','157','185','159','186','167','187']
const models:Record<string,string>={UNETLoader:'unet_name',CLIPLoader:'clip_name',VAELoader:'vae_name',LoraLoaderModelOnly:'lora_name'}
const annotated=(a:Asset)=>(a.subfolder?a.subfolder+'/':'')+a.filename+(a.type==='output'?' [output]':'')
const read=(key:string):Session=>{try{return JSON.parse(sessionStorage.getItem(key)||'{}')}catch{return {}}}

export function H3Turntable({image,address,history}: {history:GenerationHistoryItem[];image?:string;address:string}) {
  const base=address.trim().replace(/\/+$/,'') || 'http://127.0.0.1:8188'
  const key='turntable-2:'+base
  const [state,setState]=useState<Session>(()=>read(key))
  const [selected,setSelected]=useState('')
  const [refining,setRefining]=useState(false)
  const [file,setFile]=useState<File>()
  const [url,setUrl]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [protect,setProtect]=useState(true)
  const [area,setArea]=useState(1038336)
  const [mp,setMp]=useState(1)
  const [pose,setPose]=useState('')
  const {job,views,movie,frames}=state
  const locked=busy||!!job||refining
  const params=({filename,subfolder,type}:Asset)=>new URLSearchParams({filename,subfolder,type})
  const view=(a:Asset)=>base+'/view?'+params(a)
  const source=url||selected||image||(state.original?view(state.original):undefined)
  function save(next:Session){sessionStorage.setItem(key,JSON.stringify(next));setState(next)}
  useEffect(()=>{if(!file)return;const src=URL.createObjectURL(file);setUrl(src);return()=>URL.revokeObjectURL(src)},[file])
  async function call(path:string,init?:RequestInit){
    if(!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base))throw Error('仅支持本机 ComfyUI，请到设置页填写本机地址。')
    const r=await fetch(base+path,{signal:AbortSignal.timeout(60000),...init})
    if(!r.ok)throw Error('ComfyUI 请求失败 '+r.status+' '+(await r.text()).slice(0,200))
    return r
  }
  async function upload(blob:Blob):Promise<Asset>{
    const bitmap=await createImageBitmap(blob)
    bitmap.close()
    const data=new FormData()
    const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png'
    data.append('image',blob,'turn-'+crypto.randomUUID()+'.'+ext)
    const a=await (await call('/upload/image',{method:'POST',body:data})).json()
    return {filename:a.name,subfolder:a.subfolder||'',type:'input'}
  }
  async function run(mode:Job['mode']|'check',shots?:number[],retry=false){
    setBusy(true);setNotice('正在核对本机模型…')
    let submitting=false
    try{
      const info=await (await call('/object_info')).json()
      const check=(graph:Graph)=>{
        const missing=new Set<string>()
        for(const node of Object.values(graph)){
          const t=node.class_type
          if(!info[t]){missing.add(t);continue}
          const field=models[t]
          if(!field)continue
          const entry=info[t].input.required[field]
          if(!(entry[1]?.options||entry[0])?.includes(node.inputs[field]))missing.add(String(node.inputs[field]))
        }
        return [...missing].join('、')
      }
      if(mode==='check'){
        setNotice(['五官保护 '+(supportsFeatures(info)?'就绪':'未安装'),'2511 '+(check(multi2511(horizontal,mp,pose,42))||'就绪'),'2509 '+(check(viewGraph)||'就绪'),'多视图视频 '+(check(videoGraph)||'就绪'),'单图直转 '+(check(turnGraph('',1,1))||'就绪')].join(' · '));return
      }
      let graph:Graph=structuredClone(mode==='views'?(shots?multi2511(shots,mp,pose,retry&&shots.length===1&&frames?.[shots[0]]?crypto.getRandomValues(new Uint32Array(1))[0]:42):viewGraph):mode==='video'?videoGraph:turnGraph('',1,1))
      const missing=check(graph)
      if(missing)throw Error('本机缺少 '+missing)
      let input:Asset
      if(retry && frames?.[9]){
        input=frames[9]
        graph['1'].inputs.image=annotated(input)
      }else if(mode==='video'){
        if(views?.length!==8)throw Error('请先完成八视图')
        input=views[0]
        slots.forEach((slot,i)=>{graph[slot].inputs.image=annotated(views[i])})
      }else{
        if(!source)throw Error('请先选图')
        const blob=file||await (await fetch(source)).blob()
        const img=await createImageBitmap(blob)
        const ratio=img.width/img.height;img.close()
        if(ratio<0.4||ratio>2.5)throw Error('请先裁成常规竖图或横图')
        input=await upload(blob)
        if(mode==='single')graph=turnGraph(annotated(input),ratio,crypto.getRandomValues(new Uint32Array(1))[0],area)
        else graph['1'].inputs.image=annotated(input)
      }
      if(mode==='single'&&protect&&supportsFeatures(info))protectFeatures(graph,'single')
      submitting=true
      const {prompt_id:id}=await (await call('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:graph})})).json()
      if(!id)throw Error('没有收到任务编号')
      save({...((retry||mode==='video')?{frames,views}:{}),job:{id,mode,source:input,shots}})
      setNotice('已提交本机队列')
    }catch(e){setNotice((submitting?'请先核对本机队列，避免重复提交。':'')+(e instanceof TypeError?'连接失败，请检查本机地址、跨域和浏览器本地网络权限。':String(e)))}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!job)return
    let active=true,timer=0
    const current=job
    async function poll(){
      try{
        const h=(await (await call('/history/'+encodeURIComponent(current.id))).json())[current.id]
        if(!active)return
        if(!h){setNotice('本机排队或生成中，请保持 ComfyUI 运行…');timer=window.setTimeout(poll,4000);return}
        const asset=(k:string):Asset=>h.outputs?.[k]?.images?.[0]
        if(current.shots){
          const next:Record<number,Asset>={...frames,9:current.source}
          let count=0
          for(const i of current.shots){
            const result=asset(outputId(i))
            if(result?.filename){next[i]=result;count++}
          }
          const ready=horizontal.every(i=>next[i])
          save({frames:next,views:ready?[next[9],...horizontal.map(i=>next[i])]:undefined})
          setNotice(count===current.shots.length?'已生成 '+count+' 张。请核对五官、姿势和方向。':'本次完成 '+count+' / '+current.shots.length+' 张。请检查本机日志，可单独补图。')
        }else if(current.mode==='views' && keys.every(k=>asset(k)?.filename)){
          save({views:[current.source,...order.map(asset)]});setNotice('八视图已就绪，请核对方向和姿势，再生成视频。')
        }else if(current.mode!=='views' && asset(current.mode==='video'?'92':'13')?.filename){
          save({original:current.source,frames,views,stills:current.mode==='single'?h.outputs[14]?.images:undefined,movie:asset(current.mode==='video'?'92':'13')});setNotice('已保存到本机 ComfyUI/output/turntable'+(current.mode==='single'?' · '+featureStatus(h.outputs?.[81]?.text?.[0]):''))
        }else{save({frames,views});setNotice('本机生成失败，请查看 ComfyUI 任务日志。')}
      }catch{if(active){setNotice('正在重新连接，仅查询原任务…');timer=window.setTimeout(poll,8000)}}
    }
    void poll()
    return()=>{active=false;clearTimeout(timer)}
  },[job,key])
  async function download(asset:Asset){
    try{const link=document.createElement('a');link.href=URL.createObjectURL(await (await call('/view?'+params(asset))).blob());link.download=asset.filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
    catch{setNotice('下载失败，请在本机 output/turntable 中查看文件。')}
  }
  return <>
    <h1 className="text-2xl font-bold">多视图与旋转视频</h1>
    <Section title="01 · 选择图片" desc="建议主体居中、手脚完整、背景干净。图片仅发送到当前电脑的 ComfyUI。" actions={<Button variant="outline" disabled={locked} onClick={()=>void run('check')}>检查本机模型</Button>}>
      <div className="grid content-start gap-4">
        <input type="file" className="w-full min-w-0 text-sm file:mr-2 file:rounded-xl file:bg-background file:p-3" aria-label="选择自转图片" accept="image/png,image/jpeg,image/webp" disabled={locked} onChange={e=>{const f=e.target.files?.[0];if(f){setSelected('');setFile(f);setNotice('')}}}/>
        <details className="rounded-lg border bg-background p-3">
          <summary className="cursor-pointer text-sm">从合成台选择图片（{history.length} 条记录）</summary>
          <div className="mt-3 grid max-h-72 grid-cols-3 gap-2 overflow-auto">
            {[...new Set([image,...history.map(h=>h.imageUrl)].filter((s):s is string=>!!s))].map((src,i)=>
              <button key={i} disabled={locked} aria-pressed={source===src} className="rounded border-2 border-transparent p-1 text-xs aria-pressed:border-primary" onClick={()=>{setFile(undefined);setSelected(src);setNotice('已切换原图。精修前请确认视频中的人物与原图一致。')}}>
                <img className="h-28 w-full object-contain" src={src} loading="lazy" alt={'合成记录 '+(i+1)}/>{src===image?'当前合成结果':'选择图片'}
              </button>)}
          </div>
          {!image&&!history.length&&<a className="text-sm underline" href="#/studio">暂无记录，前往合成台</a>}
        </details>
        <label className="text-sm"><input type="checkbox" checked={protect} disabled={locked} onChange={e=>setProtect(e.target.checked)}/> 原图五官保护 · 视线随头部转动</label>
        <p className="text-xs text-muted-foreground">本机安装保护节点时，单图视频和高清精修会按眼角对齐原图。大侧脸或检测不可靠时跳过，避免错贴。</p>
        <label>H3 单图自转 · 5 秒
          <select className="ml-2 rounded border bg-background p-2" value={area} onChange={e=>setArea(Number(e.target.value))} disabled={locked}>
            <option value={1038336}>高精度 · 约 104 万像素</option>
            <option value={221184}>快速预览 · 约 22 万像素</option>
            <option value={497664}>较高清晰度 · 约 50 万像素</option>
          </select>
        </label>
        <Button disabled={locked||!source} onClick={()=>void run('single')}>从原图直接生成 H3 自转视频</Button>
        <p className="text-xs text-muted-foreground">原图约束首尾帧，目标是匀速转一圈。另存 124 张压缩前 PNG。先检查是否完整转一圈、人物姿势是否固定。</p>
        <p className="text-xs text-muted-foreground break-all">{base} · <a href="#/settings" className="underline">连接设置</a> · 便携版通常使用 8188 端口</p>
      </div>
      <div className="grid place-items-center min-h-36 rounded-2xl bg-background text-sm">{source||views?.[0]?<img className="max-h-64 rounded-xl" alt="正面参考" src={source||view(views![0])}/>:'选择一张图片或从合成台带入结果'}</div>
    </Section>
    <div role="status" className="text-sm break-all">{notice}{job&&<Button variant="outline" onClick={()=>{save({frames,views});setNotice('已停止查询，本机任务可能仍在运行。')}}>停止查询</Button>}</div>
    <Section title="02 · 检查自转视频" desc="检查脸、手势、服饰、脚部和旋转范围。单图模式为 124 帧，24.8 fps，无声。" className="!grid-cols-1">
      {movie?<><video className="max-h-[65vh] w-full" controls loop muted playsInline src={view(movie)}/><Button onClick={()=>void download(movie)}>下载 MP4</Button></>:<p className="text-sm">生成完成后可在此播放和下载。</p>}
      {state.stills && state.stills.length>1 && <FrameExport key={movie?.filename} urls={state.stills.map(view)} />}
    </Section>
    <VideoReferences protect={protect} key={movie?.filename||'local'} source={source} stills={state.stills} movie={movie?view(movie):undefined} view={view} call={call} upload={upload} locked={busy||!!job} onBusy={setRefining}/>
    <details className="grid gap-3"><summary className="cursor-pointer py-3 font-medium">可选实验 · Qwen 多视图与 H3 多图视频</summary>
      <div className="grid gap-3 pb-4">
        <label className="border-t pt-3">可选 · Qwen Edit 2511 多视图
          <select className="ml-2 rounded border bg-background p-2" disabled={locked} value={mp} onChange={e=>setMp(Number(e.target.value))}>
            <option value={0.32}>快速预览 · 32 万</option>
            <option value={1}>标准 · 100 万</option>
            <option value={2}>高清试算 · 200 万</option>
          </select>
        </label>
        <input className="rounded border p-2 text-sm" aria-label="姿势补充" placeholder="可选，例如右拳在耳旁，左拳在胸前" value={pose} disabled={locked} onChange={e=>setPose(e.target.value)} />
        <Button disabled={locked||!source} variant="outline" onClick={()=>void run('views',[10,14])}>先看 45° 和 225°</Button>
        <Button variant="outline" disabled={locked||!source} onClick={()=>void run('views',horizontal)}>生成平视八视图</Button>
        <p className="text-xs text-muted-foreground">七个方向独立参考正面原图。先核对脸和四肢，再补齐角度。快速预览不用于判断最终清晰度。</p>
        <Button variant="ghost" disabled={locked||!source} onClick={()=>void run('views')}>旧版 2509 · 八视图</Button>
      </div>
    <Section title="检查视角" className="!grid-cols-1" desc="点击图片查看原尺寸。重绘使用当前像素和姿势设置，仅替换所选角度。H3 使用平视的八个方向。">
      {frames?<div className="grid gap-4">
        <div>
          <h3 className="mb-2 text-sm font-semibold">平视八视图</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({length:8},(_,col)=>{
              const i=9+col,a=frames[i]
              return <div className="rounded-lg bg-background p-1 text-center text-xs" key={i}>
                {a?<a target="_blank" rel="noreferrer" href={view(a)}><img src={view(a)} alt={shotLabel(i)} className="aspect-[2/3] w-full object-contain"/></a>:<div className="aspect-[2/3] bg-muted"/>}
                {col*45+'°'}
                {i===9?' 原图':<button className="block w-full py-2 underline disabled:opacity-40" disabled={locked} onClick={()=>void run('views',[i],true)}>{a?'重绘':'补图'}</button>}
              </div>
            })}
          </div>
        </div>
        {horizontal.some(i=>!frames[i])&&<Button variant="outline" disabled={locked} onClick={()=>void run('views',horizontal.filter(i=>!frames[i]),true)}>补齐八视图</Button>}
      </div>:<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({length:8},(_,i)=><div className="rounded-xl bg-background p-2 text-center text-sm" key={i}>
          {views?<a target="_blank" rel="noreferrer" href={view(views[i])}><img src={view(views[i])} alt={i*45+'°'} className="mx-auto aspect-[2/3] w-full object-contain"/></a>:<div className="h-12"/>}{i*45}°
        </div>)}
      </div>}
      <Button disabled={locked||views?.length!==8} onClick={()=>void run('video')}>用八视图生成 H3 旋转视频</Button>
    </Section>
    </details>
  </>
}


