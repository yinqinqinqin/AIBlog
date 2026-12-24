const angles = ['front view','front-right quarter view','right side view','back-right quarter view','back view','back-left quarter view','left side view','front-left quarter view']
export const shotLabel = (i:number) => (i-9)*45+'°'
export const horizontal = [10,11,12,13,14,15,16]
export const outputId = (i:number)=>String(100+i*10+5)
export function multi2511(shots:number[],mp:number,pose:string,seed:number) {
  const g:Record<string,{class_type:string;inputs:Record<string,unknown>}>={}
  const add=(id:number,class_type:string,inputs:Record<string,unknown>)=>{
    g[id]={class_type,inputs}
    return [String(id),0]
  }
  const image=add(1,'LoadImage',{image:'source.png'})
  const model=add(4,'UNETLoader',{unet_name:'qwen_image_edit_2511_fp8mixed.safetensors',weight_dtype:'default'})
  const orbit=add(5,'LoraLoaderModelOnly',{model,lora_name:'qwen-image-edit-2511-multiple-angles-lora.safetensors',strength_model:1})
  const flow=add(6,'ModelSamplingAuraFlow',{model:orbit,shift:3.1})
  const norm=add(7,'CFGNorm',{model:flow,strength:1})
  const clip=add(8,'CLIPLoader',{clip_name:'qwen_2.5_vl_7b_fp8_scaled.safetensors',type:'qwen_image',device:'default'})
  const vae=add(9,'VAELoader',{vae_name:'qwen_image_vae.safetensors'})
  const fast=add(10,'LoraLoaderModelOnly',{model:norm,lora_name:'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors',strength_model:1})
  const pixels=add(11,'ImageScaleToTotalPixels',{image,upscale_method:'lanczos',megapixels:mp,resolution_steps:16})
  const latent_image=add(12,'VAEEncode',{pixels,vae})
  function encode(id:number,prompt:string){
    const conditioning=add(id,'TextEncodeQwenImageEditPlus',{clip,vae,image1:pixels,prompt})
    return add(id+1,'FluxKontextMultiReferenceLatentMethod',{conditioning,reference_latents_method:'index_timestep_zero'})
  }
  const negative=encode(13,'')
  for(const i of shots){
    const k=100+i*10,col=i-9
    const prompt='<sks> '+angles[(8-col)%8]+' eye-level shot medium shot'+(pose.trim()?'. '+pose.trim():'')
    const positive=encode(k,prompt)
    const samples=add(k+2,'KSampler',{model:fast,positive,negative,latent_image,seed,steps:4,cfg:1,sampler_name:'euler',scheduler:'simple',denoise:1})
    const images=add(k+3,'VAEDecode',{samples,vae})
    add(k+5,'SaveImage',{images,filename_prefix:'turntable/2511/level/'+String(col*45).padStart(3,'0')})
  }
  return g
}

