const search=document.querySelector('#document-search');
const category=document.querySelector('#document-category');
const count=document.querySelector('#document-count');
const cards=[...document.querySelectorAll('.document-card')];
if(search&&category&&count){
 const fa=document.documentElement.lang==='fa';
 const normalize=s=>s.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase().trim();
 for(const card of cards){
  if(![...category.options].some(o=>o.value===card.dataset.category)){
   category.add(new Option(card.querySelector('.document-category').textContent,card.dataset.category));
  }
 }
 const filter=()=>{
  let n=0;
  for(const card of cards){
   const match=(!category.value||category.value===card.dataset.category)&&normalize(card.textContent).includes(normalize(search.value));
   card.hidden=!match;if(match)n++;
  }
  count.textContent=fa? n.toLocaleString('fa-IR')+' سند یافت شد':n+' documents found';
 };
 search.addEventListener('input',filter);category.addEventListener('change',filter);filter();
}
