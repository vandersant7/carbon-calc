/**
 * app.js - Aplicação principal da calculadora de emissões de CO₂e
 *
 * Responsável por:
 * - Inicialização da aplicação quando o DOM está pronto
 * - Validação com erros inline ligados aos campos (sem alert)
 * - Coordenação entre os módulos (CONFIG, Calculator, UI)
 * - Cálculo imediato, sem delay artificial
 */

// ========================================
// ERROS INLINE
// ========================================

/**
 * Mostra ou limpa o erro inline de um campo.
 *
 * @param {HTMLElement|null} input - Campo associado (recebe aria-invalid)
 * @param {string} errorId - ID do elemento de mensagem de erro
 * @param {string} [message] - Mensagem; vazio limpa o erro
 */
function setFieldError(input, errorId, message) {
  const errorElement = document.getElementById(errorId);
  if (errorElement) {
    errorElement.textContent = message || '';
    errorElement.hidden = !message;
  }
  if (input) {
    if (message) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }
}

/**
 * Mostra ou limpa o erro geral do formulário (região role="alert").
 *
 * @param {string} [message] - Mensagem; vazio limpa o erro
 */
function setFormError(message) {
  const errorElement = document.getElementById('form-error');
  if (errorElement) {
    errorElement.textContent = message || '';
    errorElement.hidden = !message;
  }
}

/**
 * Limpa o erro de um campo assim que a pessoa volta a editá-lo.
 *
 * @param {HTMLElement|null} input - Campo
 * @param {string} errorId - ID do elemento de mensagem de erro
 */
function clearErrorOnEdit(input, errorId) {
  if (!input) return;
  const clear = () => setFieldError(input, errorId, '');
  input.addEventListener('input', clear);
  input.addEventListener('change', clear);
}

// ========================================
// INICIALIZAÇÃO DA APLICAÇÃO
// ========================================

document.addEventListener('DOMContentLoaded', function() {
  try {
    CONFIG.populateDatalist();
    CONFIG.setupDistanceAutofill();

    const form = document.getElementById('calculator-form');
    if (!form) {
      setFormError('Formulário da calculadora não encontrado. Recarregue a página.');
      return;
    }

    form.addEventListener('submit', handleFormSubmit);

    clearErrorOnEdit(document.getElementById('origin'), 'origin-error');
    clearErrorOnEdit(document.getElementById('destination'), 'destination-error');
    clearErrorOnEdit(document.getElementById('distance'), 'distance-error');
    clearErrorOnEdit(document.getElementById('car-occupants'), 'car-occupants-error');
    document.querySelectorAll('input[name="transport"]').forEach(radio => {
      radio.addEventListener('change', () => setFieldError(null, 'transport-error', ''));
    });
  } catch (error) {
    setFormError('Erro ao inicializar a aplicação. Por favor, recarregue a página.');
  }
});

// ========================================
// MANIPULADOR DE ENVIO DO FORMULÁRIO
// ========================================

/**
 * Manipula o envio do formulário: valida com erros inline, coleta os
 * dados e calcula imediatamente.
 *
 * @param {Event} e - Evento de envio do formulário
 */
