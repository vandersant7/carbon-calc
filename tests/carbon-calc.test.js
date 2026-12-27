/**
 * Testes do núcleo do carbon-calc (node:test, sem dependências).
 *
 * Cobrem os fatores citados, o cálculo por base (passageiro, veículo com
 * ocupantes, carga), a comparação sem economia negativa, entradas
 * inválidas como erro explícito, a busca de rotas sem acento e o escape
 * de texto do usuário (regressão de XSS).
 */

const test = require('node:test');
const assert = require('node:assert/strict');

global.CONFIG = require('../js/config.js');
global.RoutesDB = require('../js/routes-data.js');
const Calculator = require('../js/calculator.js');
const RoutesDB = global.RoutesDB;
const UI = require('../js/ui.js');

const closeTo = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} !== ${expected}`);

// ---------- Fatores citados ----------

test('fatores são os DEFRA/DESNZ 2025 aprovados, com unidade e base', () => {
  assert.equal(CONFIG.EMISSION_FACTORS.bicycle.value, 0);
  assert.equal(CONFIG.EMISSION_FACTORS.bus.value, 0.02776);
  assert.equal(CONFIG.EMISSION_FACTORS.car.value, 0.16272);
  assert.equal(CONFIG.EMISSION_FACTORS.truck.value, 0.89121);

  assert.equal(CONFIG.EMISSION_FACTORS.bus.basis, 'passageiro');
  assert.equal(CONFIG.EMISSION_FACTORS.car.basis, 'veiculo');
  assert.equal(CONFIG.EMISSION_FACTORS.truck.basis, 'carga');
  for (const factor of Object.values(CONFIG.EMISSION_FACTORS)) {
    assert.match(factor.unit, /^kgCO2e\//);
  }
  assert.equal(CONFIG.EMISSION_FACTOR_SOURCE.year, 2025);
  assert.match(CONFIG.EMISSION_FACTOR_SOURCE.name, /DESNZ\/DEFRA/);
});

// ---------- Cálculo por base ----------

test('ônibus é por passageiro: 430 km × 0,02776', () => {
  closeTo(Calculator.calculateEmission(430, 'bus'), 430 * 0.02776);
});

test('bicicleta emite zero direto', () => {
  assert.equal(Calculator.calculateEmission(430, 'bicycle'), 0);
});

test('carro divide pelos ocupantes: 1 e 4 ocupantes', () => {
  closeTo(Calculator.calculateEmission(430, 'car', 1), 430 * 0.16272);
  closeTo(Calculator.calculateEmission(430, 'car', 4), (430 * 0.16272) / 4);
  // padrão é 1 ocupante
  closeTo(Calculator.calculateEmission(430, 'car'), 430 * 0.16272);
});

test('caminhão é por veículo de carga, sem dividir por ocupantes', () => {
  closeTo(Calculator.calculateEmission(430, 'truck', 4), 430 * 0.89121);
});

test('sem arredondamento intermediário', () => {
  const emission = Calculator.calculateEmission(13, 'bus');
  closeTo(emission, 13 * 0.02776);
  assert.notEqual(emission, Math.round(emission * 100) / 100);
});

// ---------- Entradas inválidas: erro explícito, nunca 0 silencioso ----------

test('modo desconhecido lança erro em vez de retornar 0', () => {
  assert.throws(() => Calculator.calculateEmission(100, 'aviao'), RangeError);
  assert.throws(() => Calculator.calculateEmission(100, undefined), RangeError);
});

test('distância inválida lança erro', () => {
  for (const bad of [0, -10, NaN, Infinity, '430', undefined, 20001]) {
    assert.throws(() => Calculator.calculateEmission(bad, 'car'), RangeError);
  }
});

test('ocupantes fora de 1–5 ou não inteiros lançam erro', () => {
  for (const bad of [0, 6, 2.5, NaN, '2']) {
    assert.throws(() => Calculator.calculateEmission(100, 'car', bad), RangeError);
  }
});

// ---------- Comparação e economia ----------

test('ranking de passageiros ordenado, caminhão separado como carga', () => {
  const modes = Calculator.calculateAllModes(430, 1);
  assert.deepEqual(modes.map(m => m.mode), ['bicycle', 'bus', 'car', 'truck']);
  assert.equal(modes[3].group, 'carga');
  assert.equal(modes[3].percentageVsCar, null);
  closeTo(modes[2].percentageVsCar, 100);
  closeTo(modes[1].percentageVsCar, (0.02776 / 0.16272) * 100);
});

test('ocupantes aproximam o carro do ônibus, sem passar dele', () => {
  // Carro com 4: 0,16272/4 = 0,04068 por pessoa, ainda acima do
  // ônibus rodoviário (0,02776 por passageiro).
  const modes = Calculator.calculateAllModes(430, 4);
  assert.deepEqual(modes.map(m => m.mode), ['bicycle', 'bus', 'car', 'truck']);
  const car = modes.find(m => m.mode === 'car');
  closeTo(car.emission, (430 * 0.16272) / 4);
  closeTo(car.percentageVsCar, 100);
});

test('economia positiva quando emite menos que o carro', () => {
  const bus = Calculator.calculateEmission(430, 'bus');
  const car = Calculator.calculateEmission(430, 'car', 1);
  const savings = Calculator.calculateSavings(bus, car);
  assert.equal(savings.relation, 'economia');
  closeTo(savings.differenceKg, car - bus);
  assert.ok(savings.percentage > 0 && savings.percentage < 100);
});

test('regressão: caminhão não vira economia negativa', () => {
  const truck = Calculator.calculateEmission(430, 'truck');
  const carVehicle = Calculator.calculateCarVehicleEmission(430);
  const savings = Calculator.calculateSavings(truck, carVehicle);
  assert.equal(savings.relation, 'a-mais');
  assert.ok(savings.differenceKg > 0);
  assert.ok(savings.percentage > 0);
  closeTo(savings.percentage, ((0.89121 - 0.16272) / 0.16272) * 100);
});

test('emissões iguais são relação de igualdade', () => {
  const savings = Calculator.calculateSavings(10, 10);
  assert.equal(savings.relation, 'igual');
  assert.equal(savings.differenceKg, 0);
});

// ---------- Créditos e faixa ilustrativa ----------

test('créditos: 1 crédito = 1.000 kg, sem arredondamento teatral', () => {
  closeTo(Calculator.calculateCarbonCredits(430 * 0.16272), (430 * 0.16272) / 1000);
  assert.throws(() => Calculator.calculateCarbonCredits(-1), RangeError);
});

test('preço é faixa ilustrativa datada, sem média', () => {
  const price = Calculator.estimateCreditPrice(2);
  assert.equal(price.min, 80);
  assert.equal(price.max, 220);
  assert.equal(price.average, undefined);
  assert.match(price.note, /27\/12\/2026/);
});

// ---------- Rotas: acento, mesma cidade, auditoria ----------

test('busca de rota sem acento e sem caixa', () => {
  assert.equal(RoutesDB.findDistance('Sao Paulo, SP', 'Rio de Janeiro, RJ'), 430);
  assert.equal(RoutesDB.findDistance('são paulo, sp', 'RIO DE JANEIRO, RJ'), 430);
  assert.equal(RoutesDB.findDistance('Rio de Janeiro, RJ', 'Sao Paulo, SP'), 430);
});

test('busca de rota sem UF quando o par é único', () => {
  assert.equal(RoutesDB.findDistance('Sao Paulo', 'Rio de Janeiro'), 430);
  assert.equal(RoutesDB.findDistance('Cidade Inexistente', 'São Paulo, SP'), null);
});

test('origem igual ao destino é detectada e não retorna distância', () => {
  assert.equal(RoutesDB.isSameCity('São Paulo, SP', 'sao paulo'), true);
  assert.equal(RoutesDB.isSameCity('São Paulo, SP', 'Rio de Janeiro, RJ'), false);
  assert.equal(RoutesDB.findDistance('São Paulo, SP', 'São Paulo, SP'), null);
});

test('auditoria: rotas sem ligação rodoviária direta foram removidas', () => {
  assert.equal(RoutesDB.findDistance('Belém, PA', 'Manaus, AM'), null);
  assert.equal(RoutesDB.findDistance('Manaus, AM', 'Brasília, DF'), null);
  assert.equal(RoutesDB.routes.length, 35);
  assert.ok(!RoutesDB.getAllCities().some(city => city.startsWith('Manaus')));
});

// ---------- XSS: texto do usuário escapado ----------

test('escapeHtml neutraliza marcação digitada pelo usuário', () => {
  const payload = '<img src=x onerror="alert(1)">';
  const escaped = UI.escapeHtml(payload);
  assert.ok(!escaped.includes('<img'));
  assert.match(escaped, /&lt;img/);
});

test('renderResults escapa origem e destino (regressão de XSS)', () => {
  const html = UI.renderResults({
    origin: '<script>alert(1)</script>',
    destination: 'São Paulo, SP',
    distance: 430,
    emission: 11.94,
    mode: 'bus',
    savings: { relation: 'economia', differenceKg: 58.03, percentage: 82.94 },
    basisLabel: 'por pessoa',
    savingsBasisLabel: 'comparado ao carro por pessoa (1 ocupante)'
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /82,9% menos emissão/);
});

test('renderResults do caminhão diz "a mais", nunca economia negativa', () => {
  const html = UI.renderResults({
    origin: 'São Paulo, SP',
    destination: 'Rio de Janeiro, RJ',
    distance: 430,
    emission: 430 * 0.89121,
    mode: 'truck',
    savings: Calculator.calculateSavings(
      Calculator.calculateEmission(430, 'truck'),
      Calculator.calculateCarVehicleEmission(430)
    ),
    basisLabel: 'por veículo (carga)',
    savingsBasisLabel: 'comparado ao carro por veículo'
  });
  assert.match(html, /a mais que o carro/);
  assert.ok(!/economizados|menos emissão|-\d/.test(html));
});

test('percentuais formatados em pt-BR', () => {
  assert.equal(UI.formatPercent(74.17), '74,2%');
  assert.equal(UI.formatPercent(100), '100,0%');
});

// ---------- Interface acessível (Etapa 2) ----------

test('comparação expõe progressbar com valor em texto, não só cor', () => {
  const html = UI.renderComparison(Calculator.calculateAllModes(430, 1), 'bus');
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuetext="[^"]*kg CO₂, [^"]*vs carro \(por pessoa\)"/);
  assert.match(html, /aria-label="Emissão de Ônibus rodoviário"/);
  assert.match(html, /aria-hidden="true">🚌</);
});

test('créditos sem botão morto de compensar e com link da metodologia', () => {
  const html = UI.renderCarbonCredits({
    credits: Calculator.calculateCarbonCredits(69.9696),
    price: Calculator.estimateCreditPrice(0.0699696)
  });
  assert.ok(!html.includes('disabled'));
  assert.ok(!html.includes('Compensar Emissões'));
  assert.match(html, /href="#como-calculamos"/);
  assert.match(html, /não vende nem\s+compensa créditos/);
});

test('página sem alert, delay, typo comparisson nem crédito a IA', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const index = read('index.html');
  const app = read('js/app.js');
  const css = read('css/style.css');

  assert.ok(!app.includes('alert('));
  assert.ok(!app.includes('setTimeout'));
  assert.ok(!app.includes('console.log'));
  for (const content of [index, app, css]) {
    assert.ok(!content.includes('comparisson'));
  }
  assert.ok(!index.includes('Copilot'));
  assert.match(index, /<title>Calculadora de emissões de CO₂<\/title>/);
  assert.match(index, /aria-live="polite"/);
  assert.match(index, /id="como-calculamos"/);
  assert.match(index, /0,02776 kgCO₂e\/passageiro-km/);
  assert.match(index, /aria-describedby="origin-error"/);
  assert.match(css, /prefers-reduced-motion/);
});
