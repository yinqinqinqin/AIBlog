export type Crop = {x:number;y:number;size:number}
export function refineGraph(frame:string,original:string,crop:Crop,mp:number,strength:number) {
  const graph:Record<string,{class_type:string;inputs:Record<string,unknown>}>={}
  function node(id:number,class_type:string,inputs:Record<string,unknown>){
    graph[id]={class_type,inputs}
    return [String(id),0]
  }
  const image=node(1,'LoadImage',{image:frame})
  const source=node(2,'LoadImage',{image:original})
  const face=node(3,'ImageCrop',{image:source,x:crop.x,y:crop.y,width:crop.size,height:crop.size})
  const base=node(4,'UNETLoader',{unet_name:'qwen_image_edit_2511_fp8mixed.safetensors',weight_dtype:'default'})
  const flow=node(5,'ModelSamplingAuraFlow',{model:base,shift:3.1})
  const norm=node(6,'CFGNorm',{model:flow,strength:1})
  const model=node(7,'LoraLoaderModelOnly',{model:norm,lora_name:'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors',strength_model:1})
  const clip=node(8,'CLIPLoader',{clip_name:'qwen_2.5_vl_7b_fp8_scaled.safetensors',type:'qwen_image',device:'default'})
  const vae=node(9,'VAELoader',{vae_name:'qwen_image_vae.safetensors'})
  const pixels=node(10,'ImageScaleToTotalPixels',{image,upscale_method:'lanczos',megapixels:mp,resolution_steps:16})
  const latent_image=node(11,'VAEEncode',{pixels,vae})
  const prompt='精修图一的清晰度，严格锁定图一的视角、人物轮廓、全身姿势、手指、背景、服装和构图。图二是同一人的面部特写，图三是原照，只参考五官身份、发型、衣服纹理。以图二的眼裂、瞳孔相对眼角的位置、鼻形和唇形为准。视线随头部旋转，禁止看向镜头，禁止斜视或移动瞳孔，不补画遮挡的眼睛。保留图一的头部朝向和表情，背面不出现脸，保留所有遮挡。自然皮肤、发丝和织物细节，清晰写实，禁止改变动作，禁止拼图。'
  const conditioning=node(12,'TextEncodeQwenImageEditPlus',{clip,vae,image1:image,image2:face,image3:source,prompt})
  const positive=node(13,'FluxKontextMultiReferenceLatentMethod',{conditioning,reference_latents_method:'index_timestep_zero'})
  const negative=node(14,'ConditioningZeroOut',{conditioning:positive})
  const samples=node(15,'KSampler',{model,positive,negative,latent_image,seed:135286,steps:4,cfg:1,sampler_name:'euler',scheduler:'simple',denoise:strength})
  const images=node(16,'VAEDecode',{samples,vae})
  node(17,'SaveImage',{images,filename_prefix:'turntable/refined/view'})
  return graph
}
