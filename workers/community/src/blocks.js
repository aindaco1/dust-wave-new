import { parseFragment } from 'parse5';
import MarkdownIt from 'markdown-it';

export const markdown=new MarkdownIt({html:true});
const tags=new Set(('div section nav article figure figcaption h1 h2 h3 h4 h5 h6 blockquote p br hr a b i u em strong s small sup sub span mark time ul ol li pre code dl dt dd table thead tbody tr th td img audio button svg path rect iframe').split(' '));
const attrs=new Set(('class id title lang dir datetime href target rel download src alt loading decoding width height preload controls type aria-label aria-live aria-hidden viewBox d fill x y rx ry frameborder allow allowfullscreen data-audio-id data-audio-src data-peaks-src data-state data-audio-speed').split(' '));
const safeStyle=/^(?:display:\s*none;?|(?:--digest-columns(?:-compact)?:\s*[.\d]+fr\s+[.\d]+fr;\s*)+)$/;
const embed=/^https:\/\/(?:www\.youtube-nocookie\.com\/embed\/[\w-]+|player\.vimeo\.com\/video\/\d+)(?:\?[^\\\s]*)?$/;
function require(ok,reason='Use ordinary Markdown and safe HTML. Scripts, templates and active content are disabled.'){
  if(!ok)throw Object.assign(new Error(reason),{status:422});
}

function inspect(node,assets,depth=0){
  require(depth<80);
  if(node.tagName){
    require(tags.has(node.tagName),'Unsupported HTML tag — '+node.tagName);
    const attrsByName=Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
    if(node.tagName==='iframe')require(embed.test(attrsByName.src),'Use a privacy-enhanced YouTube or Vimeo embed.');
    if(node.tagName==='button')require(attrsByName.type==='button');
    for(const {name,value,namespace} of node.attrs){
      require(!namespace&&(attrs.has(name)||(name==='style'&&safeStyle.test(value.trim()))),'Unsupported HTML attribute — '+name);
      if(['src','href','data-audio-src','data-peaks-src'].includes(name)){
        require(!/[\x00-\x20\\]/.test(value)&&/^(?:https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(value));
        if(name!=='href'&&value.startsWith('/')){
          require(/^\/(?:img|peaks)\/[\w./-]+$/.test(value)&&!value.includes('..'));
          assets.add(value);
        }
      }
      if(name==='fill')require(/^(?:none|currentColor|#[a-f\d]{3,8})$/i.test(value));
    }
  }
  for(const child of node.childNodes||[])inspect(child,assets,depth+1);
}

export function checkProse(value){
  require(typeof value==='string' && value.length<=24000 &&
    !/[<>\x00]|\{[%{#]|!\[|(?:javascript|vbscript|data)\s*:|^\s*---/im.test(value),'Use ordinary text and safe links.');
}

export function checkBlock(text,assets=new Set()){
  require(typeof text==='string'&&text.trim()&&text.length<=180000&&!/\0|\{[{%#]|(?:javascript|vbscript|data)\s*:|<\s*\/?\s*(?:script|style|head|html|body|base|meta|link|form|object|embed|template)\b/i.test(text));
  const html=markdown.render(text);
  inspect(parseFragment(text),assets);
  inspect(parseFragment(html),assets);
  return html;
}
