import fs from 'node:fs';
import {build} from 'esbuild';
import meta from './model.json' with {type:'json'};
const read=name=>fs.readFileSync(name,'utf8');
const esc=str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const offline=process.argv.includes('--offline');
const copyright=String(meta.copyrightOwner||'原权利人');
let html=read('public/index.html').replaceAll('%%NAME%%',()=>esc(meta.name)).replaceAll('%%OWNER%%',()=>esc(copyright));
if(offline){
  const script=read('dist/lab.js').replace(/<\/script/gi,'<\\/script');
  html=html.replace('<link rel="stylesheet" href="./lab.css">',()=>'<style>'+read('public/lab.css')+'</style>')
      .replace('./mark.svg',()=>'data:image/svg+xml;base64,'+fs.readFileSync('public/mark.svg').toString('base64'))
      .replace('<script src="./lab.js" defer></script>','')
      .replace('</body>',()=>'<script>'+script+'\n</script></body>');
  if (/(src|href)="\.\//i.test(html))throw Error('离线文件仍有本地依赖');
  fs.mkdirSync('artifacts',{recursive:true});
  fs.writeFileSync('artifacts/viewer.html',html);
  console.log('artifacts/viewer.html');
}else{
  fs.mkdirSync('dist',{recursive:true});
  await build({entryPoints:['main.js'],outfile:'dist/lab.js',bundle:true,minify:true,format:'iife',target:'es2020',charset:'utf8',
    legalComments:'inline',footer:{js:'/*!\n'+read('public/three-license.txt')+'\n*/'}});
  for(const file of ['lab.css','mark.svg','three-license.txt'])fs.copyFileSync('public/'+file,'dist/'+file);
  fs.writeFileSync('dist/index.html',html);
  for(const m of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))if(!fs.existsSync('dist/'+m[1]))throw Error(m[1]);
  console.log('dist/index.html');
}
