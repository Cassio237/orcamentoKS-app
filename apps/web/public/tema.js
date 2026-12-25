// Aplica o tema salvo (ou o do sistema) antes da página aparecer. A troca fica em src/lib/tema.ts.
(function () {
  var t = null;
  try { t = localStorage.getItem('orcamentoks.tema'); } catch (e) {}
  if (t !== 'claro' && t !== 'escuro') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  if (t === 'escuro') document.documentElement.classList.add('escuro');
})();
