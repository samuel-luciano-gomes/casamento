// =============================================================
//  EDITE AQUI — todos os textos e dados do site ficam neste arquivo
// =============================================================
window.CASAMENTO = {
  noiva: "Ana",
  noivo: "Pedro",
  // Data e hora da cerimônia (formato AAAA-MM-DDTHH:MM, horário de Brasília)
  data: "2027-05-15T16:00:00-03:00",
  cidade: "Belo Horizonte · MG",

  frase: "O amor não se vê com os olhos, mas com o coração.",

  historia: [
    { ano: "2019", titulo: "Como nos conhecemos", texto: "Foi num aniversário de amigos em comum. Uma conversa sobre música virou uma noite inteira de risadas." },
    { ano: "2021", titulo: "Primeira viagem", texto: "Pegamos a estrada para a Serra do Cipó e descobrimos que viajar juntos era o nosso programa favorito." },
    { ano: "2025", titulo: "O pedido", texto: "No mesmo lugar onde tudo começou, com um anel escondido no bolso e o coração na boca. Ela disse sim!" },
  ],

  eventos: [
    {
      tipo: "Cerimônia",
      horario: "16h00",
      local: "Igreja São José",
      endereco: "Rua Tupis, 164 — Centro, Belo Horizonte",
      mapa: "https://maps.google.com/?q=Igreja+São+José+Belo+Horizonte",
    },
    {
      tipo: "Recepção",
      horario: "18h00",
      local: "Espaço Jardim das Flores",
      endereco: "Av. das Acácias, 1200 — Pampulha, Belo Horizonte",
      mapa: "https://maps.google.com/?q=Pampulha+Belo+Horizonte",
    },
  ],

  // Confirmação de presença: abre o WhatsApp com a mensagem já preenchida
  whatsapp: "5531999999999", // DDI + DDD + número, só dígitos
  prazoConfirmacao: "15 de abril de 2027",

  // Lista de presentes paga via PIX
  pix: {
    chave: "ana.pedro@email.com",
    titular: "Ana Souza",
    banco: "Banco Exemplo",
  },
  presentes: [
    { nome: "Jantar romântico na lua de mel", valor: 250, emoji: "🍷" },
    { nome: "Passeio de barco", valor: 400, emoji: "⛵" },
    { nome: "Jogo de panelas", valor: 600, emoji: "🍳" },
    { nome: "Cafeteira espresso", valor: 900, emoji: "☕" },
    { nome: "Uma noite no hotel", valor: 750, emoji: "🏨" },
    { nome: "Ajuda com a passagem aérea", valor: 1200, emoji: "✈️" },
    { nome: "Kit churrasco", valor: 350, emoji: "🔥" },
    { nome: "Aula de dança para os noivos", valor: 180, emoji: "💃" },
    { nome: "Cota livre", valor: 0, emoji: "💝" }, // valor 0 = convidado escolhe
  ],

  dicas: [
    { titulo: "Traje", texto: "Esporte fino. A recepção é ao ar livre: sapatos de salto grosso são bem-vindos." },
    { titulo: "Hospedagem", texto: "Hotel Exemplo, a 5 min da recepção, com 10% de desconto informando o nome dos noivos." },
    { titulo: "Estacionamento", texto: "Os dois locais têm estacionamento gratuito com manobrista." },
    { titulo: "Crianças", texto: "São muito bem-vindas! Teremos um espaço kids com monitoras durante a festa." },
  ],
};