function handleFormSubmit(e) {
  e.preventDefault();
  setFormError('');

  const originInput = document.getElementById('origin');
  const destinationInput = document.getElementById('destination');
  const distanceInput = document.getElementById('distance');
  const manualCheckbox = document.getElementById('manual-distance');
  const occupantsInput = document.getElementById('car-occupants');
  const transportChecked = document.querySelector('input[name="transport"]:checked');

  const origin = originInput.value.trim();
  const destination = destinationInput.value.trim();
  const distance = parseFloat(distanceInput.value);
  const occupants = occupantsInput
    ? parseInt(occupantsInput.value, 10)
    : CONFIG.CAR_OCCUPANTS.default;
  const transportMode = transportChecked ? transportChecked.value : null;

  // Valida tudo de uma vez e foca o primeiro campo com erro, para a
  // pessoa corrigir sem perder os demais avisos.
  let firstInvalid = null;
  const fail = (input, errorId, message) => {
    setFieldError(input, errorId, message);
    if (!firstInvalid) firstInvalid = input;
  };

  if (!origin) {
    fail(originInput, 'origin-error', 'Insira uma cidade de origem.');
  } else {
    setFieldError(originInput, 'origin-error', '');
  }

  if (!destination) {
    fail(destinationInput, 'destination-error', 'Insira uma cidade de destino.');
  } else if (origin && RoutesDB.isSameCity(origin, destination)) {
    fail(destinationInput, 'destination-error',
      'Origem e destino são a mesma cidade. Escolha cidades diferentes.');
  } else {
    setFieldError(destinationInput, 'destination-error', '');
  }

  try {
    Calculator.validateDistance(distance);
    setFieldError(distanceInput, 'distance-error', '');
  } catch (validationError) {
    const message = (!manualCheckbox.checked && Number.isNaN(distance) && origin && destination)
      ? 'Rota não encontrada na base de exemplos. Marque "Inserir distância manualmente" e informe a distância.'
      : validationError.message;
    fail(distanceInput, 'distance-error', message);
  }

  try {
    Calculator.validateOccupants(occupants);
    setFieldError(occupantsInput, 'car-occupants-error', '');
  } catch (validationError) {
    fail(occupantsInput, 'car-occupants-error', validationError.message);
  }

  if (!transportMode) {
    setFieldError(null, 'transport-error', 'Selecione um modo de transporte.');
    if (!firstInvalid) {
      firstInvalid = document.querySelector('input[name="transport"]');
    }
  } else {
    setFieldError(null, 'transport-error', '');
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  processCalculation(origin, destination, distance, transportMode, occupants);
}

// ========================================
// LÓGICA DE PROCESSAMENTO DE CÁLCULOS
// ========================================

/**
 * Processa todos os cálculos de emissão e renderiza os resultados.
 *
 * @param {string} origin - Cidade de origem
 * @param {string} destination - Cidade de destino
 * @param {number} distance - Distância em km
 * @param {string} transportMode - Modo de transporte selecionado
 * @param {number} occupants - Ocupantes do carro (comparação por pessoa)
 */
function processCalculation(origin, destination, distance, transportMode, occupants) {
  try {
    // Emissão do modo selecionado, na base do fator
    const selectedEmission = Calculator.calculateEmission(distance, transportMode, occupants);

    // Baseline coerente com a base do modo: passageiros comparam com o
    // carro por pessoa (ocupantes declarados); carga compara veículo a
    // veículo, sem misturar bases.
    const isCargo = CONFIG.EMISSION_FACTORS[transportMode].basis === 'carga';
    const carBaseline = isCargo
      ? Calculator.calculateCarVehicleEmission(distance)
      : Calculator.calculateEmission(distance, 'car', occupants);

    const savings = Calculator.calculateSavings(selectedEmission, carBaseline);
    const allModes = Calculator.calculateAllModes(distance, occupants);
    const credits = Calculator.calculateCarbonCredits(selectedEmission);
    const creditPrice = Calculator.estimateCreditPrice(credits);

    // Rótulos de base: o resultado declara se é por pessoa ou por veículo
    const basisLabel = isCargo
      ? 'por veículo (carga)'
      : (transportMode === 'car'
          ? `por pessoa (carro com ${occupants} ocupante${occupants > 1 ? 's' : ''})`
          : 'por pessoa');
    const savingsBasisLabel = isCargo
      ? 'comparado ao carro por veículo'
      : `comparado ao carro por pessoa (${occupants} ocupante${occupants > 1 ? 's' : ''})`;

    const resultsData = {
      origin: origin,
      destination: destination,
      distance: distance,
      emission: selectedEmission,
      mode: transportMode,
      savings: savings,
      basisLabel: basisLabel,
      savingsBasisLabel: savingsBasisLabel
    };

    const creditsData = {
      credits: credits,
      price: creditPrice
    };

    // Renderiza e exibe as três seções. O HTML gerado já escapa todo
    // texto digitado pela pessoa (UI.escapeHtml).
    document.getElementById('results-content').innerHTML = UI.renderResults(resultsData);
    UI.showElement('results');

    document.getElementById('comparison-content').innerHTML =
      UI.renderComparison(allModes, transportMode);
    UI.showElement('comparison');

    document.getElementById('carbon-credits-content').innerHTML =
      UI.renderCarbonCredits(creditsData);
    UI.showElement('carbon-credits');

    // Leva o foco (e a tela) ao resultado: quem usa leitor de tela ou
    // teclado chega direto ao que mudou, sem depender só da cor/posição.
    UI.scrollToElement('results');
    const resultsTitle = document.getElementById('results-title');
    if (resultsTitle) {
      resultsTitle.focus({ preventScroll: true });
    }
  } catch (error) {
    setFormError('Ocorreu um erro ao calcular as emissões. Verifique os dados e tente novamente.');
  }
}
