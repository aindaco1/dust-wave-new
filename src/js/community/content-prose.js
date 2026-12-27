// The shared editor sees one block at a time, on the admin URL. Resolve
// document references and relative paths against the public page for display.
export function editorProse(source,{references={},url},isSafeHref){
  const originals=new Map();
  const links=/(?<![!\\])\[([^\]\n]+)\](?:\(([^)\n]*)\)|\[([^\]\n]*)\]|(?![\[(]))/g;
  const value=source.replace(links,(match,label,inline,id)=>{
    const key=(id||label).trim().replace(/\s+/g,' ').toLowerCase().toUpperCase();
    let href=inline??(Object.hasOwn(references,key)?references[key]:null);
    if(!href||/[\x00-\x20\\<>"]/.test(href))return match;
    if(!isSafeHref(href)&&url&&/^[\w.~%-]/.test(href)&&!href.includes(':')){
      const path=new URL(href,new URL(url,'https://editor.invalid'));
      href=path.pathname+path.search+path.hash;
    }
    if(!isSafeHref(href))return match;
    const link=`[${label}](${href.replaceAll('(','%28').replaceAll(')','%29')})`;
    if(match!==link){
      // The surface serializes both kinds of emphasis with asterisks.
      originals.set(link,match);
      originals.set(link.replace(/^(\[)_([^_]+)_\]/,'$1*$2*]'),match);
    }
    return link;
  });
  return {value,restore:markdown=>markdown.replace(/\[[^\]\n]+\]\([^)]+\)/g,link=>originals.get(link)??link)};
}

// Preview and publication share the source contract. Separate top-level HTML
// blocks so they can be reopened independently after publication.
export function renderRegion(value,region,inline,rich){
  if(region.inline)return inline(value);
  if(!region.html)return value;
  return rich(value).replace(/(<\/(?:p|h[2-4]|[ou]l)>)(?=<)/g,'$1\n');
}
