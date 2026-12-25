import { idbRead, idbUpdate } from './idbStorage'
import { voiceById, voiceLanguageCodes } from './voiceCatalog'
export { voices } from './voiceCatalog'
export const maxToneLength = 240
export const maxScriptLength=2000
const historyKey='ai-voice-dubbing:v1'
export type DubbingTake={id:string;text:string;voice:string;rate:number;createdAt:number;audio:Blob;provider?:'elevenlabs';voiceName?:string}
export const readDubbingHistory=async()=>await idbRead<DubbingTake[]>(historyKey)??[]
export const saveDubbingTake=(take:DubbingTake)=>idbUpdate<DubbingTake[]>(historyKey,old=>[take,...(old??[]).filter(x=>x.id!==take.id)].slice(0,12))

type VoiceReply={code?:number;backend_code?:number;message?:string;data?:string;error?:{code?:number;message?:string}}

function voiceFailure(reply:VoiceReply,response:Response,key:string){
  const status=response.status
  const code=reply.backend_code??reply.code??reply.error?.code
  const tag=typeof code==='number'?`（${code}）`:!response.ok?`（HTTP ${status}）`:''
  const raw=reply.message??reply.error?.message
  const message=typeof raw==='string'?raw:''
  const hideKey=(value:string)=>key?value.split(key).join('[已隐藏]'):value
  const detail=hideKey(message).replace(/\b(?:Bearer|X-Api-Key)\s*(?:[:=;]\s*|\s+)[^\s,;]+/giu,'[凭证已隐藏]').replace(/[\r\n\t]+/gu,' ').trim().slice(0,300)
  const logId=response.headers.get('x-tt-logid')??''
  const fail=(hint:string)=>Error([hint,detail?`接口返回：${detail}`:'',/^[\w-]{1,128}$/u.test(logId)?`请求日志号：${hideKey(logId)}`:''].filter(Boolean).join('\n'))
  if(/requested resource not granted/iu.test(message)){
    return fail(/\[resource_id=\s*\]/iu.test(message)
      ? `火山未收到可识别的语音模型资源${tag}。`
      : `火山拒绝了语音模型的资源授权${tag}。请核对 Agent Plan 专属密钥和语音合成 2.0 权限。`)
  }
  if(/speaker permission denied|speaker.*(?:not granted|not authorized)/iu.test(message))return fail(`当前音色未获授权${tag}，请换一个音色试用。`)
  if(status===429 || /quota exceeded|rate limit/iu.test(message))return fail(`方舟请求限流或额度不足${tag}，请查看用量后再试。`)
  if(code===45000030)return fail(`火山拒绝了语音请求${tag}。请先核对「我的订阅 → 使用配置」中的 Agent Plan 专属密钥。`)
  if(status===401||status===403)return fail(`方舟未授权${tag}，请检查 Agent Plan 专属密钥和语音权限。`)
  return fail(`语音合成失败${tag}。请核对套餐权限、音色和用量。`)
}

function parseChunk(line:string, chunks:Uint8Array<ArrayBuffer>[], response:Response, key:string){
  const clean=line.trim().replace(/^data:\s*/u,'')
  if(!clean||/^(?:event:|id:|:)/u.test(clean))return false
  let value:VoiceReply
  try {value=JSON.parse(clean);if(!value||typeof value!=='object')throw Error()} catch {throw Error('语音接口返回了无法识别的数据。')}
  if((value.code!==0 && value.code!==20000000) || (value.backend_code && value.backend_code!==20000000))throw voiceFailure(value,response,key)
  if(typeof value.data==='string'&&value.data){
    const bytes=atob(value.data), block=new Uint8Array(bytes.length)
    for(let i=0;i<bytes.length;i++)block[i]=bytes.charCodeAt(i)
    chunks.push(block)
  }
  return value.code===20000000
}

async function readErrorReply(response:Response):Promise<VoiceReply>{
  const reader=response.body?.getReader()
  if(!reader)return {}
  const decoder=new TextDecoder()
  let text='',size=0
  try{
    while(true){
      const part=await reader.read()
      if(part.done){text+=decoder.decode();break}
      size+=part.value.byteLength
      if(size>8192)return {}
      text+=decoder.decode(part.value,{stream:true})
    }
    let value:unknown
    try{value=JSON.parse(text)}catch{
      const line=text.split('\n').find(line=>/^data:\s*\{/u.test(line.trim()))
      if(!line)return {}
      value=JSON.parse(line.trim().replace(/^data:\s*/u,''))
    }
    return value && typeof value==='object' ? value as VoiceReply : {}
  }catch{return {}}
  finally{await reader.cancel().catch(()=>undefined)}
}

export async function readDubbingAudio(response:Response,key=''){
  if(!response.ok){
    throw voiceFailure(await readErrorReply(response),response,key)
  }
  if(!response.body)throw Error('语音接口未返回内容。')
  const reader=response.body.getReader(), decoder=new TextDecoder(), chunks:Uint8Array<ArrayBuffer>[]=[]
  let pending='',rawSize=0,done=false
  try{
    while(!done){
      const next=await reader.read()
      if(next.done){pending+=decoder.decode();if(pending.trim())done=parseChunk(pending,chunks,response,key);break}
      rawSize+=next.value.byteLength
      if(rawSize>20*1024*1024)throw Error('音频结果过大，请把文案分段生成。')
      pending+=decoder.decode(next.value,{stream:true})
      const lines=pending.split('\n');pending=lines.pop()??''
      for(const line of lines){if(parseChunk(line,chunks,response,key)){done=true;break}}
    }
  } finally {await reader.cancel().catch(()=>undefined)}
  if(!done||!chunks.length)throw Error('没有收到完整音频，请检查方舟用量后再重试。')
  return new Blob(chunks,{type:'audio/mpeg'})
}

export async function generateDubbing({url,key,text,speaker,rate,tone='',signal}:{url:string;key:string;text:string;speaker:string;rate:number;tone?:string;signal?:AbortSignal}){
  const script=text.trim(), guidance=tone.trim()
  if(!script||[...script].length>maxScriptLength)throw Error(`请输入 1–${maxScriptLength} 字的文案。`)
  if(!key.trim()||/\s/u.test(key.trim()))throw Error('请先配置完整的 Agent Plan 专属 API Key。')
  const voice=voiceById.get(speaker)
  if(!voice||!Number.isInteger(rate)||rate< -50||rate>100)throw Error('请选择有效的音色和语速。')
  if([...guidance].length>maxToneLength)throw Error(`语气提示词最多 ${maxToneLength} 字。`)
  if(guidance&&!voice.supportsPrompt)throw Error('此音色不支持语气指令，请更换音色或清空语气提示词。')
  const additions={...(voice.language==='中文'?{}:{explicit_language:voiceLanguageCodes[voice.language]}),...(guidance?{context_texts:[guidance]}:{})}
  const apiKey=key.trim()
  return readDubbingAudio(await fetch(url,{
    method:'POST',credentials:'omit',redirect:'error',signal,
    headers:{'Content-Type':'application/json','X-Api-Key':apiKey},
    body:JSON.stringify({req_params:{text:script,speaker,audio_params:{format:'mp3',sample_rate:24000,speech_rate:rate},...(Object.keys(additions).length?{additions:JSON.stringify(additions)}:{})}}),
  }),apiKey)
}
