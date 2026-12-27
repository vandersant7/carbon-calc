# carbon-calc — Calculadora de Emissões de CO₂e de Transporte

[![CI](https://github.com/vandersant7/carbon-calc/actions/workflows/ci.yml/badge.svg)](https://github.com/vandersant7/carbon-calc/actions/workflows/ci.yml)

Calculadora **educacional** das emissões de CO₂e de uma viagem entre cidades
brasileiras, comparando bicicleta, ônibus rodoviário, carro (com ocupantes)
e caminhão. HTML, CSS e JavaScript vanilla, sem dependências e sem build.

**Demo:** https://vandersant7.github.io/carbon-calc/

> É uma estimativa para conscientização e estudo — não é um inventário
> oficial de emissões nem uma ferramenta de compensação. A calculadora não
> vende créditos de carbono.

## Prints

### Desktop

![Resultado do cálculo no desktop](docs/images/desktop-resultado.png)

### Mobile

![Resultado do cálculo no mobile](docs/images/mobile-resultado.png)

## Como funciona

1. Informe a cidade de origem e a de destino. Se a rota estiver na base
   local (35 rotas de exemplo entre cidades brasileiras), a distância é
   preenchida automaticamente; a busca ignora acentos e caixa.
2. Se a rota não estiver na base, informe a distância manualmente.
3. Escolha o modo de transporte e, para o carro, o número de ocupantes
   (1 a 5, padrão 1).
4. O resultado mostra a emissão em kg de CO₂e, a comparação entre os modos
   por pessoa, o caminhão separado como veículo de carga e os créditos de
   carbono equivalentes (1 crédito = 1 tCO₂e).

Erros de preenchimento aparecem junto aos campos, o cálculo é imediato e a
página é acessível (resultados anunciados para leitores de tela, barras de
comparação com valor em texto, foco visível e respeito a
`prefers-reduced-motion`).

## Metodologia

Os fatores vêm do
[UK Government GHG Conversion Factors 2025 (DESNZ/DEFRA)](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025),
emissões diretas (tank-to-wheel). São **médias do Reino Unido**, usadas aqui
como referência educacional citada — não são fatores oficiais do Brasil.

| Modo | Fator | Unidade/base | Observação |
|------|-------|--------------|------------|
| Bicicleta | 0 | kgCO₂e/passageiro-km | Emissão direta; exclui ciclo de vida, alimentação e fabricação |
| Ônibus rodoviário | 0,02776 | kgCO₂e/passageiro-km | Fator "coach", para rotas intermunicipais |
| Carro médio a gasolina | 0,16272 | kgCO₂e/veículo-km | Dividido pelos ocupantes para comparar por pessoa |
| Caminhão (carga) | 0,89121 | kgCO₂e/veículo-km | Veículo de carga; fora da comparação por pessoa |

A comparação por pessoa reúne bicicleta, ônibus (por passageiro) e carro
dividido pelos ocupantes. Economia só aparece quando há economia; emissão
maior que a do carro é dita como "X% a mais que o carro". O arredondamento
acontece só na exibição.

### Limites declarados

- As distâncias das 35 rotas pré-cadastradas são **exemplos aproximados,
  sem fonte por rota**; o campo de distância manual é a forma de usar o
  valor real da sua viagem.
- Os fatores são médias britânicas de 2025: o consumo, a ocupação média e
  a matriz de combustíveis do Brasil são diferentes.
- Créditos equivalentes são só uma equivalência (1 crédito = 1 tCO₂e). A
  faixa de preço exibida, R$ 40 a R$ 110 por tCO₂e, é ilustrativa, baseada
  em listagens públicas consultadas em 27/12/2026, varia por tipo de
  projeto e envelhece — não é cotação nem preço médio.

A própria página traz a seção "Como calculamos" com a mesma tabela e os
mesmos limites.

## Como rodar localmente

Não há build nem dependências. Sirva a pasta com qualquer servidor estático:

```bash
npx serve .
# ou
python3 -m http.server 8000
```

E abra o endereço local no navegador. Abrir o `index.html` direto também
funciona para uso básico.

## Testes

O núcleo de cálculo e a busca de rotas têm testes com o `node:test` nativo,
sem dependências (requer Node.js 18 ou superior):

```bash
npm test
```

Os testes cobrem fatores e bases, carro com 1 e 4 ocupantes, caminhão como
carga, regressões de economia negativa e de XSS, busca sem acento e
entradas inválidas. O CI roda a mesma suíte a cada push e pull request.

## Estrutura

```
carbon-calc/
├── index.html            # Página e seção "Como calculamos"
├── css/
│   └── style.css         # Estilos (variáveis CSS, BEM, responsivo)
├── js/
│   ├── routes-data.js    # Rotas de exemplo e busca sem acento
│   ├── config.js         # Fatores citados, modos e créditos
│   ├── calculator.js     # Cálculo puro (testável sem DOM)
│   ├── ui.js             # Renderização com escape e acessibilidade
│   └── app.js            # Formulário, validação inline e orquestração
├── images/
│   └── favicon.svg
├── docs/images/          # Prints deste README
├── tests/
│   └── carbon-calc.test.js
├── package.json          # Só o script de testes
├── LICENSE
└── README.md
```

## Decisões

- **Vanilla de propósito:** o projeto prova HTML/CSS/JS sem framework;
  migrar de stack não acrescentaria ao que ele demonstra.
- **Fatores citados em vez de números próprios:** derivar fatores do GHG
  Protocol Brasil exigiria assumir consumo e ocupação por modo; a tabela
  DEFRA/DESNZ 2025 já traz bases prontas e auditáveis, com o limite de ser
  média do Reino Unido declarado.
- **Caminhão fora do ranking de pessoas:** comparar carga com passageiro
  na mesma régua era o erro metodológico da versão original.
- **Sem botão de compensar:** a calculadora estima e compara; compensar
  de verdade é outra coisa, e a interface não finge fazê-lo.

## Licença

[MIT](LICENSE) — Copyright (c) 2026 Evandro Santos.

---

Desenvolvido por **Evandro Santos** ·
[GitHub @vandersant7](https://github.com/vandersant7)
