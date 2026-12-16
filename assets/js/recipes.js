


;

(function () {
  var type = 'all', kcal = 'all', prep = 'all';
  var cards = Array.prototype.slice.call(document.querySelectorAll('.meal-card'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.recipe-category'));
  var countEl = document.getElementById('filter-count');
  function kcalMatch(v) {
    if (kcal === 'all') return true;
    if (kcal === 'under200') return v < 200;
    if (kcal === '200-399') return v >= 200 && v < 400;
    if (kcal === '400-599') return v >= 400 && v < 600;
    if (kcal === '600') return v >= 600;
    return true;
  }
  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = (type === 'all' || c.getAttribute('data-type') === type)
        && kcalMatch(parseInt(c.getAttribute('data-kcal'), 10))
        && (prep === 'all' || c.getAttribute('data-comp') === prep);
      c.classList.toggle('filter-hidden', !ok);
      if (ok) shown++;
    });
    sections.forEach(function (s) {
      var anyVisible = s.querySelector('.meal-card:not(.filter-hidden)');
      s.classList.toggle('filter-hidden', !anyVisible);
    });
    countEl.textContent = 'Showing ' + shown + ' of 40 meals';
  }
  Array.prototype.forEach.call(document.querySelectorAll('.filter-btn'), function (b) {
    b.addEventListener('click', function () {
      type = b.getAttribute('data-type');
      Array.prototype.forEach.call(document.querySelectorAll('.filter-btn'), function (x) {
        x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      });
      apply();
    });
  });
  document.getElementById('kcal-filter').addEventListener('change', function (e) { kcal = e.target.value; apply(); });
  document.getElementById('prep-filter').addEventListener('change', function (e) { prep = e.target.value; apply(); });
})();
