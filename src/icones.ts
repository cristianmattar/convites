// Ícones de traço desenhados para o convite, todos em grade de 24 por 24.

const TRACOS = {
  calendario: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  pin: '<path d="M12 21.5s-7-6.2-7-11.3a7 7 0 0 1 14 0c0 5.1-7 11.3-7 11.3z"/><circle cx="12" cy="10" r="2.5"/>',
  ondas:
    '<path d="M3 7.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 12.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 17.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  chama:
    '<path d="M12 2.5c.8 3.6 5.5 5.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.2 1-3.8 2.2-4.9.2 1.8 1 2.8 2.1 2.8.3-3-.6-5.4 1.2-8.5z"/>',
  bola: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.25"/>',
  talheres: '<path d="M5 3v5a2.5 2.5 0 0 0 5 0V3M7.5 3v18M17.5 3c-2 2-2.5 5-2.5 8.5h2.5V21"/>',
  arvore: '<path d="M12 21.5V16M12 2.5l5 7h-2.6l4.1 6.5h-13L9.6 9.5H7z"/>',
  carro:
    '<path d="M5 11l1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11"/><rect x="3" y="11" width="18" height="6.5" rx="2"/><path d="M6.5 17.5V19M17.5 17.5V19M7 14.2h.5M16.5 14.2h.5"/>',
  tv: '<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8 21h8M12 17v4"/>',
  gota: '<path d="M12 2.8s6 6.3 6 11.2a6 6 0 0 1-12 0c0-4.9 6-11.2 6-11.2z"/>',
  pata:
    '<circle cx="6.3" cy="11" r="1.7"/><circle cx="9.8" cy="6.8" r="1.7"/><circle cx="14.2" cy="6.8" r="1.7"/><circle cx="17.7" cy="11" r="1.7"/><path d="M12 12.5c-2.6 0-4.6 2.2-4.6 4.2 0 1.5 1.2 2.2 2.5 2.2.8 0 1.3-.4 2.1-.4s1.3.4 2.1.4c1.300 0 2.500-.7 2.500-2.200 0-2-2-4.200-4.600-4.200z"/>',
  cama: '<path d="M3 19V6M3 15.5h18V19M21 15.5V13a3 3 0 0 0-3-3h-7v5.5"/><circle cx="7" cy="11.5" r="1.8"/>',
  porta: '<path d="M6.5 21V4.5A1.5 1.5 0 0 1 8 3h8a1.500 1.500 0 0 1 1.500 1.500V21M3 21h18M14 12v.2"/>',
  banheira:
    '<path d="M3 12h18v1.5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2.3 2.3 0 0 1 4.6 0M7.5 18.5l-1 2.5M16.5 18.5l1 2.500"/>',
  pessoas:
    '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 20c0-3.400 2.800-6 6.200-6s6.200 2.600 6.200 6M16 5.200a3 3 0 0 1 0 5.800M17.500 14.300c2.200.7 3.700 2.800 3.700 5.700"/>',
  check: '<path d="M5 12.8l4.400 4.400L19 7.500"/>',
  xis: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  mais: '<path d="M12 5.500v13M5.500 12h13"/>',
  menos: '<path d="M5.500 12h13"/>',
  fogos:
    '<path d="M12 2.5V7M12 17v4.500M2.500 12H7M17 12h4.500M5.300 5.300l3.100 3.100M15.600 15.600l3.100 3.100M18.700 5.300l-3.100 3.100M8.400 15.600l-3.100 3.100"/>',
  entrada: '<path d="M13.5 3.5h5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-5M3.500 12h11M10.500 8l4 4-4 4"/>',
  saida: '<path d="M10.5 3.5h-5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h5M9.500 12h11M16.500 8l4 4-4 4"/>',
  cartao: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9.5h19M6.5 15h4"/>',
  pessoa: '<circle cx="12" cy="8" r="3.75"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.500 7.500l8.500 6 8.500-6"/>',
  pix: '<path d="M12 2.8l9.200 9.200-9.200 9.200L2.800 12z"/><path d="M7.400 7.400l3.300 3.300a1.840 1.840 0 0 0 2.600 0l3.300-3.300M7.400 16.600l3.300-3.300a1.840 1.840 0 0 1 2.600 0l3.300 3.300"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  recado: '<path d="M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8l-4.500 3.500V17H4a1 1 0 0 1-1-1V6.500a1 1 0 0 1 1-1z"/>',
} as const;

export type NomeDoIcone = keyof typeof TRACOS;

export function icone(nome: NomeDoIcone): string {
  return `<svg class="icone" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TRACOS[nome]}</svg>`;
}
