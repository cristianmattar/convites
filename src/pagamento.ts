/**
 * Cobrança pelo Mercado Pago. O valor cobrado em cada opção já embute a taxa correspondente,
 * para que o valor por pessoa chegue inteiro ao anfitrião: cobrado = valor / (1 - taxa).
 * As taxas dependem da conta e do prazo de recebimento escolhido nela. Estas são as de Checkout
 * com recebimento na hora: Pix 0,99% e crédito à vista 4,98%. No cartão parcelado, com o
 * parcelamento por conta do vendedor, a taxa é a soma de 2,99% da venda com a taxa do
 * parcelamento (4,52% em 2x até 10,65% em 5x).
 * Para oferecer mais parcelas, basta acrescentar a taxa de cada uma.
 */
export const PAGAMENTO = {
  taxaDoPix: 0.0099,
  // Uma taxa por quantidade de parcelas, começando em 1x (crédito à vista).
  taxasDoCartao: [0.0498, 0.0751, 0.096, 0.1167, 0.1364],
} as const;

/** Uma inscrição leva de 1 a 10 pessoas. */
export const MAXIMO_DE_PESSOAS = 10;
