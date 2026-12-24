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

export function turnGraph(image: string, ratio: number, seed: number) {
  const size = (n: number) => Math.max(192, Math.min(768, Math.round(n / 32) * 32))
  const node = (class_type: string, inputs: Record<string,unknown>) => ({ class_type, inputs })
  return {
    1: node('LoadImage', {image}),
    2: node('UNETLoader', {unet_name: weights.UNETLoader[1], weight_dtype: 'default'}),
    3: node('CLIPLoader', {clip_name: weights.CLIPLoader[1], type: 'minimax', device: 'default'}),
    4: node('VAELoader', {vae_name: weights.VAELoader[1]}),
    5: node('MiniMaxH3ImageToVideo', {
      clip: ['3',0], vae: ['4',0], first_frame: ['1',0], last_frame: ['1',0],
      width: size(Math.sqrt(221184 * ratio)), height: size(Math.sqrt(221184 / ratio)), length: 124,
      prompt: 'One uninterrupted full-length turntable shot with a locked stationary camera. The person rotates smoothly in place as one rigid sculpture around the vertical axis through the feet. Face turns toward screen right at one quarter, back facing camera halfway, profile looking screen left at three quarters, then returns to the exact starting pose. Exactly one full 360 degree revolution at constant speed. Keep limbs, hands, hair, expression and clothing frozen. Identical framing throughout. Seamless static background, constant soft light. Silent.'
    }),
    6: node('BasicGuider', {model:['2',0], conditioning:['5',0]}),
    7: node('KSamplerSelect', {sampler_name:'res_multistep'}),
    8: node('BasicScheduler', {model:['2',0], scheduler:'simple', steps:20, denoise:1}),
    9: node('RandomNoise', {noise_seed:seed}),
    10: node('SamplerCustomAdvanced', {noise:['9',0], guider:['6',0], sampler:['7',0], sigmas:['8',0], latent_image:['5',1]}),
    11: node('VAEDecode', {samples:['10',0], vae:['4',0]}),
    12: node('CreateVideo', {images:['11',0], fps:24}),
    13: node('SaveVideo', {video:['12',0], filename_prefix:'turntable/H3', format:'mp4', codec:'h264'}),
  }
}

type Graph = Record<string,{class_type:string;inputs:Record<string,unknown>}>
type Asset = {filename:string;subfolder:string;type:'input'|'output'}
type Job = {id:string;mode:'views'|'video'|'single';source:Asset}
type Session = {job?:Job;views?:Asset[];movie?:Asset}
const keys=['116','216','316','416','516','616','16']
const order=['316','116','416','16','516','216','616']
const slots=['164','184','157','185','159','186','167','187']
const models:Record<string,string>={UNETLoader:'unet_name',CLIPLoader:'clip_name',VAELoader:'vae_name',LoraLoaderModelOnly:'lora_name'}
const annotated=(a:Asset)=>(a.subfolder?a.subfolder+'/':'')+a.filename+(a.type==='output'?' [output]':'')
const read=(key:string):Session=>{try{return JSON.parse(sessionStorage.getItem(key)||'{}')}catch{return {}}}

export function H3Turntable({image,address}: {image?:string;address:string}) {
  const base=address.trim().replace(/\/+$/,'') || 'http://127.0.0.1:8188'
  const key='turntable-2:'+base
  const [state,setState]=useState<Session>(()=>read(key))
  const [file,setFile]=useState<File>()
  const [url,setUrl]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const {job,views,movie}=state
  const locked=busy||!!job
  const params=({filename,subfolder,type}:Asset)=>new URLSearchParams({filename,subfolder,type})
  const view=(a:Asset)=>base+'/view?'+params(a)
  const source=url||image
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
  async function run(mode:Job['mode']|'check'){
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
        setNotice(['多视图 '+(check(viewGraph)||'就绪'),'多视图视频 '+(check(videoGraph)||'就绪'),'单图直转 '+(check(turnGraph('',1,1))||'就绪')].join(' · '));return
      }
      let graph:Graph=structuredClone(mode==='views'?viewGraph:mode==='video'?videoGraph:turnGraph('',1,1))
      const missing=check(graph)
      if(missing)throw Error('本机缺少 '+missing)
      let input:Asset
      if(mode==='video'){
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
        if(mode==='single')graph=turnGraph(annotated(input),ratio,crypto.getRandomValues(new Uint32Array(1))[0])
        else graph['1'].inputs.image=annotated(input)
      }
      submitting=true
      const {prompt_id:id}=await (await call('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:graph})})).json()
      if(!id)throw Error('没有收到任务编号')
      save({views:mode==='video'?views:undefined,job:{id,mode,source:input}})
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
        if(current.mode==='views' && keys.every(k=>asset(k)?.filename)){
          save({views:[current.source,...order.map(asset)]});setNotice('八视图已就绪，请核对方向和姿势，再生成视频。')
        }else if(current.mode!=='views' && asset(current.mode==='video'?'92':'13')?.filename){
          save({views,movie:asset(current.mode==='video'?'92':'13')});setNotice('已保存到本机 ComfyUI/output/turntable')
        }else{save({views});setNotice('本机生成失败，请查看 ComfyUI 任务日志。')}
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
        <input type="file" className="w-full min-w-0 text-sm file:mr-2 file:rounded-xl file:bg-background file:p-3" aria-label="选择自转图片" accept="image/png,image/jpeg,image/webp" disabled={locked} onChange={e=>{const f=e.target.files?.[0];if(f){setFile(f);save({});setNotice('')}}}/>
        <Button disabled={locked||!source} onClick={()=>void run('views')}>生成八视图</Button>
        <Button variant="outline" disabled={locked||!source} onClick={()=>void run('single')}>跳过多视图 · 普通 H3 单图自转</Button>
        <p className="text-xs text-muted-foreground break-all">{base} · <a href="#/settings" className="underline">连接设置</a> · 便携版通常使用 8188 端口</p>
      </div>
      <div className="grid place-items-center min-h-36 rounded-2xl bg-background text-sm">{source||views?.[0]?<img className="max-h-64 rounded-xl" alt="正面参考" src={source||view(views![0])}/>:'选择一张图片或从合成台带入结果'}</div>
    </Section>
    <div role="status" className="text-sm break-all">{notice}{job&&<Button variant="outline" onClick={()=>{save({views});setNotice('已停止查询，本机任务可能仍在运行。')}}>停止查询</Button>}</div>
    <Section title="02 · 检查视角" className="!grid-cols-1" desc="原图与七张推测视图。角度为目标值，点击放大核对。">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({length:8},(_,i)=><div className="rounded-xl bg-background p-2 text-center text-sm" key={i}>
          {views?<a target="_blank" rel="noreferrer" href={view(views[i])}><img src={view(views[i])} alt={i*45+'°'} className="mx-auto aspect-[2/3] w-full object-contain"/></a>:<div className="h-12"/>}{i*45}°
        </div>)}
      </div>
      <Button disabled={locked||views?.length!==8} onClick={()=>void run('video')}>用八视图生成 H3 旋转视频</Button>
    </Section>
    <Section title="03 · 旋转视频" desc="约 5 秒 · 24 fps · 无声" className="!grid-cols-1">
      {movie?<><video className="max-h-[65vh] w-full" controls loop muted playsInline src={view(movie)}/><Button onClick={()=>void download(movie)}>下载 MP4</Button></>:<p className="text-sm">生成完成后可在此播放和下载。</p>}
    </Section>
  </>
}
