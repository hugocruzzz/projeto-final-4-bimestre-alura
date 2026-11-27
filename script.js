/* NEXO ESTUDOS — interações em JavaScript puro. */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const views = ['inicio', 'biblioteca', 'flashcards', 'blog', 'seguranca'];
  let currentView = 'inicio';
  let activeModal = null;
  let lastFocusedElement = null;
  let toastTimer = null;
  let speechUtterance = null;
  let isReading = false;
  let bodyScale = 1;

  // Navegação: cada controle abre um painel e atualiza o estado acessível do menu.
  function showView(viewName, options = {}) {
    if (!views.includes(viewName)) return;
    currentView = viewName;
    $$('[data-view-panel]').forEach((panel) => {
      const active = panel.dataset.viewPanel === viewName;
      panel.hidden = !active;
      panel.classList.toggle('is-visible', active);
    });
    $$('[data-view]').forEach((button) => {
      const active = button.dataset.view === viewName;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    stopReading(false);
    if (options.focus !== false) $('#conteudo-principal').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-view]');
    if (nav) showView(nav.dataset.view);
    const shortcut = event.target.closest('[data-go]');
    if (shortcut) showView(shortcut.dataset.go);
  });

  // Modal compartilhado: backdrop escurece toda a aplicação; diálogo fica acima dele.
  function openModal(modal) {
    if (!modal) return;
    if (activeModal) closeModal();
    lastFocusedElement = document.activeElement;
    activeModal = modal;
    $('#modal-backdrop').hidden = false;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const helpButton = $('#help-open');
    helpButton.setAttribute('aria-expanded', 'true');
    helpButton.textContent = 'Fechar ajuda';
    const firstFocusable = $('button, input, select, textarea, a[href]', modal);
    if (firstFocusable) firstFocusable.focus();
  }

  function closeModal() {
    if (!activeModal) return;
    activeModal.hidden = true;
    activeModal = null;
    $('#modal-backdrop').hidden = true;
    document.body.classList.remove('modal-open');
    const helpButton = $('#help-open');
    helpButton.setAttribute('aria-expanded', 'false');
    helpButton.textContent = 'Precisa de ajuda?';
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') lastFocusedElement.focus();
  }

  $('#help-open').addEventListener('click', () => {
    if (activeModal === $('#help-modal')) closeModal();
    else openModal($('#help-modal'));
  });
  $('#add-material-open').addEventListener('click', () => openModal($('#add-material-modal')));
  $('#modal-backdrop').addEventListener('click', closeModal);
  $$('[data-close-modal]').forEach((button) => button.addEventListener('click', closeModal));
  document.addEventListener('keydown', (event) => {
    if (!activeModal) return;
    if (event.key === 'Escape') closeModal();
    if (event.key === 'Tab') {
      const focusables = $$('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]', activeModal)
        .filter((element) => !element.hidden && element.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  // Projeto D: tamanho de fonte limitado para evitar valores inadequados.
  function updateFontScale(nextScale) {
    bodyScale = Math.min(1.2, Math.max(0.9, Number(nextScale.toFixed(2))));
    document.documentElement.style.setProperty('--body-scale', String(bodyScale));
  }
  $('#font-increase').addEventListener('click', () => updateFontScale(bodyScale + 0.05));
  $('#font-decrease').addEventListener('click', () => updateFontScale(bodyScale - 0.05));

  // Projeto D: um único botão inicia/interrompe a leitura. Cada nova leitura cancela a anterior.
  function setReadingState(reading) {
    isReading = reading;
    const button = $('#read-aloud');
    button.classList.toggle('is-reading', reading);
    button.setAttribute('aria-pressed', String(reading));
    button.innerHTML = reading
      ? '<span aria-hidden="true">■</span><span class="read-label">Parar leitura</span>'
      : '<span aria-hidden="true">◖))</span><span class="read-label">Ouvir página</span>';
    button.title = reading ? 'Interromper leitura em voz alta' : 'Ouvir conteúdo desta página';
  }

  function stopReading(updateButton = true) {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    speechUtterance = null;
    if (updateButton) setReadingState(false);
    else setReadingState(false);
  }

  function getReadableText() {
    const activePanel = $(`[data-view-panel="${currentView}"]`);
    if (!activePanel) return '';
    const clone = activePanel.cloneNode(true);
    clone.querySelectorAll('button, input, select, .reactions, .card-navigation, .flashcard-list, .search-box').forEach((element) => element.remove());
    return clone.innerText.replace(/\s+/g, ' ').trim().slice(0, 6500);
  }

  $('#read-aloud').addEventListener('click', () => {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      showToast('A leitura em voz alta não está disponível neste navegador.');
      return;
    }
    if (isReading || window.speechSynthesis.speaking) {
      stopReading();
      showToast('Leitura interrompida.');
      return;
    }
    // Cancela qualquer fala pendente antes de criar uma nova, evitando sobreposição.
    window.speechSynthesis.cancel();
    const text = getReadableText();
    if (!text) { showToast('Não há conteúdo disponível para leitura nesta tela.'); return; }
    speechUtterance = new SpeechSynthesisUtterance(text);
    speechUtterance.lang = 'pt-BR';
    speechUtterance.rate = 0.96;
    speechUtterance.onstart = () => setReadingState(true);
    speechUtterance.onend = () => { speechUtterance = null; setReadingState(false); };
    speechUtterance.onerror = () => { speechUtterance = null; setReadingState(false); };
    setReadingState(true);
    window.speechSynthesis.speak(speechUtterance);
  });
  window.addEventListener('pagehide', () => stopReading());

  // Projeto B: reações reutilizáveis. Ao clicar, a delegação encontra o botão data-reaction, soma uma unidade
  // ao contador daquele identificador e atualiza apenas o span .reaction-count. Cada botão mantém contagem própria.
  // Para adicionar uma nova reação, basta repetir a estrutura HTML com outro data-reaction e seu span; este JS não muda.
  const reactionCounts = new Map();
  const savedReactions = (() => {
    try { return JSON.parse(localStorage.getItem('nexo-reactions') || '{}'); }
    catch { return {}; }
  })();
  Object.entries(savedReactions).forEach(([key, count]) => reactionCounts.set(key, Number(count) || 0));
  $$('[data-reaction]').forEach((button) => {
    const key = button.dataset.reaction;
    const count = reactionCounts.get(key) || 0;
    $('.reaction-count', button).textContent = String(count);
    button.setAttribute('aria-label', `${button.getAttribute('aria-label').split(',')[0]}, ${count} reações`);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reaction]');
    if (!button) return;
    const key = button.dataset.reaction;
    const next = (reactionCounts.get(key) || 0) + 1;
    reactionCounts.set(key, next);
    $('.reaction-count', button).textContent = String(next);
    button.classList.add('is-selected');
    button.setAttribute('aria-label', `${button.getAttribute('aria-label').split(',')[0]}, ${next} reações`);
    try { localStorage.setItem('nexo-reactions', JSON.stringify(Object.fromEntries(reactionCounts))); } catch { /* armazenamento opcional */ }
  });

  // Projeto C: flashcards reutilizáveis e mais de dois cartões adicionais.
  const cards = [
    { question: 'O que é revisão ativa?', answer: 'É tentar recuperar uma informação da memória sem consultar o material antes.' },
    { question: 'O que significa repetição espaçada?', answer: 'É revisar um conteúdo em intervalos planejados, aumentando gradualmente o tempo entre as revisões.' },
    { question: 'Por que organizar materiais por disciplina?', answer: 'Porque isso facilita encontrar conteúdos, comparar anotações e retomar assuntos na hora de estudar.' },
    { question: 'Qual é a função do HTML?', answer: 'HTML estrutura o conteúdo de uma página, organizando títulos, parágrafos, imagens, links e outras informações.' },
    { question: 'Para que serve o CSS?', answer: 'CSS define a apresentação visual da página, como cores, fontes, espaçamentos, alinhamento e layout.' }
  ];
  let cardIndex = 0;
  let reviewed = new Set();
  const cardButton = $('#flashcard');
  function renderCard() {
    const card = cards[cardIndex];
    $('#flashcard-question').textContent = card.question;
    $('#flashcard-answer').textContent = card.answer;
    $('#card-count').textContent = `Cartão ${cardIndex + 1} de ${cards.length}`;
    $('#card-progress-fill').style.width = `${((cardIndex + 1) / cards.length) * 100}%`;
    $('#reviewed-count').textContent = String(reviewed.size);
    $('#card-progress-label').textContent = reviewed.has(cardIndex) ? 'Este cartão já foi marcado como revisado.' : 'Depois de conferir, marque este cartão como revisado.';
    cardButton.classList.remove('is-flipped');
    cardButton.setAttribute('aria-pressed', 'false');
    $$('.flashcard-list-item').forEach((item) => item.classList.toggle('is-selected', Number(item.dataset.cardIndex) === cardIndex));
  }
  cardButton.addEventListener('click', () => {
    const flipped = cardButton.classList.toggle('is-flipped');
    cardButton.setAttribute('aria-pressed', String(flipped));
    cardButton.setAttribute('aria-label', flipped ? 'Mostrar pergunta do flashcard' : 'Mostrar resposta do flashcard');
  });
  $('#previous-card').addEventListener('click', () => { cardIndex = (cardIndex - 1 + cards.length) % cards.length; renderCard(); });
  $('#next-card').addEventListener('click', () => { cardIndex = (cardIndex + 1) % cards.length; renderCard(); });
  $$('.flashcard-list-item').forEach((item) => item.addEventListener('click', () => { cardIndex = Number(item.dataset.cardIndex); renderCard(); }));
  cardButton.addEventListener('contextmenu', (event) => event.preventDefault());
  // A tecla Enter/Espaço já aciona o botão; um clique prolongado não é necessário para revisar.
  $('#mark-reviewed').addEventListener('click', () => { reviewed.add(cardIndex); renderCard(); showToast('Cartão marcado como revisado.'); });
  renderCard();

  // Biblioteca: filtro, busca e cadastro demonstrativo sem recarregar a página.
  let activeFilter = 'todos';
  function filterMaterials() {
    const query = $('#material-search').value.trim().toLocaleLowerCase('pt-BR');
    let visibleCount = 0;
    $$('.material-card').forEach((card) => {
      const matchesFilter = activeFilter === 'todos' || card.dataset.kind === activeFilter;
      const matchesSearch = !query || `${card.dataset.search} ${card.innerText}`.toLocaleLowerCase('pt-BR').includes(query);
      const visible = matchesFilter && matchesSearch;
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    });
    $$('.material-group').forEach((group) => {
      const hasVisible = $$('.material-card', group).some((card) => !card.hidden);
      group.hidden = !hasVisible;
    });
    $('#library-empty').hidden = visibleCount !== 0;
  }
  $$('.filter-chip').forEach((button) => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    $$('.filter-chip').forEach((chip) => {
      const active = chip === button;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    filterMaterials();
  }));
  $('#material-search').addEventListener('input', filterMaterials);

  $('#add-material-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = $('#new-material-name').value.trim();
    const subject = $('#new-material-subject').value.trim();
    const type = $('#new-material-type').value;
    if (!name || !subject) return;
    let group = [...$$('.material-group')].find((item) => $('.group-heading h2', item).textContent.trim().toLocaleLowerCase('pt-BR') === subject.toLocaleLowerCase('pt-BR'));
    if (!group) {
      group = document.createElement('section');
      group.className = 'material-group';
      const groupHeading = document.createElement('div'); groupHeading.className = 'group-heading';
      const subjectHeading = document.createElement('h2'); subjectHeading.textContent = subject;
      const subjectCount = document.createElement('span'); subjectCount.textContent = '0 materiais';
      const newGrid = document.createElement('div'); newGrid.className = 'material-grid';
      groupHeading.append(subjectHeading, subjectCount);
      group.append(groupHeading, newGrid);
      $('#library-empty').before(group);
    }
    const grid = $('.material-grid', group);
    const card = document.createElement('article');
    card.className = 'material-card';
    card.dataset.kind = type;
    card.dataset.search = `${name} ${subject} ${type}`.toLocaleLowerCase('pt-BR');
    const typeLabels = { pdf: 'PDF · novo material', anotacao: 'ANOTAÇÃO · novo material', flashcard: 'FLASHCARDS · novo conjunto' };
    const iconLabels = { pdf: 'PDF', anotacao: '▤', flashcard: '✿' };
    const iconClasses = { pdf: 'pdf-icon', anotacao: 'note-icon', flashcard: 'biology-icon' };
    const info = document.createElement('div'); info.className = 'material-info';
    const label = document.createElement('span'); label.className = 'material-type'; label.textContent = typeLabels[type];
    const heading = document.createElement('h3'); heading.textContent = name;
    const description = document.createElement('p'); description.textContent = `${subject} · adicionado agora`;
    info.append(label, heading, description);
    const icon = document.createElement('div'); icon.className = `material-icon ${iconClasses[type]}`; icon.textContent = iconLabels[type];
    const date = document.createElement('span'); date.className = 'material-date'; date.textContent = 'Agora';
    card.append(icon, info, date); grid.append(card);
    $('.group-heading span', group).textContent = `${$$('.material-card', grid).length} materiais`;
    if (group.hidden) group.hidden = false;
    form.reset(); closeModal();
    activeFilter = 'todos';
    $$('.filter-chip').forEach((chip) => { const active = chip.dataset.filter === 'todos'; chip.classList.toggle('is-active', active); chip.setAttribute('aria-pressed', String(active)); });
    filterMaterials();
    showToast('Material adicionado à biblioteca.');
  });

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2600);
  }

  // Inicia com o painel padrão e respeita preferência por movimento reduzido no CSS.
  showView('inicio', { focus: false });
})();
