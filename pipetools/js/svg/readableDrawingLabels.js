// Single DOM order shared by the reader and indexed focus. Never use sorted display order as the source index.
export const readableDrawingSelector='text[data-pipetools-source-backed="true"],[data-reference-fact-path] text:nth-of-type(2),[data-source-sheet-fact] text:nth-of-type(2)';
export const drawingSelectionSelector=readableDrawingSelector+',text[data-spread-source-index]';
export function sourceDrawingLabels(svg){
 return [...(svg?.querySelectorAll(readableDrawingSelector)??[])].filter(n=>n.textContent.trim()&&getComputedStyle(n).display!=='none');
}
