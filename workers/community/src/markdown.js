// Rendering credits at build time does not require the Worker's HTML validator.
import MarkdownIt from 'markdown-it';

export const markdown=new MarkdownIt({html:true});
