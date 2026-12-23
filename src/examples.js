const Examples = Object.freeze([
  {id: 'EXAMPLE-042', sender: 'Mira', recipient: 'Kai',
    amount: '24 demo units', memo: 'Lunch', balance: '76 demo units'},
  {id: 'EXAMPLE-043', sender: 'Noor', recipient: 'Jo',
    amount: '8 demo units', memo: 'Tickets from Noor', balance: '40 demo units'},
  {id: 'EXAMPLE-044', sender: 'Éli', recipient: 'Kim',
    amount: '10 demo units', memo: '', balance: '0 demo units'}
].map(item => Object.freeze(item)));

// Additional cases exercise case folding, Unicode normalization and empty values.
const ExampleBatches = Object.freeze({
  basic: Examples,
  names: Object.freeze([
    Object.freeze({
      id: 'TEST-1', sender: 'Mira', recipient: 'Kai',
      memo: 'MIRA and Kai', amount: 0, balance: 0
    }),
    Object.freeze({
      id: 'TEST-2', sender: 'Éli', recipient: 'Kim',
      memo: 'E\u0301li', amount: 1, balance: 12
    }),
    Object.freeze({
      id: 'TEST-3', sender: 'Ana', recipient: 'Jo',
      memo: 'Banana', amount: 3, balance: 4
    })
  ]),
  pagination: Object.freeze(Array.from({length: 25}, (_, index) =>
    Object.freeze({...Examples[index % Examples.length], id: 'PAGE-' + (index + 1)})
  ))
});
