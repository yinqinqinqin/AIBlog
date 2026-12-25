import { readVoiceKey, storeVoiceKey, voiceConnection } from '../../tools/ai-pose/voice/config'
import { Blob as NodeBlob } from 'node:buffer'
import { filterVoices, previewScripts, quickVoiceIds, voiceById } from '../../tools/ai-pose/src/lib/voiceCatalog'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateDubbing, readDubbingAudio, readDubbingHistory, saveDubbingTake, voices, type DubbingTake } from '../../tools/ai-pose/src/lib/dubbing'

const storage=vi.hoisted(()=>new Map<string,unknown>())
vi.mock('../../tools/ai-pose/src/lib/idbStorage',()=>({
  idbRead:async(key:string)=>storage.get(key),
  idbUpdate:async(key:string,fn:(old:unknown)=>unknown)=>{const value=fn(storage.get(key));storage.set(key,value);return value},
}))
beforeEach(()=>{vi.stubGlobal('Blob',NodeBlob);storage.clear()})
afterEach(()=>vi.unstubAllGlobals())
const response=()=>new Response('{"code":0,"data":"AQI="}\n{"code":0,"data":"Aw=="}\n{"code":20000000}\n')
describe('独立配音台配置',()=>{
  it('沿用同标签页旧的内置方舟密钥，修改和清除不影响角色合成',()=>{
    const legacy=JSON.stringify({providers:{doubao:{baseUrl:'https://ark.cn-beijing.volces.com/api/plan/v3',apiKey:'same-plan'}}})
    const stored=new Map([['pose_atlas_api_config_v3',legacy]])
    const session={getItem:(key:string)=>stored.get(key)??null,setItem:(key:string,value:string)=>{stored.set(key,value)}}
    expect(readVoiceKey(session)).toBe('same-plan')
    expect(storeVoiceKey(session,'Bearer bad-value')).toBe(false)
    expect(storeVoiceKey(session,'voice-only')).toBe(true)
    expect(readVoiceKey(session)).toBe('voice-only')
    expect(storeVoiceKey(session,'')).toBe(true)
    expect(readVoiceKey(session)).toBe('')
    expect(stored.get('pose_atlas_api_config_v3')).toBe(legacy)
  })
  it('不读取自定义生图转发的旧密钥，配音目的地保持固定',()=>{
    const old={getItem:(key:string)=>key==='pose_atlas_api_config_v3'?JSON.stringify({providers:{doubao:{baseUrl:'https://example.com',apiKey:'image-only'}}}):null}
    expect(readVoiceKey(old)).toBe('')
    expect(voiceConnection({protocol:'http:',hostname:'127.0.0.1',port:'4173'})).toEqual({sameOrigin:true,url:'/api/voice/tts'})
    expect(voiceConnection({protocol:'https:',hostname:'oss.an-hao.top',port:''})).toEqual({sameOrigin:false,url:'http://127.0.0.1:8787/api/voice/tts'})
  })
})
describe('Agent Plan AI 配音',()=>{
  it('把多行音频片段按顺序合并成 MP3',async()=>{
    const audio=await readDubbingAudio(response())
    expect(audio.type).toBe('audio/mpeg')
    expect([...new Uint8Array(await audio.arrayBuffer())]).toEqual([1,2,3])
  })
  it('拒绝未完成的流和中途错误，不把部分音频当成成功',async()=>{
    await expect(readDubbingAudio(new Response('{"code":0,"data":"AQI="}'))).rejects.toThrow('完整音频')
    await expect(readDubbingAudio(new Response('{"code":30000001}\n'))).rejects.toThrow('套餐权限')
    await expect(readDubbingAudio(new Response('',{status:403}))).rejects.toThrow('未授权')
  })
  it('保留 45000030 流式响应的安全详情，不把业务错误当成功',async()=>{
    const error=new Response('data: {"code":45000030,"message":"[resource_id=seed-tts-2.0] requested resource not granted"}\n',{headers:{'x-tt-logid':'trace-stream-123'}})
    await expect(readDubbingAudio(error)).rejects.toThrow(/资源授权（45000030）[\s\S]+seed-tts-2\.0[\s\S]+trace-stream-123/u)
  })
  it('读取 HTTP 403 内的业务码和原因，隐藏被回显的密钥',async()=>{
    const key='test-secret-123'
    const error=new Response(JSON.stringify({code:403,backend_code:45000030,message:`[resource_id=] requested resource not granted for ${key}`}),{status:403,headers:{'x-tt-logid':'trace-http-456'}})
    const failure=await readDubbingAudio(error,key).catch(e=>e as Error)
    expect(failure).toBeInstanceOf(Error)
    if(!(failure instanceof Error))throw Error('应拒绝返回音频')
    expect(failure.message).toContain('未收到可识别的语音模型资源（45000030）')
    expect(failure.message).toContain('trace-http-456')
    expect(failure.message).toContain('[已隐藏]')
    expect(failure.message).not.toContain(key)
  })
  it('没有具体原因时，不把 45000030 断定为音色或额度问题',async()=>{
    await expect(readDubbingAudio(new Response('{"code":45000030}\n'))).rejects.toThrow('火山拒绝了语音请求（45000030）')
  })
  it('把密钥放在请求头，正文只带音色、文本和音频参数',async()=>{
    const request=vi.fn(async(_url:string,_init:RequestInit)=>response())
    vi.stubGlobal('fetch',request)
    const speaker=voices[0].id
    await generateDubbing({url:'/api/voice/tts',key:'test-key',text:'测试声线',speaker,rate:20})
    expect(request).toHaveBeenCalledOnce()
    const [url,init]=request.mock.calls[0]
    expect(url).toBe('/api/voice/tts')
    expect(init).toMatchObject({headers:{'X-Api-Key':'test-key'},credentials:'omit',redirect:'error'})
    expect(JSON.parse(init.body as string)).toEqual({req_params:{text:'测试声线',speaker,audio_params:{format:'mp3',sample_rate:24000,speech_rate:20}}})
  })
  it('目录音色去重，每种语种都有示例，常用音色无变更',()=>{
    expect(voices).toHaveLength(104)
    expect(voiceById.size).toBe(voices.length)
    expect(new Set(voices.map(v=>v.name)).size).toBe(voices.length)
    expect(quickVoiceIds.every(id=>voiceById.has(id))).toBe(true)
    expect(voices.every(v=>/^[a-z]+_(male|female)_[\w-]+_uranus_bigtts$/u.test(v.id)&&previewScripts[v.language].length>0)).toBe(true)
    expect(filterVoices('ａｌｌｉｓｏｎ','foreign','美式英语','女声').map(v=>v.name)).toEqual(['Allison'])
    expect(filterVoices('', 'character', '日语')).toEqual([])
  })
  it('用外语例句试听时把语种和语气作为独立参数，不把提示词拼入正文',async()=>{
    const request=vi.fn(async(_url:string,_init:RequestInit)=>response())
    vi.stubGlobal('fetch',request)
    const speaker='ja_female_bv024_uranus_bigtts'
    await generateDubbing({url:'/api/voice/tts',key:'test-key',text:previewScripts.日语,speaker,rate:0,tone:'  放轻声音，略作停顿。 '})
    const {req_params}=JSON.parse(request.mock.calls[0][1].body as string)
    expect(req_params.text).toBe(previewScripts.日语)
    expect(JSON.parse(req_params.additions)).toEqual({explicit_language:'ja',context_texts:['放轻声音，略作停顿。']})
    await expect(generateDubbing({url:'/api/voice/tts',key:'test-key',text:previewScripts.日语,speaker:'ja_male_yusuke_uranus_bigtts',rate:0,tone:'温柔'})).rejects.toThrow('不支持语气指令')
    expect(request).toHaveBeenCalledOnce()
  })
  it('空文本和缺少 Key 时不会发送请求',async()=>{
    const request=vi.fn();vi.stubGlobal('fetch',request)
    const base={url:'/api/voice/tts',speaker:voices[0].id,rate:0,key:'test-key',text:'测试'}
    await expect(generateDubbing({...base,text:' '})).rejects.toThrow('文案')
    await expect(generateDubbing({...base,key:''})).rejects.toThrow('API Key')
    expect(request).not.toHaveBeenCalled()
  })
  it('保存可恢复的音频，只保留最近 12 条',async()=>{
    const audio=await readDubbingAudio(response())
    for(let i=0;i<14;i++){
      const take:DubbingTake={id:String(i),text:'文本',voice:voices[0].id,rate:0,createdAt:i,audio}
      await saveDubbingTake(take)
    }
    const saved=await readDubbingHistory()
    expect(saved).toHaveLength(12);expect(saved[0].id).toBe('13');expect(saved[11].id).toBe('2');expect(saved[0].audio).toBe(audio)
  })
  it('保留旧服务的已生成音频及音色名称，无需重新连接', async () => {
    const audio = await readDubbingAudio(response())
    const prior = { id: 'prior-voice', text: '旧配音', voice: 'custom-voice', voiceName: '原音色', provider: 'elevenlabs', rate: 0, createdAt: 1, audio }
    await saveDubbingTake(prior)
    await saveDubbingTake({ id: 'new-voice', text: '新配音', voice: voices[0].id, rate: 0, createdAt: 2, audio })
    const [current, previous] = await readDubbingHistory()
    expect(current.id).toBe('new-voice')
    expect(previous).toMatchObject({ id: prior.id, voiceName: prior.voiceName, audio })
  })
})
