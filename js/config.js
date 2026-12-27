/**
 * CONFIG - Configuração Global da Aplicação
 *
 * Contém:
 * - Fatores de emissão de CO2e por modo de transporte, com fonte, ano,
 *   unidade e base declarados
 * - Metadados dos modos de transporte (label, ícone, cor)
 * - Configurações de créditos de carbono (faixa ilustrativa datada)
 * - Limites de entrada (distância e ocupantes do carro)
 * - Métodos para inicializar datalist e preenchimento automático de distância
 */

const CONFIG = {
  /**
   * Fonte dos fatores de emissão.
   *
   * UK Government GHG Conversion Factors 2025 (DESNZ/DEFRA), emissões
   * diretas tank-to-wheel, GWP-100 AR5. São médias do Reino Unido usadas
   * como referência educacional citada — não são fatores oficiais do
   * Brasil e o resultado é uma estimativa, não um inventário.
   */
  EMISSION_FACTOR_SOURCE: {
    name: "UK Government GHG Conversion Factors 2025 (DESNZ/DEFRA)",
    year: 2025,
    scope: "Emissões diretas (tank-to-wheel), GWP-100 AR5; médias do Reino Unido",
    url: "https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025"
  },

  /**
   * Fatores de emissão de CO2e, com unidade e base explícitas.
   *
   * - bicycle/bus: por passageiro-km (a emissão já é por pessoa)
   * - car: por veículo-km (dividir pelos ocupantes para comparar por pessoa)
   * - truck: por veículo-km de carga (não é transporte de passageiros)
   */
  EMISSION_FACTORS: {
    bicycle: {
      value: 0,
      unit: "kgCO2e/passageiro-km",
      basis: "passageiro",
      note: "Emissão direta zero; exclui ciclo de vida, fabricação e alimentação"
    },
    bus: {
      value: 0.02776,
      unit: "kgCO2e/passageiro-km",
      basis: "passageiro",
      note: "Ônibus rodoviário (coach), média de ocupação da fonte"
    },
    car: {
      value: 0.16272,
      unit: "kgCO2e/veículo-km",
      basis: "veiculo",
      note: "Carro médio a gasolina; dividir pelos ocupantes para comparar por pessoa"
    },
    truck: {
      value: 0.89121,
      unit: "kgCO2e/veículo-km",
      basis: "carga",
      note: "Caminhão de carga (HGV médio carregado); fora do ranking de passageiros"
    }
  },

  /**
   * Metadados dos modos de transporte
   * Inclui label em português, ícone emoji e cor para UI
   */
  TRANSPORT_MODES: {
    bicycle: {
      label: "Bicicleta",
      icon: "🚲",
      color: "#3b82f6"
    },
    car: {
      label: "Carro",
      icon: "🚗",
      color: "#ef4444"
    },
    bus: {
      label: "Ônibus rodoviário",
      icon: "🚌",
      color: "#f59e0b"
    },
    truck: {
      label: "Caminhão (carga)",
      icon: "🚛",
      color: "#8b5cf6"
    }
  },

  /**
   * Configurações de créditos de carbono.
   *
   * 1 crédito = 1 tonelada de CO2e (1.000 kg). O preço não tem cotação
   * única: a faixa abaixo é ilustrativa, observada em listagens de
   * marketplace brasileiro consultadas em 27/12/2026 (créditos de
   * R$ 40 a R$ 110 por tCO2e, conforme o tipo de projeto). Não é preço
   * médio nem oferta de compra; a calculadora não vende nem compensa
   * créditos.
   */
  CARBON_CREDIT: {
    KG_PER_CREDIT: 1000,
    PRICE_RANGE_BRL: {
      min: 40,
      max: 110,
      note: "Faixa ilustrativa por tCO2e, listagens de marketplace brasileiro consultadas em 27/12/2026; varia por tipo de projeto"
    }
  },

  /**
   * Faixa plausível de distância aceita (km). O teto é aproximadamente
   * meia circunferência da Terra; acima disso é erro de digitação.
   */
  DISTANCE_LIMITS_KM: {
    min: 0.1,
    max: 20000
  },

  /**
   * Ocupantes do carro para a comparação por pessoa.
   */
  CAR_OCCUPANTS: {
    min: 1,
    max: 5,
    default: 1
  },

  /**
   * Popula a datalist com todas as cidades disponíveis em RoutesDB
   */
  populateDatalist: function() {
    try {
      // Verifica se RoutesDB está disponível
      if (typeof RoutesDB === 'undefined') {
        console.error('RoutesDB não está carregado. Certifique-se que routes-data.js foi carregado antes.');
        return;
      }

      // Obtém a lista de cidades
      const cities = RoutesDB.getAllCities();

      // Obtém o elemento datalist
      const datalist = document.getElementById('cities-list');

      if (!datalist) {
        console.error('Elemento datalist com id "cities-list" não encontrado.');
        return;
      }

      // Limpa datalist anterior (se houver)
      datalist.replaceChildren();

      // Cria e adiciona opções para cada cidade
      cities.forEach(city => {
        const option = document.createElement('option');
        option.value = city;
        datalist.appendChild(option);
      });
    } catch (error) {
      console.error('Erro ao popular datalist:', error);
    }
  },

  /**
   * Configura o preenchimento automático de distância
   *
   * Funcionalidades:
   * - Busca automática de distância quando origem e destino são preenchidos
   *   (sem diferenciar acentos ou caixa, reagindo à digitação e à seleção)
   * - Barra origem igual ao destino
   * - Torna o campo readonly quando distância é encontrada
   * - Permite inserção manual de distância via checkbox
   * - Mensagens de feedback ao usuário
   *
   * As distâncias pré-cadastradas são exemplos rodoviários aproximados,
   * sem fonte por rota; o campo manual é a forma de usar a distância real.
   */
  setupDistanceAutofill: function() {
    try {
      // Obtém elementos do DOM
      const originInput = document.getElementById('origin');
      const destinationInput = document.getElementById('destination');
      const distanceInput = document.getElementById('distance');
      const manualCheckbox = document.getElementById('manual-distance');
      const helperText = document.querySelector('.calculator__helper');

      if (!originInput || !destinationInput || !distanceInput || !manualCheckbox) {
        console.error('Um ou mais elementos de entrada não foram encontrados.');
        return;
      }

      const setHelper = (text, color, weight) => {
        if (helperText) {
          helperText.textContent = text;
          helperText.style.color = color;
          helperText.style.fontWeight = weight;
        }
      };

      /**
       * Função auxiliar para tentar preencher a distância automaticamente
       */
      const tryAutoFillDistance = () => {
        // Se manual está marcado, não faz nada
        if (manualCheckbox.checked) {
          return;
        }

        const origin = originInput.value.trim();
        const destination = destinationInput.value.trim();

        if (origin && destination && RoutesDB.isSameCity(origin, destination)) {
          distanceInput.value = '';
          distanceInput.readOnly = true;
          distanceInput.style.backgroundColor = 'var(--gray-100)';
          setHelper('⚠ Origem e destino são a mesma cidade.', 'var(--warning)', '400');
          return;
        }

        // Se ambos os campos estão preenchidos
        if (origin && destination) {
          const distance = RoutesDB.findDistance(origin, destination);

          if (distance !== null) {
            // Distância encontrada (exemplo aproximado, sem fonte por rota)
            distanceInput.value = distance;
            distanceInput.readOnly = true;
            distanceInput.style.backgroundColor = 'var(--gray-50)';
            setHelper('✓ Distância aproximada de exemplo preenchida automaticamente', 'var(--primary)', '600');
          } else {
            // Distância não encontrada
            distanceInput.value = '';
            distanceInput.readOnly = true;
            distanceInput.style.backgroundColor = 'var(--gray-100)';
            setHelper('⚠ Rota não encontrada. Insira a distância manualmente.', 'var(--warning)', '400');
          }
        } else {
          // Um ou ambos os campos estão vazios
          distanceInput.value = '';
          distanceInput.readOnly = true;
          distanceInput.style.backgroundColor = 'var(--gray-100)';
          setHelper('A distância aproximada será preenchida automaticamente', 'var(--gray-500)', '400');
        }
      };

      /**
       * Event listeners para os campos de origem e destino:
       * 'input' reage à digitação/seleção no datalist, 'change' à confirmação.
       */
      originInput.addEventListener('input', tryAutoFillDistance);
      destinationInput.addEventListener('input', tryAutoFillDistance);
      originInput.addEventListener('change', tryAutoFillDistance);
      destinationInput.addEventListener('change', tryAutoFillDistance);

      /**
       * Event listener para o checkbox de distância manual
       */
      manualCheckbox.addEventListener('change', () => {
        if (manualCheckbox.checked) {
          // Quando marcado: permite edição manual
          distanceInput.readOnly = false;
          distanceInput.style.backgroundColor = 'var(--white)';
          distanceInput.value = '';
          setHelper('Insira a distância em quilômetros', 'var(--info)', '600');
        } else {
          // Quando desmarcado: tenta preencher automaticamente novamente
          tryAutoFillDistance();
        }
      });
    } catch (error) {
      console.error('Erro ao configurar preenchimento automático de distância:', error);
    }
  }
};

// Exportação para testes em Node (node:test); no navegador é ignorada.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
