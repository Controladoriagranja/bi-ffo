/* Consulta das fórmulas aplicadas no frontend do FFO. */
(()=>{
 'use strict';
 const button=document.getElementById('formulasButton');
 const dialog=document.getElementById('formulasDialog');
 button.addEventListener('click',()=>dialog.showModal());
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const rect=dialog.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
 });
})();
