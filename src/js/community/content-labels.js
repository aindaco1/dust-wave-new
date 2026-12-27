// Schema names and stored values never depend on the dashboard language.
const fields={
  name:'Nombre público',slug:'Nombre del archivo',img:'Imagen principal',instagram:'Usuario de Instagram',
  website:'Sitio web',column:'Columna',order:'Orden de aparición',title:'Título',date:'Fecha',
  summary:'Descripción breve',imgAlt:'Texto alternativo de la imagen principal',author:'Autoría',
  syndicate:'Publicar también en',galleryImages:'Imágenes de la galería',og_image:'Imagen para compartir',
  og_video:'Video para compartir',og_alt:'Texto alternativo para compartir',share_text:'Texto para redes sociales',
  imgDisplay:'Presentación de la imagen',imgInvert:'Invertir los colores de la imagen',directors:'Dirección',
  hoverVideoWebm:'Avance WebM',hoverVideoMp4:'Avance MP4',hoverVideoPoster:'Portada del avance',
  hoverVideoWrap:'Mostrar el avance sin recortar',tags:'Etiquetas',galleryHeading:'Título de la galería',
  src:'Imagen',alt:'Texto alternativo',caption:'Pie de foto',additionalGalleries:'Otras galerías',heading:'Título',
  images:'Imágenes',poster:'Cartel',posterHeading:'Título del cartel',posterAlt:'Texto alternativo del cartel',
  posterCaption:'Pie del cartel (admite enlaces HTML)',projectVideos:'Videos del proyecto',type:'Plataforma',
  id:'Enlace o código del video',placement:'Ubicación',movieComingSoon:'Mostrar «Próximamente»',
  movieHeading:'Título de la película',og_image_width:'Ancho de la imagen para compartir (px)',
  og_image_height:'Alto de la imagen para compartir (px)'
};
const choices={left:'Columna izquierda',right:'Columna derecha',compact:'Compacta',
  'after-content':'Después del texto','after-galleries':'Después de las galerías','after-poster':'Después del cartel (predeterminado)'};
export function fieldLabel(field,spanish){
  if(field.name==='id'&&!spanish)return 'Video link or ID';
  if(!spanish)return field.label;
  if(field.name==='img'&&field.label==='Photo')return 'Foto';
  if(field.name==='date'&&field.label==='Release Date')return 'Fecha de estreno';
  return fields[field.name]||field.label;
}
export function choiceLabel(item,spanish){
  return (spanish&&choices[item.value])||item.label||item.value||item;
}

const messages={
  'Could not preview the image.':'No se pudo mostrar la imagen en la vista previa.',
  'This festival is already listed. Add another result to that entry.':'Este festival ya figura en la página. Agrega otro resultado a esa entrada.',
  'Check the festival and its results.':'Revisa el festival y sus resultados.',
  'Enter a four-digit festival year.':'Escribe el año del festival con cuatro dígitos.',
  'Use an HTTPS festival link.':'Usa un enlace HTTPS del festival.',
  'Describe the award image.':'Describe la imagen del premio.',
  'Check the festival section in Body.':'Revisa la sección de festivales en el texto.',
  'Choose a festival on this page.':'Elige un festival de esta página.',
  'Check the credit names and roles.':'Revisa los nombres y las funciones de los créditos.',
  'Choose a shorter title or name with letters or numbers.':'Elige un nombre o título más corto que contenga letras o números.',
  'That filename is already in use.':'Ya existe un archivo con ese nombre.',
  'Could not load the published content. Refresh and try again.':'No se pudo cargar el contenido publicado. Actualiza la página e inténtalo de nuevo.',
  'Unknown entry.':'No se encontró la entrada.',
  'Choose a featured image and release date.':'Elige una imagen principal y una fecha de estreno.',
  'Enter each director once.':'Escribe cada nombre una sola vez en Dirección.',
  'Choose at least one film tag.':'Elige al menos una etiqueta para la película.',
  'Choose either Released or Coming soon.':'Elige un solo estado de estreno.',
  'Add the film description.':'Añade la descripción de la película.',
  'Title is required.':'Falta el título.',
  'Short description is required.':'Falta la descripción breve.',
  'Image alt text is required.':'Falta el texto alternativo de la imagen.',
  'Please wait a moment.':'Espera un momento.',
  'Check the video format.':'Revisa el formato del video.',
  'Invalid record.':'Revisa los datos de la entrada.'
};
export function contentMessage(message,spanish){
  if(!spanish||!message)return message;
  const parts=message.split(' · ');
  if(parts.length===2&&['English','Spanish'].includes(parts[0])){
    return (parts[0]==='English'?'Inglés':'Español')+' · '+(messages[parts[1]]||parts[1]);
  }
  return Object.hasOwn(messages,message)?messages[message]:message;
}
