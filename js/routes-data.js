/**
 * RoutesDB - Rotas de exemplo entre cidades brasileiras
 *
 * As distâncias são exemplos rodoviários aproximados, sem fonte por rota:
 * servem para preencher o campo automaticamente e podem ser substituídas
 * pela distância real no modo manual. Na auditoria de 27/12/2026 foram
 * removidas as rotas sem ligação rodoviária direta exibidas como se
 * tivessem (Belém-Manaus e Manaus-Brasília, cujas distâncias eram de
 * linha reta, não de estrada).
 *
 * Estrutura:
 * - routes: Array de objetos com origin, destination e distanceKm
 * - getAllCities(): Retorna array único e ordenado de todas as cidades
 * - findDistance(): Busca a distância entre duas cidades em qualquer
 *   direção, sem diferenciar acentos ou caixa
 * - isSameCity(): Diz se origem e destino são a mesma cidade
 * - normalizeCity(): Normalização usada nas comparações
 */

const RoutesDB = {
  /**
   * Array de rotas com origem, destino e distância em km
   */
  routes: [
    // Rotas entre Capitais (Sudeste)
    { origin: "São Paulo, SP", destination: "Rio de Janeiro, RJ", distanceKm: 430 },
    { origin: "São Paulo, SP", destination: "Brasília, DF", distanceKm: 1015 },
    { origin: "Rio de Janeiro, RJ", destination: "Brasília, DF", distanceKm: 1148 },
    { origin: "Belo Horizonte, MG", destination: "Rio de Janeiro, RJ", distanceKm: 520 },
    { origin: "Belo Horizonte, MG", destination: "São Paulo, SP", distanceKm: 586 },
    { origin: "Belo Horizonte, MG", destination: "Brasília, DF", distanceKm: 741 },

    // Rotas Regionais (Sudeste)
    { origin: "São Paulo, SP", destination: "Campinas, SP", distanceKm: 95 },
    { origin: "São Paulo, SP", destination: "Santos, SP", distanceKm: 71 },
    { origin: "São Paulo, SP", destination: "Sorocaba, SP", distanceKm: 108 },
    { origin: "Rio de Janeiro, RJ", destination: "Niterói, RJ", distanceKm: 13 },
    { origin: "Rio de Janeiro, RJ", destination: "Petrópolis, RJ", distanceKm: 66 },
    { origin: "Rio de Janeiro, RJ", destination: "Volta Redonda, RJ", distanceKm: 144 },
    { origin: "Belo Horizonte, MG", destination: "Ouro Preto, MG", distanceKm: 100 },
    { origin: "Belo Horizonte, MG", destination: "Contagem, MG", distanceKm: 30 },
    { origin: "Belo Horizonte, MG", destination: "Montes Claros, MG", distanceKm: 425 },

    // Rotas Entre Regiões (Norte/Nordeste)
    { origin: "Salvador, BA", destination: "Brasília, DF", distanceKm: 1645 },
    { origin: "Recife, PE", destination: "Salvador, BA", distanceKm: 840 },
    { origin: "Fortaleza, CE", destination: "Recife, PE", distanceKm: 785 },
    { origin: "Belém, PA", destination: "Brasília, DF", distanceKm: 2055 },

    // Rotas Sul
    { origin: "Curitiba, PR", destination: "São Paulo, SP", distanceKm: 408 },
    { origin: "Curitiba, PR", destination: "Brasília, DF", distanceKm: 1320 },
    { origin: "Porto Alegre, RS", destination: "Curitiba, PR", distanceKm: 700 },
    { origin: "Porto Alegre, RS", destination: "São Paulo, SP", distanceKm: 1102 },
    { origin: "Florianópolis, SC", destination: "Curitiba, PR", distanceKm: 300 },
    { origin: "Florianópolis, SC", destination: "Porto Alegre, RS", distanceKm: 480 },

    // Rotas Centro-Oeste
    { origin: "Goiânia, GO", destination: "Brasília, DF", distanceKm: 209 },
    { origin: "Cuiabá, MT", destination: "Brasília, DF", distanceKm: 1236 },
    { origin: "Campo Grande, MS", destination: "Brasília, DF", distanceKm: 1273 },
    { origin: "Campo Grande, MS", destination: "São Paulo, SP", distanceKm: 1120 },

    // Rotas Adicionais
    { origin: "Uberlândia, MG", destination: "Brasília, DF", distanceKm: 448 },
    { origin: "Uberlândia, MG", destination: "São Paulo, SP", distanceKm: 560 },
    { origin: "Ribeirão Preto, SP", destination: "São Paulo, SP", distanceKm: 313 },
    { origin: "Jundiaí, SP", destination: "São Paulo, SP", distanceKm: 54 },
    { origin: "Piracicaba, SP", destination: "São Paulo, SP", distanceKm: 162 },
    { origin: "Itu, SP", destination: "São Paulo, SP", distanceKm: 103 },
  ],

  /**
   * Retorna um array único e ordenado alfabeticamente
   * contendo todas as cidades presentes nas rotas
   * 
   * @returns {Array<string>} Array de cidades únicas ordenadas
   */
  getAllCities: function() {
    // Coleta todas as cidades de origem e destino
    const cities = new Set();
    
    this.routes.forEach(route => {
      cities.add(route.origin);
      cities.add(route.destination);
    });

    // Converte para array e ordena alfabeticamente
    return Array.from(cities).sort();
  },

  /**
   * Normaliza um nome de cidade para comparação: remove acentos,
   * converte para minúsculas, apara e colapsa espaços e padroniza a
   * vírgula antes da UF. "Sao Paulo,SP" e "São Paulo, SP" viram a
   * mesma chave.
   *
   * @param {string} city - Nome digitado ou cadastrado
   * @returns {string} Chave normalizada
   */
  normalizeCity: function(city) {
    return String(city == null ? '' : city)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  /**
   * Nome da cidade sem a UF ("sao paulo, sp" -> "sao paulo").
   */
  cityNameOnly: function(normalizedCity) {
    return normalizedCity.replace(/, [a-z]{2}$/, '');
  },

  /**
   * Diz se origem e destino são a mesma cidade, com ou sem UF e sem
   * diferenciar acentos ou caixa.
   *
   * @param {string} origin - Cidade de origem
   * @param {string} destination - Cidade de destino
   * @returns {boolean}
   */
  isSameCity: function(origin, destination) {
    const a = this.normalizeCity(origin);
    const b = this.normalizeCity(destination);
    if (!a || !b) {
      return false;
    }
    return a === b || this.cityNameOnly(a) === this.cityNameOnly(b);
  },

  /**
   * Busca a distância aproximada entre duas cidades, em qualquer
   * direção, sem diferenciar acentos ou caixa. Aceita o nome sem a UF
   * quando ele identifica uma única rota.
   *
   * @param {string} origin - Cidade de origem
   * @param {string} destination - Cidade de destino
   * @returns {number|null} Distância em km se encontrada, null caso contrário
   */
  findDistance: function(origin, destination) {
    const wantedOrigin = this.normalizeCity(origin);
    const wantedDestination = this.normalizeCity(destination);
    if (!wantedOrigin || !wantedDestination || wantedOrigin === wantedDestination) {
      return null;
    }

    const matches = (route, a, b) => {
      const routeOrigin = this.normalizeCity(route.origin);
      const routeDestination = this.normalizeCity(route.destination);
      return (routeOrigin === a && routeDestination === b) ||
             (routeOrigin === b && routeDestination === a);
    };

    const exact = this.routes.find(route => matches(route, wantedOrigin, wantedDestination));
    if (exact) {
      return exact.distanceKm;
    }

    // Sem UF: só aceita se o par de nomes identificar uma única rota.
    const nameOrigin = this.cityNameOnly(wantedOrigin);
    const nameDestination = this.cityNameOnly(wantedDestination);
    const byName = this.routes.filter(route => {
      const routeOrigin = this.cityNameOnly(this.normalizeCity(route.origin));
      const routeDestination = this.cityNameOnly(this.normalizeCity(route.destination));
      return (routeOrigin === nameOrigin && routeDestination === nameDestination) ||
             (routeOrigin === nameDestination && routeDestination === nameOrigin);
    });
    return byName.length === 1 ? byName[0].distanceKm : null;
  }
};

// Exportação para testes em Node (node:test); no navegador é ignorada.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RoutesDB;
}
