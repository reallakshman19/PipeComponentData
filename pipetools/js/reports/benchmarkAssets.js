// Same-site assets resolved relative to the deployed ES module, including nested hosting paths.
export const validationRoot=new URL('../../data/validation/',import.meta.url);
export function validationAsset(name,base=validationRoot){
 if(typeof name!=='string'||!name||!name.split('/').every(p=>/^[a-zA-Z0-9_.-]+$/.test(p)&&p!=='.'&&p!=='..'))throw Error('Invalid benchmark asset path');
 const url=new URL(name,base);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw Error('Asset outside validation library');return url.href;
}
