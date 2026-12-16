// Category page: client-side search/filter over server-rendered cards.
(function(){
  var q=document.getElementById('q'),lv=document.getElementById('lvl'),
      eq=document.getElementById('eq'),count=document.getElementById('count'),
      none=document.getElementById('none');
  if(!q||!count)return;
  var cards=[].slice.call(document.querySelectorAll('#grid .card'));
  var total=cards.length;
  function apply(){
    var v=q.value.trim().toLowerCase(),shown=0;
    cards.forEach(function(c){
      var ok=(!v||(c.getAttribute('data-search')||'').indexOf(v)>-1)
        &&(!lv.value||c.getAttribute('data-level')===lv.value)
        &&(!eq.value||c.getAttribute('data-equipment')===eq.value);
      c.classList.toggle('hidden',!ok);if(ok)shown++;
    });
    count.textContent=shown+' of '+total+' exercises';
    if(none)none.classList.toggle('hidden',shown>0);
  }
  q.addEventListener('input',apply);
  if(lv)lv.addEventListener('change',apply);
  if(eq)eq.addEventListener('change',apply);
  apply();
})();
