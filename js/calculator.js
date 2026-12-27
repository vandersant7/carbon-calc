/**
 * Calculator - Núcleo de cálculos de emissões de CO2e
 *
 * Funções puras, sem DOM:
 * - Calcular emissão por modo de transporte, respeitando a base do fator
 *   (por passageiro, por veículo dividido pelos ocupantes, ou carga)
 * - Comparar os modos de passageiros e exibir a carga separada
 * - Calcular economia (ou emissão a mais) em relação ao carro
 * - Calcular créditos de carbono e a faixa ilustrativa de preço
 *
 * Regras do núcleo:
 * - Entrada inválida é erro explícito (exceção), nunca 0 silencioso
 * - Nenhum arredondamento intermediário: arredondar é só na exibição
 * - Fatores e fonte vêm de CONFIG.EMISSION_FACTORS (DEFRA/DESNZ 2025)
 */

const Calculator = {
  /**
   * Valida a distância. Lança RangeError se fora da faixa plausível.
   *
   * @param {number} distanceKm - Distância em quilômetros
   * @returns {number} A própria distância, se válida
   */
  validateDistance: function(distanceKm) {
    const limits = CONFIG.DISTANCE_LIMITS_KM;
    if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) ||
        distanceKm < limits.min || distanceKm > limits.max) {
      throw new RangeError(
        `Distância inválida: informe um valor entre ${limits.min} e ${limits.max} km.`
      );
    }
    return distanceKm;
  },

  /**
   * Valida a quantidade de ocupantes do carro (inteiro na faixa declarada).
   *
   * @param {number} occupants - Ocupantes do carro
   * @returns {number} A própria quantidade, se válida
   */
  validateOccupants: function(occupants) {
    const limits = CONFIG.CAR_OCCUPANTS;
    if (!Number.isInteger(occupants) ||
        occupants < limits.min || occupants > limits.max) {
      throw new RangeError(
        `Ocupantes inválidos: informe um número inteiro entre ${limits.min} e ${limits.max}.`
      );
    }
    return occupants;
  },

  /**
   * Retorna o fator de emissão do modo, ou lança erro se desconhecido.
   *
   * @param {string} transportMode - bicycle, car, bus ou truck
   * @returns {Object} Fator com value, unit, basis e note
   */
  getFactor: function(transportMode) {
    if (!Object.prototype.hasOwnProperty.call(CONFIG.EMISSION_FACTORS, transportMode)) {
      throw new RangeError(`Modo de transporte "${transportMode}" não reconhecido.`);
    }
    return CONFIG.EMISSION_FACTORS[transportMode];
  },

  /**
   * Calcula a emissão de CO2e de um modo de transporte.
   *
   * A base do fator manda no resultado:
   * - passageiro (bicicleta, ônibus): emissão por pessoa na viagem
   * - veículo (carro): emissão do veículo dividida pelos ocupantes,
   *   ou seja, por pessoa
   * - carga (caminhão): emissão do veículo na viagem, sem dividir
   *
   * @param {number} distanceKm - Distância em quilômetros
   * @param {string} transportMode - Modo de transporte
   * @param {number} [occupants] - Ocupantes do carro (padrão: 1)
   * @returns {number} Emissão em kgCO2e, sem arredondamento
   */
  calculateEmission: function(distanceKm, transportMode, occupants) {
    this.validateDistance(distanceKm);
    const factor = this.getFactor(transportMode);
    const people = occupants === undefined ? CONFIG.CAR_OCCUPANTS.default : occupants;

    if (factor.basis === 'veiculo') {
      this.validateOccupants(people);
      return (distanceKm * factor.value) / people;
    }

    return distanceKm * factor.value;
  },

  /**
   * Emissão do carro por veículo (sem dividir pelos ocupantes).
   * É a baseline coerente para comparar com o caminhão, veículo a veículo.
   *
   * @param {number} distanceKm - Distância em quilômetros
   * @returns {number} Emissão em kgCO2e por veículo
   */
  calculateCarVehicleEmission: function(distanceKm) {
    return this.calculateEmission(distanceKm, 'car', 1);
  },

  /**
   * Compara os modos de transporte para uma distância.
   *
   * Os modos de passageiros (bicicleta, ônibus, carro por ocupante) vêm
   * ordenados por emissão, com percentual em relação ao carro por pessoa.
   * O caminhão vem por último, no grupo "carga", sem percentual: comparar
   * veículo de carga com emissão por pessoa misturaria as bases.
   *
   * @param {number} distanceKm - Distância em quilômetros
   * @param {number} [occupants] - Ocupantes do carro (padrão: 1)
   * @returns {Array} Itens com mode, emission, basis, group e percentageVsCar
   *                  (percentageVsCar é null para a carga)
   */
  calculateAllModes: function(distanceKm, occupants) {
    this.validateDistance(distanceKm);
    const people = occupants === undefined ? CONFIG.CAR_OCCUPANTS.default : occupants;
    this.validateOccupants(people);

    const carPerPerson = this.calculateEmission(distanceKm, 'car', people);

    const passengerModes = Object.keys(CONFIG.EMISSION_FACTORS)
      .filter(mode => CONFIG.EMISSION_FACTORS[mode].basis !== 'carga')
      .map(mode => {
        const emission = this.calculateEmission(distanceKm, mode, people);
        return {
          mode: mode,
          emission: emission,
          basis: CONFIG.EMISSION_FACTORS[mode].basis,
          group: 'passageiros',
          percentageVsCar: carPerPerson > 0 ? (emission / carPerPerson) * 100 : 0
        };
      })
      .sort((a, b) => a.emission - b.emission);

    const cargoModes = Object.keys(CONFIG.EMISSION_FACTORS)
      .filter(mode => CONFIG.EMISSION_FACTORS[mode].basis === 'carga')
      .map(mode => ({
        mode: mode,
        emission: this.calculateEmission(distanceKm, mode, people),
        basis: CONFIG.EMISSION_FACTORS[mode].basis,
        group: 'carga',
        percentageVsCar: null
      }));

    return passengerModes.concat(cargoModes);
  },

  /**
   * Compara uma emissão com a baseline (carro).
   *
   * Economia só existe quando a emissão é menor. Quando é maior, o
   * resultado diz quanto é a mais — nunca "economia negativa".
   *
   * @param {number} emission - Emissão do modo escolhido em kgCO2e
   * @param {number} baselineEmission - Emissão do carro em kgCO2e
   * @returns {Object} { relation: 'economia'|'a-mais'|'igual',
   *                     differenceKg, percentage }
   *                   differenceKg e percentage são sempre >= 0;
   *                   percentage é em relação à baseline.
   */
  calculateSavings: function(emission, baselineEmission) {
    if (!Number.isFinite(emission) || emission < 0 ||
        !Number.isFinite(baselineEmission) || baselineEmission < 0) {
      throw new RangeError('Emissões inválidas para comparação.');
    }

    const difference = baselineEmission - emission;
    const relation = difference > 0 ? 'economia' : (difference < 0 ? 'a-mais' : 'igual');
    const differenceKg = Math.abs(difference);
    const percentage = baselineEmission > 0
      ? (differenceKg / baselineEmission) * 100
      : 0;

    return {
      relation: relation,
      differenceKg: differenceKg,
      percentage: percentage
    };
  },

  /**
   * Créditos de carbono equivalentes à emissão (1 crédito = 1 tCO2e).
   *
   * @param {number} emissionKg - Emissão em kgCO2e
   * @returns {number} Créditos equivalentes, sem arredondamento
   */
  calculateCarbonCredits: function(emissionKg) {
    if (!Number.isFinite(emissionKg) || emissionKg < 0) {
      throw new RangeError('Emissão inválida para calcular créditos.');
    }
    return emissionKg / CONFIG.CARBON_CREDIT.KG_PER_CREDIT;
  },

  /**
   * Faixa ilustrativa de preço dos créditos equivalentes.
   *
   * Não há preço médio: crédito de carbono não tem cotação única e a
   * faixa configurada é datada e citada em CONFIG.CARBON_CREDIT.
   *
   * @param {number} credits - Créditos equivalentes
   * @returns {Object} { min, max, note } em reais, sem arredondamento
   */
  estimateCreditPrice: function(credits) {
    if (!Number.isFinite(credits) || credits < 0) {
      throw new RangeError('Quantidade de créditos inválida.');
    }
    const range = CONFIG.CARBON_CREDIT.PRICE_RANGE_BRL;
    return {
      min: credits * range.min,
      max: credits * range.max,
      note: range.note
    };
  }
};

// Exportação para testes em Node (node:test); no navegador é ignorada.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Calculator;
}
