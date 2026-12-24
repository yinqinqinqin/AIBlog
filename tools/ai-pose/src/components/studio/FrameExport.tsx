import { useState } from 'react'
import { Button } from '@/components/ui/button'

interface Directory {
  getDirectoryHandle(name:string, options:{create:boolean}):Promise<Directory>
  getFileHandle(name:string, options:{create:boolean}):Promise<FileSystemFileHandle>
}
type Picker = () => Promise<Directory>

export function FrameExport({urls}:{urls:string[]}) {
  const [count,setCount]=useState(27)
  const [first,setFirst]=useState(1)
  const [last,setLast]=useState(urls.length)
  const [skip,setSkip]=useState<number[]>([])
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const n=Math.min(count,last-first+1)
  // Exclude the end of the cycle when sampling so the first pose isn't duplicated.
  const indices=Array.from({length:n},(_,i)=>first-1+Math.floor(i*(last-first+1)/n))
  const selected=indices.filter(i=>!skip.includes(i))
  async function write(){
    setBusy(true)
    try {
      const w=window as Window & {showDirectoryPicker?:Picker}
      if(!w.showDirectoryPicker)throw Error('请使用桌面版 Edge 或 Chrome，或直接打开 ComfyUI 的输出目录。')
      const root=await w.showDirectoryPicker()
      const name='H3-'+Date.now()
      const dir=await root.getDirectoryHandle(name,{create:true})
      for(const [k,i] of selected.entries()){
        setMessage('正在导出 '+(k+1)+' / '+selected.length)
        const res=await fetch(urls[i])
        if(!res.ok)throw Error('第 '+(i+1)+' 帧读取失败，请检查本机文件。')
        const file=await dir.getFileHandle('frame_'+String(i+1).padStart(4,'0')+'.png',{create:true})
        const stream=await file.createWritable()
        await stream.write(await res.blob())
        await stream.close()
      }
      setMessage('已保存 '+selected.length+' 张 PNG 到 '+name)
    }catch(e){setMessage(e instanceof Error && e.name==='AbortError'?'已取消导出':String(e))}
    finally{setBusy(false)}
  }
  return <fieldset disabled={busy} className="grid gap-3 text-sm">
    <legend className="mb-2 font-medium">03 · 选择高斯训练候选帧</legend>
    <p className="text-muted-foreground">从压缩前的 PNG 按时间等距抽样。先剔除首尾停顿，再点击排除重复或变形帧。时间间隔不代表真实角度。</p>
    <div className="flex flex-wrap gap-4">
      <label>数量 <select className="rounded border bg-background p-1" value={count} onChange={e=>setCount(Number(e.target.value))}>{[27,36,54,72,urls.length].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>起始 {first} <input type="range" min={1} max={last-1} value={first} onChange={e=>setFirst(+e.target.value)}/></label>
      <label>结束 {last} <input type="range" min={first+1} max={urls.length} value={last} onChange={e=>setLast(+e.target.value)}/></label>
    </div>
    <div className="grid grid-cols-4 gap-2 md:grid-cols-9">
      {indices.map(i=><button type="button" key={i} aria-pressed={!skip.includes(i)} onClick={()=>setSkip(skip.includes(i)?skip.filter(x=>x!==i):[...skip,i])} className="rounded border p-1 text-xs aria-pressed:border-primary">
        <img className={skip.includes(i)?'opacity-25':''} loading="lazy" src={urls[i]} alt={'帧 '+(i+1)}/>{skip.includes(i)?'排除 ':''}{i+1}
      </button>)}
    </div>
    <Button disabled={!selected.length} onClick={()=>void write()}>保存 {selected.length} 张原始 PNG 到文件夹</Button>
    <p role="status">{message}</p>
  </fieldset>
}
