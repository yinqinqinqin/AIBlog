type Graph = Record<string,{class_type:string;inputs:Record<string,unknown>}>
const model='mediapipe_face_fp32.safetensors'

export function supportsFeatures(info:Record<string,any>){
  const names=info.LoadMediaPipeFaceLandmarker?.input?.required?.model_name
  return !!info.AnHaoReferenceFeatures && !!(names?.[1]?.options??names?.[0])?.includes(model)
}

export function protectFeatures(graph:Graph,kind:'single'|'refine',crop={x:0,y:0,size:0}){
  const single=kind==='single'
  graph['80']={class_type:'LoadMediaPipeFaceLandmarker',inputs:{model_name:model}}
  graph['81']={class_type:'AnHaoReferenceFeatures',inputs:{
    detector:['80',0],source:[single?'1':'2',0],frames:[single?'11':'1',0],edited:[single?'11':'16',0],...crop,
  }}
  for(const id of single?['12','14']:['17'])graph[id].inputs.images=['81',0]
}

export function featureStatus(value?:string){
  if(value==='no_reference')return '原图人脸未识别，请检查取景框'
  if(value==='0')return '未找到可靠正面特征，已跳过对齐'
  return value?'已对齐 '+value+' 帧':'未启用五官保护'
}
